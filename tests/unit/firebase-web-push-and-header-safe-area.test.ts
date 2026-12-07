import { describe, it, expect, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';
import { JSDOM } from 'jsdom';
import {
    getFirebaseWebConfig,
    isFirebaseWebPushConfigured,
    requestFirebasePushToken,
} from '../../src/services/firebaseMessaging.ts';
import {
    app,
    messaging,
    DEFAULT_ANNOUNCEMENTS_TOPIC,
    getFirebaseAppConfig,
    getFirebaseVapidKey,
    getSubscribedFcmTopics,
    requestNotificationPermissionAndToken,
    subscribeToTopic,
    unsubscribeFromTopic,
} from '../../src/lib/firebase.ts';
import { STORAGE_KEYS } from '../../src/core/storage/storageKeys.ts';
import {
    validateTopicPayload,
    processTopicSubscription,
} from '../../api/fcm-topic.ts';

describe('Header Safe-Area Inset Margin & Firebase Web Push Configuration', () => {
    const rootDir = process.cwd();

    describe('header#mainHeader env(safe-area-inset-top) margin-top rules', () => {
        it('applies margin-top: env(safe-area-inset-top, 0px) to header#mainHeader in home header.css without double padding-top', () => {
            const headerCss = fs.readFileSync(path.join(rootDir, 'src/css/layout/header.css'), 'utf-8');

            expect(headerCss).toMatch(/header#mainHeader\s*\{[^}]*margin-top:\s*env\(safe-area-inset-top,\s*0px\);/);
            expect(headerCss).toMatch(/#mainHeader\s*\{[^}]*height:\s*var\(--header-height\);/);
            expect(headerCss).not.toMatch(/#mainHeader\s*\{[^}]*padding-top:\s*var\(--safe-area-top/);
            expect(headerCss).toContain('top: calc(-1 * var(--safe-area-top, env(safe-area-inset-top, 0px)));');
        });

        it('applies margin-top: env(safe-area-inset-top, 0px) to header#mainHeader in prospectus header.css and resets in pwa-wco.css', () => {
            const prospectusHeaderCss = fs.readFileSync(path.join(rootDir, 'src/css/prospectus/header.css'), 'utf-8');
            const wcoCss = fs.readFileSync(path.join(rootDir, 'src/css/features/pwa-wco.css'), 'utf-8');

            expect(prospectusHeaderCss).toMatch(/header#mainHeader\s*\{[^}]*margin-top:\s*env\(safe-area-inset-top,\s*0px\);/);
            expect(prospectusHeaderCss).not.toContain('calc(0.6rem + var(--safe-area-top');
            expect(wcoCss).toContain('margin-top: 0 !important;');
        });
    });

    describe('Firebase Web SDK & VITE_FIREBASE_* configuration', () => {
        const originalNavigator = globalThis.navigator;
        const originalWindow = globalThis.window;

        afterEach(() => {
            Object.defineProperty(globalThis, 'navigator', { value: originalNavigator, configurable: true, writable: true });
            Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
        });

        it('declares all 5 VITE_FIREBASE_* keys in env.example, .env.example, and src/vite-env.d.ts', () => {
            const requiredKeys = [
                'VITE_FIREBASE_API_KEY',
                'VITE_FIREBASE_PROJECT_ID',
                'VITE_FIREBASE_MESSAGING_SENDER_ID',
                'VITE_FIREBASE_APP_ID',
                'VITE_FIREBASE_VAPID_KEY',
            ];

            const envExample = fs.readFileSync(path.join(rootDir, 'env.example'), 'utf-8');
            const dotEnvExample = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf-8');
            const viteEnvDts = fs.readFileSync(path.join(rootDir, 'src/vite-env.d.ts'), 'utf-8');
            const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));

            expect(pkg.dependencies.firebase).toBeTruthy();

            for (const key of requiredKeys) {
                expect(envExample).toContain(key);
                expect(dotEnvExample).toContain(key);
                expect(viteEnvDts).toContain(key);
            }
        });

        it('rejects missing or placeholder Firebase Web Push env values and accepts complete configuration', () => {
            expect(isFirebaseWebPushConfigured({})).toBe(false);
            expect(
                getFirebaseWebConfig({
                    VITE_FIREBASE_API_KEY: 'your_firebase_web_api_key_here',
                    VITE_FIREBASE_PROJECT_ID: 'sjccc-mbengwi',
                    VITE_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
                    VITE_FIREBASE_APP_ID: '1:1234567890:web:abcdef123456',
                    VITE_FIREBASE_VAPID_KEY: 'BTestVapidKey',
                })
            ).toBeNull();

            const validConfig = getFirebaseWebConfig({
                VITE_FIREBASE_API_KEY: 'AIzaSyTestKeyValue123456789',
                VITE_FIREBASE_PROJECT_ID: 'sjccc-mbengwi',
                VITE_FIREBASE_MESSAGING_SENDER_ID: '123456789012',
                VITE_FIREBASE_APP_ID: '1:123456789012:web:abcdef123456',
                VITE_FIREBASE_VAPID_KEY: 'BO9_ValidVapidKeyStringForTesting',
            });

            expect(validConfig).toEqual({
                apiKey: 'AIzaSyTestKeyValue123456789',
                authDomain: 'sjccc-mbengwi.firebaseapp.com',
                projectId: 'sjccc-mbengwi',
                storageBucket: 'sjccc-mbengwi.firebasestorage.app',
                messagingSenderId: '123456789012',
                appId: '1:123456789012:web:abcdef123456',
                vapidKey: 'BO9_ValidVapidKeyStringForTesting',
            });
        });

        it('initializes Firebase config and exports app and messaging instances cleanly from src/lib/firebase.ts', () => {
            expect(app).toBeNull();
            expect(messaging).toBeNull();

            const mapped = getFirebaseAppConfig({
                VITE_FIREBASE_API_KEY: 'AIzaSyTestKeyValue123456789',
                VITE_FIREBASE_AUTH_DOMAIN: 'sjcc-d06a1.firebaseapp.com',
                VITE_FIREBASE_PROJECT_ID: 'sjcc-d06a1',
                VITE_FIREBASE_STORAGE_BUCKET: 'sjcc-d06a1.firebasestorage.app',
                VITE_FIREBASE_MESSAGING_SENDER_ID: '493322822260',
                VITE_FIREBASE_APP_ID: '1:493322822260:web:57e25978ac2a520d00e721',
                VITE_FIREBASE_MEASUREMENT_ID: 'G-4CYZESBJ3G',
                VITE_FIREBASE_VAPID_KEY: 'BO9_ValidVapidKeyStringForTesting',
            });

            expect(mapped).toEqual({
                apiKey: 'AIzaSyTestKeyValue123456789',
                authDomain: 'sjcc-d06a1.firebaseapp.com',
                projectId: 'sjcc-d06a1',
                storageBucket: 'sjcc-d06a1.firebasestorage.app',
                messagingSenderId: '493322822260',
                appId: '1:493322822260:web:57e25978ac2a520d00e721',
                measurementId: 'G-4CYZESBJ3G',
            });

            expect(
                getFirebaseVapidKey({
                    VITE_FIREBASE_VAPID_KEY: 'BO9_ValidVapidKeyStringForTesting',
                })
            ).toBe('BO9_ValidVapidKeyStringForTesting');
        });

        it('skips browser FCM token registration inside the SJCCC-Native-Android WebView shell', async () => {
            Object.defineProperty(globalThis, 'window', { value: {}, configurable: true, writable: true });
            Object.defineProperty(globalThis, 'navigator', {
                value: {
                    userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36 SJCCC-Native-Android',
                },
                configurable: true,
                writable: true,
            });

            const token = await requestFirebasePushToken();
            expect(token).toBeNull();
        });

        it('handles FCM notification and fcmOptions fields in Service Worker push listener and excludes firebase-messaging-sw.js from caching', () => {
            const swSource = fs.readFileSync(path.join(rootDir, 'src/sw.ts'), 'utf-8');
            expect(swSource).toContain('payload.notification?.title');
            expect(swSource).toContain('payload.notification?.body');
            expect(swSource).toContain('payload.fcmOptions?.link');
            expect(swSource).toContain("pathname === '/firebase-messaging-sw.js'");
        });

        it('provides public/firebase-messaging-sw.js with onBackgroundMessage without hardcoded API keys', () => {
            const fcmSwPath = path.join(rootDir, 'public/firebase-messaging-sw.js');
            expect(fs.existsSync(fcmSwPath)).toBe(true);

            const fcmSwSource = fs.readFileSync(fcmSwPath, 'utf-8');
            expect(fcmSwSource).toContain('firebase-app-compat.js');
            expect(fcmSwSource).toContain('firebase-messaging-compat.js');
            expect(fcmSwSource).toContain('messaging.onBackgroundMessage');
            expect(fcmSwSource).toContain('showNotification');
            expect(fcmSwSource).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
        });

        it('exports requestNotificationPermissionAndToken from src/lib/firebase.ts and skips gracefully in native/non-browser environments', async () => {
            expect(typeof requestNotificationPermissionAndToken).toBe('function');
            const token = await requestNotificationPermissionAndToken();
            expect(token).toBeNull();
        });

        it('subscribes and unsubscribes browser FCM tokens to school-announcements topic and notifies SW + /api/fcm-topic', async () => {
            const dom = new JSDOM('<!doctype html><html><body></body></html>', {
                url: 'https://saintjosephcollege.vercel.app/',
            });
            const swPostMessage = vi.fn();
            const fetchMock = vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({ ok: true, serverSynced: true }),
            });

            const originalLocalStorage = globalThis.localStorage;
            const originalFetch = globalThis.fetch;

            Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true, writable: true });
            Object.defineProperty(globalThis, 'localStorage', { value: dom.window.localStorage, configurable: true, writable: true });
            Object.defineProperty(globalThis, 'fetch', { value: fetchMock, configurable: true, writable: true });
            Object.defineProperty(globalThis, 'navigator', {
                value: {
                    userAgent: 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36',
                    serviceWorker: {
                        getRegistration: vi.fn().mockResolvedValue({
                            active: { postMessage: swPostMessage },
                        }),
                    },
                },
                configurable: true,
                writable: true,
            });

            try {
                const token = 'fcm-token-abcdefghijklmnopqrstuvwxyz123456';
                localStorage.setItem(STORAGE_KEYS.FCM_WEB_TOKEN, token);

                const result = await subscribeToTopic(DEFAULT_ANNOUNCEMENTS_TOPIC);
                expect(result.subscribed).toBe(true);
                expect(result.topic).toBe('school-announcements');
                expect(result.token).toBe(token);
                expect(result.serverSynced).toBe(true);
                expect(getSubscribedFcmTopics()).toContain('school-announcements');

                expect(swPostMessage).toHaveBeenCalledWith(
                    expect.objectContaining({
                        type: 'TOPIC_SUBSCRIBED',
                        topic: 'school-announcements',
                    })
                );
                expect(fetchMock).toHaveBeenCalledWith(
                    '/api/fcm-topic',
                    expect.objectContaining({
                        method: 'POST',
                        body: JSON.stringify({
                            token,
                            topic: 'school-announcements',
                            action: 'subscribe',
                        }),
                    })
                );

                // Rejects malformed topic names safely
                const bad = await subscribeToTopic('../invalid/topic');
                expect(bad.subscribed).toBe(false);
                expect(bad.reason).toBe('invalid_topic');

                // Unsubscribe cleans up persisted topics
                const unsub = await unsubscribeFromTopic('school-announcements');
                expect(unsub.subscribed).toBe(false);
                expect(getSubscribedFcmTopics()).not.toContain('school-announcements');
            } finally {
                Object.defineProperty(globalThis, 'localStorage', { value: originalLocalStorage, configurable: true, writable: true });
                Object.defineProperty(globalThis, 'fetch', { value: originalFetch, configurable: true, writable: true });
            }
        });

        it('validates /api/fcm-topic payloads and handles missing server credentials gracefully', async () => {
            expect(validateTopicPayload({ token: 'short', topic: 'school-announcements' }).valid).toBe(false);
            expect(validateTopicPayload({ token: 'fcm-token-abcdefghijklmnopqrstuvwxyz123456', topic: 'bad/topic' }).valid).toBe(false);

            const validCheck = validateTopicPayload({
                token: 'fcm-token-abcdefghijklmnopqrstuvwxyz123456',
                topic: '/topics/school-announcements',
                action: 'subscribe',
            });
            expect(validCheck).toEqual({
                valid: true,
                data: {
                    token: 'fcm-token-abcdefghijklmnopqrstuvwxyz123456',
                    topic: 'school-announcements',
                    action: 'subscribe',
                },
            });

            const res = await processTopicSubscription(
                {
                    token: 'fcm-token-abcdefghijklmnopqrstuvwxyz123456',
                    topic: 'school-announcements',
                    action: 'subscribe',
                },
                { clientId: 'test-client-topic', serviceAccountJson: '' }
            );
            expect(res.statusCode).toBe(200);
            expect(res.body.ok).toBe(true);
            expect(res.body.pendingServerSync).toBe(true);
        });

        it('processes /topics/school-announcements background messages inside public/firebase-messaging-sw.js', async () => {
            const fcmSwSource = fs.readFileSync(path.join(rootDir, 'public/firebase-messaging-sw.js'), 'utf-8');
            let bgHandler: ((payload: any) => Promise<void>) | null = null;
            const showNotificationSpy = vi.fn().mockResolvedValue(undefined);
            const clientPostMessageSpy = vi.fn();

            const swSelf: Record<string, any> = {
                location: { href: 'https://saintjosephcollege.vercel.app/firebase-messaging-sw.js' },
                __SJCCC_FIREBASE_CONFIG__: {
                    apiKey: 'test-key-value',
                    projectId: 'sjcc-d06a1',
                    messagingSenderId: '493322822260',
                    appId: '1:493322822260:web:57e25978ac2a520d00e721',
                },
                registration: {
                    showNotification: showNotificationSpy,
                },
                clients: {
                    matchAll: vi.fn().mockResolvedValue([{ postMessage: clientPostMessageSpy }]),
                    openWindow: vi.fn(),
                },
                addEventListener: vi.fn(),
            };

            const sandbox: Record<string, any> = {
                self: swSelf,
                importScripts: vi.fn(),
                URL,
                Set,
                console,
                firebase: {
                    apps: [],
                    initializeApp: vi.fn(() => ({})),
                    app: vi.fn(() => ({})),
                    messaging: vi.fn(() => ({
                        onBackgroundMessage: (fn: (payload: any) => Promise<void>) => {
                            bgHandler = fn;
                        },
                    })),
                },
            };

            vm.runInNewContext(fcmSwSource, sandbox);
            expect(bgHandler).not.toBeNull();

            await bgHandler!({
                from: '/topics/school-announcements',
                data: {
                    title: 'Midterm Assembly Notice',
                    body: 'All students assemble at the Main Hall at 07:30.',
                    topic: 'school-announcements',
                },
            });

            expect(clientPostMessageSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: 'BACKGROUND_ANNOUNCEMENT',
                    topic: 'school-announcements',
                    title: 'Midterm Assembly Notice',
                    url: '/#news-events',
                })
            );

            expect(showNotificationSpy).toHaveBeenCalledWith(
                'Midterm Assembly Notice',
                expect.objectContaining({
                    body: 'All students assemble at the Main Hall at 07:30.',
                    tag: 'sjccc-topic-school-announcements',
                    data: expect.objectContaining({
                        url: '/#news-events',
                        topic: 'school-announcements',
                        isAnnouncement: true,
                    }),
                    actions: expect.arrayContaining([
                        expect.objectContaining({ action: 'view-announcement' }),
                    ]),
                })
            );
        });
    });
});
