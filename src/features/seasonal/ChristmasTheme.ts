/**
 * ============================================================================
 * SJCCC – Automatic Seasonal Christmas Theme
 * (src/features/seasonal/ChristmasTheme.ts)
 *
 * Brings a warm, joyful Catholic Christmas atmosphere to SJCCC Mbengwi
 * automatically throughout December and the first week of January
 * (Dec 1 – Jan 7 inclusive), shutting off automatically on January 8.
 *
 * - Pure testable date gate (`isChristmasSeason`) with optional
 *   `?christmas=on|off` URL preview override (never mutates user prefs).
 * - Respects `prefers-reduced-motion` and `PerformanceManager` lite mode.
 * - Includes an accessible, persistent toggle to pause/resume snowfall.
 * ============================================================================
 */

import { STORAGE_KEYS } from '../../core/storage/storageKeys.ts';
import { performanceManager } from '../../core/performance/PerformanceManager.ts';
import type { PerformanceCapabilities } from '../../core/performance/performanceTypes.ts';

export interface ChristmasGreeting {
    badge: string;
    headline: string;
    message: string;
    footer: string;
}

export interface ChristmasThemeOptions {
    date?: Date;
    search?: string;
    page?: 'home' | 'prospectus';
}

const STAR_ICON_SVG = `
<svg class="christmas-star-svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
  <path d="M12 1.8l2.5 7.2 7.7.6-5.9 4.9 1.9 7.7L12 17.9 5.8 22.2l1.9-7.7-5.9-4.9 7.7-.6L12 1.8z"/>
</svg>`.trim();

const HOLLY_ICON_SVG = `
<svg class="christmas-holly-svg" width="18" height="14" viewBox="0 0 36 28" fill="none" aria-hidden="true" focusable="false">
  <path d="M17 16C12 9 6 7 2 10c2 5 1 9 5 12 4 2 8-1 10-6z" fill="#1e6f4c"/>
  <path d="M19 16c5-7 11-9 15-6-2 5-1 9-5 12-4 2-8-1-10-6z" fill="#18593d"/>
  <circle cx="18" cy="17" r="3.4" fill="#c82337"/>
  <circle cx="14.5" cy="19.5" r="2.6" fill="#a81b2d"/>
  <circle cx="21.5" cy="19.5" r="2.6" fill="#e03a4f"/>
</svg>`.trim();

const CHRISTMAS_CAP_SVG = `
<svg class="christmas-cap-svg" viewBox="0 0 64 52" fill="none" aria-hidden="true" focusable="false">
  <path d="M10 34C12 16 25 6 40 7c8 .6 15 5 18 14-5-2-9-2-13 0 2 5 2 10 2 13H10z" fill="#d91e2e"/>
  <path d="M12 33C15 17 26 9 39 9c5 .3 9 2 12 5-7 0-14 4-18 11-4 4-6 6-7 8H12z" fill="#ef3340" opacity=".45"/>
  <path d="M40 7c9 1 16 7 18 15" stroke="#a8121f" stroke-width="2" stroke-linecap="round"/>
  <rect x="6" y="32" width="46" height="11" rx="5.5" fill="#ffffff"/>
  <rect x="8" y="39" width="42" height="3" rx="1.5" fill="#e5e9f0"/>
  <circle cx="56" cy="23" r="6" fill="#ffffff"/>
  <circle cx="55" cy="22" r="2.2" fill="#f7f9fc"/>
</svg>`.trim();

const CHRISTMAS_BELL_SVG = `
<svg class="christmas-bell-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
  <path d="M12 3a6 6 0 0 0-6 6v4.2L4.2 16a1 1 0 0 0 .8 1.6h14a1 1 0 0 0 .8-1.6L18 13.2V9a6 6 0 0 0-6-6z" fill="#f8d24c"/>
  <path d="M9.5 18a2.5 2.5 0 0 0 5 0h-5z" fill="#c99518"/>
  <circle cx="12" cy="2.5" r="1.4" fill="#e52d3e"/>
</svg>`.trim();

const CHRISTMAS_GIFT_SVG = `
<svg class="christmas-gift-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
  <rect x="3" y="9" width="18" height="12" rx="2" fill="#d91e2e"/>
  <rect x="2" y="6" width="20" height="4.5" rx="1.2" fill="#ef3340"/>
  <rect x="10.5" y="6" width="3" height="15" fill="#f8d24c"/>
  <rect x="3" y="13" width="18" height="2.4" fill="#f8d24c"/>
  <path d="M12 6c-1.5-3-5-3-5-1s3 1 5 1zm0 0c1.5-3 5-3 5-1s-3 1-5 1z" stroke="#f8d24c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`.trim();

const SNOWFLAKE_GLYPHS = ['•', '✦', '❄', '•', '·', '✦'] as const;

export const PRINCIPAL_CHRISTMAS_CARD_PATH = '/assets/ChristmasCard.jpg';
export const PRINCIPAL_CHRISTMAS_CARD_DOWNLOAD_NAME = 'SJCCC-Christmas-Card-2027.jpg';

