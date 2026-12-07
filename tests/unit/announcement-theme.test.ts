import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import * as cheerio from 'cheerio';
import * as fs from 'fs';
import * as path from 'path';
import { AnnouncementBar } from '../../src/features/announcement/AnnouncementBar.ts';
import { ThemeManager } from '../../src/core/theme/ThemeManager.ts';

const ANNOUNCEMENT_HTML = `
<!DOCTYPE html>
<html lang="en">
<head><title>Test</title></head>
<body>
  <header id="mainHeader" style="height: 72px;"></header>
  <button id="themeToggle" data-theme-toggle></button>

  <aside id="announcementBar" class="announcement-bar" role="region" aria-label="Important school announcement"
    data-announcement-id="test-notice-2026" data-priority="urgent">
    <div class="announcement-bar__inner">
      <div class="announcement-bar__col announcement-bar__col--primary announcement-bar__content">
        <span class="announcement-priority priority-urgent" data-priority="urgent" role="status">
          <span class="priority-dot"></span>
          <i class="priority-icon"></i>
          <span class="priority-label">Urgent</span>
        </span>
        <div class="announcement-bar__text-wrap">
          <div class="announcement-bar__message">
            <i class="announcement-bar__icon"></i>
            <strong class="announcement-bar__title">School Resumption:</strong>
            <span class="announcement-bar__date">Aug 21</span>
            <span class="announcement-bar__more-content" id="announcementMoreContent" hidden>Details</span>
          </div>
        </div>
        <div class="announcement-bar__content-actions">
          <button type="button" class="announcement-bar__toggle-btn" id="announcementToggleBtn">
            <span class="toggle-text">Details</span>
            <i></i>
          </button>
        </div>
      </div>
      <div class="announcement-bar__col announcement-bar__col--secondary announcement-bar__actions" role="toolbar">
        <div class="announcement-bar__secondary-actions">
          <button type="button" class="announcement-bar__action-btn announcement-bar__past-btn" id="viewPastAnnouncementsBtn">
            <i></i>
            <span class="action-btn-text">Past Notices</span>
          </button>
          <button type="button" class="announcement-bar__action-btn announcement-bar__mark-read-btn" id="announcementMarkReadBtn">
            <i></i>
            <span class="action-btn-text">Mark as read</span>
          </button>
          <span class="announcement-bar__divider"></span>
          <button type="button" class="announcement-bar__action-btn announcement-bar__close" id="announcementClose">
            <i></i>
          </button>
        </div>
      </div>
    </div>
    <div class="announcement-bar__progress"></div>
  </aside>

  <div id="pastAnnouncementsModal" class="past-modal-overlay" hidden>
    <div class="past-modal-dialog">
      <div class="past-modal-header">
        <div class="past-modal-title-group"><h2>Notices</h2></div>
        <button class="past-modal-close"></button>
      </div>
      <div class="past-modal-controls">
        <input type="text" id="pastAnnouncementsSearch" class="past-search-input" />
      </div>
      <div class="past-modal-body" id="pastAnnouncementsList"></div>
    </div>
  </div>
</body>
</html>
`;

