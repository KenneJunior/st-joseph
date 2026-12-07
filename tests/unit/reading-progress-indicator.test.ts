import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import * as fs from 'fs';
import * as path from 'path';
import { ReadingProgressIndicator } from '../../src/ui/navigation/ReadingProgressIndicator.ts';

describe('ReadingProgressIndicator Component', () => {
    let dom: JSDOM;
    let indicator: ReadingProgressIndicator | null = null;
    let aboutEl: HTMLElement;
    let academicsEl: HTMLElement;

    beforeEach(() => {
        dom = new JSDOM(`
            <!DOCTYPE html>
            <html>
            <head></head>
            <body>
                <div id="heroSection" style="height: 800px;">Hero</div>
                <section id="about" style="height: 1200px;">About Section Content</section>
                <section id="academics" style="height: 1500px;">Academics Section Content</section>
                <section id="news" style="height: 800px;">News Section Content</section>
            </body>
            </html>
        `, {
            url: 'https://saintjosephcollege.vercel.app/',
            pretendToBeVisual: true
        });

        (globalThis as any).window = dom.window;
        (globalThis as any).document = dom.window.document;
        (globalThis as any).HTMLElement = dom.window.HTMLElement;
        (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => {
            cb(0);
            return 1;
        };
        (globalThis as any).cancelAnimationFrame = vi.fn();

        aboutEl = dom.window.document.getElementById('about') as HTMLElement;
        academicsEl = dom.window.document.getElementById('academics') as HTMLElement;

        Object.defineProperty(aboutEl, 'offsetHeight', { value: 1200, configurable: true });
        Object.defineProperty(academicsEl, 'offsetHeight', { value: 1500, configurable: true });

        Object.defineProperty(dom.window.document.documentElement, 'scrollHeight', {
            value: 4300,
            configurable: true,
        });
        Object.defineProperty(dom.window, 'innerHeight', {
            value: 800,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(dom.window, 'scrollY', {
            value: 0,
            configurable: true,
            writable: true,
        });
    });

    afterEach(() => {
        indicator?.destroy();
        indicator = null;
        dom.window.document.getElementById('readingProgressIndicator')?.remove();
    });

    it('renders reading progress indicator DOM at the top of the body', () => {
        indicator = new ReadingProgressIndicator();

        const container = dom.window.document.getElementById('readingProgressIndicator');
        expect(container).not.toBeNull();
        expect(container?.getAttribute('role')).toBe('progressbar');
        expect(container?.getAttribute('aria-label')).toBe('Document reading progress');

        const bar = dom.window.document.getElementById('readingProgressBar');
        expect(bar).not.toBeNull();

        const badge = dom.window.document.getElementById('readingProgressBadge');
        expect(badge).not.toBeNull();
    });

    it('remains inactive at scrollY = 0 above tracked sections', () => {
        aboutEl.getBoundingClientRect = () => ({
            top: 800,
            bottom: 2000,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1200,
            x: 0,
            y: 800,
            toJSON: () => {}
        });

        academicsEl.getBoundingClientRect = () => ({
            top: 2000,
            bottom: 3500,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1500,
            x: 0,
            y: 2000,
            toJSON: () => {}
        });

        indicator = new ReadingProgressIndicator();
        indicator.update();

        expect(indicator.isVisible()).toBe(false);
        expect(indicator.getProgress()).toBe(0);
        const container = dom.window.document.getElementById('readingProgressIndicator');
        expect(container?.classList.contains('is-active')).toBe(false);
    });

    it('calculates progress across the entire document (0% to 100%) instead of per-section', () => {
        // Max scroll = 4300 - 800 = 3500
        aboutEl.getBoundingClientRect = () => ({
            top: 50,
            bottom: 1250,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1200,
            x: 0,
            y: 50,
            toJSON: () => {}
        });

        academicsEl.getBoundingClientRect = () => ({
            top: 1250,
            bottom: 2750,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1500,
            x: 0,
            y: 1250,
            toJSON: () => {}
        });

        indicator = new ReadingProgressIndicator();

        // Scroll halfway through the entire document (1750 / 3500 = 0.5 -> 50%)
        (dom.window as any).scrollY = 1750;
        indicator.update();

        expect(indicator.isVisible()).toBe(true);
        expect(indicator.getProgress()).toBe(0.5);
        expect(indicator.getActiveSection()?.id).toBe('about');

        const bar = dom.window.document.getElementById('readingProgressBar') as HTMLElement;
        expect(bar.style.transform).toBe('scaleX(0.5)');
        expect(dom.window.document.getElementById('readingProgressPercent')?.textContent).toBe('50%');

        // Scroll all the way to the bottom past tracked sections (3500 / 3500 = 1 -> 100%)
        aboutEl.getBoundingClientRect = () => ({
            top: -2700,
            bottom: -1500,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1200,
            x: 0,
            y: -2700,
            toJSON: () => {}
        });
        academicsEl.getBoundingClientRect = () => ({
            top: -1500,
            bottom: 0,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1500,
            x: 0,
            y: -1500,
            toJSON: () => {}
        });

        (dom.window as any).scrollY = 3500;
        indicator.update();

        expect(indicator.isVisible()).toBe(true);
        expect(indicator.getProgress()).toBe(1);
        expect(bar.style.transform).toBe('scaleX(1)');
        expect(dom.window.document.getElementById('readingProgressPercent')?.textContent).toBe('100%');
        expect(indicator.getActiveSection()?.label).toBe('Academic Pathways');
    });

    it('switches to Academic Pathways when scrolling into Academics section', () => {
        aboutEl.getBoundingClientRect = () => ({
            top: -1200,
            bottom: 0,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1200,
            x: 0,
            y: -1200,
            toJSON: () => {}
        });

        academicsEl.getBoundingClientRect = () => ({
            top: 60,
            bottom: 1560,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1500,
            x: 0,
            y: 60,
            toJSON: () => {}
        });

        (dom.window as any).scrollY = 1940;
        indicator = new ReadingProgressIndicator();
        indicator.update();

        expect(indicator.isVisible()).toBe(true);
        expect(indicator.getActiveSection()?.id).toBe('academics');
        expect(indicator.getActiveSection()?.label).toBe('Academic Pathways');
        expect(dom.window.document.getElementById('readingSectionName')?.textContent).toBe('Academic Pathways');
    });

    it('activates rotational pan when badge label overflows available viewport width', () => {
        (dom.window as any).scrollY = 800;
        aboutEl.getBoundingClientRect = () => ({
            top: 0,
            bottom: 1200,
            left: 0,
            right: 320,
            width: 320,
            height: 1200,
            x: 0,
            y: 0,
            toJSON: () => {}
        });

        indicator = new ReadingProgressIndicator();
        const viewportEl = dom.window.document.getElementById('readingSectionViewport') as HTMLElement;
        const nameEl = dom.window.document.getElementById('readingSectionName') as HTMLElement;

        Object.defineProperty(viewportEl, 'clientWidth', { value: 110, configurable: true });
        Object.defineProperty(nameEl, 'scrollWidth', { value: 165, configurable: true });

        indicator.syncBadgeTextRotation();
        expect(viewportEl.classList.contains('is-rotating')).toBe(true);
        expect(nameEl.style.getPropertyValue('--badge-overflow-x')).toBe('-59px');
    });

    it('cleans up elements and event listeners on destroy()', () => {
        indicator = new ReadingProgressIndicator();
        expect(dom.window.document.getElementById('readingProgressIndicator')).not.toBeNull();

        indicator.destroy();
        expect(dom.window.document.getElementById('readingProgressIndicator')).toBeNull();
    });

    it('supports custom multi-section configurations', () => {
        const customSections = [
            { id: 'about', label: 'About SJCCC' },
            { id: 'academics', label: 'Academic Pathways' },
            { id: 'schoolDatesSection', label: 'Dates & Milestones' },
            { id: 'news-events', label: 'News & Announcements' },
            { id: 'results', label: 'GCE Academic Results' },
            { id: 'campus', label: 'Campus Life & Facilities' },
            { id: 'campusMapSection', label: 'Virtual Campus Map' },
            { id: 'testimonials', label: 'Voices of SJCCC' },
            { id: 'faq', label: 'Frequently Asked Questions' },
            { id: 'location', label: 'Campus Location & Contact' },
        ];

        (dom.window as any).scrollY = 750;
        indicator = new ReadingProgressIndicator({ sections: customSections });

        aboutEl.getBoundingClientRect = () => ({
            top: 50,
            bottom: 1250,
            left: 0,
            right: 1000,
            width: 1000,
            height: 1200,
            x: 0,
            y: 50,
            toJSON: () => {}
        });

        indicator.update();
        expect(indicator.isVisible()).toBe(true);
        expect(indicator.getActiveSection()?.id).toBe('about');
        expect(indicator.getActiveSection()?.label).toBe('About SJCCC');
    });

    it('positions badge below announcement bar via --bar-height, removes mobile ellipsis clipping, and removes bottom pill golden line', () => {
        const readingCss = fs.readFileSync(path.join(process.cwd(), 'src/css/components/reading-progress.css'), 'utf-8');
        const navMobileCss = fs.readFileSync(path.join(process.cwd(), 'src/css/layout/navigation-mobile.css'), 'utf-8');
        const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');

        // Badge positioned below #announcementBar and transitions smoothly on dismiss
        expect(readingCss).toContain('calc(var(--header-height, 72px) + var(--bar-height, 0px) + 10px)');
        expect(readingCss).toContain('calc(var(--header-height, 64px) + var(--bar-height, 0px) + 6px)');
        expect(readingCss).toContain('top 280ms cubic-bezier(0.16, 1, 0.3, 1)');

        // No 140px ellipsis truncation cutoff
        expect(readingCss).not.toContain('max-width: 140px');
        expect(readingCss).not.toContain('text-overflow: ellipsis');
        expect(readingCss).toContain('@keyframes readingBadgeTitleRotate');
        expect(readingCss).toContain('clamp(');

        // Bottom nav pill golden line removed from HTML and CSS
        expect(indexHtml).not.toContain('id="mobileBottomProgressTrack"');
        expect(indexHtml).not.toContain('id="mobileBottomProgressFill"');
        expect(navMobileCss).not.toContain('.mobile-bottom-progress-track');
        expect(navMobileCss).not.toContain('.mobile-bottom-progress-fill');
    });
});
