/**
 * ============================================================================
 * SJCCC – Firebase Web SDK Initialization (src/lib/firebase.ts)
 * Initializes the Firebase App, Cloud Messaging, and optional Analytics
 * instances strictly from Vite environment variables (VITE_FIREBASE_*).
 * ============================================================================
 */

import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getMessaging, getToken, isSupported as isMessagingSupported, type Messaging } from 'firebase/messaging';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { isNativeAppShell } from '../core/platform/platformDetection.ts';
import { STORAGE_KEYS } from '../core/storage/storageKeys.ts';

export interface FirebaseEnvSource {
    VITE_FIREBASE_API_KEY?: string;
    VITE_FIREBASE_AUTH_DOMAIN?: string;
    VITE_FIREBASE_PROJECT_ID?: string;
    VITE_FIREBASE_STORAGE_BUCKET?: string;
    VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
    VITE_FIREBASE_APP_ID?: string;
    VITE_FIREBASE_MEASUREMENT_ID?: string;
    VITE_FIREBASE_VAPID_KEY?: string;
    [key: string]: string | boolean | undefined;
}

function isPlaceholderValue(value?: string | boolean): boolean {
    if (typeof value !== 'string') return true;
    const trimmed = value.trim();
    if (!trimmed) return true;

    const lower = trimmed.toLowerCase();
    return (
        lower.startsWith('your_') ||
        lower.includes('placeholder') ||
        lower.includes('example') ||
        lower === 'null' ||
        lower === 'undefined'
    );
}

function readEnv(envSource?: FirebaseEnvSource): FirebaseEnvSource {
    if (envSource) return envSource;
    return typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
}

/**
 * Builds Firebase Web SDK options from VITE_FIREBASE_* environment variables.
 * Returns null if required fields are missing or still set to placeholders.
 */
export function getFirebaseAppConfig(envSource?: FirebaseEnvSource): FirebaseOptions | null {
    const env = readEnv(envSource);

    const apiKey = env.VITE_FIREBASE_API_KEY;
    const projectId = env.VITE_FIREBASE_PROJECT_ID;
    const messagingSenderId = env.VITE_FIREBASE_MESSAGING_SENDER_ID;
    const appId = env.VITE_FIREBASE_APP_ID;

    if (
        isPlaceholderValue(apiKey) ||
        isPlaceholderValue(projectId) ||
        isPlaceholderValue(messagingSenderId) ||
        isPlaceholderValue(appId)
    ) {
        return null;
    }

    const cleanProjectId = (projectId as string).trim();
    const authDomain = !isPlaceholderValue(env.VITE_FIREBASE_AUTH_DOMAIN)
        ? (env.VITE_FIREBASE_AUTH_DOMAIN as string).trim()
        : `${cleanProjectId}.firebaseapp.com`;
    const storageBucket = !isPlaceholderValue(env.VITE_FIREBASE_STORAGE_BUCKET)
        ? (env.VITE_FIREBASE_STORAGE_BUCKET as string).trim()
        : `${cleanProjectId}.firebasestorage.app`;

    const options: FirebaseOptions = {
        apiKey: (apiKey as string).trim(),
        authDomain,
        projectId: cleanProjectId,
        storageBucket,
        messagingSenderId: (messagingSenderId as string).trim(),
        appId: (appId as string).trim(),
    };

    if (!isPlaceholderValue(env.VITE_FIREBASE_MEASUREMENT_ID)) {
        options.measurementId = (env.VITE_FIREBASE_MEASUREMENT_ID as string).trim();
    }

    return options;
}

/**
 * Reads the Web Push VAPID key from VITE_FIREBASE_VAPID_KEY if configured.
 */
export function getFirebaseVapidKey(envSource?: FirebaseEnvSource): string | null {
    const env = readEnv(envSource);
    const vapidKey = env.VITE_FIREBASE_VAPID_KEY;
    if (isPlaceholderValue(vapidKey)) {
        return null;
    }
    return (vapidKey as string).trim();
}