export interface ChristmasCardShareData {
    title: string;
    text: string;
    url: string;
    whatsappUrl: string;
    smsUrl: string;
    copyText: string;
}

/**
 * Builds canonical share links and text for WhatsApp, SMS, and native Web Share.
 */
export function buildChristmasCardShareData(origin?: string): ChristmasCardShareData {
    const safeOrigin =
        origin ??
        (typeof window !== 'undefined' && window.location?.origin
            ? window.location.origin
            : 'https://saintjosephcollege.vercel.app');
    const normalizedOrigin = safeOrigin.replace(/\/$/, '');
    const url = `${normalizedOrigin}${PRINCIPAL_CHRISTMAS_CARD_PATH}`;
    const title = 'SJCCC Christmas Card · 2027';
    const text =
        "Merry Christmas & Blessed New Year 2027 from Rev. Father Joseph Gael and St. Joseph's Catholic Comprehensive College, Mbengwi!";
    const combined = `${text}\n\nView card: ${url}`;
    const encoded = encodeURIComponent(combined);
    return {
        title,
        text,
        url,
        whatsappUrl: `https://wa.me/?text=${encoded}`,
        smsUrl: `sms:?body=${encoded}`,
        copyText: combined,
    };
}

/**
 * Determines whether the seasonal Christmas theme should be active.
 * Automatically active from December 1 through January 7 inclusive,
 * stopping strictly after the first week of January (Jan 8 – Nov 30).
 *
 * Optional URL override (`?christmas=on|off`) allows previewing anytime.
 */
export function isChristmasSeason(date: Date = new Date(), search: string = ''): boolean {
    if (search) {
        try {
            const params = new URLSearchParams(search);
            const override = params.get('christmas')?.trim().toLowerCase();
            if (override === 'on' || override === 'true' || override === '1') {
                return true;
            }
            if (override === 'off' || override === 'false' || override === '0') {
                return false;
            }
        } catch {
            // Ignore malformed query strings and fall through to date gate
        }
    }

    const month = date.getMonth(); // 0 = Jan, 11 = Dec
    const day = date.getDate();    // 1..31

    if (month === 11) {
        return true; // December 1–31
    }
    if (month === 0 && day >= 1 && day <= 7) {
        return true; // January 1–7 (first week of January)
    }
    return false;
}

/**
 * Returns warm, institutional Catholic Christmas copy tailored to the date.
 */
export function getChristmasGreeting(date: Date = new Date()): ChristmasGreeting {
    const month = date.getMonth();
    const day = date.getDate();
    const upcomingYear = month === 11 ? date.getFullYear() + 1 : date.getFullYear();

    if (month === 0 && day >= 1 && day <= 7) {
        return {
            badge: `Blessed New Year ${upcomingYear}`,
            headline: `Peace, Love & Epiphany Blessings`,
            message: `Wishing every SJCCC student, parent, and staff member a joyful start to ${upcomingYear} filled with grace, wisdom, and God's love.`,
            footer: `May the light of Christ guide our St. Joseph's family throughout ${upcomingYear}.`,
        };
    }

    if (month === 11 && day >= 24 && day <= 26) {
        return {
            badge: 'Merry Christmas',
            headline: `Wishing You the Love of Christmas`,
            message: `From our family at St. Joseph's Catholic Comprehensive College, may Christ's peace, warmth, and joy embrace every student and home.`,
            footer: `Merry Christmas & a Blessed New Year ${upcomingYear} from SJCCC Mbengwi.`,
        };
    }

    return {
        badge: 'Season of Love & Joy',
        headline: `Warm Christmas Wishes from SJCCC`,
        message: `Celebrating faith, brotherhood, and kindness this Christmas. Wishing all our students, parents, and alumni peace and love heading into ${upcomingYear}.`,
        footer: `Sending Christmas love, gratitude, and blessings for a bright New Year ${upcomingYear}.`,
    };
}

export class ChristmasTheme {
    private active = false;
    private snowLayer: HTMLElement | null = null;
    private garlandEl: HTMLElement | null = null;
    private logoCapEl: HTMLElement | null = null;
    private heroCardEl: HTMLElement | null = null;
    private footerCardEl: HTMLElement | null = null;
    private principalCardSectionEl: HTMLElement | null = null;
    private cardModalEl: HTMLElement | null = null;
    private cardModalTriggerEl: HTMLElement | null = null;
    private cardModalKeydownHandler: ((event: KeyboardEvent) => void) | null = null;
    private cardZoom = 1;
    private prevBodyOverflow = '';
    private toggleBtnEl: HTMLButtonElement | null = null;
    private perfUnsubscribe: (() => void) | null = null;
    private reducedMotionMedia: MediaQueryList | null = null;
    private reducedMotionHandler: (() => void) | null = null;
    private effectsEnabled = true;
    private readonly now: Date;
    private readonly search: string;
    private readonly page: 'home' | 'prospectus';