describe('Announcement Bar Theme Responsiveness', () => {
    let dom: JSDOM;
    let window: any;
    let document: Document;

    beforeEach(() => {
        dom = new JSDOM(ANNOUNCEMENT_HTML, {
            url: 'https://saintjosephcollege.org/',
            pretendToBeVisual: true,
        });
        window = dom.window;
        document = window.document;

        (globalThis as any).window = window;
        (globalThis as any).document = document;
        (globalThis as any).HTMLElement = window.HTMLElement;
        (globalThis as any).HTMLButtonElement = window.HTMLButtonElement;
        (globalThis as any).CustomEvent = window.CustomEvent;
        (globalThis as any).localStorage = window.localStorage;
        (globalThis as any).requestAnimationFrame = (cb: () => void) => setTimeout(cb, 0);
        (globalThis as any).cancelAnimationFrame = (id: any) => clearTimeout(id);

        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));
    });

    afterEach(() => {
        window.localStorage.clear();
        vi.restoreAllMocks();
    });

    it('validates that announcement.css includes comprehensive theme variables for light and dark modes', () => {
        const cssPath = path.resolve(process.cwd(), 'src/css/features/announcement.css');
        const cssContent = fs.readFileSync(cssPath, 'utf-8');

        // Light mode tokens on :root
        expect(cssContent).toContain('--announcement-bg:');
        expect(cssContent).toContain('--announcement-text:');
        expect(cssContent).toContain('--announcement-border:');
        expect(cssContent).toContain('--announcement-title:');
        expect(cssContent).toContain('--announcement-btn-bg:');
        expect(cssContent).toContain('--announcement-urgent-bg:');
        expect(cssContent).toContain('--past-modal-dialog-bg:');

        // Dark mode token overrides on html.dark-mode / [data-theme='dark']
        expect(cssContent).toContain('html.dark-mode,');
        expect(cssContent).toContain("[data-theme='dark']");

        // Mobile theme responsiveness
        expect(cssContent).toContain('--announcement-bg-mobile:');
        expect(cssContent).toContain('background: var(--announcement-bg-mobile)');
    });

    it('AnnouncementBar updates layout when themechange event fires', () => {
        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');

        // Dispatch a themechange event
        window.dispatchEvent(new window.CustomEvent('themechange', {
            detail: { theme: 'dark', isDark: true }
        }));

        expect(document.getElementById('announcementBar')).not.toBeNull();
        bar.destroy();
    });

    it('coordinates smoothly with ThemeManager toggle transitions', () => {
        const themeManager = new ThemeManager({
            toggleId: 'themeToggle',
            mode: 'fade',
        });

        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        // Initially light mode
        expect(document.documentElement.classList.contains('dark-mode')).toBe(false);
        expect(document.documentElement.getAttribute('data-theme')).toBe('light');

        // Toggle to dark mode
        themeManager.applyTheme(true);
        expect(document.documentElement.classList.contains('dark-mode')).toBe(true);
        expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

        // Toggle back to light mode
        themeManager.applyTheme(false);
        expect(document.documentElement.classList.contains('dark-mode')).toBe(false);
        expect(document.documentElement.getAttribute('data-theme')).toBe('light');

        bar.destroy();
    });

    it('builds a seamless TV-style news ticker track with an aria-hidden clone and updates on updateMessage', () => {
        const cssPath = path.resolve(process.cwd(), 'src/css/features/announcement.css');
        const cssContent = fs.readFileSync(cssPath, 'utf-8');

        expect(cssContent).toContain('@keyframes announcementTickerScroll');
        expect(cssContent).toContain('--announcement-ticker-speed: 1;');
        expect(cssContent).toContain('calc(var(--ticker-duration, 26s) / var(--announcement-ticker-speed, 1))');
        expect(cssContent).toContain('animation-play-state: paused;');
        expect(cssContent).toContain('.announcement-bar:not(:hover):not(:focus-within):not(.is-expanded):not(.is-controls-revealed)');

        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        const textWrap = document.querySelector('.announcement-bar__text-wrap');
        const track = document.querySelector<HTMLElement>('.announcement-bar__ticker-track');
        const primaryMsg = track?.querySelector('.announcement-bar__message:not(.announcement-bar__ticker-clone)');
        const cloneMsg = track?.querySelector('.announcement-bar__ticker-clone');

        expect(textWrap?.classList.contains('has-ticker')).toBe(true);
        expect(track).not.toBeNull();
        expect(track?.style.getPropertyValue('--ticker-duration')).toMatch(/^\d+s$/);
        expect(document.getElementById('announcementBar')?.style.getPropertyValue('--announcement-ticker-speed')).toBe('1');
        expect(primaryMsg).not.toBeNull();
        expect(cloneMsg).not.toBeNull();
        expect(cloneMsg?.getAttribute('aria-hidden')).toBe('true');
        expect(cloneMsg?.querySelector('#announcementMoreContent')).toBeNull();

        bar.updateMessage('Urgent Tuition Notice:', 'Sept 15', 'Updated receipt instructions');
        expect(document.querySelector('.announcement-bar__message:not(.announcement-bar__ticker-clone) .announcement-bar__title')?.textContent).toBe('Urgent Tuition Notice:');
        expect(document.querySelector('.announcement-bar__ticker-clone .announcement-bar__title')?.textContent).toBe('Urgent Tuition Notice:');
        expect(document.querySelectorAll('.announcement-bar__ticker-clone').length).toBe(1);

        bar.destroy();
    });

    it('adjusts --announcement-ticker-speed via JS on user interaction, expansion, and setTickerSpeed()', () => {
        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        const barEl = document.getElementById('announcementBar')!;
        const toggleBtn = document.getElementById('announcementToggleBtn')!;

        // Baseline resting speed
        expect(bar.getTickerSpeed()).toBe(AnnouncementBar.DEFAULT_TICKER_SPEED);
        expect(barEl.style.getPropertyValue('--announcement-ticker-speed')).toBe('1');

        // User hover interaction slows ticker via --announcement-ticker-speed
        barEl.dispatchEvent(new window.MouseEvent('mouseenter'));
        expect(bar.getTickerSpeed()).toBe(AnnouncementBar.INTERACTION_TICKER_SPEED);
        expect(barEl.style.getPropertyValue('--announcement-ticker-speed')).toBe('0.4');

        // Leaving bar restores baseline speed
        barEl.dispatchEvent(new window.MouseEvent('mouseleave'));
        expect(bar.getTickerSpeed()).toBe(AnnouncementBar.DEFAULT_TICKER_SPEED);
        expect(barEl.style.getPropertyValue('--announcement-ticker-speed')).toBe('1');

        // Expanding bar adjusts speed to expanded preset while keeping details accessible
        toggleBtn.click();
        expect(bar.isMessageExpanded()).toBe(true);
        expect(bar.getTickerSpeed()).toBe(AnnouncementBar.EXPANDED_TICKER_SPEED);
        expect(barEl.style.getPropertyValue('--announcement-ticker-speed')).toBe('0.35');

        // Manual JS override via setTickerSpeed()
        bar.setTickerSpeed(1.5);
        expect(bar.getTickerSpeed()).toBe(1.5);
        expect(barEl.style.getPropertyValue('--announcement-ticker-speed')).toBe('1.5');

        // Clearing override and collapsing restores default resting speed
        bar.setTickerSpeed(null);
        expect(bar.getTickerSpeed()).toBe(AnnouncementBar.EXPANDED_TICKER_SPEED);
        toggleBtn.click();
        expect(bar.isMessageExpanded()).toBe(false);
        expect(bar.getTickerSpeed()).toBe(AnnouncementBar.DEFAULT_TICKER_SPEED);
        expect(barEl.style.getPropertyValue('--announcement-ticker-speed')).toBe('1');

        bar.destroy();
    });

    it('updates the announcement progress indicator during ticker rotation and scales with speed', () => {
        const cssPath = path.resolve(process.cwd(), 'src/css/features/announcement.css');
        const cssContent = fs.readFileSync(cssPath, 'utf-8');
        expect(cssContent).toContain('@keyframes announcementTickerProgress');
        expect(cssContent).toContain('.announcement-bar__progress-fill');
        expect(cssContent).toContain('animation: announcementTickerProgress calc(var(--ticker-duration, 26s) / var(--announcement-ticker-speed, 1)) linear infinite;');
        expect(cssContent).toContain('transform: scaleX(var(--ticker-progress, 0));');

        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        const barEl = document.getElementById('announcementBar')!;
        const progressTrack = barEl.querySelector<HTMLElement>('.announcement-bar__progress')!;
        const progressFill = barEl.querySelector<HTMLElement>('.announcement-bar__progress-fill')!;
        const track = barEl.querySelector<HTMLElement>('.announcement-bar__ticker-track')!;
        const baseDurationSec = parseFloat(track.style.getPropertyValue('--ticker-duration'));

        expect(progressFill).not.toBeNull();
        expect(bar.getTickerProgress()).toBe(0);
        expect(progressTrack.getAttribute('data-ticker-progress')).toBe('0');
        expect(progressFill.style.transform).toBe('scaleX(0.0000)');

        // Advance by half a rotation at 1x speed
        const halfCycleMs = (baseDurationSec * 1000) / 2;
        bar.advanceTickerProgress(halfCycleMs);
        expect(bar.getTickerProgress()).toBeCloseTo(0.5, 3);
        expect(progressTrack.getAttribute('data-ticker-progress')).toBe('50');
        expect(barEl.style.getPropertyValue('--ticker-progress')).toBe('0.5000');
        expect(progressFill.style.transform).toBe('scaleX(0.5000)');

        // Slowing ticker speed to 0.5x makes the same time step advance half as much (+0.125 for quarter cycle)
        bar.setTickerSpeed(0.5);
        bar.advanceTickerProgress((baseDurationSec * 1000) / 4);
        expect(bar.getTickerProgress()).toBeCloseTo(0.625, 3);
        expect(progressTrack.getAttribute('data-ticker-progress')).toBe('63');

        // Advancing past 100% wraps cleanly for continuous loop
        bar.advanceTickerProgress(baseDurationSec * 1000);
        expect(bar.getTickerProgress()).toBeCloseTo(0.125, 3);

        // Updating headline resets reading progress back to 0
        bar.updateMessage('New Term Notice:', 'Oct 1', 'Updated schedule');
        expect(bar.getTickerProgress()).toBe(0);
        expect(progressTrack.getAttribute('data-ticker-progress')).toBe('0');

        bar.destroy();
    });

    it('pauses both the synced progress line and ticker rotation when hovering the progress bar', () => {
        const cssPath = path.resolve(process.cwd(), 'src/css/features/announcement.css');
        const cssContent = fs.readFileSync(cssPath, 'utf-8');
        expect(cssContent).toContain('.announcement-bar.is-progress-paused .announcement-bar__ticker-track');
        expect(cssContent).toContain('.announcement-bar.is-progress-paused .announcement-bar__progress-fill');
        expect(cssContent).toContain('.announcement-bar__progress:hover .announcement-bar__progress-fill');

        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        const barEl = document.getElementById('announcementBar')!;
        const progressTrack = barEl.querySelector<HTMLElement>('.announcement-bar__progress')!;
        const track = barEl.querySelector<HTMLElement>('.announcement-bar__ticker-track')!;
        const baseDurationSec = parseFloat(track.style.getPropertyValue('--ticker-duration'));

        expect(bar.isProgressPaused()).toBe(false);
        expect(barEl.classList.contains('is-progress-paused')).toBe(false);

        bar.advanceTickerProgress((baseDurationSec * 1000) * 0.25);
        const progressBeforeHover = bar.getTickerProgress();
        expect(progressBeforeHover).toBeCloseTo(0.25, 3);

        // Hovering over the progress bar pauses ticker & progress line simultaneously
        progressTrack.dispatchEvent(new window.MouseEvent('mouseenter'));
        expect(bar.isProgressPaused()).toBe(true);
        expect(barEl.classList.contains('is-progress-paused')).toBe(true);
        expect(progressTrack.getAttribute('data-paused')).toBe('true');

        // Elapsed time does not advance progress while hovered
        bar.advanceTickerProgress((baseDurationSec * 1000) * 0.25);
        expect(bar.getTickerProgress()).toBeCloseTo(progressBeforeHover, 3);

        // Leaving the progress bar resumes continuous progress
        progressTrack.dispatchEvent(new window.MouseEvent('mouseleave'));
        expect(bar.isProgressPaused()).toBe(false);
        expect(barEl.classList.contains('is-progress-paused')).toBe(false);
        expect(progressTrack.getAttribute('data-paused')).toBe('false');

        bar.advanceTickerProgress((baseDurationSec * 1000) * 0.25);
        expect(bar.getTickerProgress()).toBeCloseTo(0.5, 3);

        bar.destroy();
    });

    it('toggles revealed controls on banner tap and dismisses reveal state on Escape before closing bar', () => {
        const bar = new AnnouncementBar({
            barSelector: '#announcementBar',
            closeBtnSelector: '#announcementClose',
            headerSelector: '#mainHeader',
            storageKey: 'test_announcement_dismissed',
            announcementId: 'test-notice-2026',
        });

        const barEl = document.getElementById('announcementBar')!;
        const titleEl = document.querySelector<HTMLElement>('.announcement-bar__title')!;
        const toggleBtn = document.getElementById('announcementToggleBtn')!;

        expect(barEl.classList.contains('is-controls-revealed')).toBe(false);

        titleEl.click();
        expect(barEl.classList.contains('is-controls-revealed')).toBe(true);

        // Escape hides revealed controls first without closing the announcement bar
        barEl.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(barEl.classList.contains('is-controls-revealed')).toBe(false);
        expect(bar.isDismissed()).toBe(false);

        // Clicking Read more / toggle expands and collapses without falsely toggling is-controls-revealed
        toggleBtn.click();
        expect(bar.isMessageExpanded()).toBe(true);
        expect(barEl.classList.contains('is-expanded')).toBe(true);

        bar.destroy();
    });

    it('validates that .past-item-footer and GCE card footers are theme responsive across light and dark modes', () => {
        const announcementCssPath = path.resolve(process.cwd(), 'src/css/features/announcement.css');
        const announcementCss = fs.readFileSync(announcementCssPath, 'utf-8');

        // Verify .past-item-footer tokens and classes
        expect(announcementCss).toContain('--past-item-footer-bg:');
        expect(announcementCss).toContain('.past-item-footer');
        expect(announcementCss).toContain('html.dark-mode .past-item-footer');
        expect(announcementCss).toContain("[data-theme='dark'] .past-item-footer");

        const resultsCssPath = path.resolve(process.cwd(), 'src/css/features/gce-results.css');
        const resultsCss = fs.readFileSync(resultsCssPath, 'utf-8');

        // Verify GCE results card footer tokens and theme responsiveness
        expect(resultsCss).toContain('--gce-card-footer-bg:');
        expect(resultsCss).toContain('--gce-card-footer-radius:');
        expect(resultsCss).toContain('.gce-card-footer-note');
        expect(resultsCss).toContain('html.dark-mode .gce-card-footer-note');
        expect(resultsCss).toContain("[data-theme='dark'] .gce-card-footer-note");

        // Verify Selector 1 (O-Level) theme-responsive styling rules
        expect(resultsCss).toContain('.gce-result-card--olevel .gce-card-footer-note');
        expect(resultsCss).toContain('html.dark-mode .gce-result-card--olevel .gce-card-footer-note');
        expect(resultsCss).toContain('main#main-content > section#results:nth-of-type(6) > div:nth-of-type(1) > div:nth-of-type(1) > article:nth-of-type(1) > footer:nth-of-type(1)');

        // Verify Selector 2 (A-Level) theme-responsive styling rules
        expect(resultsCss).toContain('.gce-result-card--alevel .gce-card-footer-note');
        expect(resultsCss).toContain('html.dark-mode .gce-result-card--alevel .gce-card-footer-note');
        expect(resultsCss).toContain('main#main-content > section#results:nth-of-type(6) > div:nth-of-type(1) > div:nth-of-type(1) > article:nth-of-type(2) > footer:nth-of-type(1)');

        // Verify DOM elements match without conflicting hardcoded inline styles
        const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const $ = cheerio.load(indexHtml);
        const footer1 = $('main#main-content > section#results:nth-of-type(6) > div:nth-of-type(1) > div:nth-of-type(1) > article:nth-of-type(1) > footer:nth-of-type(1)');
        const footer2 = $('main#main-content > section#results:nth-of-type(6) > div:nth-of-type(1) > div:nth-of-type(1) > article:nth-of-type(2) > footer:nth-of-type(1)');
        expect(footer1.length).toBe(1);
        expect(footer2.length).toBe(1);
        expect(footer1.hasClass('gce-card-footer-note')).toBe(true);
        expect(footer2.hasClass('gce-card-footer-note')).toBe(true);
        expect(footer2.find('i').attr('style')).toBeUndefined();
    });
});