export const firebaseConfig: FirebaseOptions | null = getFirebaseAppConfig();
export const firebaseVapidKey: string | null = getFirebaseVapidKey();

/**
 * Singleton Firebase App instance (null when env variables are unconfigured).
 */
export const app: FirebaseApp | null = (() => {
    if (!firebaseConfig) return null;
    try {
        return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    } catch {
        return null;
    }
})();

let cachedMessaging: Messaging | null = (() => {
    if (!app || typeof window === 'undefined' || typeof navigator === 'undefined') {
        return null;
    }
    if (isNativeAppShell()) {
        return null;
    }
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        return null;
    }
    try {
        return getMessaging(app);
    } catch {
        return null;
    }
})();

/**
 * Synchronously initialized Firebase Cloud Messaging instance when supported in the browser,
 * or null in SSR/unsupported/native-shell environments.
 */
export const messaging: Messaging | null = cachedMessaging;

/**
 * Async-verified getter for Firebase Cloud Messaging using firebase/messaging `isSupported()`.
 */
export async function getMessagingInstance(): Promise<Messaging | null> {
    if (cachedMessaging) return cachedMessaging;
    if (!app || typeof window === 'undefined' || typeof navigator === 'undefined') return null;
    if (isNativeAppShell()) return null;

    try {
        const supported = await isMessagingSupported();
        if (!supported) return null;
        cachedMessaging = getMessaging(app);
        return cachedMessaging;
    } catch {
        return null;
    }
}

let cachedAnalytics: Analytics | null = null;

/**
 * Lazily initializes Firebase Analytics only in supported browsers when measurementId is configured.
 */
export async function getAnalyticsInstance(): Promise<Analytics | null> {
    if (cachedAnalytics) return cachedAnalytics;
    if (!app || !firebaseConfig?.measurementId || typeof window === 'undefined') return null;
    try {
        const supported = await isAnalyticsSupported();
        if (!supported) return null;
        cachedAnalytics = getAnalytics(app);
        return cachedAnalytics;
    } catch {
        return null;
    }
}

const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';

async function waitForActiveWorker(registration: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> {
    if (registration.active) return registration;

    const pendingWorker = registration.installing || registration.waiting;
    if (!pendingWorker) return registration;

    await new Promise<void>((resolve) => {
        const timeoutId = setTimeout(resolve, 4000);
        pendingWorker.addEventListener('statechange', () => {
            if (pendingWorker.state === 'activated' || pendingWorker.state === 'redundant') {
                clearTimeout(timeoutId);
                resolve();
            }
        });
    });

    return registration;
}

/**
 * Registers or retrieves /firebase-messaging-sw.js under its dedicated FCM scope
 * so it operates cleanly alongside the main offline PWA worker (/sw.js on '/').
 */
export async function resolveFirebaseMessagingSwRegistration(): Promise<ServiceWorkerRegistration | undefined> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        return undefined;
    }

    try {
        let registration = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
        if (!registration) {
            registration = await navigator.serviceWorker.register(FCM_SW_URL, {
                scope: FCM_SW_SCOPE,
            });
        }

        const activeRegistration = await waitForActiveWorker(registration);
        if (firebaseConfig && activeRegistration.active) {
            activeRegistration.active.postMessage({
                type: 'FIREBASE_CONFIG',
                config: firebaseConfig,
            });
        }
        return activeRegistration;
    } catch {
        return undefined;
    }
}

export const DEFAULT_ANNOUNCEMENTS_TOPIC = 'school-announcements';
const TOPIC_NAME_REGEX = /^[a-zA-Z0-9-_.~%]{1,200}$/;

export interface TopicSubscriptionResult {
    subscribed: boolean;
    topic: string;
    token: string | null;
    serverSynced: boolean;
    reason?: string;
}

