/**
 * ============================================================================
 * SJCCC – Server-Side FCM Topic Subscription Endpoint (api/fcm-topic.ts)
 *
 * Subscribes or unsubscribes an FCM Web Push registration token to/from an
 * approved Firebase Cloud Messaging topic (e.g. 'school-announcements') using
 * OAuth2 service-account credentials stored exclusively on the server.
 * ============================================================================
 */

import type { IncomingMessage, ServerResponse } from 'http';
import { createSign } from 'crypto';
import { serverRateLimiter, extractClientIdentifier } from './rateLimiter.ts';

export const MAX_TOPIC_REQUEST_BYTES = 4 * 1024;
export const TOPIC_NAME_REGEX = /^[a-zA-Z0-9-_.~%]{1,200}$/;
export const TOKEN_REGEX = /^[a-zA-Z0-9_:-]{20,4096}$/;

const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_IID_BATCH_ADD_URL = 'https://iid.googleapis.com/iid/v1:batchAdd';
const FCM_IID_BATCH_REMOVE_URL = 'https://iid.googleapis.com/iid/v1:batchRemove';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

export type TopicAction = 'subscribe' | 'unsubscribe';

export interface TopicPayload {
    token: string;
    topic: string;
    action: TopicAction;
}

export interface ServiceAccountCredentials {
    client_email: string;
    private_key: string;
    project_id?: string;
}

export interface TopicProcessResult {
    statusCode: number;
    headers?: Record<string, string>;
    body: {
        ok: boolean;
        topic?: string;
        action?: TopicAction;
        serverSynced?: boolean;
        pendingServerSync?: boolean;
        error?: string;
        message?: string;
    };
}

function base64UrlEncode(input: string | Buffer): string {
    const buf = typeof input === 'string' ? Buffer.from(input, 'utf-8') : input;
    return buf
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

export function parseServiceAccountCredentials(rawValue?: string): ServiceAccountCredentials | null {
    const raw = (rawValue ?? process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? '').trim();
    if (!raw) return null;

    const candidates: string[] = [raw];
    if (!raw.startsWith('{')) {
        try {
            candidates.push(Buffer.from(raw, 'base64').toString('utf-8'));
        } catch {
            // ignore invalid base64
        }
    }

    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate) as Record<string, unknown>;
            if (
                parsed &&
                typeof parsed.client_email === 'string' &&
                parsed.client_email.includes('@') &&
                typeof parsed.private_key === 'string' &&
                parsed.private_key.includes('PRIVATE KEY')
            ) {
                return {
                    client_email: parsed.client_email.trim(),
                    private_key: parsed.private_key.replace(/\\n/g, '\n'),
                    ...(typeof parsed.project_id === 'string' ? { project_id: parsed.project_id.trim() } : {}),
                };
            }
        } catch {
            // Try next candidate
        }
    }

    return null;
}

export function validateTopicPayload(
    body: unknown
): { valid: true; data: TopicPayload } | { valid: false; statusCode: number; error: string; message: string } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return {
            valid: false,
            statusCode: 400,
            error: 'BAD_REQUEST',
            message: 'Request body must be a JSON object.',
        };
    }

    const record = body as Record<string, unknown>;
    const token = typeof record.token === 'string' ? record.token.trim() : '';
    if (!token || !TOKEN_REGEX.test(token)) {
        return {
            valid: false,
            statusCode: 400,
            error: 'BAD_REQUEST',
            message: 'A valid FCM registration token is required.',
        };
    }

    const rawTopic = typeof record.topic === 'string' ? record.topic.trim() : '';
    const topic = rawTopic.startsWith('/topics/') ? rawTopic.slice('/topics/'.length) : rawTopic;
    if (!topic || topic.includes('..') || !TOPIC_NAME_REGEX.test(topic)) {
        return {
            valid: false,
            statusCode: 400,
            error: 'BAD_REQUEST',
            message: 'Invalid FCM topic name.',
        };
    }

    const action: TopicAction = record.action === 'unsubscribe' ? 'unsubscribe' : 'subscribe';

    return {
        valid: true,
        data: { token, topic, action },
    };
}