    constructor(options: ChristmasThemeOptions = {}) {
        this.now = options.date ?? new Date();
        this.search = options.search ?? (typeof window !== 'undefined' ? window.location.search : '');
        this.page = options.page ?? 'home';
        this.init();
    }

    public isActive(): boolean {
        return this.active;
    }

    public areEffectsEnabled(): boolean {
        return this.effectsEnabled;
    }

    private readEffectsPreference(): boolean {
        try {
            const saved = window.localStorage?.getItem(STORAGE_KEYS.CHRISTMAS_EFFECTS);
            if (saved === 'off') return false;
            if (saved === 'on') return true;
        } catch {
            // Storage unavailable
        }
        return true;
    }

    private saveEffectsPreference(enabled: boolean): void {
        try {
            window.localStorage?.setItem(STORAGE_KEYS.CHRISTMAS_EFFECTS, enabled ? 'on' : 'off');
        } catch {
            // Storage unavailable
        }
    }

    private prefersReducedMotion(): boolean {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return false;
        }
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    private init(): void {
        if (typeof document === 'undefined' || typeof window === 'undefined') return;

        if (!isChristmasSeason(this.now, this.search)) {
            this.cleanupDomMarkers();
            return;
        }

        this.active = true;
        this.effectsEnabled = this.readEffectsPreference();

        const root = document.documentElement;
        root.classList.add('christmas-season');
        root.setAttribute('data-season', 'christmas');

        const greeting = getChristmasGreeting(this.now);
        this.mountGarland();
        this.mountLogoCap();
        this.mountHeroGreeting(greeting);
        this.mountPrincipalCardSection();
        this.mountFooterBlessing(greeting);
        // React to PerformanceManager profile shifts (subscribe invokes immediately with current capabilities)
        this.perfUnsubscribe = performanceManager.subscribe((capabilities) => {
            this.syncSnowLayer(capabilities);
        });

        // React to OS reduced-motion preference changes live
        if (typeof window.matchMedia === 'function') {
            this.reducedMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
            this.reducedMotionHandler = () => {
                this.syncSnowLayer(performanceManager.getCapabilities());
            };
            if (typeof this.reducedMotionMedia.addEventListener === 'function') {
                this.reducedMotionMedia.addEventListener('change', this.reducedMotionHandler);
            }
        }
    }

    private mountGarland(): void {
        const header = document.getElementById('mainHeader') || document.querySelector<HTMLElement>('header');
        if (!header || header.querySelector('.christmas-garland')) return;

        const garland = document.createElement('div');
        garland.className = 'christmas-garland';
        garland.setAttribute('aria-hidden', 'true');

        const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
        const bulbCount = isMobile ? 12 : 24;
        const colors = ['gold', 'red', 'green', 'warm'];

        for (let i = 0; i < bulbCount; i++) {
            const bulb = document.createElement('span');
            const color = colors[i % colors.length];
            bulb.className = `christmas-bulb christmas-bulb--${color}`;
            bulb.style.setProperty('--bulb-delay', `${(i * 0.28).toFixed(2)}s`);
            garland.appendChild(bulb);
        }

        header.appendChild(garland);
        this.garlandEl = garland;
    }

    private mountLogoCap(): void {
        const logoBadge = document.querySelector<HTMLElement>('#mainHeader .logo-icon, header .logo-icon');
        if (!logoBadge || logoBadge.querySelector('.christmas-logo-cap')) return;

        logoBadge.classList.add('has-christmas-cap');
        const cap = document.createElement('span');
        cap.className = 'christmas-logo-cap';
        cap.setAttribute('aria-hidden', 'true');
        cap.innerHTML = CHRISTMAS_CAP_SVG;
        logoBadge.appendChild(cap);
        this.logoCapEl = cap;
    }

