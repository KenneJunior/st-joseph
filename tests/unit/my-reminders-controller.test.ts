import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { MyRemindersController } from '../../src/features/calendar/MyRemindersController.ts';
import { milestoneReminderService } from '../../src/features/calendar/MilestoneReminderService.ts';
import { renderTimelineMilestones } from '../../src/features/calendar/TimelineRenderer.ts';
import { notificationGuidanceModal } from '../../src/features/calendar/NotificationGuidanceModal.ts';
import { ACADEMIC_MILESTONES_2026_2027 } from '../../src/data/academicCalendar.ts';
import { STORAGE_KEYS } from '../../src/core/storage/storageKeys.ts';

const FULL_APP_HTML = `
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <title>SJCCC</title>
</head>
<body data-theme="light">
  <header>
    <button type="button" class="nav-link nav-link--reminders" id="navMyRemindersBtn">
      <span class="nav-text">Reminders</span>
      <span class="nav-reminders-badge is-zero" id="navRemindersBadge">0</span>
    </button>
  </header>

  <nav class="mobile-bottom-bar" id="mobileBottomBar">
    <button type="button" class="mobile-bottom-item mobile-bottom-item--reminders" id="bottomMyRemindersBtn">
      <div class="mobile-bottom-badge-wrapper">
        <span class="bottom-reminders-badge is-zero" id="bottomRemindersBadge">0</span>
      </div>
      <span class="mobile-bottom-label">Reminders</span>
    </button>
  </nav>

  <div class="timeline-track-container" id="timelineTrackContainer">
    <div class="timeline-milestones-list" id="timelineMilestonesList"></div>
  </div>
  <div id="milestoneToastContainer" class="milestone-toast-container"></div>
</body>
</html>
`;

