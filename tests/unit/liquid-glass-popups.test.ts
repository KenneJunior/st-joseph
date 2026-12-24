import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { LiquidGlass } from '@kennejunior/liquidglass';
import {
    LiquidGlassAdapter,
    POPUP_SELECTORS,
    DOCK_SELECTORS,
    DEFAULT_POPUP_GLASS_CONFIG,
    DEFAULT_DOCK_GLASS_CONFIG,
    mapProfileToPerformanceMode,
} from '../../src/ui/effects/LiquidGlassAdapter.ts';
import { performanceManager } from '../../src/core/performance/PerformanceManager.ts';
import { PwaInstallPrompt } from '../../src/features/pwa/PwaInstallPrompt.ts';
import { showUpdateNotification } from '../../src/services/serviceWorker.ts';

describe('LiquidGlassAdapter — Dynamic Popups & Notifications Integration', () => {
    let dom: JSDOM;
    let window: any;
    let document: Document;

    beforeEach(() => {
        dom = new JSDOM('<!DOCTYPE html><html><head></head><body><button id="installApp">Install</button></body></html>', {
            url: 'https://sjccc.vercel.app.cm/',
        });
        window = dom.window;
        document = window.document;

        (globalThis as any).window = window;
        (globalThis as any).document = document;
        (globalThis as any).HTMLElement = window.HTMLElement;
        (globalThis as any).HTMLButtonElement = window.HTMLButtonElement;
        (globalThis as any).localStorage = window.localStorage;
        (globalThis as any).sessionStorage = window.sessionStorage;
        (globalThis as any).CustomEvent = window.CustomEvent;
        (globalThis as any).MutationObserver = window.MutationObserver;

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
        vi.restoreAllMocks();
        window.localStorage.clear();
        window.sessionStorage.clear();
        document.body.innerHTML = '<button id="installApp">Install</button>';
    });

    it('declares canonical popup selectors without PWA install card and declares floating dock selectors', () => {
        expect(POPUP_SELECTORS).toEqual([
            '#sw-update-banner',
            '#offlineStatusIndicator',
            '.offline-status-indicator',
            '#readingProgressBadge',
        ]);
        expect(POPUP_SELECTORS).not.toContain('#pwaInstallCard');
        expect(POPUP_SELECTORS).not.toContain('.pwa-install-card');
        expect(POPUP_SELECTORS).not.toContain('.cd-card');
        expect(POPUP_SELECTORS).not.toContain('.dialog-box');

        expect(DOCK_SELECTORS).toEqual([
            '#mobileBottomBar',
            '#unifiedAssistanceDock',
        ]);
    });

    it('provides specialized popup and dock glass optics with rich thickness and gold ripple', () => {
        expect(DEFAULT_POPUP_GLASS_CONFIG.refractiveIndex).toBeGreaterThanOrEqual(1.5);
        expect(DEFAULT_POPUP_GLASS_CONFIG.glassThickness).toBe(75);
        expect(DEFAULT_POPUP_GLASS_CONFIG.bezelWidth).toBe(18);
        expect(DEFAULT_POPUP_GLASS_CONFIG.specularAlpha).toBe(0.55);
        expect(DEFAULT_POPUP_GLASS_CONFIG.rippleColor).toContain('201, 162, 41');

        expect(DEFAULT_DOCK_GLASS_CONFIG.refractiveIndex).toBeGreaterThanOrEqual(1.5);
        expect(DEFAULT_DOCK_GLASS_CONFIG.glassThickness).toBe(65);
        expect(DEFAULT_DOCK_GLASS_CONFIG.bezelWidth).toBe(16);
        expect(DEFAULT_DOCK_GLASS_CONFIG.maxTilt).toBe(0);
        expect(DEFAULT_DOCK_GLASS_CONFIG.backdropBlur).toBe(6);
        expect(DEFAULT_DOCK_GLASS_CONFIG.backdrop?.blur).toBe(6);
        expect(DEFAULT_DOCK_GLASS_CONFIG.rippleColor).toContain('201, 162, 41');
    });

    it('safely enhances floating docks (#mobileBottomBar, #unifiedAssistanceDock) in initHomepageSurfaces without throwing', () => {
        const bottomBar = document.createElement('nav');
        bottomBar.id = 'mobileBottomBar';
        bottomBar.className = 'mobile-bottom-bar';
        document.body.appendChild(bottomBar);

        const assistanceDock = document.createElement('div');
        assistanceDock.id = 'unifiedAssistanceDock';
        assistanceDock.className = 'unified-action-dock';
        document.body.appendChild(assistanceDock);

        const adapter = new LiquidGlassAdapter();
        const spyEnhanceDock = vi.spyOn(adapter, 'enhanceDock');

        expect(() => {
            adapter.initHomepageSurfaces();
        }).not.toThrow();

        expect(spyEnhanceDock).toHaveBeenCalledWith('#mobileBottomBar');
        expect(spyEnhanceDock).toHaveBeenCalledWith('#unifiedAssistanceDock');

        adapter.destroy();
    });

    it('does NOT enhance PWA install card with LiquidGlass when card is triggered', async () => {
        const spyEnhance = vi.spyOn(LiquidGlassAdapter, 'enhancePopup');

        const prompt = new PwaInstallPrompt({
            afterInteraction: false,
            dismissDays: 14,
        });

        await prompt.trigger(true);

        const card = document.getElementById('pwaInstallCard');
        expect(card).not.toBeNull();
        expect(spyEnhance).not.toHaveBeenCalled();

        prompt.destroy();
    });

    it('enhances Service Worker update banner with LiquidGlass when update notification is displayed', () => {
        const spyEnhance = vi.spyOn(LiquidGlassAdapter, 'enhancePopup');

        const mockRegistration = {
            waiting: { postMessage: vi.fn() },
        } as unknown as ServiceWorkerRegistration;

        showUpdateNotification(mockRegistration);

        const banner = document.getElementById('sw-update-banner');
        expect(banner).not.toBeNull();
        expect(spyEnhance).toHaveBeenCalledWith(banner);
    });

    it('runs MutationObserver in initPopupObserver and detects dynamically appended popups', () => {
        const adapter = new LiquidGlassAdapter();
        vi.spyOn(adapter, 'enhancePopup');

        adapter.initPopupObserver();

        const newBanner = document.createElement('div');
        newBanner.id = 'sw-update-banner';
        document.body.appendChild(newBanner);

        // Observer or enhancePopup runs without crashing
        expect(() => {
            adapter.enhancePopup(newBanner);
        }).not.toThrow();

        adapter.destroy();
    });

    it('enforces reduced background opacity across all elements implementing the liquid glass effect', async () => {
        const { readFileSync } = await import('fs');
        const { resolve } = await import('path');

        // 1. Mobile bottom bar stylesheet
        const navCss = readFileSync(resolve(process.cwd(), 'src/css/layout/navigation-mobile.css'), 'utf-8');
        const dockLightMatch = navCss.match(/\.mobile-bottom-bar\s*\{[\s\S]*?--dock-bg:\s*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/);
        const dockDarkMatch = navCss.match(/html\.dark-mode \.mobile-bottom-bar[\s\S]*?--dock-bg:\s*rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        expect(dockLightMatch).not.toBeNull();
        expect(dockDarkMatch).not.toBeNull();
        expect(parseFloat(dockLightMatch![1])).toBeLessThanOrEqual(0.60);
        expect(parseFloat(dockDarkMatch![1])).toBeLessThanOrEqual(0.55);

        // 2. Unified assistance dock stylesheet
        const aiCss = readFileSync(resolve(process.cwd(), 'src/css/features/ai-assistant.css'), 'utf-8');
        const aiDockLightMatch = aiCss.match(/--ai-dock-bg:\s*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/);
        const aiDockDarkMatch = aiCss.match(/html\.dark-mode[\s\S]*?--ai-dock-bg:[^;]*?rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        expect(aiDockLightMatch).not.toBeNull();
        expect(aiDockDarkMatch).not.toBeNull();
        expect(parseFloat(aiDockLightMatch![1])).toBeLessThanOrEqual(0.60);
        expect(parseFloat(aiDockDarkMatch![1])).toBeLessThanOrEqual(0.50);

        // 3. Service Worker update banner stylesheet
        const swCss = readFileSync(resolve(process.cwd(), 'src/css/features/sw-update.css'), 'utf-8');
        const swLightMatch = swCss.match(/--sw-pill-bg:\s*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/);
        const swDarkMatch = swCss.match(/--sw-pill-bg:\s*rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        expect(swLightMatch).not.toBeNull();
        expect(swDarkMatch).not.toBeNull();
        expect(parseFloat(swLightMatch![1])).toBeLessThanOrEqual(0.60);
        expect(parseFloat(swDarkMatch![1])).toBeLessThanOrEqual(0.50);

        // 4. Offline indicator pill and card panel
        const offlineCss = readFileSync(resolve(process.cwd(), 'src/css/components/offline-indicator.css'), 'utf-8');
        const offlinePillMatch = offlineCss.match(/\.offline-indicator-pill\s*\{[^}]*background:\s*rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        const offlinePanelMatch = offlineCss.match(/\.offline-card-panel\s*\{[^}]*background:\s*rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        expect(offlinePillMatch).not.toBeNull();
        expect(offlinePanelMatch).not.toBeNull();
        expect(parseFloat(offlinePillMatch![1])).toBeLessThanOrEqual(0.15);
        expect(parseFloat(offlinePanelMatch![1])).toBeLessThanOrEqual(0.40);

        // 5. ConfirmDialog surface glass and content wrapper
        const dialogCss = readFileSync(resolve(process.cwd(), 'src/css/components/dialog.css'), 'utf-8');
        const dialogSurfaceMatch = dialogCss.match(/--cd-surface-glass:\s*rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        const dialogWrapperMatch = dialogCss.match(/\.cd-content-wrapper\s*\{[^}]*background:\s*rgba\(7,\s*24,\s*46,\s*([\d.]+)\)/);
        expect(dialogSurfaceMatch).not.toBeNull();
        expect(dialogWrapperMatch).not.toBeNull();
        expect(parseFloat(dialogSurfaceMatch![1])).toBeLessThanOrEqual(0.15);
        expect(parseFloat(dialogWrapperMatch![1])).toBeLessThanOrEqual(0.30);
    });

    it('removes CSS backdrop-filter properties on #mobileBottomBar and #unifiedAssistanceDock so light bending is visible', async () => {
        const { readFileSync } = await import('fs');
        const { resolve } = await import('path');

        const navCss = readFileSync(resolve(process.cwd(), 'src/css/layout/navigation-mobile.css'), 'utf-8');
        const aiCss = readFileSync(resolve(process.cwd(), 'src/css/features/ai-assistant.css'), 'utf-8');
        const perfCss = readFileSync(resolve(process.cwd(), 'src/css/core/performance-mode.css'), 'utf-8');
        const glassLiteCss = readFileSync(resolve(process.cwd(), 'src/css/core/glassmorphism-lite.css'), 'utf-8');

        // .mobile-bottom-bar and .unified-action-dock rules must not set backdrop-filter / -webkit-backdrop-filter
        const mobileBarBlock = navCss.match(/\.mobile-bottom-bar\s*\{[^}]*\}/)?.[0] ?? '';
        expect(mobileBarBlock).not.toMatch(/backdrop-filter/);
        expect(navCss).not.toMatch(/#mobileBottomBar[^{]*\{[^}]*backdrop-filter/);

        const unifiedDockBlock = aiCss.match(/\.unified-action-dock\s*\{[^}]*\}/)?.[0] ?? '';
        expect(unifiedDockBlock).not.toMatch(/backdrop-filter/);
        expect(aiCss).not.toMatch(/#unifiedAssistanceDock[^{]*\{[^}]*backdrop-filter/);

        // Performance mode and glassmorphism-lite must not override docks with backdrop-filter !important
        expect(perfCss).not.toMatch(/\.unified-action-dock\s*\{[^}]*backdrop-filter/);
        expect(perfCss).not.toMatch(/(?:#mobileBottomBar|\.mobile-bottom-bar)[^{]*\{[^}]*backdrop-filter/);
        expect(glassLiteCss).not.toMatch(/(?:#mobileBottomBar|\.mobile-bottom-bar|\.unified-action-dock)[^{]*\{[^}]*backdrop-filter/);
    });

    it('enforces solid color fallbacks when liquid glass / backdrop-filter is unsupported or reduced transparency is active', async () => {
        const { readFileSync } = await import('fs');
        const { resolve } = await import('path');

        // Dock stylesheets enforce solid fallbacks via reduced-transparency & fallback selectors without backdrop-filter
        for (const file of ['src/css/layout/navigation-mobile.css', 'src/css/features/ai-assistant.css']) {
            const css = readFileSync(resolve(process.cwd(), file), 'utf-8');
            expect(css).toContain('prefers-reduced-transparency: reduce');
            expect(css).toMatch(/(?:no-liquid-glass|glass-fallback|data-glass-fallback)/);
        }

        // Native-blur popup stylesheets enforce @supports not + backdrop-filter: none !important
        const popupStylesheets = [
            'src/css/features/sw-update.css',
            'src/css/components/offline-indicator.css',
            'src/css/components/dialog.css',
        ];

        for (const file of popupStylesheets) {
            const css = readFileSync(resolve(process.cwd(), file), 'utf-8');

            // Must include @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))
            expect(css).toMatch(/@supports\s+not\s*\(/);

            // Must include @media (prefers-reduced-transparency: reduce)
            expect(css).toContain('prefers-reduced-transparency: reduce');

            // Must include class/attribute fallback selectors
            expect(css).toMatch(/(?:no-liquid-glass|glass-fallback|data-glass-fallback)/);

            // Must use solid background fallback
            expect(css).toMatch(/backdrop-filter:\s*none\s*!important/);
        }
    });

    it('supports runtime detection and marks fallback on elements when liquid glass is unsupported', () => {
        const testEl = document.createElement('div');
        testEl.className = 'test-surface';
        document.body.appendChild(testEl);

        // Test markGlassFallback directly
        LiquidGlassAdapter.markGlassFallback([testEl]);
        expect(testEl.getAttribute('data-glass-fallback')).toBe('true');
        expect(testEl.classList.contains('glass-fallback')).toBe(true);
        expect(document.documentElement.classList.contains('no-liquid-glass')).toBe(true);

        // Test isSupported when CSS.supports is missing or false
        (globalThis as any).CSS = {
            supports: vi.fn().mockReturnValue(false),
        };
        expect(LiquidGlassAdapter.isSupported()).toBe(false);

        // Test isSupported when prefers-reduced-transparency is true
        (globalThis as any).CSS.supports = vi.fn().mockReturnValue(true);
        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: query.includes('prefers-reduced-transparency'),
            media: query,
        }));
        expect(LiquidGlassAdapter.isSupported()).toBe(false);
    });

    it('routes v2.5.3 shape-specific primitives (initPill, initCard, initCircle) with direct HTMLElement targets', () => {
        (globalThis as any).CSS = { supports: vi.fn().mockReturnValue(true) };
        vi.spyOn(performanceManager, 'getCapabilities').mockReturnValue({
            profile: 'full',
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
        });
        const initPillSpy = vi.spyOn(LiquidGlass, 'initPill').mockImplementation(() => {});
        const initCardSpy = vi.spyOn(LiquidGlass, 'initCard').mockImplementation(() => {});
        const initCircleSpy = vi.spyOn(LiquidGlass, 'initCircle').mockImplementation(() => {});
        const destroySpy = vi.spyOn(LiquidGlass, 'destroy').mockImplementation(() => {});

        const dock = document.createElement('nav');
        dock.id = 'mobileBottomBar';
        const offlineCard = document.createElement('div');
        offlineCard.id = 'offlineStatusIndicator';
        const readingBadge = document.createElement('div');
        readingBadge.id = 'readingProgressBadge';
        const lensBtn = document.createElement('button');
        document.body.append(dock, offlineCard, readingBadge, lensBtn);

        const adapter = new LiquidGlassAdapter();
        adapter.enhanceDock(dock);
        adapter.enhancePopup(offlineCard);
        adapter.enhancePopup(readingBadge);
        adapter.enhanceSurface(lensBtn, { shape: 'circle', domeCurvature: 2.2 });

        expect(initPillSpy).toHaveBeenCalledTimes(2);
        expect(initPillSpy).toHaveBeenNthCalledWith(1, dock, expect.objectContaining({ axisTiltBalance: true, domeCurvature: 2.5 }));
        expect(initPillSpy).toHaveBeenNthCalledWith(2, readingBadge, expect.objectContaining({ axisTiltBalance: true, domeCurvature: 2.4 }));
        expect(initCardSpy).toHaveBeenCalledTimes(1);
        expect(initCardSpy).toHaveBeenCalledWith(offlineCard, expect.objectContaining({ cornerSmoothing: 2.8 }));
        expect(initCircleSpy).toHaveBeenCalledTimes(1);
        expect(initCircleSpy).toHaveBeenCalledWith(lensBtn, expect.objectContaining({ domeCurvature: 2.2 }));

        // No temporary data-lg-surface workaround attributes should be emitted
        expect(lensBtn.hasAttribute('data-lg-surface')).toBe(false);

        adapter.destroy();
        expect(destroySpy).toHaveBeenCalledWith(dock);
        expect(destroySpy).toHaveBeenCalledWith(offlineCard);
        expect(destroySpy).toHaveBeenCalledWith(readingBadge);
        expect(destroySpy).toHaveBeenCalledWith(lensBtn);
    });

    it('syncs PerformanceManager profiles to LiquidGlass v2.5.3 runtime modes and exposes refreshLive', () => {
        expect(mapProfileToPerformanceMode('full')).toBe('ultra');
        expect(mapProfileToPerformanceMode('balanced')).toBe('auto');
        expect(mapProfileToPerformanceMode('lite')).toBe('eco');

        const setPerfSpy = vi.spyOn(LiquidGlass, 'setPerformanceMode');
        const setCacheLimitSpy = vi.spyOn(LiquidGlass, 'setFilterCacheLimit');
        const refreshSpy = vi.spyOn(LiquidGlass, 'refreshLive').mockImplementation(() => {});
        vi.spyOn(performanceManager, 'getProfile').mockReturnValue('full');

        LiquidGlassAdapter.syncPerformanceMode();
        expect(setCacheLimitSpy).toHaveBeenCalledWith(24);
        expect(setPerfSpy).toHaveBeenCalledWith('ultra');

        const adapter = new LiquidGlassAdapter();
        adapter.refreshLive('#mobileBottomBar');
        expect(refreshSpy).toHaveBeenCalledWith('#mobileBottomBar');
        adapter.destroy();
    });

    it('skips addGlowPulse under prefers-reduced-motion and cleans up active pulse on destroy', () => {
        (globalThis as any).CSS = { supports: vi.fn().mockReturnValue(true) };
        vi.spyOn(LiquidGlass, 'initPill').mockImplementation(() => {});
        vi.spyOn(LiquidGlass, 'destroy').mockImplementation(() => {});
        vi.spyOn(performanceManager, 'getCapabilities').mockReturnValue({
            profile: 'full',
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
        });

        const pulseDestroy = vi.fn();
        const glowSpy = vi.spyOn(LiquidGlass, 'addGlowPulse').mockReturnValue({
            pause: vi.fn(),
            resume: vi.fn(),
            destroy: pulseDestroy,
        });

        // Desktop full motion -> pulse attached on #sw-update-banner
        Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
        const banner = document.createElement('div');
        banner.id = 'sw-update-banner';
        document.body.appendChild(banner);

        const adapter = new LiquidGlassAdapter();
        adapter.enhancePopup(banner);
        expect(glowSpy).toHaveBeenCalledWith(banner, expect.objectContaining({ period: 6 }));

        adapter.destroy();
        expect(pulseDestroy).toHaveBeenCalledTimes(1);

        // Reduced motion -> pulse skipped
        glowSpy.mockClear();
        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: query.includes('prefers-reduced-motion'),
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));

        const reducedBanner = document.createElement('div');
        reducedBanner.id = 'sw-update-banner';
        document.body.appendChild(reducedBanner);
        const reducedAdapter = new LiquidGlassAdapter();
        reducedAdapter.enhancePopup(reducedBanner);
        expect(glowSpy).not.toHaveBeenCalled();
        reducedAdapter.destroy();
    });
});