    private mountHeroGreeting(greeting: ChristmasGreeting): void {
        if (document.getElementById('christmasGreetingCard')) return;

        const card = document.createElement('div');
        card.id = 'christmasGreetingCard';
        card.className = this.page === 'prospectus'
            ? 'christmas-greeting-card christmas-greeting-card--prospectus'
            : 'christmas-greeting-card';
        card.setAttribute('role', 'region');
        card.setAttribute('aria-label', 'Seasonal Christmas greeting');

        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.id = 'christmasCardHeroPreview';
        previewBtn.className = 'christmas-greeting-card__thumb';
        previewBtn.setAttribute('aria-label', 'Preview and open the Christmas Card');
        previewBtn.innerHTML = `<span class="christmas-thumb-cap" aria-hidden="true">${CHRISTMAS_CAP_SVG}</span><img src="${PRINCIPAL_CHRISTMAS_CARD_PATH}" alt="Christmas Card preview" loading="eager" decoding="async" />`;
        previewBtn.addEventListener('click', () => {
            this.openCardModal(previewBtn);
        });

        const contentWrap = document.createElement('div');
        contentWrap.className = 'christmas-greeting-card__body';

        const row = document.createElement('div');
        row.className = 'christmas-greeting-card__top';

        const badge = document.createElement('span');
        badge.className = 'christmas-greeting-card__badge';
        badge.innerHTML = `${STAR_ICON_SVG}<span>${this.escapeText(greeting.badge)}</span>`;

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'christmas-snow-toggle';
        toggleBtn.id = 'christmasSnowToggle';
        toggleBtn.setAttribute('aria-label', this.effectsEnabled ? 'Pause falling snow' : 'Show falling snow');
        toggleBtn.setAttribute('aria-pressed', String(!this.effectsEnabled));
        toggleBtn.innerHTML = this.effectsEnabled
            ? '<i class="bi bi-snow" aria-hidden="true"></i><span>Snow On</span>'
            : '<i class="bi bi-snow2" aria-hidden="true"></i><span>Snow Off</span>';

        toggleBtn.addEventListener('click', () => {
            this.toggleEffects();
        });

        const cardBtn = document.createElement('button');
        cardBtn.type = 'button';
        cardBtn.className = 'christmas-card-hero-btn';
        cardBtn.id = 'christmasCardHeroBtn';
        cardBtn.setAttribute('aria-label', 'Open the Christmas Card');
        cardBtn.innerHTML = '<i class="bi bi-envelope-heart" aria-hidden="true"></i><span>Christmas Card</span>';
        cardBtn.addEventListener('click', () => {
            this.openCardModal(cardBtn);
        });

        row.appendChild(badge);
        row.appendChild(cardBtn);
        row.appendChild(toggleBtn);

        const body = document.createElement('p');
        body.className = 'christmas-greeting-card__message';
        body.innerHTML = `<strong>${this.escapeText(greeting.headline)}</strong><span class="christmas-greeting-card__message-detail"> — ${this.escapeText(greeting.message)}</span>`;

        contentWrap.appendChild(row);
        contentWrap.appendChild(body);
        card.appendChild(previewBtn);
        card.appendChild(contentWrap);

        this.toggleBtnEl = toggleBtn;

        if (this.page === 'home') {
            const schoolHeader = document.querySelector('#heroSection .school-header');
            if (schoolHeader) {
                schoolHeader.appendChild(card);
                this.heroCardEl = card;
                return;
            }
        } else {
            const explicitMasthead = document.querySelector('.prospectus-hero__content, .hero-inner');
            if (explicitMasthead) {
                explicitMasthead.insertBefore(card, explicitMasthead.firstChild);
                this.heroCardEl = card;
                return;
            }
            const mainEl = document.querySelector('main');
            if (mainEl && mainEl.parentNode) {
                mainEl.parentNode.insertBefore(card, mainEl);
                this.heroCardEl = card;
                return;
            }
        }
    }

    private mountPrincipalCardSection(): void {
        if (this.page !== 'home') return;
        if (document.getElementById('principalChristmasCardSection')) return;

        const aboutSection = document.getElementById('about');
        const heroSection = document.getElementById('heroSection');
        if (!aboutSection && !heroSection) return;

        const section = document.createElement('section');
        section.id = 'principalChristmasCardSection';
        section.className = 'principal-xmas-section';
        section.setAttribute('aria-labelledby', 'principalXmasTitle');

        section.innerHTML = `
          <div class="principal-xmas-inner">
            <div class="principal-xmas-media">
              <button
                type="button"
                class="principal-xmas-frame"
                id="principalChristmasCardTrigger"
                aria-label="Enlarge the Christmas Card"
              >
                <img
                  src="${PRINCIPAL_CHRISTMAS_CARD_PATH}"
                  alt="Official 2027 Christmas Card from Rev. Father Joseph Gael, Principal of St. Joseph Catholic Comprehensive College, Mbengwi"
                  class="principal-xmas-image"
                  loading="lazy"
                  decoding="async"
                />
                <span class="principal-xmas-zoom-hint" aria-hidden="true">
                  <i class="bi bi-arrows-fullscreen"></i>
                  <span>Tap to Enlarge</span>
                </span>
              </button>
            </div>
            <div class="principal-xmas-content">
              <div class="principal-xmas-eyebrow">
                <span class="principal-xmas-cap" aria-hidden="true">${CHRISTMAS_CAP_SVG}</span>
                <span>Official Seasonal Greeting · 2026 / 2027</span>
                ${CHRISTMAS_BELL_SVG}
              </div>
              <h2 class="principal-xmas-title" id="principalXmasTitle">
                Christmas Card
              </h2>
              <blockquote class="principal-xmas-scripture">
                “For today in the town of David a Saviour has been born for you; he is Christ the Lord.”
                <cite>Luke 2:11</cite>
              </blockquote>
              <p class="principal-xmas-copy">
                To our dear students, parents, and guardians: may this season renew your hope,
                strengthen your faith, and inspire you to strive for academic excellence, good conduct,
                and a brighter future.
              </p>
              <div class="principal-xmas-signature">
                <strong>Rev. Father Joseph Gael</strong>
                <span>Principal · St. Joseph Catholic Comprehensive College, Mbengwi</span>
              </div>
              <div class="principal-xmas-actions">
                <button type="button" class="principal-xmas-btn principal-xmas-btn--primary" id="christmasCardOpenBtn">
                  <i class="bi bi-arrows-fullscreen" aria-hidden="true"></i>
                  <span>View Christmas Card</span>
                </button>
                <button
                  type="button"
                  class="principal-xmas-btn principal-xmas-btn--share"
                  id="christmasCardShareBtn"
                  aria-expanded="false"
                  aria-controls="christmasCardShareTray"
                >
                  <i class="bi bi-share" aria-hidden="true"></i>
                  <span>Share Card</span>
                </button>
                <a
                  class="principal-xmas-btn principal-xmas-btn--secondary"
                  href="${PRINCIPAL_CHRISTMAS_CARD_PATH}"
                  download="${PRINCIPAL_CHRISTMAS_CARD_DOWNLOAD_NAME}"
                >
                  <i class="bi bi-download" aria-hidden="true"></i>
                  <span>Save Card</span>
                </a>
              </div>
              <div class="xmas-share-tray" id="christmasCardShareTray" hidden></div>
            </div>
          </div>
        `;

        if (aboutSection && aboutSection.parentNode) {
            aboutSection.parentNode.insertBefore(section, aboutSection);
        } else if (heroSection && heroSection.parentNode) {
            heroSection.parentNode.insertBefore(section, heroSection.nextSibling);
        }

        const frameBtn = section.querySelector<HTMLButtonElement>('#principalChristmasCardTrigger');
        const openBtn = section.querySelector<HTMLButtonElement>('#christmasCardOpenBtn');
        const shareBtn = section.querySelector<HTMLButtonElement>('#christmasCardShareBtn');
        const shareTray = section.querySelector<HTMLElement>('#christmasCardShareTray');
        frameBtn?.addEventListener('click', () => this.openCardModal(frameBtn));
        openBtn?.addEventListener('click', () => this.openCardModal(openBtn));
        if (shareBtn && shareTray) {
            this.populateShareTray(shareTray);
            shareBtn.addEventListener('click', () => {
                void this.handleShareCard(shareBtn, shareTray);
            });
        }

        this.principalCardSectionEl = section;
    }

