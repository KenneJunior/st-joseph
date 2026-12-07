/**
 * ============================================================================
 * SJCCC – Announcement Bar Controller
 * Dismissible top notice bar with persistence timer, notice version tracking,
 * "Read more" expandable content toggle, "View past announcements" archive modal,
 * centralized reactive `announcementState` management across browser sessions,
 * subtle fade-out / slide-out visual feedback animation when "Mark as Read" is toggled,
 * visual alert shake effect and optional Web Audio chime on page load for unread urgent notices,
 * visual priority indicators ('urgent'/'important'/'info'), keyboard accessibility (Esc),
 * smooth exit animations, and dynamic CSS layout variables
 * ============================================================================
 */

import { STORAGE_KEYS } from '../../core/storage/storageKeys.ts';
import { PastAnnouncementsModal } from './PastAnnouncementsModal.ts';
import { announcementState, announcementEventBus, type NoticeReadPayload } from './announcementState.ts';

export type AnnouncementPriority = 'urgent' | 'important' | 'info';

export interface AnnouncementBarOptions {
    barSelector: string;
    closeBtnSelector: string;
    headerSelector?: string;
    storageKey?: string;
    /**
     * Number of days before the bar shows up again.
     * Default: 30 days. Use decimals for shorter intervals (e.g., 0.5 = 12h)
     */
    dismissForDays?: number;
    /**
     * Unique ID representing the current announcement.
     * If the notice changes, the bar automatically re-displays even if an older
     * notice was dismissed. If omitted, reads `data-announcement-id` from the bar.
     */
    announcementId?: string;
    /**
     * Visual priority level: 'urgent' | 'important' | 'info'.
     * Default: reads `data-priority` from the bar element or 'important'.
     */
    priority?: AnnouncementPriority;
    /**
     * Selector for the "Read more" toggle button. Default: `#announcementToggleBtn, .announcement-bar__toggle-btn`
     */
    toggleBtnSelector?: string;
    /**
     * Selector for the expandable detail text. Default: `#announcementMoreContent, .announcement-bar__more-content`
     */
    moreContentSelector?: string;
    /**
     * Selector for the "Mark as read" button. Default: `#announcementMarkReadBtn, .announcement-bar__mark-read-btn`
     */
    markReadBtnSelector?: string;
    /**
     * Selector for the "View past announcements" button. Default: `#viewPastAnnouncementsBtn, .announcement-bar__past-btn`
     */
    pastAnnouncementsBtnSelector?: string;
    /**
     * Selector for the past announcements modal dialog. Default: `pastAnnouncementsModal`
     */
    pastModalId?: string;
    /**
     * Optional ISO publication timestamp string (e.g. '2026-08-21T08:00:00Z')
     * or milliseconds epoch to identify when this notice was published.
     */
    publishedAt?: string | number;
    /**
     * Whether to activate subtle 'new notice' auto-scroll or pulse animation
     * when visited in a session with a newly published urgent notice. Default: true.
     */
    enableNewNoticePulse?: boolean;
    /**
     * Base speed multiplier for the rotating news ticker (default: 1).
     */
    tickerSpeed?: number;
    /**
     * Ticker speed multiplier while user interacts with the bar via hover/focus/tap (default: 0.4).
     */
    interactionTickerSpeed?: number;
    /**
     * Ticker speed multiplier while the bar is expanded via Read more (default: 0.35).
     */
    expandedTickerSpeed?: number;
    /**
     * Callback fired when user dismisses the announcement bar
     */
    onDismiss?: () => void;
    /**
     * Callback fired when the announcement bar is active and displayed
     */
    onShow?: () => void;
    /**
     * Callback fired when the user marks the announcement as read/unread
     */
    onMarkRead?: (isRead: boolean) => void;
}

interface StoredDismissalRecord {
    hiddenUntil: number;
    noticeId: string;
}

export class AnnouncementBar {
    public static readonly DEFAULT_TICKER_SPEED = 1;
    public static readonly INTERACTION_TICKER_SPEED = 0.4;
    public static readonly EXPANDED_TICKER_SPEED = 0.35;

    private readonly bar: HTMLElement | null;
    private readonly closeBtn: HTMLButtonElement | null;
    private readonly header: HTMLElement | null;
    private readonly toggleBtn: HTMLButtonElement | null;
    private readonly moreContent: HTMLElement | null;
    private readonly markReadBtn: HTMLButtonElement | null;
    private readonly priorityEl: HTMLElement | null;
    private readonly storageKey: string;
    private readonly dismissDurationMs: number;
    private readonly announcementId: string;
    private readonly publishedTimestamp: number;
    private readonly enableNewNoticePulse: boolean;
    private readonly baseTickerSpeed: number;
    private readonly interactionTickerSpeed: number;
    private readonly expandedTickerSpeed: number;
    private currentPriority: AnnouncementPriority;
    private readonly onDismiss?: () => void;
    private readonly onShow?: () => void;
    private readonly onMarkRead?: (isRead: boolean) => void;

