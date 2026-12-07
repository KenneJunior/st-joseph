/**
 * ============================================================================
 * SJCCC – Firebase Cloud Messaging (Web Push) Service
 * Configures and initializes the Firebase Web SDK for desktop and mobile web
 * browsers using Vite/Vercel VITE_FIREBASE_* environment variables while
 * deferring cleanly to native FCM inside the SJCCC Web-to-Native shell.
 * ============================================================================
 */

import { onMessage, type MessagePayload } from 'firebase/messaging';
import {
    DEFAULT_ANNOUNCEMENTS_TOPIC,
    getFirebaseAppConfig,
    getFirebaseVapidKey,
    getMessagingInstance,
    getAnalyticsInstance,
    getSubscribedFcmTopics,
    requestNotificationPermissionAndToken,
    resolveFirebaseMessagingSwRegistration,
    subscribeToTopic,
    unsubscribeFromTopic,
    type FirebaseEnvSource,
    type TopicSubscriptionResult,
} from '../lib/firebase.ts';
import { isNativeAppShell } from '../core/platform/platformDetection.ts';
import { STORAGE_KEYS } from '../core/storage/storageKeys.ts';

export interface FirebaseWebConfig {
    apiKey: string;
    authDomain?: string;
    projectId: string;
    storageBucket?: string;
    messagingSenderId: string;
    appId: string;
    measurementId?: string;
    vapidKey: string;
}

export {
    DEFAULT_ANNOUNCEMENTS_TOPIC,
    getSubscribedFcmTopics,
    subscribeToTopic,
    unsubscribeFromTopic,
    type FirebaseEnvSource,
    type TopicSubscriptionResult,
};

let messagingInitialized = false;
let foregroundUnsubscribe: (() => void) | null = null;

/**
 * Reads and validates the required Firebase Web Push Vite env variables.
 * Returns null if any required key is missing or still set to a placeholder.
 */
export function getFirebaseWebConfig(envSource?: FirebaseEnvSource): FirebaseWebConfig | null {
    const appConfig = getFirebaseAppConfig(envSource);
    const vapidKey = getFirebaseVapidKey(envSource);

    if (!appConfig || !vapidKey) {
        return null;
    }

    return {
        apiKey: appConfig.apiKey!,
        authDomain: appConfig.authDomain,
        projectId: appConfig.projectId!,
        storageBucket: appConfig.storageBucket,
        messagingSenderId: appConfig.messagingSenderId!,
        appId: appConfig.appId!,
        ...(appConfig.measurementId ? { measurementId: appConfig.measurementId } : {}),
        vapidKey,
    };
}

/**
 * Indicates whether all Firebase Web Push environment variables are configured.
 */
export function isFirebaseWebPushConfigured(envSource?: FirebaseEnvSource): boolean {
    return getFirebaseWebConfig(envSource) !== null;
}

/**
 * Retrieves the most recently registered browser FCM token from localStorage.
 */
export function getStoredFcmWebToken(): string | null {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
    try {
        return localStorage.getItem(STORAGE_KEYS.FCM_WEB_TOKEN);
    } catch {
        return null;
    }
}

async function resolveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
        return undefined;
    }

    try {
        const existing = await navigator.serviceWorker.getRegistration('/');
        if (existing?.active) {
            return existing;
        }

        if (!existing) {
            await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        }

        const readyTimeout = new Promise<undefined>((resolve) => {
            setTimeout(() => resolve(undefined), 4000);
        });

        const readyReg = await Promise.race([navigator.serviceWorker.ready, readyTimeout]);
        return readyReg ?? existing ?? undefined;
    } catch {
        return undefined;
    }
}

function isBrowserNotificationsMuted(): boolean {
    if (typeof localStorage === 'undefined') return false;
    try {
        return (
            localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_MUTED) === 'true' ||
            localStorage.getItem(STORAGE_KEYS.MILESTONE_PUSH_ENABLED) === 'false'
        );
    } catch {
        return false;
    }
}