    private populateShareTray(tray: HTMLElement): void {
        if (tray.childElementCount > 0) return;
        const shareData = buildChristmasCardShareData();

        const waLink = document.createElement('a');
        waLink.className = 'xmas-share-chip xmas-share-chip--whatsapp';
        waLink.href = shareData.whatsappUrl;
        waLink.target = '_blank';
        waLink.rel = 'noopener noreferrer';
        waLink.innerHTML = '<i class="bi bi-whatsapp" aria-hidden="true"></i><span>WhatsApp</span>';

        const smsLink = document.createElement('a');
        smsLink.className = 'xmas-share-chip xmas-share-chip--sms';
        smsLink.href = shareData.smsUrl;
        smsLink.innerHTML = '<i class="bi bi-chat-dots" aria-hidden="true"></i><span>SMS</span>';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'xmas-share-chip xmas-share-chip--copy';
        copyBtn.setAttribute('data-copy-share', 'true');
        copyBtn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i><span>Copy</span>';

        const status = document.createElement('span');
        status.className = 'xmas-share-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');

        copyBtn.addEventListener('click', () => {
            void this.copyShareText(shareData.copyText, status, copyBtn);
        });

        tray.appendChild(waLink);
        tray.appendChild(smsLink);
        tray.appendChild(copyBtn);
        tray.appendChild(status);
    }

    private async copyShareText(text: string, statusEl: HTMLElement, btn: HTMLButtonElement): Promise<void> {
        let copied = false;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                copied = true;
            }
        } catch {
            copied = false;
        }

        if (!copied) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', 'true');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                copied = document.execCommand('copy');
                ta.remove();
            } catch {
                copied = false;
            }
        }

        const label = btn.querySelector('span');
        if (copied) {
            statusEl.textContent = 'Copied for sharing!';
            if (label) label.textContent = 'Copied';
        } else {
            statusEl.textContent = 'Tap WhatsApp or SMS to share.';
        }
        window.setTimeout(() => {
            if (label) label.textContent = 'Copy';
            statusEl.textContent = '';
        }, 2500);
    }

    public async handleShareCard(triggerBtn: HTMLButtonElement, trayEl: HTMLElement): Promise<'native' | 'fallback' | 'cancelled'> {
        const shareData = buildChristmasCardShareData();
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;

        if (nav && typeof nav.share === 'function') {
            // Try sharing the actual card image file when supported (modern Android Chrome / Safari)
            if (typeof nav.canShare === 'function' && typeof File === 'function' && typeof fetch === 'function') {
                try {
                    const response = await fetch(PRINCIPAL_CHRISTMAS_CARD_PATH);
                    if (response.ok) {
                        const blob = await response.blob();
                        const cardFile = new File([blob], PRINCIPAL_CHRISTMAS_CARD_DOWNLOAD_NAME, {
                            type: blob.type || 'image/jpeg',
                        });
                        if (nav.canShare({ files: [cardFile] })) {
                            await nav.share({
                                files: [cardFile],
                                title: shareData.title,
                                text: shareData.text,
                            });
                            return 'native';
                        }
                    }
                } catch (err) {
                    if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError') {
                        return 'cancelled';
                    }
                    // Fall through to link/text Web Share
                }
            }

            try {
                await nav.share({
                    title: shareData.title,
                    text: shareData.text,
                    url: shareData.url,
                });
                return 'native';
            } catch (err) {
                if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError') {
                    return 'cancelled';
                }
            }
        }

        // Toggle inline WhatsApp / SMS / Copy fallback tray (zero window.open / window.alert)
        this.populateShareTray(trayEl);
        const nextOpen = trayEl.hidden;
        trayEl.hidden = !nextOpen;
        triggerBtn.setAttribute('aria-expanded', String(nextOpen));
        return 'fallback';
    }

    public openCardModal(triggerEl?: HTMLElement | null): void {
        if (!this.active) return;

        if (!this.cardModalEl) {
            this.buildCardModal();
        }
        const modal = this.cardModalEl;
        if (!modal) return;

        if (!modal.hidden) return;

        this.cardModalTriggerEl = triggerEl ?? (document.activeElement as HTMLElement | null);
        this.prevBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        this.setCardZoom(1);

        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        document.documentElement.classList.add('christmas-card-modal-open');

        // Double-frame ensures CSS transition plays smoothly
        requestAnimationFrame(() => {
            modal.classList.add('is-open');
        });

        const closeBtn = modal.querySelector<HTMLButtonElement>('.christmas-card-modal__close');
        closeBtn?.focus({ preventScroll: true });

        this.cardModalKeydownHandler = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                this.closeCardModal();
            } else if (event.key === '+' || event.key === '=') {
                event.preventDefault();
                this.setCardZoom(this.cardZoom + 0.5);
            } else if (event.key === '-') {
                event.preventDefault();
                this.setCardZoom(this.cardZoom - 0.5);
            } else if (event.key === '0') {
                event.preventDefault();
                this.setCardZoom(1);
            }
        };
        document.addEventListener('keydown', this.cardModalKeydownHandler);
    }

    public setCardZoom(nextZoom: number): void {
        const clamped = Math.max(1, Math.min(2.5, Math.round(nextZoom * 100) / 100));
        this.cardZoom = clamped;

        const modal = this.cardModalEl;
        if (!modal) return;

        const img = modal.querySelector<HTMLImageElement>('.christmas-card-modal__image');
        const readout = modal.querySelector<HTMLElement>('.christmas-card-modal__zoom-level');
        const zoomOutBtn = modal.querySelector<HTMLButtonElement>('[data-zoom-action="out"]');
        const zoomInBtn = modal.querySelector<HTMLButtonElement>('[data-zoom-action="in"]');
        const viewport = modal.querySelector<HTMLElement>('.christmas-card-modal__viewport');

        const isZoomed = clamped > 1;
        modal.classList.toggle('is-zoomed', isZoomed);

        if (img) {
            if (isZoomed) {
                img.style.width = `${Math.round(clamped * 100)}%`;
                img.style.maxWidth = 'none';
                img.style.maxHeight = 'none';
            } else {
                img.style.width = '';
                img.style.maxWidth = '';
                img.style.maxHeight = '';
            }
        }
        if (readout) {
            readout.textContent = `${Math.round(clamped * 100)}%`;
        }
        if (zoomOutBtn) {
            zoomOutBtn.disabled = clamped <= 1;
        }
        if (zoomInBtn) {
            zoomInBtn.disabled = clamped >= 2.5;
        }
        if (viewport && !isZoomed) {
            viewport.scrollTop = 0;
            viewport.scrollLeft = 0;
        }
    }

    public closeCardModal(): void {
        const modal = this.cardModalEl;
        if (!modal || modal.hidden) return;

        this.setCardZoom(1);
        modal.classList.remove('is-open');
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
        document.documentElement.classList.remove('christmas-card-modal-open');
        document.body.style.overflow = this.prevBodyOverflow;

        if (this.cardModalKeydownHandler) {
            document.removeEventListener('keydown', this.cardModalKeydownHandler);
            this.cardModalKeydownHandler = null;
        }

        const trigger = this.cardModalTriggerEl;
        this.cardModalTriggerEl = null;
        if (trigger && trigger.isConnected) {
            trigger.focus({ preventScroll: true });
        }
    }

    private buildCardModal(): void {
        if (document.getElementById('christmasCardModal')) {
            this.cardModalEl = document.getElementById('christmasCardModal');
            return;
        }

        const modal = document.createElement('div');
        modal.id = 'christmasCardModal';
        modal.className = 'christmas-card-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'christmasCardModalTitle');
        modal.setAttribute('aria-hidden', 'true');
        modal.hidden = true;

        modal.innerHTML = `
          <div class="christmas-card-modal__backdrop" data-close-modal="true"></div>
          <div class="christmas-card-modal__dialog">
            <div class="christmas-card-modal__bar">
              <div class="christmas-card-modal__heading">
                <span class="christmas-modal-cap" aria-hidden="true">${CHRISTMAS_CAP_SVG}</span>
                <span id="christmasCardModalTitle">Christmas Card · 2027</span>
              </div>
              <div class="christmas-card-modal__bar-actions">
                <div class="christmas-card-modal__zoom" role="group" aria-label="Zoom controls">
                  <button
                    type="button"
                    class="christmas-card-modal__zoom-btn"
                    data-zoom-action="out"
                    aria-label="Zoom out"
                    disabled
                  >
                    <i class="bi bi-dash-lg" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    class="christmas-card-modal__zoom-level"
                    data-zoom-action="reset"
                    aria-label="Reset zoom to fit screen"
                    title="Reset zoom"
                  >100%</button>
                  <button
                    type="button"
                    class="christmas-card-modal__zoom-btn"
                    data-zoom-action="in"
                    aria-label="Zoom in"
                  >
                    <i class="bi bi-plus-lg" aria-hidden="true"></i>
                  </button>
                </div>
                <button
                  type="button"
                  class="christmas-card-modal__share"
                  id="christmasCardModalShareBtn"
                  aria-label="Share the Christmas Card on WhatsApp or SMS"
                  aria-expanded="false"
                  aria-controls="christmasCardModalShareTray"
                >
                  <i class="bi bi-share" aria-hidden="true"></i>
                  <span>Share</span>
                </button>
                <a
                  class="christmas-card-modal__download"
                  href="${PRINCIPAL_CHRISTMAS_CARD_PATH}"
                  download="${PRINCIPAL_CHRISTMAS_CARD_DOWNLOAD_NAME}"
                  aria-label="Save the Christmas Card image"
                >
                  <i class="bi bi-download" aria-hidden="true"></i>
                  <span>Save</span>
                </a>
                <button
                  type="button"
                  class="christmas-card-modal__close"
                  data-close-modal="true"
                  aria-label="Close Christmas Card"
                >
                  <i class="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>
            </div>
            <div class="xmas-share-tray xmas-share-tray--modal" id="christmasCardModalShareTray" hidden></div>
            <div class="christmas-card-modal__viewport">
              <img
                src="${PRINCIPAL_CHRISTMAS_CARD_PATH}"
                alt="Official 2027 Christmas Card from Rev. Father Joseph Gael, Principal of St. Joseph Catholic Comprehensive College, Mbengwi"
                class="christmas-card-modal__image"
                decoding="async"
                title="Double-tap or use + / − to zoom"
              />
            </div>
            <div class="christmas-card-modal__hint" aria-hidden="true">
              <span>Use <strong>+ / −</strong> or double-tap the card to read in high resolution</span>
            </div>
          </div>
        `;

        modal.addEventListener('click', (event) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest('[data-close-modal="true"]')) {
                this.closeCardModal();
                return;
            }
            const zoomAction = target?.closest<HTMLElement>('[data-zoom-action]')?.dataset.zoomAction;
            if (zoomAction === 'in') {
                this.setCardZoom(this.cardZoom + 0.5);
            } else if (zoomAction === 'out') {
                this.setCardZoom(this.cardZoom - 0.5);
            } else if (zoomAction === 'reset') {
                this.setCardZoom(1);
            }
        });

        const modalImg = modal.querySelector<HTMLImageElement>('.christmas-card-modal__image');
        modalImg?.addEventListener('dblclick', () => {
            this.setCardZoom(this.cardZoom > 1 ? 1 : 1.75);
        });

        const modalShareBtn = modal.querySelector<HTMLButtonElement>('#christmasCardModalShareBtn');
        const modalShareTray = modal.querySelector<HTMLElement>('#christmasCardModalShareTray');
        if (modalShareBtn && modalShareTray) {
            this.populateShareTray(modalShareTray);
            modalShareBtn.addEventListener('click', () => {
                void this.handleShareCard(modalShareBtn, modalShareTray);
            });
        }

        document.body.appendChild(modal);
        this.cardModalEl = modal;
    }

    private mountFooterBlessing(greeting: ChristmasGreeting): void {
        if (document.getElementById('christmasFooterBlessing')) return;
        const footer =
            document.querySelector('footer#contact') ||
            document.querySelector('footer:not(.gce-card-footer-note)');
        if (!footer) return;

        const blessing = document.createElement('div');
        blessing.id = 'christmasFooterBlessing';
        blessing.className = 'christmas-footer-blessing';
        blessing.innerHTML = `
          ${CHRISTMAS_GIFT_SVG}
          ${HOLLY_ICON_SVG}
          <span class="christmas-footer-blessing__text">${this.escapeText(greeting.footer)}</span>
          ${CHRISTMAS_BELL_SVG}
          ${STAR_ICON_SVG}
        `;

        if (this.page === 'prospectus' && footer.classList.contains('foot') && footer.parentNode) {
            footer.parentNode.insertBefore(blessing, footer.nextSibling);
        } else {
            const copyright = footer.querySelector('.copyright');
            if (copyright) {
                footer.insertBefore(blessing, copyright);
            } else {
                footer.appendChild(blessing);
            }
        }
        this.footerCardEl = blessing;
    }

    private syncSnowLayer(capabilities: PerformanceCapabilities): void {
        const shouldShowSnow =
            this.active &&
            this.effectsEnabled &&
            !this.prefersReducedMotion() &&
            capabilities.profile !== 'lite' &&
            capabilities.allowParticles;

        document.documentElement.classList.toggle('christmas-effects-paused', !this.effectsEnabled);

        if (this.toggleBtnEl) {
            const disabledBySystem = this.prefersReducedMotion() || capabilities.profile === 'lite';
            this.toggleBtnEl.hidden = disabledBySystem;
            this.toggleBtnEl.setAttribute('aria-pressed', String(!this.effectsEnabled));
            this.toggleBtnEl.setAttribute(
                'aria-label',
                this.effectsEnabled ? 'Pause falling snow' : 'Show falling snow'
            );
            this.toggleBtnEl.innerHTML = this.effectsEnabled
                ? '<i class="bi bi-snow" aria-hidden="true"></i><span>Snow On</span>'
                : '<i class="bi bi-snow2" aria-hidden="true"></i><span>Snow Off</span>';
        }

        if (!shouldShowSnow) {
            this.removeSnowLayer();
            return;
        }

        if (this.snowLayer && this.snowLayer.isConnected) {
            return;
        }

        const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
        const flakeCount = capabilities.profile === 'balanced'
            ? (isMobile ? 12 : 18)
            : (isMobile ? 16 : 28);

        const layer = document.createElement('div');
        layer.id = 'christmasSnowLayer';
        layer.className = 'christmas-snow-layer';
        layer.setAttribute('aria-hidden', 'true');

        for (let i = 0; i < flakeCount; i++) {
            const flake = document.createElement('span');
            flake.className = 'christmas-snowflake';
            const left = ((i * 37 + 11) % 98) + 1;
            const duration = 9 + ((i * 1.7) % 10);
            const delay = -((i * 1.3) % 14);
            const drift = (i % 2 === 0 ? 1 : -1) * (12 + (i % 5) * 8);
            const size = 0.55 + ((i % 4) * 0.22);
            const opacity = 0.35 + ((i % 4) * 0.14);

            flake.textContent = SNOWFLAKE_GLYPHS[i % SNOWFLAKE_GLYPHS.length];
            flake.style.left = `${left}%`;
            flake.style.setProperty('--snow-duration', `${duration.toFixed(1)}s`);
            flake.style.setProperty('--snow-delay', `${delay.toFixed(1)}s`);
            flake.style.setProperty('--snow-drift', `${drift}px`);
            flake.style.setProperty('--snow-size', `${size.toFixed(2)}rem`);
            flake.style.setProperty('--snow-opacity', opacity.toFixed(2));
            layer.appendChild(flake);
        }

        document.body.appendChild(layer);
        this.snowLayer = layer;
    }

    public toggleEffects(): void {
        if (!this.active) return;
        this.effectsEnabled = !this.effectsEnabled;
        this.saveEffectsPreference(this.effectsEnabled);
        this.syncSnowLayer(performanceManager.getCapabilities());
    }

    private removeSnowLayer(): void {
        if (this.snowLayer) {
            this.snowLayer.remove();
            this.snowLayer = null;
        }
    }

    private cleanupDomMarkers(): void {
        document.documentElement.classList.remove('christmas-season', 'christmas-effects-paused');
        document.documentElement.removeAttribute('data-season');
    }

    private escapeText(value: string): string {
        return value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    public destroy(): void {
        this.perfUnsubscribe?.();
        this.perfUnsubscribe = null;

        if (this.reducedMotionMedia && this.reducedMotionHandler) {
            if (typeof this.reducedMotionMedia.removeEventListener === 'function') {
                this.reducedMotionMedia.removeEventListener('change', this.reducedMotionHandler);
            }
        }
        this.reducedMotionMedia = null;
        this.reducedMotionHandler = null;

        this.closeCardModal();
        this.cardModalEl?.remove();
        this.cardModalEl = null;
        this.principalCardSectionEl?.remove();
        this.principalCardSectionEl = null;
        this.removeSnowLayer();
        this.garlandEl?.remove();
        this.garlandEl = null;
        this.logoCapEl?.parentElement?.classList.remove('has-christmas-cap');
        this.logoCapEl?.remove();
        this.logoCapEl = null;
        this.heroCardEl?.remove();
        this.heroCardEl = null;
        this.footerCardEl?.remove();
        this.footerCardEl = null;
        this.toggleBtnEl = null;
        this.active = false;
        this.cleanupDomMarkers();
    }
}
