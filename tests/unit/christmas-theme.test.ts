import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import {
    ChristmasTheme,
    isChristmasSeason,
    getChristmasGreeting,
} from '../../src/features/seasonal/ChristmasTheme.ts';
import { STORAGE_KEYS } from '../../src/core/storage/storageKeys.ts';
import { performanceManager } from '../../src/core/performance/PerformanceManager.ts';

describe('ChristmasTheme — Automatic Seasonal Window & Controls', () => {
    let dom: JSDOM;
    let window: any;
    let document: Document;

    const makeHtml = () => `
      <!DOCTYPE html>
      <html>
        <head></head>
        <body>
          <header id="mainHeader"><div class="header-inner"></div></header>
          <main>
            <section id="heroSection">
              <div class="school-header">
                <h1>SJCCC</h1>
                <span class="hero-badge">Edificamus Regnum Dei</span>
              </div>
            </section>
            <section id="about"></section>
          </main>
          <footer id="contact">
            <p class="copyright">© 2026 SJCCC</p>
          </footer>
        </body>
      </html>
    `;

    beforeEach(() => {
        dom = new JSDOM(makeHtml(), { url: 'https://saintjosephcollege.vercel.app/' });
        window = dom.window;
        document = window.document;

        (globalThis as any).window = window;
        (globalThis as any).document = document;
        (globalThis as any).HTMLElement = window.HTMLElement;
        (globalThis as any).HTMLButtonElement = window.HTMLButtonElement;
        (globalThis as any).KeyboardEvent = window.KeyboardEvent;
        (globalThis as any).requestAnimationFrame = (cb: () => void) => {
            cb();
            return 0;
        };
        (globalThis as any).localStorage = window.localStorage;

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

        const fullCaps = {
            profile: 'full' as const,
            allowBackdropBlur: true,
            allowComplexTransitions: true,
            allowParallax: true,
            allowContinuousCanvas: true,
            allowParticles: true,
            particleCount: 60,
            dustDensity: 0.65,
            animationDurationScale: 1,
            enableLiquidGlass: true,
            enableTilt: true,
            scrollThrottleMs: 0,
        };
        vi.spyOn(performanceManager, 'getCapabilities').mockReturnValue(fullCaps);
        vi.spyOn(performanceManager, 'subscribe').mockImplementation((listener) => {
            listener(fullCaps);
            return () => {};
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        window.localStorage.clear();
        document.documentElement.className = '';
        document.documentElement.removeAttribute('data-season');
    });

    describe('isChristmasSeason date gate', () => {
        it('stays inactive on November 30 and activates on December 1', () => {
            expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false);
            expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
        });

        it('remains active throughout December including Christmas Eve and New Years Eve', () => {
            expect(isChristmasSeason(new Date(2026, 11, 24))).toBe(true);
            expect(isChristmasSeason(new Date(2026, 11, 25))).toBe(true);
            expect(isChristmasSeason(new Date(2026, 11, 31))).toBe(true);
        });

        it('stays active through the first week of January (Jan 1 – Jan 7 inclusive)', () => {
            expect(isChristmasSeason(new Date(2027, 0, 1))).toBe(true);
            expect(isChristmasSeason(new Date(2027, 0, 6))).toBe(true);
            expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(true);
        });

        it('automatically stops strictly after the first week of January (Jan 8+)', () => {
            expect(isChristmasSeason(new Date(2027, 0, 8))).toBe(false);
            expect(isChristmasSeason(new Date(2027, 0, 15))).toBe(false);
            expect(isChristmasSeason(new Date(2027, 1, 14))).toBe(false);
            expect(isChristmasSeason(new Date(2027, 6, 4))).toBe(false);
        });

        it('supports ?christmas=on|off preview URL overrides without changing date rules', () => {
            expect(isChristmasSeason(new Date(2027, 6, 4), '?christmas=on')).toBe(true);
            expect(isChristmasSeason(new Date(2027, 6, 4), '?christmas=true')).toBe(true);
            expect(isChristmasSeason(new Date(2026, 11, 25), '?christmas=off')).toBe(false);
            expect(isChristmasSeason(new Date(2026, 11, 25), '?christmas=0')).toBe(false);
        });
    });

    describe('getChristmasGreeting copy', () => {
        it('returns Christmas Eve/Day warmth on Dec 24–26 referencing upcoming New Year', () => {
            const g = getChristmasGreeting(new Date(2026, 11, 24));
            expect(g.badge).toBe('Merry Christmas');
            expect(g.footer).toContain('2027');
        });

        it('returns Blessed New Year / Epiphany copy during Jan 1–7', () => {
            const g = getChristmasGreeting(new Date(2027, 0, 3));
            expect(g.badge).toContain('2027');
            expect(g.headline).toContain('Epiphany');
        });
    });

    describe('DOM lifecycle, snow toggle & cleanup', () => {
        it('activates DOM elements during Christmas season and cleans them up on destroy()', () => {
            const theme = new ChristmasTheme({ date: new Date(2026, 11, 24) });
            expect(theme.isActive()).toBe(true);
            expect(document.documentElement.classList.contains('christmas-season')).toBe(true);
            expect(document.documentElement.getAttribute('data-season')).toBe('christmas');
            expect(document.querySelector('.christmas-garland')).not.toBeNull();
            expect(document.getElementById('christmasGreetingCard')).not.toBeNull();
            expect(document.getElementById('principalChristmasCardSection')).not.toBeNull();
            expect(document.getElementById('christmasFooterBlessing')).not.toBeNull();
            expect(document.getElementById('christmasSnowLayer')).not.toBeNull();

            theme.destroy();
            expect(theme.isActive()).toBe(false);
            expect(document.documentElement.classList.contains('christmas-season')).toBe(false);
            expect(document.documentElement.getAttribute('data-season')).toBeNull();
            expect(document.querySelector('.christmas-garland')).toBeNull();
            expect(document.getElementById('christmasGreetingCard')).toBeNull();
            expect(document.getElementById('principalChristmasCardSection')).toBeNull();
            expect(document.getElementById('christmasCardModal')).toBeNull();
            expect(document.getElementById('christmasFooterBlessing')).toBeNull();
            expect(document.getElementById('christmasSnowLayer')).toBeNull();
        });

        it('does not mount any festive DOM elements on January 8', () => {
            const theme = new ChristmasTheme({ date: new Date(2027, 0, 8) });
            expect(theme.isActive()).toBe(false);
            expect(document.documentElement.classList.contains('christmas-season')).toBe(false);
            expect(document.querySelector('.christmas-garland')).toBeNull();
            expect(document.getElementById('christmasGreetingCard')).toBeNull();
            expect(document.getElementById('principalChristmasCardSection')).toBeNull();
            expect(document.getElementById('christmasCardModal')).toBeNull();
            expect(document.getElementById('christmasSnowLayer')).toBeNull();
            theme.destroy();
        });

        it('opens and closes the Principal Christmas card modal with keyboard and backdrop support', () => {
            const theme = new ChristmasTheme({ date: new Date(2026, 11, 24) });
            const section = document.getElementById('principalChristmasCardSection');
            expect(section).not.toBeNull();

            const img = section?.querySelector('img') as HTMLImageElement;
            expect(img.getAttribute('src')).toBe('/assets/ChristmasCard.jpg');

            const downloadLink = section?.querySelector('a[download]') as HTMLAnchorElement;
            expect(downloadLink.getAttribute('href')).toBe('/assets/ChristmasCard.jpg');

            const heroPreviewBtn = document.getElementById('christmasCardHeroPreview') as HTMLButtonElement;
            expect(heroPreviewBtn).not.toBeNull();
            expect(heroPreviewBtn.querySelector('img')?.getAttribute('src')).toBe('/assets/ChristmasCard.jpg');

            const heroBtn = document.getElementById('christmasCardHeroBtn') as HTMLButtonElement;
            expect(heroBtn).not.toBeNull();
            expect(heroBtn.textContent?.trim()).toBe('Christmas Card');
            heroBtn.click();

            const modal = document.getElementById('christmasCardModal') as HTMLElement;
            expect(modal).not.toBeNull();
            expect(modal.querySelector('#christmasCardModalTitle')?.textContent?.trim()).toBe('Christmas Card · 2027');
            expect(modal.hidden).toBe(false);
            expect(document.body.style.overflow).toBe('hidden');
            expect(document.documentElement.classList.contains('christmas-card-modal-open')).toBe(true);

            // Escape closes modal and restores overflow
            document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
            expect(modal.hidden).toBe(true);
            expect(document.body.style.overflow).toBe('');
            expect(document.documentElement.classList.contains('christmas-card-modal-open')).toBe(false);

            // Re-open via showcase trigger button and close via backdrop click
            const frameBtn = document.getElementById('principalChristmasCardTrigger') as HTMLButtonElement;
            frameBtn.click();
            expect(modal.hidden).toBe(false);
            const backdrop = modal.querySelector('.christmas-card-modal__backdrop') as HTMLElement;
            backdrop.click();
            expect(modal.hidden).toBe(true);

            theme.destroy();
        });

        it('opens the Principal card modal directly on the prospectus page without injecting the home showcase section', () => {
            document.body.innerHTML = `
              <header id="mainHeader"><div class="header-inner"></div></header>
              <main><div class="prospectus-hero__content"></div></main>
              <footer><p class="copyright">© 2026 SJCCC</p></footer>
            `;
            const theme = new ChristmasTheme({ date: new Date(2026, 11, 24), page: 'prospectus' });
            expect(document.getElementById('principalChristmasCardSection')).toBeNull();
            const heroBtn = document.getElementById('christmasCardHeroBtn') as HTMLButtonElement;
            expect(heroBtn).not.toBeNull();
            heroBtn.click();
            const modal = document.getElementById('christmasCardModal') as HTMLElement;
            expect(modal.hidden).toBe(false);
            theme.destroy();
            expect(document.body.style.overflow).toBe('');
        });

        it('persists snowfall toggle preference and updates snow layer', () => {
            const theme = new ChristmasTheme({ date: new Date(2026, 11, 24) });
            expect(document.getElementById('christmasSnowLayer')).not.toBeNull();

            const btn = document.getElementById('christmasSnowToggle') as HTMLButtonElement;
            btn.click();

            expect(theme.areEffectsEnabled()).toBe(false);
            expect(window.localStorage.getItem(STORAGE_KEYS.CHRISTMAS_EFFECTS)).toBe('off');
            expect(document.getElementById('christmasSnowLayer')).toBeNull();
            expect(document.documentElement.classList.contains('christmas-effects-paused')).toBe(true);

            btn.click();
            expect(theme.areEffectsEnabled()).toBe(true);
            expect(window.localStorage.getItem(STORAGE_KEYS.CHRISTMAS_EFFECTS)).toBe('on');
            expect(document.getElementById('christmasSnowLayer')).not.toBeNull();
            theme.destroy();
        });

        it('suppresses snow layer when prefers-reduced-motion or lite mode is active', () => {
            window.matchMedia = vi.fn().mockImplementation((query: string) => ({
                matches: query.includes('prefers-reduced-motion'),
                media: query,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            }));

            const reducedTheme = new ChristmasTheme({ date: new Date(2026, 11, 24) });
            expect(reducedTheme.isActive()).toBe(true);
            expect(document.getElementById('christmasSnowLayer')).toBeNull();
            reducedTheme.destroy();

            window.matchMedia = vi.fn().mockImplementation((query: string) => ({
                matches: false,
                media: query,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            }));
            const liteCaps = {
                profile: 'lite' as const,
                allowBackdropBlur: false,
                allowComplexTransitions: false,
                allowParallax: false,
                allowContinuousCanvas: false,
                allowParticles: false,
                particleCount: 0,
                dustDensity: 0,
                animationDurationScale: 0,
                enableLiquidGlass: false,
                enableTilt: false,
                scrollThrottleMs: 100,
            };
            vi.spyOn(performanceManager, 'getCapabilities').mockReturnValue(liteCaps);
            vi.spyOn(performanceManager, 'subscribe').mockImplementation((listener) => {
                listener(liteCaps);
                return () => {};
            });

            const liteTheme = new ChristmasTheme({ date: new Date(2026, 11, 24) });
            expect(liteTheme.isActive()).toBe(true);
            expect(document.getElementById('christmasSnowLayer')).toBeNull();
            liteTheme.destroy();
        });
    });
});