    private pastModal: PastAnnouncementsModal | null = null;
    private resizeObserver: ResizeObserver | null = null;
    private rAFId: number | null = null;
    private tickerProgressRafId: number | null = null;
    private dismissTimer: ReturnType<typeof setTimeout> | null = null;
    private isCurrentlyDismissed = false;
    private isExpanded = false;
    private isRead = false;
    private isControlsRevealed = false;
    private isPointerInteracting = false;
    private isFocusInteracting = false;
    private isProgressHovered = false;
    private customTickerSpeed: number | null = null;
    private currentTickerSpeed = AnnouncementBar.DEFAULT_TICKER_SPEED;
    private baseTickerDurationSeconds = 26;
    private tickerProgress = 0;
    private lastProgressTimestamp: number | null = null;
    private tickerTrackEl: HTMLElement | null = null;
    private progressTrackEl: HTMLElement | null = null;
    private progressFillEl: HTMLElement | null = null;
    private unsubscribeState?: () => void;
    private unsubscribeNoticeRead?: () => void;

    private readonly boundUpdateLayout = this.updateLayout.bind(this);
    private readonly boundDismiss = () => this.dismiss();
    private readonly boundKeydown = (e: KeyboardEvent) => this.handleKeydown(e);
    private readonly boundToggleReadMore = () => this.toggleReadMore();
    private readonly boundToggleMarkAsRead = () => this.toggleMarkAsRead();
    private readonly boundBarTap = (e: Event) => this.handleBarTap(e);
    private readonly boundOutsidePointer = (e: Event) => this.handleOutsidePointer(e);
    private readonly boundBarMouseEnter = () => this.handlePointerInteraction(true);
    private readonly boundBarMouseLeave = () => this.handlePointerInteraction(false);
    private readonly boundBarFocusIn = () => this.handleFocusInteraction(true);
    private readonly boundBarFocusOut = (e: FocusEvent) => this.handleFocusOut(e);
    private readonly boundProgressMouseEnter = () => this.handleProgressHover(true);
    private readonly boundProgressMouseLeave = () => this.handleProgressHover(false);
    private readonly boundTickProgress = (ts: number) => this.tickProgress(ts);

    constructor(options: AnnouncementBarOptions) {
        this.bar = document.querySelector(options.barSelector);
        this.closeBtn = document.querySelector(options.closeBtnSelector);
        this.header = options.headerSelector ? document.querySelector(options.headerSelector) : null;

        const toggleSelector = options.toggleBtnSelector ?? '#announcementToggleBtn, .announcement-bar__toggle-btn';
        this.toggleBtn = this.bar?.querySelector(toggleSelector) ?? null;

        const moreSelector = options.moreContentSelector ?? '#announcementMoreContent, .announcement-bar__more-content';
        this.moreContent = this.bar?.querySelector(moreSelector) ?? null;

        const markReadSelector = options.markReadBtnSelector ?? '#announcementMarkReadBtn, .announcement-bar__mark-read-btn';
        this.markReadBtn = this.bar?.querySelector(markReadSelector) ?? null;

        this.priorityEl = this.bar?.querySelector('.announcement-priority, .announcement-bar__priority') ?? null;

        this.storageKey = options.storageKey ?? STORAGE_KEYS.ANNOUNCEMENT_DISMISSED;
        this.onDismiss = options.onDismiss;
        this.onShow = options.onShow;
        this.onMarkRead = options.onMarkRead;

        // Determine announcement version ID
        const idFromAttr = this.bar?.getAttribute('data-announcement-id');
        this.announcementId = options.announcementId || idFromAttr || 'sjccc-announcement-v1';

        // Publication date & new notice pulse animation settings
        this.enableNewNoticePulse = options.enableNewNoticePulse ?? true;
        const pubAttr = this.bar?.getAttribute('data-published-at');
        if (options.publishedAt !== undefined) {
            this.publishedTimestamp = typeof options.publishedAt === 'number'
                ? options.publishedAt
                : new Date(options.publishedAt).getTime();
        } else if (pubAttr) {
            this.publishedTimestamp = new Date(pubAttr).getTime();
        } else {
            this.publishedTimestamp = Date.parse('2026-08-21T08:00:00Z');
        }

        // Determine priority level ('urgent' | 'important' | 'info')
        const priorityFromAttr = this.bar?.getAttribute('data-priority') as AnnouncementPriority | null;
        this.currentPriority = options.priority || priorityFromAttr || 'important';

        // Ticker speed configuration
        this.baseTickerSpeed = this.sanitizeSpeed(options.tickerSpeed ?? AnnouncementBar.DEFAULT_TICKER_SPEED);
        this.interactionTickerSpeed = this.sanitizeSpeed(options.interactionTickerSpeed ?? AnnouncementBar.INTERACTION_TICKER_SPEED);
        this.expandedTickerSpeed = this.sanitizeSpeed(options.expandedTickerSpeed ?? AnnouncementBar.EXPANDED_TICKER_SPEED);
        this.currentTickerSpeed = this.baseTickerSpeed;

        // Convert days to milliseconds (Default: 30 days)
        const days = options.dismissForDays ?? 30;
        this.dismissDurationMs = days * 24 * 60 * 60 * 1000;

        if (!this.bar) return;

        // Initialize historical modal controller
        const pastModalId = options.pastModalId ?? 'pastAnnouncementsModal';
        const pastBtnSelector = options.pastAnnouncementsBtnSelector ?? '#viewPastAnnouncementsBtn, .announcement-bar__past-btn';
        this.pastModal = new PastAnnouncementsModal(pastModalId, pastBtnSelector);

        this.init();
    }