async function fetchGoogleAccessToken(creds: ServiceAccountCredentials): Promise<string> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64UrlEncode(
        JSON.stringify({
            iss: creds.client_email,
            scope: FCM_SCOPE,
            aud: GOOGLE_OAUTH_TOKEN_URL,
            iat: nowSeconds,
            exp: nowSeconds + 3600,
        })
    );

    const signingInput = `${header}.${claims}`;
    const signer = createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = base64UrlEncode(signer.sign(creds.private_key));
    const assertion = `${signingInput}.${signature}`;

    const tokenResponse = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
        }).toString(),
    });

    if (!tokenResponse.ok) {
        throw new Error(`OAuth token exchange failed (${tokenResponse.status})`);
    }

    const tokenJson = (await tokenResponse.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
        throw new Error('OAuth token exchange omitted access_token');
    }

    return tokenJson.access_token;
}

export async function processTopicSubscription(
    rawBody: unknown,
    options: { clientId?: string; serviceAccountJson?: string } = {}
): Promise<TopicProcessResult> {
    const validation = validateTopicPayload(rawBody);
    if (!validation.valid) {
        return {
            statusCode: validation.statusCode,
            headers: { 'Cache-Control': 'no-store' },
            body: {
                ok: false,
                error: validation.error,
                message: validation.message,
            },
        };
    }

    const clientId = options.clientId || 'c_default';
    const limitDecision = serverRateLimiter.checkRateLimits(clientId, `topic:${validation.data.topic}:${validation.data.action}`);
    if (!limitDecision.allowed) {
        return {
            statusCode: limitDecision.statusCode,
            headers: {
                'Retry-After': String(limitDecision.retryAfterSeconds),
                'Cache-Control': 'no-store',
            },
            body: {
                ok: false,
                error: limitDecision.error,
                message: 'Too many topic subscription requests. Please try again shortly.',
            },
        };
    }

    try {
        const creds = parseServiceAccountCredentials(options.serviceAccountJson);
        if (!creds) {
            return {
                statusCode: 200,
                headers: { 'Cache-Control': 'no-store' },
                body: {
                    ok: true,
                    topic: validation.data.topic,
                    action: validation.data.action,
                    serverSynced: false,
                    pendingServerSync: true,
                    message: 'Topic subscription saved locally; configure FIREBASE_SERVICE_ACCOUNT_JSON on the server to synchronize with FCM topics.',
                },
            };
        }

        const accessToken = await fetchGoogleAccessToken(creds);
        const endpoint = validation.data.action === 'unsubscribe' ? FCM_IID_BATCH_REMOVE_URL : FCM_IID_BATCH_ADD_URL;

        const iidRes = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
                access_token_auth: 'true',
            },
            body: JSON.stringify({
                to: `/topics/${validation.data.topic}`,
                registration_tokens: [validation.data.token],
            }),
        });

        if (!iidRes.ok) {
            return {
                statusCode: 502,
                headers: { 'Cache-Control': 'no-store' },
                body: {
                    ok: false,
                    topic: validation.data.topic,
                    action: validation.data.action,
                    serverSynced: false,
                    error: 'UPSTREAM_ERROR',
                    message: `FCM topic service returned status ${iidRes.status}.`,
                },
            };
        }

        const iidJson = (await iidRes.json()) as { results?: Array<{ error?: string }> };
        const firstErr = iidJson?.results?.[0]?.error;
        if (firstErr) {
            return {
                statusCode: 400,
                headers: { 'Cache-Control': 'no-store' },
                body: {
                    ok: false,
                    topic: validation.data.topic,
                    action: validation.data.action,
                    serverSynced: false,
                    error: 'FCM_REJECTED',
                    message: `FCM topic registration reported: ${firstErr}`,
                },
            };
        }

        return {
            statusCode: 200,
            headers: { 'Cache-Control': 'no-store' },
            body: {
                ok: true,
                topic: validation.data.topic,
                action: validation.data.action,
                serverSynced: true,
                message: `Successfully ${validation.data.action === 'unsubscribe' ? 'unsubscribed from' : 'subscribed to'} topic "${validation.data.topic}".`,
            },
        };
    } catch {
        return {
            statusCode: 502,
            headers: { 'Cache-Control': 'no-store' },
            body: {
                ok: false,
                topic: validation.data.topic,
                action: validation.data.action,
                serverSynced: false,
                error: 'SERVER',
                message: 'Failed to communicate with Firebase Cloud Messaging topic service.',
            },
        };
    } finally {
        limitDecision.releaseConcurrency();
    }
}

