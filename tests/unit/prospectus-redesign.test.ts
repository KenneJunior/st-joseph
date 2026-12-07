import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { JSDOM } from 'jsdom';
import { ProspectusApp } from '../../src/pages/prospectus/prospectus.ts';

describe('SJCCC Redesigned Prospectus Interactive Suite', () => {
    const rootDir = process.cwd();
    const htmlContent = fs.readFileSync(path.join(rootDir, 'prospectus.html'), 'utf-8');
    const cssEntrypoint = fs.readFileSync(path.join(rootDir, 'src/css/prospectus.css'), 'utf-8');
    const prospectusCssDir = path.join(rootDir, 'src/css/prospectus');
    const readModuleCss = (name: string) => fs.readFileSync(path.join(prospectusCssDir, name), 'utf-8');
    const allModularCss = fs
        .readdirSync(prospectusCssDir)
        .filter((f) => f.endsWith('.css'))
        .map((f) => readModuleCss(f))
        .join('\n');

    let dom: JSDOM;
    let appInstance: ProspectusApp | null = null;
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const originalLocalStorage = globalThis.localStorage;
    const originalNavigator = globalThis.navigator;
    const originalMatchMedia = globalThis.matchMedia;
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
    const originalCustomEvent = globalThis.CustomEvent;

    beforeEach(() => {
        vi.useFakeTimers();
        dom = new JSDOM(htmlContent, {
            url: 'https://saintjosephcollege.vercel.app/prospectus.html',
        });

        const matchMediaMock = vi.fn().mockImplementation((query: string) => ({
            matches: query.includes('prefers-reduced-motion'),
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));

        Object.defineProperty(dom.window, 'matchMedia', {
            value: matchMediaMock,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(dom.window, 'scrollTo', {
            value: vi.fn(),
            configurable: true,
            writable: true,
        });

        globalThis.window = dom.window as unknown as Window & typeof globalThis;
        globalThis.document = dom.window.document;
        globalThis.localStorage = dom.window.localStorage;
        globalThis.CustomEvent = dom.window.CustomEvent;
        Object.defineProperty(globalThis, 'navigator', {
            value: dom.window.navigator,
            configurable: true,
            writable: true,
        });
        globalThis.matchMedia = matchMediaMock;
        globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
            cb(16);
            return 1;
        }) as typeof requestAnimationFrame;
    });

    afterEach(() => {
        appInstance?.destroy();
        appInstance = null;
        vi.runOnlyPendingTimers();
        vi.useRealTimers();
        vi.restoreAllMocks();
        globalThis.window = originalWindow;
        globalThis.document = originalDocument;
        globalThis.localStorage = originalLocalStorage;
        globalThis.CustomEvent = originalCustomEvent;
        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true,
            writable: true,
        });
        globalThis.matchMedia = originalMatchMedia;
        globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    });

    it('includes redesigned HTML sections and modular CSS properties across src/css/prospectus/*.css', () => {
        expect(htmlContent).toContain('id="loader"');
        expect(htmlContent).toContain('class="ld-stage"');
        expect(htmlContent).toContain('class="ld-crest"');
        expect(htmlContent).toContain('class="ld-track"');
        expect(htmlContent).toContain('id="progress"');
        expect(htmlContent).toContain('class="hero"');
        expect(htmlContent).toContain('class="ticker"');
        expect(htmlContent).toContain('id="books-stationery"');
        expect(htmlContent).not.toContain('id="userSettingsSection"');
        expect(htmlContent).toContain('id="estTotal"');
        expect(htmlContent).toContain('name="cy"');
        expect(htmlContent).toContain('id="headerSearchBtn"');
        expect(htmlContent).toContain('id="globalSearchModal"');

        // Entrypoint delegates cleanly to all modular CSS stylesheets
        expect(cssEntrypoint).toContain("@import './features/global-search.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/variables.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/header.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/sections.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/tables.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/footer.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/motion.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/responsive.css'");
        expect(cssEntrypoint).toContain("@import './prospectus/print.css'");

        // Specific merged CSS module checks
        expect(readModuleCss('motion.css')).toContain('@keyframes wordUp');
        expect(readModuleCss('motion.css')).toContain('@keyframes rise');
        expect(readModuleCss('motion.css')).toContain('@keyframes tick');
        expect(readModuleCss('tables.css')).toContain('background-size: var(--w)');
        expect(readModuleCss('tables.css')).toContain('.seg');
        expect(readModuleCss('footer.css')).toContain('.foot');
        expect(readModuleCss('footer.css')).toContain('.strip');
        expect(readModuleCss('print.css')).toContain('.dt tr.dim');
        expect(readModuleCss('header.css')).toContain('margin-top: env(safe-area-inset-top, 0px)');
        expect(readModuleCss('header.css')).toContain('html.prospectus-page .header-search-btn');
        expect(readModuleCss('base.css')).toContain('.sr-only');
        expect(readModuleCss('document.css')).toContain('/assets/st_joseph_prospectus.jfif');
        expect(allModularCss).toContain('--st:');

        const swSource = fs.readFileSync(path.join(rootDir, 'src/sw.ts'), 'utf-8');
        expect(swSource).toContain("pathname.startsWith('/src/')");
    });

    it('splits hero heading words for animation, clones ticker track, and staggers nav/card items', () => {
        appInstance = new ProspectusApp();

        const wordSpans = document.querySelectorAll('.hero h1 .w > span');
        expect(wordSpans.length).toBe(5);
        expect(document.querySelector('.hero h1')?.getAttribute('aria-label')).toBe(
            "SAINT JOSEPH'S CATHOLIC COMPREHENSIVE COLLEGE"
        );
        expect(wordSpans[2].getAttribute('style')).toContain('--i: 2');

        const tickerTracks = document.querySelectorAll('.ticker > div > span');
        expect(tickerTracks.length).toBe(2);
        expect(tickerTracks[1].getAttribute('aria-hidden')).toBe('true');

        const firstCardListItem = document.querySelector<HTMLElement>('.card ul li');
        expect(firstCardListItem?.style.getPropertyValue('--i')).toBe('0');

        const navLinks = document.querySelectorAll<HTMLElement>('#navMenu a');
        expect(navLinks.length).toBeGreaterThanOrEqual(10);
        expect(navLinks[1].style.getPropertyValue('--i')).toBe('1');
    });

    it('computes cycle totals dynamically and recalculates fee estimator checkboxes cleanly', () => {
        appInstance = new ProspectusApp();

        const estTotal = document.getElementById('estTotal');
        const estCy = document.getElementById('estCy');
        const estSr = document.getElementById('estSr');
        expect(estTotal?.textContent).toBe('193,000');
        expect(estCy?.textContent).toBe('1st Cycle');

        // Toggle 2nd Cycle radio button
        const cycle2Radio = document.querySelector<HTMLInputElement>('.seg input[value="2"]');
        expect(cycle2Radio).not.toBeNull();
        cycle2Radio!.checked = true;
        cycle2Radio!.dispatchEvent(new dom.window.Event('change', { bubbles: true }));

        expect(estCy?.textContent).toBe('2nd Cycle');
        expect(document.querySelector('tfoot tr[data-total="2"]')?.classList.contains('sel')).toBe(true);
        expect(document.querySelector('tbody tr[data-cy="1"]')?.classList.contains('dim')).toBe(true);
        expect(document.querySelector('tbody tr[data-cy="2"]')?.classList.contains('on')).toBe(true);

        // Select all three optional estimator checkboxes (+2,500 + 5,000 + 1,500 = +9,000 -> 202,000)
        const checkboxes = Array.from(document.querySelectorAll<HTMLInputElement>('.opt input'));
        expect(checkboxes.length).toBe(3);

        checkboxes.forEach((cb) => {
            cb.checked = true;
            cb.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
        });

        expect(estTotal?.textContent).toBe('202,000');
        expect(estSr?.textContent).toBe('Estimated total: 202,000 FCFA');
        expect(document.querySelector('[data-fee="crse"]')?.classList.contains('on')).toBe(true);
        expect(document.querySelector('[data-fee="prac"]')?.classList.contains('on')).toBe(true);
    });

    it('toggles mobile navigation drawer open class and handles Escape key dismissal', () => {
        appInstance = new ProspectusApp();

        const menuToggle = document.getElementById('menuToggle');
        const navMenu = document.getElementById('navMenu');
        expect(menuToggle).not.toBeNull();
        expect(navMenu).not.toBeNull();

        menuToggle!.click();
        expect(navMenu!.classList.contains('open')).toBe(true);
        expect(menuToggle!.getAttribute('aria-expanded')).toBe('true');

        document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(navMenu!.classList.contains('open')).toBe(false);
        expect(menuToggle!.getAttribute('aria-expanded')).toBe('false');
    });

    it('verifies userSettingsSection is removed from DOM and header nav', () => {
        appInstance = new ProspectusApp();

        expect(document.getElementById('userSettingsSection')).toBeNull();
        expect(document.getElementById('sjcccMilestonePushToggle')).toBeNull();
        expect(document.querySelector('#navMenu a[href="#userSettingsSection"]')).toBeNull();
    });

    it('opens the shared global search modal on prospectus and highlights fuzzy & synonym matches in real time', () => {
        appInstance = new ProspectusApp();

        const searchBtn = document.getElementById('headerSearchBtn') as HTMLButtonElement | null;
        const modalEl = document.getElementById('globalSearchModal') as HTMLElement | null;
        const inputEl = document.getElementById('globalSearchInput') as HTMLInputElement | null;

        expect(searchBtn).not.toBeNull();
        expect(modalEl).not.toBeNull();
        expect(inputEl).not.toBeNull();
        expect(modalEl!.hidden).toBe(true);

        searchBtn!.click();
        expect(modalEl!.hidden).toBe(false);
        expect(modalEl!.classList.contains('is-open')).toBe(true);

        // Typo/synonym search ("hostel" -> Boarding section; "tuiton" -> Fees section)
        inputEl!.value = 'hostel';
        inputEl!.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
        vi.advanceTimersByTime(50);

        const bodyEl = document.getElementById('globalSearchBody')!;
        expect(bodyEl.hidden).toBe(false);
        expect(bodyEl.textContent).toContain('Boarding');
        expect(document.querySelectorAll('#printableArea mark.gs-page-highlight').length).toBeGreaterThan(0);

        document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(document.querySelectorAll('mark.gs-page-highlight')).toHaveLength(0);
    });

    it('dismisses the prospectus loader immediately without fake holdback when the page has already loaded', () => {
        const normalMotionMock = vi.fn().mockImplementation(() => ({
            matches: false,
            media: '',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));
        globalThis.matchMedia = normalMotionMock;
        Object.defineProperty(dom.window, 'matchMedia', {
            value: normalMotionMock,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(document, 'readyState', {
            value: 'complete',
            configurable: true,
        });

        appInstance = new ProspectusApp();

        expect(document.documentElement.classList.contains('ready')).toBe(true);
        const loader = document.getElementById('loader');
        expect(loader?.classList.contains('out')).toBe(true);
    });
});