    private init(): void {
        this.ensureProgressElements();
        const isDismissed = this.checkIfDismissed();

        if (isDismissed) {
            this.hideBarInstantly();
        } else {
            this.show();
        }

        // Check persistent centralized state for 'Mark as Read' status
        this.isRead = announcementState.isNoticeRead(this.announcementId);
        this.applyReadState(this.isRead);

        // Subscribe to 'notice-read' event on the Custom Event Bus (ensures real-time sync with modal)
        this.unsubscribeNoticeRead = announcementEventBus.on<NoticeReadPayload>('notice-read', (payload) => {
            const matchesCurrent = payload.id === '*' || payload.id === this.announcementId || announcementState.matchesNoticeId(this.announcementId, payload.id);
            if (matchesCurrent) {
                const nextRead = payload.id === '*' ? false : payload.isRead;
                if (this.isRead !== nextRead) {
                    this.isRead = nextRead;
                    this.applyReadState(nextRead);
                    this.scheduleLayoutUpdate();
                }
            }
        });

        // Set up seamless TV-broadcast scrolling ticker track
        this.setupBroadcastTicker();

        // Apply initial visual priority
        this.setPriority(this.currentPriority);

        this.observeSizeChanges();
        this.scheduleLayoutUpdate();
        window.addEventListener('load', this.boundUpdateLayout, { once: true });
        window.addEventListener('themechange', this.boundUpdateLayout);

        // Record session visit baseline if not already present
        try {
            if (!localStorage.getItem('sjccc_last_visit_timestamp')) {
                localStorage.setItem('sjccc_last_visit_timestamp', Date.now().toString());
            }
        } catch {
            // Ignore storage restrictions
        }

        // Trigger subtle 'new notice' auto-scroll or pulse animation for new urgent notices
        if (!isDismissed && !this.isRead && this.currentPriority === 'urgent') {
            if (this.enableNewNoticePulse && this.checkIfNewUrgentNoticeSinceLastSession()) {
                this.triggerNewNoticeAlert();
            } else {
                this.triggerUrgentAlert();
            }
        }
    }

    /**
     * Determines whether this is a newly published urgent notice since the user's previous session
     */
    private checkIfNewUrgentNoticeSinceLastSession(): boolean {
        if (this.currentPriority !== 'urgent' || this.isRead || this.isCurrentlyDismissed) {
            return false;
        }

        try {
            const lastSeenId = localStorage.getItem('sjccc_last_seen_urgent_notice_id');
            const lastVisitRaw = localStorage.getItem('sjccc_last_visit_timestamp');
            const lastVisitTimestamp = lastVisitRaw ? parseInt(lastVisitRaw, 10) : 0;

            // Brand new visitor or newly published notice ID
            if (!lastSeenId || lastSeenId !== this.announcementId) {
                return true;
            }

            // Notice published or updated after the user's recorded last visit
            if (this.publishedTimestamp > 0 && lastVisitTimestamp > 0 && this.publishedTimestamp > lastVisitTimestamp) {
                return true;
            }
        } catch {
            return true;
        }

        return false;
    }

    /**
     * Executes subtle auto-scroll and breathing pulse animation for newly published urgent announcements
     */
    private triggerNewNoticeAlert(): void {
        if (!this.bar || this.isCurrentlyDismissed || this.isRead) return;

        setTimeout(() => {
            if (!this.bar || this.isRead || this.isCurrentlyDismissed) return;

            // 1. Smooth auto-scroll bringing top announcement into clear view if scrolled down
            if (window.scrollY > 20) {
                try {
                    window.scrollTo({
                        top: 0,
                        behavior: 'smooth'
                    });
                } catch {
                    window.scrollTo(0, 0);
                }
            }

            // 2. Add glowing breathing aura pulse class
            this.bar.classList.add('new-notice-pulse');

            // 3. Inject subtle 'New Alert' beacon pill next to the priority tag
            const priorityEl = this.bar.querySelector('.announcement-priority, .announcement-bar__priority');
            let beaconPill = this.bar.querySelector('.new-notice-beacon-pill');
            if (!beaconPill && priorityEl && priorityEl.parentNode) {
                beaconPill = document.createElement('span');
                beaconPill.className = 'new-notice-beacon-pill';
                beaconPill.setAttribute('aria-label', 'New urgent notice published since your last visit');
                beaconPill.innerHTML = '<i class="bi bi-broadcast" aria-hidden="true"></i> New Alert';
                priorityEl.insertAdjacentElement('afterend', beaconPill);
            }

            // 4. Update session tracking in localStorage
            try {
                localStorage.setItem('sjccc_last_seen_urgent_notice_id', this.announcementId);
                localStorage.setItem('sjccc_last_visit_timestamp', Date.now().toString());
            } catch {
                // Ignore storage restrictions
            }

            // 6. Remove pulse class after 3 animation cycles finish (8.4s)
            setTimeout(() => {
                this.bar?.classList.remove('new-notice-pulse');
            }, 8400);
        }, 400);
    }

    private bindEvents(): void {
        this.closeBtn?.addEventListener('click', this.boundDismiss);
        this.bar?.addEventListener('keydown', this.boundKeydown);
        this.toggleBtn?.addEventListener('click', this.boundToggleReadMore);
        this.markReadBtn?.addEventListener('click', this.boundToggleMarkAsRead);
        this.bar?.addEventListener('click', this.boundBarTap);
        this.bar?.addEventListener('mouseenter', this.boundBarMouseEnter);
        this.bar?.addEventListener('mouseleave', this.boundBarMouseLeave);
        this.bar?.addEventListener('focusin', this.boundBarFocusIn);
        this.bar?.addEventListener('focusout', this.boundBarFocusOut);
        this.progressTrackEl?.addEventListener('mouseenter', this.boundProgressMouseEnter);
        this.progressTrackEl?.addEventListener('mouseleave', this.boundProgressMouseLeave);
        document.addEventListener('pointerdown', this.boundOutsidePointer);
    }