function normalizeTopicName(topic: string): string | null {
    const trimmed = typeof topic === 'string' ? topic.trim() : '';
    const clean = trimmed.startsWith('/topics/') ? trimmed.slice('/topics/'.length) : trimmed;
    if (!clean || clean.includes('..') || !TOPIC_NAME_REGEX.test(clean)) {
        return null;
    }
    return clean;
}

/**
 * Returns the list of FCM topics persisted in browser storage.
 */
export function getSubscribedFcmTopics(): string[] {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
        return [];
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEYS.FCM_SUBSCRIBED_TOPICS);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    } catch {
        return [];
    }
}

function saveSubscribedFcmTopics(topics: string[]): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(STORAGE_KEYS.FCM_SUBSCRIBED_TOPICS, JSON.stringify(Array.from(new Set(topics))));
    } catch {
        // Ignore restricted storage environments
    }
}

/**
 * Requests user notification permission (if still 'default') and retrieves the
 * FCM registration token using VITE_FIREBASE_VAPID_KEY and /firebase-messaging-sw.js.
 */
export async function requestNotificationPermissionAndToken(): Promise<string | null> {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return null;
    }
    if (isNativeAppShell()) {
        return null;
    }
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
        return null;
    }

    const vapidKey = getFirebaseVapidKey();
    if (!vapidKey) {
        return null;
    }

    let permission: NotificationPermission = Notification.permission;
    if (permission === 'default') {
        try {
            permission = await Notification.requestPermission();
        } catch {
            return null;
        }
    }

    if (permission !== 'granted') {
        return null;
    }

    const messagingInstance = await getMessagingInstance();
    if (!messagingInstance) {
        return null;
    }

    try {
        const serviceWorkerRegistration = await resolveFirebaseMessagingSwRegistration();
        const token = await getToken(messagingInstance, {
            vapidKey,
            ...(serviceWorkerRegistration ? { serviceWorkerRegistration } : {}),
        });

        if (token) {
            try {
                localStorage.setItem(STORAGE_KEYS.FCM_WEB_TOKEN, token);
            } catch {
                // Ignore restricted storage mode
            }

            const WindowCustomEvent = ((window as unknown as { CustomEvent?: typeof CustomEvent }).CustomEvent) || CustomEvent;
            window.dispatchEvent(new WindowCustomEvent('sjccc-fcm-token', { detail: { token } }));

            // Ensure browser notifications also subscribe to school-wide announcements
            if (!getSubscribedFcmTopics().includes(DEFAULT_ANNOUNCEMENTS_TOPIC)) {
                void subscribeToTopic(DEFAULT_ANNOUNCEMENTS_TOPIC, token);
            }

            return token;
        }
    } catch (err) {
        console.debug('[Firebase] Failed to retrieve FCM token:', err);
    }

    return null;
}

/**
 * Subscribes the user's browser FCM registration token to an announcement topic
 * (defaulting to 'school-announcements'), synchronizes with /api/fcm-topic,
 * notifies the FCM service worker, and persists the topic locally.
 */
