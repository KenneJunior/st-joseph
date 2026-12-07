/* ============================================================================
 * SJCCC – Firebase Cloud Messaging Background Service Worker
 * Scope: /firebase-cloud-messaging-push-scope
 * Note: Runtime configuration is injected by Vite at dev/build time or sent
 * via FIREBASE_CONFIG postMessage so no secrets are hardcoded in public/.
 * ============================================================================ */

importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

let fcmInitialized = false;

function isValidFirebaseConfig(config) {
    return Boolean(
        config &&
        typeof config === 'object' &&
        config.apiKey &&
        config.projectId &&
        config.messagingSenderId &&
        config.appId
    );
}

function readConfigFromLocation() {
    try {
        const params = new URL(self.location.href).searchParams;
        const apiKey = params.get('apiKey');
        const projectId = params.get('projectId');
        const messagingSenderId = params.get('messagingSenderId');
        const appId = params.get('appId');
        if (!apiKey || !projectId || !messagingSenderId || !appId) {
            return null;
        }
        return {
            apiKey,
            authDomain: params.get('authDomain') || `${projectId}.firebaseapp.com`,
            projectId,
            storageBucket: params.get('storageBucket') || `${projectId}.firebasestorage.app`,
            messagingSenderId,
            appId,
        };
    } catch {
        return null;
    }
}

const DEFAULT_ANNOUNCEMENTS_TOPIC = 'school-announcements';
const subscribedTopics = new Set([DEFAULT_ANNOUNCEMENTS_TOPIC]);

function extractTopicFromPayload(payload) {
    if (!payload || typeof payload !== 'object') return undefined;
    if (payload.data && typeof payload.data.topic === 'string' && payload.data.topic.trim()) {
        const rawDataTopic = payload.data.topic.trim();
        return rawDataTopic.startsWith('/topics/')
            ? rawDataTopic.slice('/topics/'.length)
            : rawDataTopic;
    }
    if (typeof payload.from === 'string' && payload.from.startsWith('/topics/')) {
        return payload.from.slice('/topics/'.length);
    }
    return undefined;
}

async function notifyClientsOfTopicMessage(messageData) {
    try {
        const clientsList = await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true,
        });
        for (const client of clientsList) {
            client.postMessage(messageData);
        }
    } catch {
        // Non-fatal in background contexts without open tabs
    }
}

async function processBackgroundMessage(payload) {
    const milestoneId = payload && payload.data ? payload.data.milestoneId : undefined;
    const topic = extractTopicFromPayload(payload);
    const isAnnouncement =
        Boolean(!milestoneId && (topic === DEFAULT_ANNOUNCEMENTS_TOPIC || topic)) ||
        Boolean(payload && payload.data && payload.data.type === 'announcement');

    const title =
        (payload && payload.notification && payload.notification.title) ||
        (payload && payload.data && payload.data.title) ||
        (isAnnouncement ? 'SJCCC School Announcement' : 'SJCCC Academic Milestone Reminder');

    const body =
        (payload && payload.notification && payload.notification.body) ||
        (payload && payload.data && payload.data.body) ||
        (isAnnouncement
            ? 'New school announcement from St. Joseph Catholic Comprehensive College, Mbengwi.'
            : 'Upcoming academic update from St. Joseph Catholic Comprehensive College.');

    const icon =
        (payload && payload.notification && payload.notification.icon) ||
        '/assets/icons/Apple/manifest-icon-192.maskable.png';

    const url =
        (payload && payload.data && payload.data.url) ||
        (payload && payload.fcmOptions && payload.fcmOptions.link) ||
        (isAnnouncement ? '/#news-events' : milestoneId ? '/#schoolDatesSection' : '/');

    const tag =
        (payload && payload.notification && payload.notification.tag) ||
        (payload && payload.data && payload.data.tag) ||
        (milestoneId
            ? `sjccc-milestone-${milestoneId}`
            : topic
                ? `sjccc-topic-${topic}`
                : 'sjccc-fcm-reminder');

    const actions = isAnnouncement
        ? [
              { action: 'view-announcement', title: 'Read Announcement' },
              { action: 'dismiss', title: 'Dismiss' },
          ]
        : [
              { action: 'view-milestone', title: 'View Milestone' },
              { action: 'dismiss', title: 'Dismiss' },
          ];

    if (isAnnouncement) {
        await notifyClientsOfTopicMessage({
            type: 'BACKGROUND_ANNOUNCEMENT',
            topic: topic || DEFAULT_ANNOUNCEMENTS_TOPIC,
            title,
            body,
            url,
            data: payload && payload.data ? payload.data : {},
        });
    }

    return self.registration.showNotification(title, {
        body,
        icon,
        badge: '/assets/icons/96X96.svg',
        tag,
        data: {
            url,
            topic,
            milestoneId,
            isAnnouncement,
            ...(payload && payload.data ? payload.data : {}),
        },
        actions,
        vibrate: [200, 100, 200],
    });
}

function initFirebaseBackgroundMessaging(config) {
    if (fcmInitialized || !isValidFirebaseConfig(config)) {
        return null;
    }
    if (typeof firebase === 'undefined') {
        return null;
    }

    try {
        const app = firebase.apps && firebase.apps.length > 0
            ? firebase.app()
            : firebase.initializeApp(config);
        const messaging = firebase.messaging(app);
        fcmInitialized = true;

        messaging.onBackgroundMessage((payload) => processBackgroundMessage(payload));

        return messaging;
    } catch (err) {
        console.warn('[FCM SW] Failed to initialize background messaging:', err);
        return null;
    }
}

// Initialize immediately if Vite injected self.__SJCCC_FIREBASE_CONFIG__ or query params exist
const initialConfig = self.__SJCCC_FIREBASE_CONFIG__ || readConfigFromLocation();
if (initialConfig) {
    initFirebaseBackgroundMessaging(initialConfig);
}

self.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'FIREBASE_CONFIG' && isValidFirebaseConfig(data.config)) {
        initFirebaseBackgroundMessaging(data.config);
    } else if (data.type === 'TOPIC_SUBSCRIBED' && typeof data.topic === 'string' && data.topic.trim()) {
        subscribedTopics.add(data.topic.trim());
    } else if (data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    if (event.action === 'dismiss') return;

    const data = event.notification.data || {};
    const isAnnouncement = Boolean(data.isAnnouncement || data.topic || event.action === 'view-announcement');
    const targetUrl = data.url || (isAnnouncement ? '/#news-events' : '/#schoolDatesSection');
    const milestoneId = data.milestoneId;
    const topic = data.topic;

    event.waitUntil(
        (async () => {
            const allClients = await self.clients.matchAll({
                type: 'window',
                includeUncontrolled: true,
            });

            for (const client of allClients) {
                if ('focus' in client) {
                    if (milestoneId) {
                        client.postMessage({
                            type: 'FOCUS_MILESTONE',
                            milestoneId,
                        });
                    } else if (isAnnouncement) {
                        client.postMessage({
                            type: 'OPEN_ANNOUNCEMENT',
                            topic: topic || DEFAULT_ANNOUNCEMENTS_TOPIC,
                            url: targetUrl,
                        });
                    }
                    if ('navigate' in client && typeof client.navigate === 'function') {
                        await client.navigate(targetUrl);
                    }
                    return client.focus();
                }
            }

            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
        })()
    );
});