    private handleKeydown(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            e.preventDefault();
            if (this.isExpanded) {
                this.toggleReadMore(false);
                return;
            }
            if (this.isControlsRevealed) {
                this.setControlsRevealed(false);
                return;
            }
            this.dismiss();
        }
    }

    private handleBarTap(e: Event): void {
        const target = e.target as HTMLElement | null;
        if (!target) return;
        // Let interactive buttons handle their own clicks without toggling wrapper reveal
        if (target.closest('button, a, input, [role="button"]')) return;
        this.setControlsRevealed(!this.isControlsRevealed);
    }

    private handleOutsidePointer(e: Event): void {
        if (!this.bar || !this.isControlsRevealed || this.isExpanded) return;
        const target = e.target as Node | null;
        if (target && !this.bar.contains(target)) {
            this.setControlsRevealed(false);
        }
    }

    private handlePointerInteraction(active: boolean): void {
        if (this.isPointerInteracting === active) return;
        this.isPointerInteracting = active;
        this.syncTickerSpeed();
    }

    private handleFocusInteraction(active: boolean): void {
        if (this.isFocusInteracting === active) return;
        this.isFocusInteracting = active;
        this.syncTickerSpeed();
    }

    private handleFocusOut(e: FocusEvent): void {
        const nextTarget = e.relatedTarget as Node | null;
        if (nextTarget && this.bar?.contains(nextTarget)) return;
        this.handleFocusInteraction(false);
    }

    private handleProgressHover(hovered: boolean): void {
        if (this.isProgressHovered === hovered) return;
        this.isProgressHovered = hovered;
        this.bar?.classList.toggle('is-progress-paused', hovered);
        this.progressTrackEl?.setAttribute('data-paused', String(hovered));
        this.syncSyncedAnimationsPhase(this.tickerProgress);
    }

    public isProgressPaused(): boolean {
        return this.isProgressHovered;
    }

    public setControlsRevealed(revealed: boolean): void {
        if (!this.bar) return;
        this.isControlsRevealed = revealed;
        this.bar.classList.toggle('is-controls-revealed', revealed);
        this.syncTickerSpeed();
        this.scheduleLayoutUpdate();
    }

    private sanitizeSpeed(speed: number): number {
        if (!Number.isFinite(speed)) return AnnouncementBar.DEFAULT_TICKER_SPEED;
        return Math.max(0.1, Math.round(speed * 100) / 100);
    }

    /**
     * Synchronizes CSS --announcement-ticker-speed based on custom override,
     * expanded state, or active user interaction (hover, focus, tap reveal),
     * while preserving phase continuity across both the text track and progress fill.
     */
    private syncTickerSpeed(): void {
        if (!this.bar) return;

        // Capture live rotation phase prior to changing CSS duration divisor
        const currentPhase = this.readActiveTrackPhase() ?? this.tickerProgress;

        let targetSpeed = this.baseTickerSpeed;
        if (this.customTickerSpeed !== null) {
            targetSpeed = this.customTickerSpeed;
        } else if (this.isExpanded) {
            targetSpeed = this.expandedTickerSpeed;
        } else if (this.isPointerInteracting || this.isFocusInteracting || this.isControlsRevealed) {
            targetSpeed = this.interactionTickerSpeed;
        }

        const clamped = this.sanitizeSpeed(targetSpeed);
        const didChange = this.currentTickerSpeed !== clamped;
        this.currentTickerSpeed = clamped;
        this.bar.style.setProperty('--announcement-ticker-speed', String(clamped));

        if (didChange) {
            this.syncSyncedAnimationsPhase(currentPhase);
        }
    }

    private readActiveTrackPhase(): number | null {
        const anim = typeof this.tickerTrackEl?.getAnimations === 'function'
            ? this.tickerTrackEl.getAnimations()[0]
            : undefined;
        const progress = anim && typeof anim.effect?.getComputedTiming === 'function'
            ? anim.effect.getComputedTiming().progress
            : null;
        return typeof progress === 'number' && Number.isFinite(progress)
            ? Math.max(0, Math.min(1, progress))
            : null;
    }

    private syncSyncedAnimationsPhase(phase: number): void {
        const effectiveDurationMs = Math.max(
            1000,
            (this.baseTickerDurationSeconds / Math.max(0.1, this.currentTickerSpeed)) * 1000
        );
        const clampedPhase = Math.max(0, Math.min(0.9999, phase));
        const targetTimeMs = clampedPhase * effectiveDurationMs;

        const targets = [this.tickerTrackEl, this.progressFillEl];
        for (const el of targets) {
            if (!el || typeof el.getAnimations !== 'function') continue;
            const anim = el.getAnimations()[0];
            if (!anim) continue;
            try {
                anim.currentTime = targetTimeMs;
            } catch {
                // Ignore immutable/finished animation states
            }
        }
    }

    /**
     * Overrides the rotating news ticker speed multiplier (or pass null to restore automatic control).
     */
    public setTickerSpeed(speed: number | null): void {
        this.customTickerSpeed = speed === null ? null : this.sanitizeSpeed(speed);
        this.syncTickerSpeed();
    }

    public getTickerSpeed(): number {
        return this.currentTickerSpeed;
    }

    /**
     * Wraps .announcement-bar__message in a continuous dual-track TV ticker container
     * so headline text scrolls smoothly across the banner like a broadcast news chyron.
     */
    private setupBroadcastTicker(): void {
        if (!this.bar) return;

        const textWrap = this.bar.querySelector<HTMLElement>('.announcement-bar__text-wrap');
        const message = textWrap?.querySelector<HTMLElement>('.announcement-bar__message:not(.announcement-bar__ticker-clone)');
        if (!textWrap || !message) return;

        // Place expandable details outside the scrolling marquee so it renders stationary when expanded
        if (this.moreContent && message.contains(this.moreContent)) {
            const primaryContent = textWrap.closest('.announcement-bar__content');
            if (primaryContent) {
                primaryContent.appendChild(this.moreContent);
            }
        }

        let track = textWrap.querySelector<HTMLElement>('.announcement-bar__ticker-track');
        if (!track) {
            track = document.createElement('div');
            track.className = 'announcement-bar__ticker-track';
            textWrap.innerHTML = '';
            textWrap.appendChild(track);
            track.appendChild(message);
        } else {
            // Rebuild clone cleanly so updates stay synced
            track.querySelectorAll('.announcement-bar__ticker-clone').forEach((node) => node.remove());
            if (!track.contains(message)) {
                track.prepend(message);
            }
        }

        // Remove any previous trailing separator we inserted inside primary message before cloning
        const clone = message.cloneNode(true) as HTMLElement;
        clone.classList.add('announcement-bar__ticker-clone');
        clone.setAttribute('aria-hidden', 'true');
        clone.removeAttribute('id');

        // Strip IDs and hidden detail blocks from the visual loop clone
        clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        clone.querySelectorAll('.announcement-bar__more-content').forEach((el) => el.remove());

        track.appendChild(clone);

        // Tune marquee base duration proportionally to headline character count (~5.2 chars/sec)
        const visibleText = (clone.textContent || '').replace(/\s+/g, ' ').trim();
        const durationSeconds = Math.max(16, Math.min(44, Math.round(visibleText.length * 0.2)));
        this.baseTickerDurationSeconds = durationSeconds;
        this.tickerTrackEl = track;
        track.style.setProperty('--ticker-duration', `${durationSeconds}s`);
        textWrap.classList.add('has-ticker');
        this.ensureProgressElements();
        this.syncTickerSpeed();
        this.resetTickerProgress();
        this.startTickerProgressLoop();
    }

    private ensureProgressElements(): void {
        if (!this.bar) return;

        let trackEl = this.bar.querySelector<HTMLElement>('.announcement-bar__progress');
        if (!trackEl) {
            trackEl = document.createElement('div');
            trackEl.className = 'announcement-bar__progress';
            trackEl.setAttribute('aria-hidden', 'true');
            this.bar.appendChild(trackEl);
        }

        let fillEl = trackEl.querySelector<HTMLElement>('.announcement-bar__progress-fill');
        if (!fillEl) {
            fillEl = document.createElement('span');
            fillEl.className = 'announcement-bar__progress-fill';
            trackEl.appendChild(fillEl);
        }

        this.progressTrackEl = trackEl;
        this.progressFillEl = fillEl;
    }

    private isReducedMotion(): boolean {
        return typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    private isTickerPaused(): boolean {
        if (!this.tickerTrackEl || !this.bar) return true;
        if (this.isCurrentlyDismissed || this.isReducedMotion() || this.isProgressHovered) return true;

        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
            const playState = window.getComputedStyle(this.tickerTrackEl).animationPlayState;
            if (playState === 'paused') return true;
        }

        return false;
    }

    private startTickerProgressLoop(): void {
        if (!this.bar || this.isCurrentlyDismissed || this.isReducedMotion()) return;
        if (this.tickerProgressRafId !== null) return;
        this.lastProgressTimestamp = null;
        this.tickerProgressRafId = requestAnimationFrame(this.boundTickProgress);
    }

    private stopTickerProgressLoop(): void {
        if (this.tickerProgressRafId !== null) {
            cancelAnimationFrame(this.tickerProgressRafId);
            this.tickerProgressRafId = null;
        }
        this.lastProgressTimestamp = null;
    }

    private tickProgress(timestamp: number): void {
        this.tickerProgressRafId = null;
        if (!this.bar || this.isCurrentlyDismissed || !this.tickerTrackEl || this.isReducedMotion()) {
            return;
        }

        const waapiPhase = this.readActiveTrackPhase();
        if (waapiPhase !== null) {
            this.tickerProgress = waapiPhase;
            this.applyTickerProgress(this.tickerProgress);
        } else {
            const now = Number.isFinite(timestamp) ? timestamp : performance.now();
            const deltaMs = this.lastProgressTimestamp !== null
                ? Math.max(0, Math.min(250, now - this.lastProgressTimestamp))
                : 0;
            this.lastProgressTimestamp = now;

            if (deltaMs > 0 && !this.isTickerPaused()) {
                this.advanceTickerProgress(deltaMs);
            }
        }

        this.tickerProgressRafId = requestAnimationFrame(this.boundTickProgress);
    }

    private applyTickerProgress(progress: number): void {
        if (!this.bar) return;

        const normalized = Math.max(0, Math.min(1, progress));
        const percent = Math.round(normalized * 100);
        const formatted = normalized.toFixed(4);

        this.bar.style.setProperty('--ticker-progress', formatted);
        if (this.progressFillEl) {
            this.progressFillEl.style.transform = `scaleX(${formatted})`;
        }
        if (this.progressTrackEl) {
            this.progressTrackEl.setAttribute('data-ticker-progress', String(percent));
        }
    }

    /**
     * Advances the ticker reading progress indicator by a given elapsed duration (ms),
     * scaled by the current --announcement-ticker-speed and base duration.
     * No-ops while the progress bar is paused on hover.
     */
    public advanceTickerProgress(deltaMs: number): number {
        if (!Number.isFinite(deltaMs) || deltaMs <= 0 || this.isProgressHovered || this.isCurrentlyDismissed) {
            return this.tickerProgress;
        }

        const effectiveDurationMs = Math.max(
            1000,
            (this.baseTickerDurationSeconds / Math.max(0.1, this.currentTickerSpeed)) * 1000
        );
        this.tickerProgress = (this.tickerProgress + deltaMs / effectiveDurationMs) % 1;
        this.applyTickerProgress(this.tickerProgress);
        return this.tickerProgress;
    }

    public getTickerProgress(): number {
        return this.tickerProgress;
    }

    public resetTickerProgress(): void {
        this.tickerProgress = 0;
        this.lastProgressTimestamp = null;
        this.applyTickerProgress(0);
        this.syncSyncedAnimationsPhase(0);
    }

    /**
     * Triggers attention shake and gentle audio alert for unread urgent notices on page load
     */
    private triggerUrgentAlert(): void {
        if (!this.bar || this.isCurrentlyDismissed || this.isRead) return;

        // Brief 350ms delay after load for optimal visual effect
        setTimeout(() => {
            if (!this.bar || this.isRead || this.isCurrentlyDismissed) return;

            // Visual shake effect
            this.bar.classList.add('urgent-alert-shake');

            setTimeout(() => {
                this.bar?.classList.remove('urgent-alert-shake');
            }, 1800);
        }, 400);
    }

    /**
     * Persistent 'Mark as Read' using centralized announcementState
     * with subtle fade-out / slide-out visual feedback animation
     */
    public toggleMarkAsRead(forceState?: boolean): void {
        if (!this.bar) return;

        const nextReadState = forceState !== undefined ? forceState : !this.isRead;
        this.isRead = nextReadState;

        // Persist to centralized state (notifies subscribers including Past Announcements Modal)
        announcementState.setNoticeRead(this.announcementId, this.isRead);

        // Trigger subtle fade-out or slide-out visual feedback animation
        if (this.isRead) {
            this.bar.classList.remove('is-unmarking-read');
            this.bar.classList.add('is-marking-read');
            setTimeout(() => {
                this.bar?.classList.remove('is-marking-read');
            }, 420);
        } else {
            this.bar.classList.remove('is-marking-read');
            this.bar.classList.add('is-unmarking-read');
            setTimeout(() => {
                this.bar?.classList.remove('is-unmarking-read');
            }, 380);
        }

        this.applyReadState(this.isRead);
        this.onMarkRead?.(this.isRead);
        this.scheduleLayoutUpdate();
    }

    public markAsRead(): void {
        this.toggleMarkAsRead(true);
    }

    public markAsUnread(): void {
        this.toggleMarkAsRead(false);
    }

    public isMarkedRead(): boolean {
        return this.isRead;
    }

    private applyReadState(isRead: boolean): void {
        if (!this.bar) return;

        // Apply shared classes programmatically (including .read-receipt-applied)
        this.bar.classList.toggle('read-receipt-applied', isRead);
        this.bar.classList.toggle('is-read', isRead);
        this.bar.classList.toggle('notice-seen-dimmed', isRead);

        if (this.markReadBtn) {
            this.markReadBtn.setAttribute('aria-pressed', String(isRead));
            this.markReadBtn.classList.add('notice-read-receipt');
            this.markReadBtn.classList.toggle('read-receipt-applied', isRead);
            this.markReadBtn.classList.toggle('is-read', isRead);
            this.markReadBtn.classList.toggle('is-unread', !isRead);

            const icon = this.markReadBtn.querySelector('i');
            const textSpan = this.markReadBtn.querySelector('.mark-read-text, .action-btn-text');

            if (isRead) {
                this.markReadBtn.title = 'Announcement marked as read (Click to unmark)';
                this.markReadBtn.setAttribute('data-tooltip', 'Marked read (click to unmark)');
                this.markReadBtn.setAttribute('aria-label', 'Announcement marked as read');
                if (icon) icon.className = 'bi bi-check-circle-fill';
                if (textSpan) textSpan.textContent = 'Read';
            } else {
                this.markReadBtn.title = 'Mark this announcement as read (persists across visits)';
                this.markReadBtn.setAttribute('data-tooltip', 'Mark as read');
                this.markReadBtn.setAttribute('aria-label', 'Mark this announcement as read');
                if (icon) icon.className = 'bi bi-check2';
                if (textSpan) textSpan.textContent = 'Mark as read';
            }
        }
    }

    /**
     * Clears all announcement-related localStorage (dismissals & read marks)
     */
    public static clearAllStorage(): void {
        try {
            announcementState.clearAllReadStates();

            const keys = [
                'announcement_dismissed',
                'Interview_announcement_dismissed',
                'sjccc_last_seen_urgent_notice_id',
                'sjccc_last_visit_timestamp',
                STORAGE_KEYS.INTERVIEW_ANNOUNCEMENT_DISMISSED,
                STORAGE_KEYS.ANNOUNCEMENT_DISMISSED
            ];
            keys.forEach(k => localStorage.removeItem(k));

            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (key && (key.startsWith('sjccc_notice_') || key.includes('announcement'))) {
                    localStorage.removeItem(key);
                }
            }
        } catch {
            // Storage quota/privacy
        }
    }

    /**
     * Sets the visual priority indicator ('urgent' | 'important' | 'info')
     */
    public setPriority(priority: AnnouncementPriority): void {
        this.currentPriority = priority;
        if (!this.bar) return;

        this.bar.setAttribute('data-priority', priority);
        this.bar.classList.remove('priority-urgent', 'priority-important', 'priority-info');
        this.bar.classList.add(`priority-${priority}`);

        if (this.priorityEl) {
            this.priorityEl.className = `announcement-priority priority-${priority}`;
            this.priorityEl.setAttribute('data-priority', priority);

            const icon = this.priorityEl.querySelector('.priority-icon');
            const label = this.priorityEl.querySelector('.priority-label');

            let iconClass = 'bi bi-patch-exclamation-fill';
            let labelText = 'Important';

            if (priority === 'urgent') {
                iconClass = 'bi bi-exclamation-triangle-fill';
                labelText = 'Urgent';
                this.priorityEl.setAttribute('aria-label', 'Priority: Urgent Notice');
            } else if (priority === 'important') {
                iconClass = 'bi bi-patch-exclamation-fill';
                labelText = 'Important';
                this.priorityEl.setAttribute('aria-label', 'Priority: Important Notice');
            } else {
                iconClass = 'bi bi-info-circle-fill';
                labelText = 'General';
                this.priorityEl.setAttribute('aria-label', 'Priority: General Information');
            }

            if (icon) icon.className = `${iconClass} priority-icon`;
            if (label) label.textContent = labelText;
        }

        this.scheduleLayoutUpdate();
    }

    public getPriority(): AnnouncementPriority {
        return this.currentPriority;
    }

    /**
     * Toggles the expandable message content ("Read more" / "Read less")
     */
    public toggleReadMore(forceState?: boolean): void {
        if (!this.bar) return;

        this.isExpanded = forceState !== undefined ? forceState : !this.isExpanded;
        this.bar.classList.toggle('is-expanded', this.isExpanded);

        if (this.moreContent) {
            if (this.isExpanded) {
                this.moreContent.removeAttribute('hidden');
            } else {
                this.moreContent.setAttribute('hidden', '');
            }
        }

        if (this.toggleBtn) {
            this.toggleBtn.setAttribute('aria-expanded', String(this.isExpanded));
            const textSpan = this.toggleBtn.querySelector('.toggle-text');
            const icon = this.toggleBtn.querySelector('i');

            if (this.isExpanded) {
                if (textSpan) textSpan.textContent = 'Read less';
                if (icon) icon.className = 'bi bi-chevron-up';
            } else {
                if (textSpan) textSpan.textContent = 'Read more';
                if (icon) icon.className = 'bi bi-chevron-down';
            }
        }

        this.syncTickerSpeed();
        this.scheduleLayoutUpdate();
    }

    /**
     * Checks localStorage to see if the dismissal record is valid and unexpired.
     */
    private checkIfDismissed(): boolean {
        const raw = localStorage.getItem(this.storageKey);
        if (!raw) return false;

        try {
            let hiddenUntil: number;
            let storedId: string | null = null;

            if (raw.startsWith('{')) {
                const parsed = JSON.parse(raw) as StoredDismissalRecord;
                hiddenUntil = parsed.hiddenUntil;
                storedId = parsed.noticeId;
            } else {
                hiddenUntil = parseInt(raw, 10);
            }

            if (storedId && storedId !== this.announcementId) {
                localStorage.removeItem(this.storageKey);
                return false;
            }

            if (!isNaN(hiddenUntil) && Date.now() < hiddenUntil) {
                return true;
            }
        } catch {
            // Malformed data
        }

        localStorage.removeItem(this.storageKey);
        return false;
    }

    /**
     * Gracefully dismisses the bar with smooth slide up & layout variable interpolation
     */
    public dismiss(permanent = true): void {
        if (!this.bar || this.isCurrentlyDismissed) return;

        this.isCurrentlyDismissed = true;

        if (permanent) {
            const record: StoredDismissalRecord = {
                hiddenUntil: Date.now() + this.dismissDurationMs,
                noticeId: this.announcementId,
            };
            localStorage.setItem(this.storageKey, JSON.stringify(record));
        }

        this.bar.classList.add('dismissing');
        this.bar.setAttribute('aria-hidden', 'true');

        const currentHeight = this.bar.offsetHeight;
        const startTime = performance.now();
        const duration = 320;

        const animateCollapse = (time: number) => {
            const elapsed = time - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const interpolatedHeight = Math.max(0, currentHeight * (1 - eased));

            document.documentElement.style.setProperty('--bar-height', `${interpolatedHeight.toFixed(1)}px`);

            if (progress < 1) {
                requestAnimationFrame(animateCollapse);
            } else {
                this.finalizeDismissal();
            }
        };

        requestAnimationFrame(animateCollapse);
    }

    private finalizeDismissal(): void {
        if (!this.bar) return;

        this.bar.classList.remove('dismissing');
        this.bar.classList.add('dismissed');
        document.documentElement.style.setProperty('--bar-height', '0px');

        this.closeBtn?.removeEventListener('click', this.boundDismiss);
        this.bar.removeEventListener('keydown', this.boundKeydown);
        this.toggleBtn?.removeEventListener('click', this.boundToggleReadMore);
        this.markReadBtn?.removeEventListener('click', this.boundToggleMarkAsRead);
        this.bar.removeEventListener('click', this.boundBarTap);
        this.bar.removeEventListener('mouseenter', this.boundBarMouseEnter);
        this.bar.removeEventListener('mouseleave', this.boundBarMouseLeave);
        this.bar.removeEventListener('focusin', this.boundBarFocusIn);
        this.bar.removeEventListener('focusout', this.boundBarFocusOut);
        this.progressTrackEl?.removeEventListener('mouseenter', this.boundProgressMouseEnter);
        this.progressTrackEl?.removeEventListener('mouseleave', this.boundProgressMouseLeave);
        document.removeEventListener('pointerdown', this.boundOutsidePointer);
        this.stopTickerProgressLoop();

        this.scheduleLayoutUpdate();
        this.onDismiss?.();
    }

    private hideBarInstantly(): void {
        if (!this.bar) return;
        this.isCurrentlyDismissed = true;
        this.stopTickerProgressLoop();
        this.bar.classList.add('dismissed');
        this.bar.setAttribute('aria-hidden', 'true');
        document.documentElement.style.setProperty('--bar-height', '0px');
    }

    /**
     * Shows the announcement bar programmatically
     */
    public show(): void {
        if (!this.bar) return;
        this.isCurrentlyDismissed = false;
        this.bar.classList.remove('dismissed', 'dismissing');
        this.bar.removeAttribute('aria-hidden');
        this.bindEvents();
        this.startTickerProgressLoop();
        this.scheduleLayoutUpdate();
        this.onShow?.();
    }

    /**
     * Clears dismissal record from localStorage and displays the bar
     */
    public resetDismissal(): void {
        localStorage.removeItem(this.storageKey);
        this.show();
    }

    public isDismissed(): boolean {
        return this.isCurrentlyDismissed;
    }

    public isMessageExpanded(): boolean {
        return this.isExpanded;
    }

    /**
     * Dynamically updates the announcement text, date, and details
     */
    public updateMessage(title: string, dateText?: string, moreDetails?: string): void {
        if (!this.bar) return;

        const titleEl = this.bar.querySelector('.announcement-bar__message:not(.announcement-bar__ticker-clone) .announcement-bar__title');
        const dateEl = this.bar.querySelector('.announcement-bar__message:not(.announcement-bar__ticker-clone) .announcement-bar__date');

        if (titleEl) titleEl.textContent = title;
        if (dateEl && dateText) dateEl.textContent = dateText;
        if (this.moreContent && moreDetails) {
            this.moreContent.textContent = moreDetails;
        }

        this.setupBroadcastTicker();
        this.scheduleLayoutUpdate();
    }

    /**
     * Opens the past announcements modal programmatically
     */
    public openPastAnnouncements(): void {
        this.pastModal?.open();
    }

    private scheduleLayoutUpdate(): void {
        if (this.rAFId) cancelAnimationFrame(this.rAFId);
        this.rAFId = requestAnimationFrame(() => this.boundUpdateLayout());
    }

    private updateLayout(): void {
        const root = document.documentElement;

        const headerHeight = this.header?.offsetHeight ?? 0;
        const isDismissed = this.bar?.classList.contains('dismissed') || this.isCurrentlyDismissed;
        const barHeight = isDismissed || !this.bar ? 0 : this.bar.offsetHeight;

        if (this.header) {
            root.style.setProperty('--header-height', `${headerHeight}px`);
        }
        root.style.setProperty('--bar-height', `${barHeight}px`);
    }

    private observeSizeChanges(): void {
        if (typeof ResizeObserver === 'undefined') return;

        this.resizeObserver = new ResizeObserver(() => this.scheduleLayoutUpdate());
        if (this.header) this.resizeObserver.observe(this.header);
        if (this.bar) this.resizeObserver.observe(this.bar);
    }

    public destroy(): void {
        this.unsubscribeState?.();
        this.unsubscribeNoticeRead?.();
        this.resizeObserver?.disconnect();
        window.removeEventListener('load', this.boundUpdateLayout);
        window.removeEventListener('themechange', this.boundUpdateLayout);
        this.closeBtn?.removeEventListener('click', this.boundDismiss);
        this.bar?.removeEventListener('keydown', this.boundKeydown);
        this.toggleBtn?.removeEventListener('click', this.boundToggleReadMore);
        this.markReadBtn?.removeEventListener('click', this.boundToggleMarkAsRead);
        this.bar?.removeEventListener('click', this.boundBarTap);
        this.bar?.removeEventListener('mouseenter', this.boundBarMouseEnter);
        this.bar?.removeEventListener('mouseleave', this.boundBarMouseLeave);
        this.bar?.removeEventListener('focusin', this.boundBarFocusIn);
        this.bar?.removeEventListener('focusout', this.boundBarFocusOut);
        this.progressTrackEl?.removeEventListener('mouseenter', this.boundProgressMouseEnter);
        this.progressTrackEl?.removeEventListener('mouseleave', this.boundProgressMouseLeave);
        document.removeEventListener('pointerdown', this.boundOutsidePointer);
        this.stopTickerProgressLoop();
        if (this.rAFId) cancelAnimationFrame(this.rAFId);
        if (this.dismissTimer) clearTimeout(this.dismissTimer);
        this.pastModal?.destroy();
    }
}