export async function subscribeToTopic(
    topic: string = DEFAULT_ANNOUNCEMENTS_TOPIC,
    providedToken?: string
): Promise<TopicSubscriptionResult> {
    const cleanTopic = normalizeTopicName(topic);
    if (!cleanTopic) {
        return {
            subscribed: false,
            topic: String(topic || ''),
            token: null,
            serverSynced: false,
            reason: 'invalid_topic',
        };
    }

    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return { subscribed: false, topic: cleanTopic, token: null, serverSynced: false, reason: 'ssr' };
    }

    if (isNativeAppShell()) {
        return { subscribed: false, topic: cleanTopic, token: null, serverSynced: false, reason: 'native_shell' };
    }

    let token = providedToken?.trim() || null;
    if (!token) {
        try {
            token = localStorage.getItem(STORAGE_KEYS.FCM_WEB_TOKEN);
        } catch {
            token = null;
        }
    }

    if (!token) {
        token = await requestNotificationPermissionAndToken();
    }

    if (!token) {
        const denied = 'Notification' in window && Notification.permission === 'denied';
        return {
            subscribed: false,
            topic: cleanTopic,
            token: null,
            serverSynced: false,
            reason: denied ? 'permission_denied' : 'missing_token',
        };
    }

    const updatedTopics = Array.from(new Set([...getSubscribedFcmTopics(), cleanTopic]));
    saveSubscribedFcmTopics(updatedTopics);

    // Inform active FCM Service Worker about subscribed topic
    try {
        const fcmReg = await navigator.serviceWorker?.getRegistration(FCM_SW_SCOPE);
        fcmReg?.active?.postMessage({
            type: 'TOPIC_SUBSCRIBED',
            topic: cleanTopic,
            topics: updatedTopics,
        });
    } catch {
        // Non-fatal in environments without active SW
    }

    let serverSynced = false;
    let reason: string | undefined;

    if (typeof fetch === 'function') {
        try {
            const response = await fetch('/api/fcm-topic', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    token,
                    topic: cleanTopic,
                    action: 'subscribe',
                }),
            });

            if (response.ok) {
                const payload = (await response.json()) as { serverSynced?: boolean; pendingServerSync?: boolean };
                serverSynced = Boolean(payload?.serverSynced);
                if (!serverSynced && payload?.pendingServerSync) {
                    reason = 'pending_server_sync';
                }
            } else {
                reason = `http_${response.status}`;
            }
        } catch {
            reason = 'network_offline';
        }
    }

    const result: TopicSubscriptionResult = {
        subscribed: true,
        topic: cleanTopic,
        token,
        serverSynced,
        ...(reason ? { reason } : {}),
    };

    const WindowCustomEvent = ((window as unknown as { CustomEvent?: typeof CustomEvent }).CustomEvent) || CustomEvent;
    window.dispatchEvent(new WindowCustomEvent('sjccc-fcm-topic-subscribed', { detail: result }));
    return result;
}

/**
 * Unsubscribes the user's browser FCM token from a topic and updates local/server state.
 */
export async function unsubscribeFromTopic(
    topic: string = DEFAULT_ANNOUNCEMENTS_TOPIC,
    providedToken?: string
): Promise<TopicSubscriptionResult> {
    const cleanTopic = normalizeTopicName(topic);
    if (!cleanTopic) {
        return {
            subscribed: false,
            topic: String(topic || ''),
            token: null,
            serverSynced: false,
            reason: 'invalid_topic',
        };
    }

    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return { subscribed: false, topic: cleanTopic, token: null, serverSynced: false, reason: 'ssr' };
    }

    let token = providedToken?.trim() || null;
    if (!token) {
        try {
            token = localStorage.getItem(STORAGE_KEYS.FCM_WEB_TOKEN);
        } catch {
            token = null;
        }
    }

    const remainingTopics = getSubscribedFcmTopics().filter((item) => item !== cleanTopic);
    saveSubscribedFcmTopics(remainingTopics);

    let serverSynced = false;
    if (token && typeof fetch === 'function') {
        try {
            const response = await fetch('/api/fcm-topic', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    token,
                    topic: cleanTopic,
                    action: 'unsubscribe',
                }),
            });
            if (response.ok) {
                const payload = (await response.json()) as { serverSynced?: boolean };
                serverSynced = Boolean(payload?.serverSynced);
            }
        } catch {
            // Non-fatal in offline mode
        }
    }

    const result: TopicSubscriptionResult = {
        subscribed: false,
        topic: cleanTopic,
        token,
        serverSynced,
    };

    const WindowCustomEvent = ((window as unknown as { CustomEvent?: typeof CustomEvent }).CustomEvent) || CustomEvent;
    window.dispatchEvent(new WindowCustomEvent('sjccc-fcm-topic-unsubscribed', { detail: result }));
    return result;
}