export async function POST(request: Request): Promise<Response> {
    const contentLength = request.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) > MAX_TOPIC_REQUEST_BYTES) {
        return new Response(
            JSON.stringify({ ok: false, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' }),
            { status: 413, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
    }

    try {
        const rawText = await request.text();
        if (rawText.length > MAX_TOPIC_REQUEST_BYTES) {
            return new Response(
                JSON.stringify({ ok: false, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' }),
                { status: 413, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
            );
        }

        const body: unknown = JSON.parse(rawText);
        const clientId = extractClientIdentifier(request.headers);
        const result = await processTopicSubscription(body, { clientId });

        return new Response(JSON.stringify(result.body), {
            status: result.statusCode,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                ...(result.headers || {}),
            },
        });
    } catch {
        return new Response(
            JSON.stringify({ ok: false, error: 'BAD_REQUEST', message: 'Invalid JSON request payload.' }),
            { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
    }
}

async function parseNodeBody(
    req: IncomingMessage & { body?: unknown }
): Promise<{ error?: string; body: unknown }> {
    if (req.body !== undefined && req.body !== null) {
        if (typeof req.body === 'string') {
            if (req.body.length > MAX_TOPIC_REQUEST_BYTES) return { error: 'PAYLOAD_TOO_LARGE', body: null };
            try {
                return { body: JSON.parse(req.body) };
            } catch {
                return { error: 'BAD_REQUEST', body: null };
            }
        }
        return { body: req.body };
    }

    return new Promise((resolve) => {
        let data = '';
        let bytes = 0;
        let exceeded = false;

        req.on('data', (chunk) => {
            bytes += chunk.length;
            if (bytes > MAX_TOPIC_REQUEST_BYTES) {
                exceeded = true;
                req.destroy();
                resolve({ error: 'PAYLOAD_TOO_LARGE', body: null });
                return;
            }
            data += chunk;
        });

        req.on('end', () => {
            if (exceeded) return;
            if (!data.trim()) {
                resolve({ error: 'BAD_REQUEST', body: null });
                return;
            }
            try {
                resolve({ body: JSON.parse(data) });
            } catch {
                resolve({ error: 'BAD_REQUEST', body: null });
            }
        });

        req.on('error', () => {
            if (!exceeded) resolve({ error: 'BAD_REQUEST', body: null });
        });
    });
}

export default async function handler(
    req: IncomingMessage & { body?: unknown; method?: string },
    res: ServerResponse
): Promise<void> {
    if (req.method !== 'POST') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Allow', 'POST');
        res.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED', message: 'Method Not Allowed. Use POST.' }));
        return;
    }

    const contentLength = req.headers['content-length'];
    if (contentLength && parseInt(String(contentLength), 10) > MAX_TOPIC_REQUEST_BYTES) {
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' }));
        return;
    }

    const { error: parseError, body } = await parseNodeBody(req);
    if (parseError === 'PAYLOAD_TOO_LARGE') {
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' }));
        return;
    }
    if (parseError || !body) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ ok: false, error: 'BAD_REQUEST', message: 'Invalid JSON request payload.' }));
        return;
    }

    const clientId = extractClientIdentifier(req.headers, req.socket?.remoteAddress);
    const result = await processTopicSubscription(body, { clientId });

    res.statusCode = result.statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
            res.setHeader(k, v);
        }
    }
    res.end(JSON.stringify(result.body));
}