describe('MyRemindersController - Navbar, Bottom Dock & Reminders Management', () => {
    let controller: MyRemindersController;
    let mockNotification: any;

    beforeEach(() => {
        const dom = new JSDOM(FULL_APP_HTML, {
            url: 'https://saintjosephcollege.vercel.app/',
            pretendToBeVisual: true,
        });

        (globalThis as any).document = dom.window.document;
        (globalThis as any).window = dom.window;
        (globalThis as any).HTMLElement = dom.window.HTMLElement;
        (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
        (globalThis as any).HTMLButtonElement = dom.window.HTMLButtonElement;
        (globalThis as any).HTMLDialogElement = dom.window.HTMLDialogElement;
        (globalThis as any).localStorage = dom.window.localStorage;
        (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(cb, 0);

        dom.window.localStorage.clear();

        // Notification API mock
        mockNotification = vi.fn().mockImplementation(function (this: any, title: string, options: any) {
            this.title = title;
            this.options = options;
            this.close = vi.fn();
        });
        mockNotification.permission = 'granted';
        mockNotification.requestPermission = vi.fn().mockResolvedValue('granted');
        (globalThis as any).Notification = mockNotification;
        (dom.window as any).Notification = mockNotification;

        // Render milestones into container
        const listEl = document.getElementById('timelineMilestonesList');
        renderTimelineMilestones(listEl);

        const trackContainer = document.querySelector<HTMLElement>('.timeline-track-container');
        milestoneReminderService.init(trackContainer);

        controller = MyRemindersController.getInstance();
        controller.init();
    });

    afterEach(() => {
        controller.destroy();
        milestoneReminderService.destroy();
        vi.restoreAllMocks();
    });

    it('initializes badges to zero and hides badge indicator', () => {
        const navBadge = document.getElementById('navRemindersBadge');
        const bottomBadge = document.getElementById('bottomRemindersBadge');

        expect(navBadge).not.toBeNull();
        expect(bottomBadge).not.toBeNull();
        expect(navBadge!.textContent).toBe('0');
        expect(bottomBadge!.textContent).toBe('0');
        expect(navBadge!.classList.contains('is-zero')).toBe(true);
        expect(bottomBadge!.classList.contains('is-zero')).toBe(true);
    });

    it('opens empty state modal when clicking nav button with no active reminders', () => {
        const navBtn = document.getElementById('navMyRemindersBtn');
        expect(navBtn).not.toBeNull();

        navBtn!.click();

        const modal = document.getElementById('myRemindersModal');
        expect(modal).not.toBeNull();
        expect(modal!.hasAttribute('hidden')).toBe(false);
        expect(modal!.classList.contains('is-open')).toBe(true);

        // Verify empty state text
        expect(modal!.textContent).toContain('No Active Reminders');
        expect(modal!.querySelector('#myRemindersBrowseBtn')).not.toBeNull();
    });

    it('opens empty state modal when clicking bottom navigation dock button', () => {
        const bottomBtn = document.getElementById('bottomMyRemindersBtn');
        expect(bottomBtn).not.toBeNull();

        bottomBtn!.click();

        const modal = document.getElementById('myRemindersModal');
        expect(modal).not.toBeNull();
        expect(modal!.classList.contains('is-open')).toBe(true);
    });

    it('updates badges and lists reminders when reminders are added', async () => {
        const milestone = ACADEMIC_MILESTONES_2026_2027[0];
        // Add a reminder directly into localStorage / service
        await milestoneReminderService.enableReminder(milestone);

        // Controller updates badge count
        controller.updateBadges();

        const navBadge = document.getElementById('navRemindersBadge');
        const bottomBadge = document.getElementById('bottomRemindersBadge');

        expect(navBadge!.textContent).toBe('1');
        expect(bottomBadge!.textContent).toBe('1');
        expect(navBadge!.classList.contains('is-zero')).toBe(false);
        expect(bottomBadge!.classList.contains('is-zero')).toBe(false);

        // Open modal
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        expect(modal.textContent).toContain(milestone.title);
        expect(modal.textContent).toContain(milestone.categoryLabel);
        expect(modal.querySelector('.my-reminders-remove-btn')).not.toBeNull();
        expect(modal.querySelector('#myRemindersClearAllBtn')).not.toBeNull();
    });

    it('displays blocked notification warning banner when permissions are denied', async () => {
        mockNotification.permission = 'denied';
        const milestone = ACADEMIC_MILESTONES_2026_2027[0];

        // Add a reminder
        await milestoneReminderService.enableReminder(milestone);

        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        const blockedBanner = modal.querySelector('.my-reminders-blocked-banner');
        expect(blockedBanner).not.toBeNull();
        expect(blockedBanner!.textContent).toContain('Browser Notifications Blocked');

        // Clicking open guide button triggers guidance modal
        const openGuideSpy = vi.spyOn(notificationGuidanceModal, 'open');
        const guideBtn = modal.querySelector<HTMLButtonElement>('#myRemindersOpenGuideBtn');
        expect(guideBtn).not.toBeNull();

        guideBtn!.click();
        expect(openGuideSpy).toHaveBeenCalled();
    });

    it('removes a reminder when clicking remove button and unchecks corresponding timeline checkbox', async () => {
        const milestone = ACADEMIC_MILESTONES_2026_2027[0];
        await milestoneReminderService.enableReminder(milestone);

        // Sync timeline checkbox
        const timelineCb = document.querySelector<HTMLInputElement>(`.timeline-remind-me-checkbox[data-milestone-id="${milestone.id}"]`);
        if (timelineCb) {
            timelineCb.checked = true;
        }

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;

        const removeBtn = modal.querySelector<HTMLButtonElement>(`.my-reminders-remove-btn[data-milestone-id="${milestone.id}"]`);
        expect(removeBtn).not.toBeNull();

        removeBtn!.click();
        await new Promise((r) => setTimeout(r, 30));

        // Check storage is now empty
        const stored = milestoneReminderService.getAllStoredReminders();
        expect(stored[milestone.id]).toBeUndefined();

        // Timeline checkbox should now be unchecked
        if (timelineCb) {
            expect(timelineCb.checked).toBe(false);
        }

        // Modal should re-render empty state
        expect(modal.textContent).toContain('No Active Reminders');
    });

    it('clears all reminders when clicking Clear All', async () => {
        await milestoneReminderService.enableReminder(ACADEMIC_MILESTONES_2026_2027[0]);
        await milestoneReminderService.enableReminder(ACADEMIC_MILESTONES_2026_2027[1]);

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const clearAllBtn = modal.querySelector<HTMLButtonElement>('#myRemindersClearAllBtn');
        expect(clearAllBtn).not.toBeNull();

        clearAllBtn!.click();

        const stored = milestoneReminderService.getAllStoredReminders();
        expect(Object.keys(stored).length).toBe(0);

        const navBadge = document.getElementById('navRemindersBadge');
        expect(navBadge!.textContent).toBe('0');
        expect(navBadge!.classList.contains('is-zero')).toBe(true);
    });

    it('syncs theme attribute data-theme on modal based on root theme', () => {
        document.documentElement.setAttribute('data-theme', 'dark');
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        expect(modal.getAttribute('data-theme')).toBe('dark');

        document.documentElement.setAttribute('data-theme', 'light');
        document.documentElement.classList.remove('dark-mode');
        controller.open();
        expect(modal.getAttribute('data-theme')).toBe('light');
    });

    it('closes modal when Escape key is pressed or close button is clicked', () => {
        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        expect(modal.classList.contains('is-open')).toBe(true);

        // Click close button
        const closeBtn = modal.querySelector<HTMLButtonElement>('.my-reminders-close-btn');
        expect(closeBtn).not.toBeNull();
        closeBtn!.click();

        expect(modal.classList.contains('is-open')).toBe(false);
        expect(modal.hasAttribute('hidden')).toBe(true);

        // Reopen and test escape
        controller.open();
        expect(modal.classList.contains('is-open')).toBe(true);

        window.dispatchEvent(new (window as any).KeyboardEvent('keydown', { key: 'Escape' }));
        expect(modal.classList.contains('is-open')).toBe(false);
    });

    it('renders dedicated push notifications card with toggle switch inside dialog', () => {
        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const pushCard = modal.querySelector<HTMLElement>('#myRemindersPushCard');
        expect(pushCard).not.toBeNull();

        const toggle = pushCard!.querySelector<HTMLInputElement>('#toggleNotificationPush');
        expect(toggle).not.toBeNull();
        expect(toggle!.getAttribute('role')).toBe('switch');
        expect(toggle!.checked).toBe(true);
        expect(toggle!.getAttribute('aria-checked')).toBe('true');
    });

    it('prompts for browser notification permission when clicking toggle from default state', async () => {
        mockNotification.permission = 'default';
        mockNotification.requestPermission = vi.fn().mockImplementation(async () => {
            mockNotification.permission = 'granted';
            return 'granted';
        });
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        const toggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush')!;
        expect(toggle.checked).toBe(false);

        // Click toggle to request permission
        toggle.checked = true;
        toggle.dispatchEvent(new (window as any).Event('change'));
        await new Promise((r) => setTimeout(r, 40));

        expect(mockNotification.requestPermission).toHaveBeenCalled();
        const updatedToggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush')!;
        expect(updatedToggle.checked).toBe(true);
        expect(modal.textContent).toContain('Active · Push Alerts Enabled');
    });

    it('toggles between active and muted states when permissions are already granted', () => {
        mockNotification.permission = 'granted';
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        let toggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush')!;
        expect(toggle.checked).toBe(true);

        // Toggle OFF (mute)
        toggle.checked = false;
        toggle.dispatchEvent(new (window as any).Event('change'));

        expect(milestoneReminderService.isPushNotificationsEnabled()).toBe(false);
        toggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush')!;
        expect(toggle.checked).toBe(false);
        expect(modal.textContent).toContain('Muted');

        // Toggle back ON
        toggle.checked = true;
        toggle.dispatchEvent(new (window as any).Event('change'));
        expect(milestoneReminderService.isPushNotificationsEnabled()).toBe(true);
    });

    it('disables toggle and presents unblock guidance when notifications are blocked', () => {
        mockNotification.permission = 'denied';
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        const toggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush')!;
        expect(toggle.disabled).toBe(true);
        expect(toggle.checked).toBe(false);
        expect(modal.textContent).toContain('Blocked in Browser');

        const unblockBtn = modal.querySelector<HTMLButtonElement>('#myRemindersOpenGuideBtn');
        expect(unblockBtn).not.toBeNull();
    });

    it('renders "Send Test Notification" button across dev, production, and permission states', () => {
        // Available in production and when permission is default
        mockNotification.permission = 'default';
        vi.spyOn(milestoneReminderService, 'isDevEnvironment').mockReturnValue(false);
        controller.open();
        let modal = document.getElementById('myRemindersModal')!;
        let testBtn = modal.querySelector<HTMLButtonElement>('#myRemindersTestNotificationBtn, #myRemindersTestAlertBtn');
        expect(testBtn).not.toBeNull();
        expect(testBtn!.textContent).toContain('Send Test Notification');

        // Still available when permission is denied
        mockNotification.permission = 'denied';
        controller.renderModalContent();
        modal = document.getElementById('myRemindersModal')!;
        testBtn = modal.querySelector<HTMLButtonElement>('#myRemindersTestNotificationBtn, #myRemindersTestAlertBtn');
        expect(testBtn).not.toBeNull();

        // Available in dev and production when permission is granted
        mockNotification.permission = 'granted';
        milestoneReminderService.setPushNotificationsEnabled(true);
        vi.spyOn(milestoneReminderService, 'isDevEnvironment').mockReturnValue(true);
        controller.renderModalContent();
        modal = document.getElementById('myRemindersModal')!;
        testBtn = modal.querySelector<HTMLButtonElement>('#myRemindersTestNotificationBtn, #myRemindersTestAlertBtn');
        expect(testBtn).not.toBeNull();
    });

    it('triggers immediate toast and local notification verification when clicking "Send Test Notification"', async () => {
        // 1. Permission granted: dispatches toast + local notification immediately
        mockNotification.permission = 'granted';
        milestoneReminderService.setPushNotificationsEnabled(true);
        localStorage.setItem(STORAGE_KEYS.FCM_WEB_TOKEN, 'fcm-test-token-123');
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        const testBtn = modal.querySelector<HTMLButtonElement>('#myRemindersTestNotificationBtn')!;
        expect(testBtn).not.toBeNull();

        const sendSpy = vi.spyOn(milestoneReminderService, 'sendTestNotification');
        testBtn.click();
        await new Promise((r) => setTimeout(r, 15));

        expect(sendSpy).toHaveBeenCalledTimes(1);
        expect(mockNotification).toHaveBeenCalledWith(
            expect.stringContaining('SJCCC Milestone Push Test'),
            expect.anything()
        );
        const toastContainer = document.getElementById('milestoneToastContainer')!;
        expect(toastContainer.textContent).toContain('Test Notification Dispatched');
        expect(toastContainer.textContent).toContain('FCM Connected');
        expect(testBtn.disabled).toBe(false);

        // 2. Permission denied: still shows informative temporary UI toast without constructing Notification
        mockNotification.mockClear();
        mockNotification.permission = 'denied';
        controller.renderModalContent();
        testBtn.click();
        await new Promise((r) => setTimeout(r, 15));

        expect(mockNotification).not.toHaveBeenCalled();
        expect(toastContainer.textContent).toContain('Permission Denied');
    });

    it('displays FCM subscription status panel showing "Connected" or "Permission Denied" and updates on token event', async () => {
        // 1. Default state -> Not Subscribed
        mockNotification.permission = 'default';
        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const fcmPanel = modal.querySelector<HTMLElement>('#myRemindersFcmStatusPanel')!;
        expect(fcmPanel).not.toBeNull();
        expect(fcmPanel.textContent).toContain('Not Subscribed');

        // 2. Permission Denied -> 'Permission Denied'
        mockNotification.permission = 'denied';
        controller.renderModalContent();
        expect(fcmPanel.textContent).toContain('Permission Denied');
        expect(fcmPanel.getAttribute('data-fcm-state')).toBe('denied');
        expect(fcmPanel.classList.contains('is-denied')).toBe(true);

        // 3. Granted with stored FCM token -> 'Connected'
        mockNotification.permission = 'granted';
        milestoneReminderService.setPushNotificationsEnabled(true);
        localStorage.setItem(STORAGE_KEYS.FCM_WEB_TOKEN, 'fcm-live-token-xyz');
        window.dispatchEvent(new (window as any).CustomEvent('sjccc-fcm-token', { detail: { token: 'fcm-live-token-xyz' } }));

        expect(fcmPanel.textContent).toContain('Connected');
        expect(fcmPanel.getAttribute('data-fcm-state')).toBe('connected');
        expect(fcmPanel.classList.contains('is-connected')).toBe(true);
    });

    it('verifies active Service Worker showNotification delivery during sendTestNotification when SW is registered', async () => {
        mockNotification.permission = 'granted';
        milestoneReminderService.setPushNotificationsEnabled(true);
        localStorage.setItem(STORAGE_KEYS.FCM_WEB_TOKEN, 'fcm-sw-token-abc');

        const showNotificationMock = vi.fn().mockResolvedValue(undefined);
        const postMessageMock = vi.fn();
        const originalSw = (globalThis.navigator as any).serviceWorker;

        Object.defineProperty(globalThis.navigator, 'serviceWorker', {
            configurable: true,
            value: {
                controller: { postMessage: postMessageMock },
                getRegistration: vi.fn().mockImplementation(async (scope: string) => {
                    if (scope === '/firebase-cloud-messaging-push-scope') {
                        return {
                            active: { state: 'activated' },
                            showNotification: showNotificationMock,
                        };
                    }
                    return null;
                }),
            },
        });

        try {
            await milestoneReminderService.sendTestNotification();
            expect(showNotificationMock).toHaveBeenCalledWith(
                'SJCCC Milestone Push Test',
                expect.objectContaining({ tag: 'sjccc-test-push' })
            );
            expect(postMessageMock).toHaveBeenCalledWith({ type: 'TEST_PUSH_NOTIFICATION' });

            const toastContainer = document.getElementById('milestoneToastContainer')!;
            expect(toastContainer.textContent).toContain('FCM Connected');
            expect(toastContainer.textContent).toContain('Service Worker Active');
        } finally {
            Object.defineProperty(globalThis.navigator, 'serviceWorker', {
                configurable: true,
                value: originalSw,
            });
        }
    });

    it('checkNotificationStatus returns granted, denied, or default and reflects in UI badge immediately upon opening', () => {
        // 1. Default state
        mockNotification.permission = 'default';
        expect(controller.checkNotificationStatus()).toBe('default');
        expect(milestoneReminderService.checkNotificationStatus()).toBe('default');

        controller.open();
        let modal = document.getElementById('myRemindersModal')!;
        let statusBadge = modal.querySelector('.push-status-badge')!;
        expect(statusBadge.textContent).toContain('Disabled');
        expect(statusBadge.classList.contains('push-status-badge--default')).toBe(true);
        expect(statusBadge.querySelector('i')?.classList.contains('bi-info-circle-fill')).toBe(true);
        expect(modal.querySelector('#myRemindersUnblockHelperLink')).toBeNull();

        // 2. Granted state
        mockNotification.permission = 'granted';
        milestoneReminderService.setPushNotificationsEnabled(true);
        expect(controller.checkNotificationStatus()).toBe('granted');
        expect(milestoneReminderService.checkNotificationStatus()).toBe('granted');

        controller.open();
        modal = document.getElementById('myRemindersModal')!;
        statusBadge = modal.querySelector('.push-status-badge')!;
        expect(statusBadge.textContent).toContain('Active · Push Alerts Enabled');
        expect(statusBadge.classList.contains('push-status-badge--active')).toBe(true);
        expect(statusBadge.querySelector('i')?.classList.contains('bi-check-circle-fill')).toBe(true);
        expect(modal.querySelector('#myRemindersUnblockHelperLink')).toBeNull();

        // 3. Denied state
        mockNotification.permission = 'denied';
        expect(controller.checkNotificationStatus()).toBe('denied');
        expect(milestoneReminderService.checkNotificationStatus()).toBe('denied');

        controller.open();
        modal = document.getElementById('myRemindersModal')!;
        statusBadge = modal.querySelector('.push-status-badge')!;
        expect(statusBadge.textContent).toContain('Blocked in Browser');
        expect(statusBadge.classList.contains('push-status-badge--blocked')).toBe(true);
        expect(statusBadge.querySelector('i')?.classList.contains('bi-exclamation-triangle-fill')).toBe(true);
    });

    it('conditionally renders "How to unblock" helper link with platform-specific instructions when denied', () => {
        mockNotification.permission = 'denied';
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        const unblockSection = modal.querySelector('#myRemindersUnblockSection');
        expect(unblockSection).not.toBeNull();

        // Verifies platform-specific instructions box
        const stepsBox = modal.querySelector('.push-card-unblock-box')!;
        expect(stepsBox).not.toBeNull();
        expect(stepsBox.textContent).toContain('How to unblock in');
        expect(modal.querySelectorAll('.unblock-steps-list li').length).toBeGreaterThan(0);

        // Verifies helper link
        const helperLink = modal.querySelector<HTMLAnchorElement>('#myRemindersUnblockHelperLink')!;
        expect(helperLink).not.toBeNull();
        expect(helperLink.textContent).toContain('How to unblock notifications on');

        // Clicking helper link opens notification guidance modal
        const openGuideSpy = vi.spyOn(notificationGuidanceModal, 'open');
        helperLink.click();
        expect(openGuideSpy).toHaveBeenCalled();
    });

    it('removes redundant mute toggle and uses browser notification push toggle to control alerts without revoking browser permissions', async () => {
        mockNotification.permission = 'granted';
        controller.open();

        const modal = document.getElementById('myRemindersModal')!;
        // The redundant duplicate mute toggle row is removed
        const muteToggle = modal.querySelector<HTMLInputElement>('#toggleMuteNotifications');
        expect(muteToggle).toBeNull();

        // The unified browser notification toggle controls alerts
        const pushToggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush');
        expect(pushToggle).not.toBeNull();
        expect(pushToggle!.getAttribute('role')).toBe('switch');
        expect(pushToggle!.checked).toBe(true);

        // Turn notifications OFF via push toggle
        pushToggle!.checked = false;
        pushToggle!.dispatchEvent(new (window as any).Event('change'));

        expect(milestoneReminderService.isPushNotificationsEnabled()).toBe(false);
        expect(milestoneReminderService.isMuted()).toBe(true);
        // Browser permission remains granted!
        expect(mockNotification.permission).toBe('granted');
        expect(modal.textContent).toContain('Muted');

        // Test alert while muted/disabled: browser notification should NOT be constructed
        mockNotification.mockClear();
        await milestoneReminderService.sendTestNotification();
        expect(mockNotification).not.toHaveBeenCalled();

        // Notification history should record the suppressed alert
        const history = milestoneReminderService.getNotificationHistory();
        expect(history.length).toBe(1);
        expect(history[0].suppressed).toBe(true);
        expect(history[0].type).toBe('test');

        // Turn notifications back ON
        const updatedPushToggle = modal.querySelector<HTMLInputElement>('#toggleNotificationPush')!;
        updatedPushToggle.checked = true;
        updatedPushToggle.dispatchEvent(new (window as any).Event('change'));

        expect(milestoneReminderService.isPushNotificationsEnabled()).toBe(true);
        expect(milestoneReminderService.isMuted()).toBe(false);

        // Test alert when unmuted: browser notification IS constructed
        await milestoneReminderService.sendTestNotification();
        expect(mockNotification).toHaveBeenCalledWith(
            expect.stringContaining('SJCCC Milestone Push Test'),
            expect.anything()
        );
    });

    it('suppresses 24-hour academic milestone notification when muted and records to history', async () => {
        mockNotification.permission = 'granted';
        milestoneReminderService.setMuted(true);

        const milestone = ACADEMIC_MILESTONES_2026_2027[0];
        mockNotification.mockClear();

        // Trigger reminder while muted
        milestoneReminderService.triggerReminder(milestone.id, false);

        // Notification API suppressed
        expect(mockNotification).not.toHaveBeenCalled();

        // Recorded in Notification History as muted / suppressed
        const history = milestoneReminderService.getNotificationHistory();
        expect(history.length).toBe(1);
        expect(history[0].milestoneId).toBe(milestone.id);
        expect(history[0].suppressed).toBe(true);
        expect(history[0].title).toContain(milestone.title);
    });

    it('renders Notification History tab, switches between tabs, and displays last 5 sent notifications', async () => {
        controller.open();
        const modal = document.getElementById('myRemindersModal')!;

        const tabReminders = modal.querySelector<HTMLButtonElement>('#myRemindersTabReminders')!;
        const tabHistory = modal.querySelector<HTMLButtonElement>('#myRemindersTabHistory')!;
        expect(tabReminders).not.toBeNull();
        expect(tabHistory).not.toBeNull();
        expect(tabReminders.classList.contains('is-active')).toBe(true);
        expect(tabHistory.classList.contains('is-active')).toBe(false);

        // Switch to Notification History tab
        tabHistory.click();
        expect(controller.getActiveTab()).toBe('history');
        expect(modal.querySelector('#myRemindersPanelHistory')!.hasAttribute('hidden')).toBe(false);
        expect(modal.querySelector('#myRemindersEmptyHistory')).not.toBeNull();
        expect(modal.textContent).toContain('No Sent Notifications');

        // Dispatch 6 notifications to verify history capping at 5
        for (let i = 0; i < 6; i++) {
            milestoneReminderService.recordNotificationHistory({
                title: `Notification Alert #${i + 1}`,
                body: `Detailed reminder text for alert #${i + 1}`,
                timestamp: Date.now() + i * 1000,
                type: 'milestone',
                milestoneId: ACADEMIC_MILESTONES_2026_2027[i % ACADEMIC_MILESTONES_2026_2027.length].id,
            });
        }

        controller.renderModalContent();

        // Verify only the last 5 sent notifications are displayed
        const historyCards = modal.querySelectorAll('.my-history-card');
        expect(historyCards.length).toBe(5);

        // Newest should be Alert #6
        expect(historyCards[0].textContent).toContain('Notification Alert #6');
        // Oldest retained should be Alert #2 (#1 trimmed)
        expect(historyCards[4].textContent).toContain('Notification Alert #2');
        expect(modal.textContent).not.toContain('Notification Alert #1');

        // Test clear history button
        const clearHistoryBtn = modal.querySelector<HTMLButtonElement>('#myRemindersClearHistoryBtn')!;
        expect(clearHistoryBtn).not.toBeNull();
        clearHistoryBtn.click();

        expect(milestoneReminderService.getNotificationHistory().length).toBe(0);
        expect(modal.querySelector('#myRemindersEmptyHistory')).not.toBeNull();
        expect(modal.textContent).toContain('No Sent Notifications');
    });

    it('provides a "View in Timeline" button in notification history cards that scrolls to the milestone', () => {
        const milestone = ACADEMIC_MILESTONES_2026_2027[0];
        milestoneReminderService.recordNotificationHistory({
            title: `Advance alert: ${milestone.title}`,
            body: `Starts on ${milestone.dateText}`,
            timestamp: Date.now(),
            type: 'milestone',
            milestoneId: milestone.id,
        });

        controller.open();
        controller.setActiveTab('history');

        const modal = document.getElementById('myRemindersModal')!;
        const jumpBtn = modal.querySelector<HTMLButtonElement>(`.my-history-jump-btn[data-milestone-id="${milestone.id}"]`);
        expect(jumpBtn).not.toBeNull();

        const scrollSpy = vi.spyOn(milestoneReminderService, 'scrollToMilestone');
        jumpBtn!.click();

        expect(scrollSpy).toHaveBeenCalledWith(milestone.id);
        expect(controller.getActiveTab()).toBe('history');
    });

    it('renders "Auto-Add Important Dates" button in empty state and populates reminders list with key milestones', () => {
        controller.open();
        const modal = document.getElementById('myRemindersModal')!;

        // Verify empty state is displayed with Auto-Add button
        expect(modal.querySelector('#myRemindersEmptyState')).not.toBeNull();
        const autoAddBtn = modal.querySelector<HTMLButtonElement>('#myRemindersAutoAddBtn');
        expect(autoAddBtn).not.toBeNull();
        expect(autoAddBtn!.textContent).toContain('Auto-Add Important Dates');

        // Click Auto-Add Important Dates
        autoAddBtn!.click();

        // Stored reminders should now be populated
        const stored = milestoneReminderService.getAllStoredReminders();
        const storedCount = Object.keys(stored).length;
        expect(storedCount).toBeGreaterThanOrEqual(10);

        // Exams and holidays should be present
        expect(stored['exams-t1-2026']).toBeDefined();
        expect(stored['midterm-break-t1-2026']).toBeDefined();
        expect(stored['christmas-vacation-2026']).toBeDefined();
        expect(stored['gce-national-exams-2027']).toBeDefined();

        // Modal should re-render and show scheduled reminder cards
        const reminderCards = modal.querySelectorAll('.my-reminder-card');
        expect(reminderCards.length).toBe(storedCount);

        // Tab badge and nav badges should be updated
        const tabBadge = modal.querySelector('#tabRemindersBadge');
        expect(tabBadge?.textContent).toBe(String(storedCount));
        const topNavBadge = document.getElementById('navRemindersBadge');
        expect(topNavBadge?.textContent).toBe(String(storedCount));

        // Toolbar Auto-Add button should now be rendered for subsequent updates
        const toolbarAutoAddBtn = modal.querySelector<HTMLButtonElement>('#myRemindersToolbarAutoAddBtn');
        expect(toolbarAutoAddBtn).not.toBeNull();
        expect(toolbarAutoAddBtn!.textContent).toContain('Auto-Add Important Dates');

        // Footer duplicate Auto-Add button was removed to leave a single clear action in the sheet
        const footerAutoAddBtn = modal.querySelector<HTMLButtonElement>('#myRemindersFooterAutoAddBtn');
        expect(footerAutoAddBtn).toBeNull();
    });

    it('allows auto-adding dates from toolbar when reminders already exist', () => {
        // Start with only 1 reminder
        const initialMilestone = ACADEMIC_MILESTONES_2026_2027[0];
        milestoneReminderService.saveReminder({
            milestoneId: initialMilestone.id,
            title: initialMilestone.title,
            dateText: initialMilestone.dateText,
            location: initialMilestone.location,
            description: initialMilestone.description,
            eventTime: Date.now() + 1000000,
            reminderTime: Date.now() + 500000,
            createdAt: Date.now(),
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        expect(modal.querySelectorAll('.my-reminder-card').length).toBe(1);

        const toolbarBtn = modal.querySelector<HTMLButtonElement>('#myRemindersToolbarAutoAddBtn')!;
        expect(toolbarBtn).not.toBeNull();

        toolbarBtn.click();

        // Now all key milestones should be populated
        const stored = milestoneReminderService.getAllStoredReminders();
        expect(Object.keys(stored).length).toBeGreaterThanOrEqual(10);
        expect(modal.querySelectorAll('.my-reminder-card').length).toBeGreaterThanOrEqual(10);
    });

    it('renders color-coded category badges (Exams, Assignments, Fees, General) and category filter chips', async () => {
        // Add items across multiple categories
        milestoneReminderService.saveReminder({
            milestoneId: 'exam-sample',
            title: 'First Term GCE Mock Exams',
            dateText: '10 Dec 2026',
            location: 'Examination Halls',
            description: 'Mock exam period',
            eventTime: Date.now() + 86400000 * 5,
            reminderTime: Date.now() + 86400000 * 4,
            createdAt: Date.now(),
            category: 'Exams',
        });

        milestoneReminderService.saveReminder({
            milestoneId: 'assignment-sample',
            title: 'Physics Practical Lab Assignment',
            dateText: '15 Dec 2026',
            location: 'Science Lab',
            description: 'Lab report submission',
            eventTime: Date.now() + 86400000 * 10,
            reminderTime: Date.now() + 86400000 * 9,
            createdAt: Date.now(),
            category: 'Assignments',
        });

        milestoneReminderService.saveReminder({
            milestoneId: 'fee-sample',
            title: 'Second Installment Tuition Fee Due',
            dateText: '20 Dec 2026',
            location: 'Bursar Office',
            description: 'Tuition clearance installment',
            eventTime: Date.now() + 86400000 * 15,
            reminderTime: Date.now() + 86400000 * 14,
            createdAt: Date.now(),
            category: 'Fees',
        });

        milestoneReminderService.saveReminder({
            milestoneId: 'general-sample',
            title: 'Christmas Vacation Resumption',
            dateText: '05 Jan 2027',
            location: 'Campus Yard',
            description: 'All students resume',
            eventTime: Date.now() + 86400000 * 30,
            reminderTime: Date.now() + 86400000 * 29,
            createdAt: Date.now(),
            category: 'General',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;

        // Category filter chips should exist
        const filterChips = modal.querySelectorAll('.category-filter-chip');
        expect(filterChips.length).toBe(5); // All, Exams, Assignments, Fees, General

        // Check category badges and classes on cards
        const examCard = modal.querySelector('.my-reminder-card--exams');
        expect(examCard).not.toBeNull();
        expect(examCard!.querySelector('.category-badge--exams')).not.toBeNull();
        expect(examCard!.textContent).toContain('Exams');

        const assignCard = modal.querySelector('.my-reminder-card--assignments');
        expect(assignCard).not.toBeNull();
        expect(assignCard!.querySelector('.category-badge--assignments')).not.toBeNull();
        expect(assignCard!.textContent).toContain('Assignments');

        const feeCard = modal.querySelector('.my-reminder-card--fees');
        expect(feeCard).not.toBeNull();
        expect(feeCard!.querySelector('.category-badge--fees')).not.toBeNull();
        expect(feeCard!.textContent).toContain('Fees');

        const generalCard = modal.querySelector('.my-reminder-card--general');
        expect(generalCard).not.toBeNull();
        expect(generalCard!.querySelector('.category-badge--general')).not.toBeNull();
        expect(generalCard!.textContent).toContain('General');
    });

    it('filters reminder cards when selecting category filter chips', () => {
        milestoneReminderService.saveReminder({
            milestoneId: 'exam-1',
            title: 'Terminal Examination',
            dateText: '10 Dec 2026',
            location: 'Campus',
            description: 'Desc',
            eventTime: Date.now() + 86400000 * 5,
            reminderTime: Date.now() + 86400000 * 4,
            createdAt: Date.now(),
            category: 'Exams',
        });

        milestoneReminderService.saveReminder({
            milestoneId: 'fee-1',
            title: 'PTA Levy Clearance',
            dateText: '15 Dec 2026',
            location: 'Bursary',
            description: 'Desc',
            eventTime: Date.now() + 86400000 * 10,
            reminderTime: Date.now() + 86400000 * 9,
            createdAt: Date.now(),
            category: 'Fees',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        expect(modal.querySelectorAll('.my-reminder-card').length).toBe(2);

        // Click Exams filter chip
        const examChip = modal.querySelector<HTMLButtonElement>('.category-filter-chip--exams')!;
        expect(examChip).not.toBeNull();
        examChip.click();

        // Only exam card should be visible
        const cardsAfterFilter = modal.querySelectorAll('.my-reminder-card');
        expect(cardsAfterFilter.length).toBe(1);
        expect(cardsAfterFilter[0].textContent).toContain('Terminal Examination');

        // Click All filter chip to reset
        const allChip = modal.querySelector<HTMLButtonElement>('.category-filter-chip[data-cat-filter="all"]')!;
        allChip.click();
        expect(modal.querySelectorAll('.my-reminder-card').length).toBe(2);
    });

    it('allows changing a reminder category via the card dropdown', () => {
        milestoneReminderService.saveReminder({
            milestoneId: 'item-to-reclassify',
            title: 'Technical Drawing Submission',
            dateText: '12 Dec 2026',
            location: 'Workshop',
            description: 'Submit drawings',
            eventTime: Date.now() + 86400000 * 5,
            reminderTime: Date.now() + 86400000 * 4,
            createdAt: Date.now(),
            category: 'General',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const catSelect = modal.querySelector<HTMLSelectElement>('.my-reminder-category-select')!;
        expect(catSelect).not.toBeNull();
        expect(catSelect.value).toBe('General');

        // Change category to Assignments
        catSelect.value = 'Assignments';
        catSelect.dispatchEvent(new (window as any).Event('change'));

        const updated = milestoneReminderService.getAllStoredReminders()['item-to-reclassify'];
        expect(updated.category).toBe('Assignments');
    });

    it('provides snooze options (1h, 6h, 12h) and prevents snoozing after the reminder date', () => {
        const now = Date.now();
        // Event is in 3 hours
        const nearEventTime = now + 3 * 3600 * 1000;
        milestoneReminderService.saveReminder({
            milestoneId: 'near-event',
            title: 'Immediate Test Due',
            dateText: 'Today',
            location: 'Class',
            description: 'Due soon',
            eventTime: nearEventTime,
            reminderTime: now - 1000,
            createdAt: now,
            category: 'Exams',
        });

        const snoozeOpts = milestoneReminderService.getSnoozeOptions('near-event', now);
        // 1h option should be valid (now + 1h < now + 3h)
        expect(snoozeOpts.find((o) => o.hours === 1)?.valid).toBe(true);
        // 6h option should be invalid (now + 6h > now + 3h)
        expect(snoozeOpts.find((o) => o.hours === 6)?.valid).toBe(false);
        // 12h option should be invalid (now + 12h > now + 3h)
        expect(snoozeOpts.find((o) => o.hours === 12)?.valid).toBe(false);

        // Attempting to snooze by 6h should be rejected
        const failResult = milestoneReminderService.snoozeReminder('near-event', 6, now);
        expect(failResult.success).toBe(false);
        expect(failResult.message).toContain('would exceed the milestone date');

        // Snoozing by 1h should succeed
        const successResult = milestoneReminderService.snoozeReminder('near-event', 1, now);
        expect(successResult.success).toBe(true);
        expect(successResult.snoozedUntil).toBe(now + 3600 * 1000);

        const stored = milestoneReminderService.getAllStoredReminders()['near-event'];
        expect(stored.reminderTime).toBe(now + 3600 * 1000);
        expect(stored.snoozedUntil).toBe(now + 3600 * 1000);

        // Cancel snooze
        milestoneReminderService.cancelSnooze('near-event');
        const resetItem = milestoneReminderService.getAllStoredReminders()['near-event'];
        expect(resetItem.snoozedUntil).toBeUndefined();
    });

    it('renders snooze options in reminder card and displays active snooze banner', () => {
        const now = Date.now();
        milestoneReminderService.saveReminder({
            milestoneId: 'snooze-ui-test',
            title: 'Boarding Fee Clearance',
            dateText: '25 Dec 2026',
            location: 'Bursar',
            description: 'Clearance dues',
            eventTime: now + 48 * 3600 * 1000, // 48h away
            reminderTime: now + 24 * 3600 * 1000,
            createdAt: now,
            category: 'Fees',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;

        // Snooze button should be rendered on card
        const snoozeBtn = modal.querySelector<HTMLButtonElement>('.my-reminder-snooze-btn');
        expect(snoozeBtn).not.toBeNull();

        // Toggle flyout
        snoozeBtn!.click();
        const flyout = modal.querySelector<HTMLElement>('#snoozeFlyout-snooze-ui-test')!;
        expect(flyout).not.toBeNull();
        expect(flyout.hasAttribute('hidden')).toBe(false);

        // Click +6h snooze chip
        const chip6h = flyout.querySelector<HTMLButtonElement>('.btn-snooze-chip[data-hours="6"]')!;
        expect(chip6h).not.toBeNull();
        chip6h.click();

        // Modal should now display snoozed alert banner with reset button
        const snoozedAlert = modal.querySelector('.my-reminder-snoozed-alert');
        expect(snoozedAlert).not.toBeNull();
        expect(snoozedAlert!.textContent).toContain('Snoozed');
        expect(modal.querySelector('.btn-cancel-snooze')).not.toBeNull();
    });

    it('allows adding a custom reminder with category', () => {
        controller.open();
        const modal = document.getElementById('myRemindersModal')!;

        // Click "+ Custom Reminder"
        const toggleBtn = modal.querySelector<HTMLButtonElement>('#myRemindersToggleNewBtn')!;
        expect(toggleBtn).not.toBeNull();
        toggleBtn.click();

        // Form should be rendered
        const titleInput = modal.querySelector<HTMLInputElement>('#customReminderTitle')!;
        const catSelect = modal.querySelector<HTMLSelectElement>('#customReminderCategory')!;
        const saveBtn = modal.querySelector<HTMLButtonElement>('#myRemindersSaveCustomBtn')!;

        expect(titleInput).not.toBeNull();
        expect(catSelect).not.toBeNull();

        titleInput.value = 'History Essay Submission';
        catSelect.value = 'Assignments';
        saveBtn.click();

        const all = milestoneReminderService.getAllStoredReminders();
        const customItem = Object.values(all).find((r) => r.title === 'History Essay Submission');
        expect(customItem).toBeDefined();
        expect(customItem!.category).toBe('Assignments');
    });

    it('ensures snooze flyout is hidden by default and only displays when snooze button is clicked', () => {
        const now = Date.now();
        milestoneReminderService.saveReminder({
            milestoneId: 'snooze-toggle-test',
            title: 'Chemistry Lab Exam',
            dateText: '10 Nov 2026',
            location: 'Lab 2',
            description: 'Practical exam',
            eventTime: now + 72 * 3600 * 1000,
            reminderTime: now + 24 * 3600 * 1000,
            createdAt: now,
            category: 'Exams',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const flyout = modal.querySelector<HTMLElement>('#snoozeFlyout-snooze-toggle-test')!;
        const snoozeBtn = modal.querySelector<HTMLButtonElement>('.my-reminder-snooze-btn[data-milestone-id="snooze-toggle-test"]')!;

        expect(flyout).not.toBeNull();
        expect(snoozeBtn).not.toBeNull();

        // 1. Initially hidden before clicking
        expect(flyout.hasAttribute('hidden')).toBe(true);
        expect(snoozeBtn.getAttribute('aria-expanded')).toBe('false');

        // 2. Click button to reveal
        snoozeBtn.click();
        expect(flyout.hasAttribute('hidden')).toBe(false);
        expect(snoozeBtn.getAttribute('aria-expanded')).toBe('true');

        // 3. Click button again to hide
        snoozeBtn.click();
        expect(flyout.hasAttribute('hidden')).toBe(true);
        expect(snoozeBtn.getAttribute('aria-expanded')).toBe('false');
    });

    it('allows setting custom snooze duration in hours', () => {
        const now = Date.now();
        milestoneReminderService.saveReminder({
            milestoneId: 'custom-duration-test',
            title: 'PTA General Assembly',
            dateText: '12 Nov 2026',
            location: 'Jubilee Hall',
            description: 'General assembly',
            eventTime: now + 48 * 3600 * 1000, // 48 hours away
            reminderTime: now + 12 * 3600 * 1000,
            createdAt: now,
            category: 'General',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const snoozeBtn = modal.querySelector<HTMLButtonElement>('.my-reminder-snooze-btn[data-milestone-id="custom-duration-test"]')!;
        snoozeBtn.click();

        const flyout = modal.querySelector<HTMLElement>('#snoozeFlyout-custom-duration-test')!;
        const customToggle = flyout.querySelector<HTMLButtonElement>('.btn-snooze-custom-toggle')!;
        expect(customToggle).not.toBeNull();

        // Click custom toggle to open custom options panel
        customToggle.click();
        const customContainer = flyout.querySelector<HTMLElement>('#snoozeCustomContainer-custom-duration-test')!;
        expect(customContainer.hasAttribute('hidden')).toBe(false);

        // Enter 4 hours
        const durationInput = customContainer.querySelector<HTMLInputElement>('#snoozeCustomDurationVal-custom-duration-test')!;
        const applyBtn = customContainer.querySelector<HTMLButtonElement>('.btn-apply-custom-duration')!;
        expect(durationInput).not.toBeNull();
        expect(applyBtn).not.toBeNull();

        durationInput.value = '4';
        applyBtn.click();

        // Verify reminder is snoozed by 4 hours
        const updated = milestoneReminderService.getAllStoredReminders()['custom-duration-test'];
        expect(updated).toBeDefined();
        expect(updated.snoozedUntil).toBeDefined();
        expect(updated.snoozedUntil).toBeGreaterThan(now + 3 * 3600 * 1000);
        expect(updated.snoozedUntil).toBeLessThanOrEqual(now + 5 * 3600 * 1000);
    });

    it('allows setting custom exact datetime snooze and blocks past event date', () => {
        const now = Date.now();
        const eventTime = now + 24 * 3600 * 1000; // 24 hours away
        milestoneReminderService.saveReminder({
            milestoneId: 'custom-datetime-test',
            title: 'Tuition Fee Deadline',
            dateText: '14 Nov 2026',
            location: 'Bursary',
            description: 'Fee payment',
            eventTime,
            reminderTime: now + 2 * 3600 * 1000,
            createdAt: now,
            category: 'Fees',
        });

        controller.open();
        const modal = document.getElementById('myRemindersModal')!;
        const snoozeBtn = modal.querySelector<HTMLButtonElement>('.my-reminder-snooze-btn[data-milestone-id="custom-datetime-test"]')!;
        snoozeBtn.click();

        const flyout = modal.querySelector<HTMLElement>('#snoozeFlyout-custom-datetime-test')!;
        const customToggle = flyout.querySelector<HTMLButtonElement>('.btn-snooze-custom-toggle')!;
        customToggle.click();

        // Switch to datetime tab
        const dateTab = flyout.querySelector<HTMLButtonElement>('.snooze-mode-tab[data-mode="datetime"]')!;
        dateTab.click();

        const dateInput = flyout.querySelector<HTMLInputElement>('#snoozeCustomDatetimeVal-custom-datetime-test')!;
        const applyDateBtn = flyout.querySelector<HTMLButtonElement>('.btn-apply-custom-datetime')!;

        // Attempting to set past the event date (e.g. eventTime + 5 hours)
        const pastEventDate = new Date(eventTime + 5 * 3600 * 1000);
        dateInput.value = pastEventDate.toISOString().slice(0, 16);
        applyDateBtn.click();

        const errBox = flyout.querySelector<HTMLElement>('#snoozeCustomError-custom-datetime-test')!;
        expect(errBox.hasAttribute('hidden')).toBe(false);
        expect(errBox.textContent).toContain('Cannot snooze past');

        // Now set valid target (now + 6 hours)
        const validDate = new Date(now + 6 * 3600 * 1000);
        dateInput.value = validDate.toISOString().slice(0, 16);
        applyDateBtn.click();

        const updated = milestoneReminderService.getAllStoredReminders()['custom-datetime-test'];
        expect(updated.snoozedUntil).toBeDefined();
    });
});