async function handleForegroundPayload(payload: MessagePayload): Promise<void> {
    if (typeof window === 'undefined') return;

    const rawFrom = typeof payload.from === 'string' ? payload.from : '';
    const topic =
        payload.data?.topic ||
        (rawFrom.startsWith('/topics/') ? rawFrom.slice('/topics/'.length) : undefined);
    const milestoneId = payload.data?.milestoneId;
    const isAnnouncement = Boolean(!milestoneId && (topic === DEFAULT_ANNOUNCEMENTS_TOPIC || topic));

    const title =
        payload.notification?.title ||
        payload.data?.title ||
        (isAnnouncement ? 'SJCCC School Announcement' : 'SJCCC Academic Milestone Alert');
    const body =
        payload.notification?.body ||
        payload.data?.body ||
        (isAnnouncement
            ? 'New school announcement from St. Joseph Catholic Comprehensive College, Mbengwi.'
            : 'New update from St. Joseph Catholic Comprehensive College.');
    const url =
        payload.data?.url ||
        (isAnnouncement ? '/#news-events' : milestoneId ? '/#schoolDatesSection' : '/');

    window.dispatchEvent(
        new CustomEvent('sjccc-fcm-foreground-message', {
            detail: {
                title,
                body,
                topic,
                milestoneId,
                url,
                data: payload.data,
                raw: payload,
            },
        })
    );

    if (isBrowserNotificationsMuted()) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    try {
        const registration = await resolveServiceWorkerRegistration();
        if (registration && typeof registration.showNotification === 'function') {
            await registration.showNotification(title, {
                body,
                icon: payload.notification?.icon || '/assets/icons/Apple/manifest-icon-192.maskable.png',
                badge: '/assets/icons/96X96.svg',
                tag: milestoneId
                    ? `sjccc-milestone-${milestoneId}`
                    : topic
                        ? `sjccc-topic-${topic}`
                        : 'sjccc-fcm-alert',
                data: {
                    url,
                    topic,
                    milestoneId,
                    ...(payload.data || {}),
                },
            });
            return;
        }

        new Notification(title, {
            body,
            icon: payload.notification?.icon || '/assets/icons/Apple/manifest-icon-192.maskable.png',
            tag: milestoneId ? `sjccc-milestone-${milestoneId}` : 'sjccc-fcm-alert',
        });
    } catch (err) {
        console.debug('[FCM] Foreground notification display skipped:', err);
    }
}

/**
 * Initializes Firebase Web Messaging (and optional Analytics) in desktop/mobile web browsers:
 * - Binds foreground onMessage listener
 * - Refreshes FCM token automatically when notification permission is already granted
 */
export async function initFirebaseWebMessaging(): Promise<void> {
    if (messagingInitialized) return;
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (isNativeAppShell()) return;

    // Initialize Analytics lazily if VITE_FIREBASE_MEASUREMENT_ID is configured
    void getAnalyticsInstance();

    const config = getFirebaseWebConfig();
    if (!config) return;

    messagingInitialized = true;

    const messaging = await getMessagingInstance();
    if (!messaging) return;

    if (!foregroundUnsubscribe) {
        foregroundUnsubscribe = onMessage(messaging, (payload) => {
            void handleForegroundPayload(payload);
        });
    }

    if ('Notification' in window && Notification.permission === 'granted' && !isBrowserNotificationsMuted()) {
        const token = await requestFirebasePushToken();
        if (token && !getSubscribedFcmTopics().includes(DEFAULT_ANNOUNCEMENTS_TOPIC)) {
            void subscribeToTopic(DEFAULT_ANNOUNCEMENTS_TOPIC, token);
        }
    }
}

/**
 * Requests or refreshes an FCM Web Push registration token using /firebase-messaging-sw.js.
 * Safe to invoke multiple times; returns null when offline, denied, unconfigured, or inside native shell.
 */
export async function requestFirebasePushToken(): Promise<string | null> {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
    if (isNativeAppShell()) return null;
    if (!('Notification' in window) || Notification.permission !== 'granted') return null;

    // Ensure /firebase-messaging-sw.js registration and retrieve token via src/lib/firebase.ts
    void resolveFirebaseMessagingSwRegistration;
    return requestNotificationPermissionAndToken();
}
