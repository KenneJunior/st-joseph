/**
 * ============================================================================
 * SJCCC – LiquidGlass UI Adapter
 * Architectural bridge for the external `@kennejunior/liquidglass` (v2.5+) package.
 *
 * Responsibilities:
 * - Controls WHEN and WHERE LiquidGlass is initialized across SJCCC pages
 * - Routes surfaces to v2.5 shape-specific primitives (initPill, initCard, initCircle)
 * - Syncs SJCCC's PerformanceManager profiles with LiquidGlass runtime tiers (ultra/auto/eco)
 * - Integrates with SJCCC's reduced-motion & reduced-transparency accessibility architecture
 * - Manages layered tactile ripples, opt-in breathing glow pulses, live theme refresh,
 *   bounded LRU filter cache limits, and full surface teardown via LiquidGlass.destroy()
 * - Provides graceful fallback to solid CSS surfaces on unsupported devices
 *
 * Strict Architectural Rule:
 * This adapter NEVER reimplements LiquidGlass physics, SVG filter generation,
 * or displacement calculations; all glass rendering is owned by the npm package.
 * ============================================================================
 */

import {
    LiquidGlass,
    type BackdropEngine,
    type CardOptions,
    type CircleOptions,
    type GlassShape,
    type GlowPulseInstance,
    type GlowPulseOptions,
    type LiquidGlassOptions,
    type LruCacheStats,
    type PerformanceMode,
    type PerformanceSnapshot,
    type PillOptions,
    type ResolvedPerformanceTier,
} from '@kennejunior/liquidglass';
import { performanceManager } from '../../core/performance/PerformanceManager.ts';
import type { PerformanceProfile } from '../../core/performance/performanceTypes.ts';

export interface LiquidGlassAdapterConfig extends Partial<LiquidGlassOptions> {
    /** Optical geometry preset routing to initPill / initCard / initCircle / init */
    shape?: GlassShape;
    /** Balance 3D tilt across major/minor pill axes (LiquidGlassPill only) */
    axisTiltBalance?: boolean;
    /** Refractive index for optical bending (defaults to 1.45 - 1.6) */
    refractiveIndex?: number;
    /** Virtual glass thickness in pixels (defaults to 60 - 80) */
    glassThickness?: number;
    /** Bezel border rim width in pixels (defaults to 18) */
    bezelWidth?: number;
    /** Refraction scale multiplier (defaults to 1.1) */
    refractionScale?: number;
    /** Specular highlight opacity 0-1 (defaults to 0.45) */
    specularAlpha?: number;
    /** Maximum tilt angle in degrees on pointer hover */
    maxTilt?: number;
    /** Maximum distance in pixels the element will move towards the cursor */
    magneticPull?: number;
    /** Ambient trailing light orb toggle */
    enableOrb?: boolean;
    /** RGBA color for the ambient orb */
    orbColor?: string;
    /** Mobile gyroscope support toggle */
    enableMobileSupport?: boolean;
    /** Chromatic aberration intensity (defaults to 0.03) */
    aberration?: number;
    /** Ripple color for click/tap interaction */
    rippleColor?: string;
    /** Leading-edge pressure wave refraction ring color for v2.5 layered ripples */
    rippleRingColor?: string;
    /** Enable subtle breathing specular rim sweep via LiquidGlass.addGlowPulse() */
    enableGlowPulse?: boolean;
    /** Custom options for LiquidGlass.addGlowPulse() */
    glowPulse?: GlowPulseOptions;
    /** Optional SVG backdrop Gaussian blur stdDeviation (0 = sharp refraction) */
    backdropBlur?: number;
    /** Optional backdrop filter configuration */
    backdrop?: {
        blur?: number;
        saturation?: number;
        brightness?: number;
        grain?: number;
        reducedMotion?: boolean;
    };
}

export interface LiquidGlassDiagnostics {
    performanceMode: PerformanceMode;
    resolvedTier: ResolvedPerformanceTier;
    reducedMotion: boolean;
    backdropEngine: BackdropEngine;
    cacheStats: LruCacheStats;
    enhancedCount: number;
}

export const POPUP_SELECTORS = [
    '#sw-update-banner',
    '#offlineStatusIndicator',
    '.offline-status-indicator',
    '#readingProgressBadge',
];

const READING_PROGRESS_GLASS_CONFIG: LiquidGlassAdapterConfig = {
    shape: 'pill',
    domeCurvature: 2.4,
    axisTiltBalance: true,
    glassThickness: 36,
    bezelWidth: 7,
    refractionScale: 0.92,
    specularAlpha: 0.38,
    maxTilt: 0,
    elasticity: 0,
    hoverGlow: 0.35,
    caustics: 0,
    enableOrb: false,
    backdropBlur: 0,
};

const SW_UPDATE_BANNER_GLASS_CONFIG: LiquidGlassAdapterConfig = {
    shape: 'pill',
    domeCurvature: 2.5,
    axisTiltBalance: true,
    enableGlowPulse: true,
    glowPulse: {
        period: 6,
        radius: 55,
        intensity: 0.65,
        color: 'rgba(201, 162, 41, 0.85)', // Subtle Catholic Gold rim sweep
    },
};

export const DOCK_SELECTORS = [
    '#mobileBottomBar',
    '#unifiedAssistanceDock',
];

export const DEFAULT_POPUP_GLASS_CONFIG: LiquidGlassAdapterConfig = {
    shape: 'card',
    cornerSmoothing: 2.8,
    domeCurvature: 3.4,
    refractiveIndex: 1.54,
    glassThickness: 75,
    bezelWidth: 18,
    refractionScale: 1.08,
    specularAlpha: 0.55,
    maxTilt: 2,
    aberration: 0.02,
    elasticity: 0.45,
    hoverGlow: 0.7,
    caustics: 0.45,
    rippleColor: 'rgba(201, 162, 41, 0.35)', // Catholic Gold brand accent
    rippleRingColor: 'rgba(243, 215, 121, 0.65)',
};

export const DEFAULT_DOCK_GLASS_CONFIG: LiquidGlassAdapterConfig = {
    shape: 'pill',
    domeCurvature: 2.5,
    axisTiltBalance: true,
    refractiveIndex: 1.54,
    glassThickness: 65,
    bezelWidth: 16,
    refractionScale: 1.05,
    specularAlpha: 0.55,
    maxTilt: 0, // Keep fixed floating docks anchored without 3D edge skew
    magneticPull: 1, // Keep floating docks anchored without cursor drift
    backdrop: { blur: 6, saturation: 1.25, brightness: 1.0 },
    aberration: 0.02,
    elasticity: 0.35,
    hoverGlow: 0.6,
    caustics: 0.35,
    enableOrb: false,
    backdropBlur: 6, // Frosted liquid glass blur (6px) for bottom bar & floating twin dock
    rippleColor: 'rgba(201, 162, 41, 0.35)', // Catholic Gold brand accent
    rippleRingColor: 'rgba(243, 215, 121, 0.65)',
};

const SJCCC_FILTER_CACHE_LIMIT = 24;
const SJCCC_ORB_COLOR = 'rgba(201, 162, 41, 0.12)';

export function mapProfileToPerformanceMode(profile: PerformanceProfile): PerformanceMode {
    switch (profile) {
        case 'full':
            return 'ultra';
        case 'lite':
            return 'eco';
        case 'balanced':
        default:
            return 'auto';
    }
}

export class LiquidGlassAdapter {
    public static readonly shared: LiquidGlassAdapter = new LiquidGlassAdapter();

    private isDestroyed = false;
    private cleanups: Array<() => void> = [];
    private popupObserver: MutationObserver | null = null;
    private enhancedSurfaces: Set<HTMLElement> = new Set();
    private glowPulses: Map<HTMLElement, GlowPulseInstance> = new Map();
    private runtimeSynced = false;

    /**
     * Checks if the user or system prefers reduced transparency.
     */
    public static prefersReducedTransparency(): boolean {
        if (typeof window === 'undefined' || !window.matchMedia) return false;
        return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
    }

    /**
     * Checks if liquid glass / backdrop-filter optics are supported in this browser environment.
     * Evaluates CSS.supports for backdrop-filter and -webkit-backdrop-filter,
     * and checks whether user prefers reduced transparency.
     */
    public static isSupported(): boolean {
        if (typeof window === 'undefined' || typeof document === 'undefined') return false;

        // If central performance manager disabled liquid glass (e.g. Lite mode), yield to solid fallback
        if (!performanceManager.getCapabilities().enableLiquidGlass) {
            return false;
        }

        // If user requests reduced transparency, transparent glass must yield to solid colors
        if (LiquidGlassAdapter.prefersReducedTransparency()) {
            return false;
        }

        // Check CSS backdrop-filter support (standard or webkit prefixed for iOS Safari)
        if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
            const hasStandard = CSS.supports('backdrop-filter', 'blur(1px)');
            const hasWebkit = CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
            if (!hasStandard && !hasWebkit) {
                return false;
            }
        }

        return true;
    }

    /**
     * Applies fallback solid-color attributes and classes to elements
     * so that low-opacity elements display opaque solid institutional colors.
     */
    public static markGlassFallback(elements: HTMLElement[]): void {
        elements.forEach((el) => {
            el.setAttribute('data-glass-fallback', 'true');
            el.classList.add('glass-fallback');
        });
        if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.classList.add('no-liquid-glass');
        }
    }

    /**
     * Checks if the user or system prefers reduced motion.
     */
    public static prefersReducedMotion(): boolean {
        if (typeof window === 'undefined' || !window.matchMedia) return false;
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    /**
     * Checks if the device is a mobile or touch-dominant device with constrained performance budget.
     */
    public static isMobileOrConstrained(): boolean {
        if (typeof window === 'undefined') return false;
        const caps = performanceManager.getCapabilities();
        if (caps.profile === 'lite' || !caps.enableTilt) {
            return true;
        }
        const isSmallScreen = window.innerWidth <= 768;
        const hasCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        return isSmallScreen || hasCoarsePointer;
    }

    /**
     * Synchronizes SJCCC's PerformanceManager profile, reduced-motion state,
     * ambient orb toggle, and LRU cache limit with `@kennejunior/liquidglass` v2.5.
     */
    public static syncPerformanceMode(profile?: PerformanceProfile): PerformanceSnapshot | null {
        if (typeof window === 'undefined') return null;

        try {
            const resolvedProfile = profile ?? performanceManager.getProfile();
            const mode = mapProfileToPerformanceMode(resolvedProfile);
            const reducedMotion = LiquidGlassAdapter.prefersReducedMotion();
            const isMobile = LiquidGlassAdapter.isMobileOrConstrained();
            const caps = performanceManager.getCapabilities();

            LiquidGlass.setFilterCacheLimit(SJCCC_FILTER_CACHE_LIMIT);
            LiquidGlass.setReducedMotionOverride(reducedMotion ? true : null);
            LiquidGlass.setOrbEnabled(!reducedMotion && !isMobile && caps.allowContinuousCanvas, SJCCC_ORB_COLOR);

            return LiquidGlass.setPerformanceMode(mode);
        } catch {
            return null;
        }
    }

    /**
     * Attaches reactive PerformanceManager and themechange listeners once per adapter instance.
     */
    private ensureRuntimeSync(): void {
        if (this.runtimeSynced || typeof window === 'undefined' || this.isDestroyed) return;
        this.runtimeSynced = true;

        const unsubscribePerf = performanceManager.subscribe((caps) => {
            LiquidGlassAdapter.syncPerformanceMode(caps.profile);
            this.syncGlowPulsesForMotionState();
        });
        this.cleanups.push(unsubscribePerf);

        const handleThemeChange = () => {
            this.refreshLive();
        };
        window.addEventListener('themechange', handleThemeChange);
        this.cleanups.push(() => {
            window.removeEventListener('themechange', handleThemeChange);
        });
    }

    private syncGlowPulsesForMotionState(): void {
        const caps = performanceManager.getCapabilities();
        const allowPulse = !LiquidGlassAdapter.prefersReducedMotion()
            && !LiquidGlassAdapter.isMobileOrConstrained()
            && caps.allowComplexTransitions;

        this.glowPulses.forEach((pulse) => {
            try {
                if (allowPulse) {
                    pulse.resume();
                } else {
                    pulse.pause();
                }
            } catch {
                // Ignore glow pulse toggle errors
            }
        });
    }

    /**
     * Builds device-aware LiquidGlass v2.5 options respecting accessibility and performance budgets.
     */
    private buildOptions(customConfig: LiquidGlassAdapterConfig = {}): LiquidGlassOptions {
        const reducedMotion = LiquidGlassAdapter.prefersReducedMotion();
        const isMobile = LiquidGlassAdapter.isMobileOrConstrained();
        const caps = performanceManager.getCapabilities();
        const allowTilt = caps.enableTilt && !reducedMotion && !isMobile;
        const allowMotionFx = !reducedMotion && caps.profile !== 'lite';

        return {
            shape: customConfig.shape ?? 'auto',
            domeCurvature: customConfig.domeCurvature,
            cornerSmoothing: customConfig.cornerSmoothing,
            refractiveIndex: customConfig.refractiveIndex ?? 1.5,
            glassThickness: customConfig.glassThickness ?? (isMobile ? 50 : 75),
            bezelWidth: customConfig.bezelWidth ?? (isMobile ? 14 : 20),
            refractionScale: customConfig.refractionScale ?? (isMobile ? 0.9 : 1.15),
            specularAlpha: customConfig.specularAlpha ?? 0.5,
            // Disable or clamp tilt under reduced-motion or mobile conditions
            maxTilt: allowTilt ? (customConfig.maxTilt ?? 1) : 0,
            magneticPull: allowTilt ? (customConfig.magneticPull ?? 1) : 0,
            aberration: reducedMotion ? 0 : (customConfig.aberration ?? 0.03),
            elasticity: allowMotionFx ? (customConfig.elasticity ?? 0.5) : 0,
            hoverGlow: reducedMotion ? 0 : (customConfig.hoverGlow ?? 0.7),
            caustics: allowMotionFx && !isMobile ? (customConfig.caustics ?? 0.4) : 0,
            // Disable ambient orb and mobile gyroscope listeners on mobile/reduced-motion to conserve battery and CPU
            enableOrb: !reducedMotion && !isMobile && caps.allowContinuousCanvas && (customConfig.enableOrb ?? true),
            orbColor: customConfig.orbColor ?? SJCCC_ORB_COLOR, // SJCCC Catholic Gold brand accent
            enableMobileSupport: false, // Explicitly avoid continuous orientation listeners to save battery
            reducedMotion,
            backdrop: {
                blur: customConfig.backdropBlur ?? customConfig.backdrop?.blur ?? 5,
                saturation: customConfig.backdrop?.saturation ?? 1.25,
                brightness: customConfig.backdrop?.brightness ?? 1.0,
                grain: customConfig.backdrop?.grain ?? 0,
                reducedMotion,
            },
        };
    }

    /**
     * Routes an element to the matching LiquidGlass v2.5 shape-specific primitive.
     * Preserves any existing CSS positioning (e.g. fixed docks hidden via display:none
     * on desktop) so v2.5's inline `position: relative` fallback never breaks layout
     * across viewport resizes.
     */
    private initializeSurfacePrimitive(
        el: HTMLElement,
        options: LiquidGlassOptions,
        config: LiquidGlassAdapterConfig,
    ): void {
        const shape = config.shape ?? 'auto';
        const prevInlinePosition = el.style.position;

        const restorePositionIfOverridden = () => {
            if (el.style.position !== prevInlinePosition) {
                el.style.position = prevInlinePosition;
            }
        };

        try {
            if (shape === 'pill') {
                const { shape: _shape, ...rest } = options;
                const pillOptions: PillOptions = {
                    ...rest,
                    axisTiltBalance: config.axisTiltBalance ?? true,
                    domeCurvature: config.domeCurvature ?? 2.5,
                };
                LiquidGlass.initPill(el, pillOptions);
                return;
            }

            if (shape === 'card') {
                const { shape: _shape, ...rest } = options;
                const cardOptions: CardOptions = {
                    ...rest,
                    cornerSmoothing: config.cornerSmoothing ?? 2.8,
                };
                LiquidGlass.initCard(el, cardOptions);
                return;
            }

            if (shape === 'circle') {
                const { shape: _shape, ...rest } = options;
                const circleOptions: CircleOptions = {
                    ...rest,
                    domeCurvature: config.domeCurvature ?? 2.2,
                };
                LiquidGlass.initCircle(el, circleOptions);
                return;
            }

            LiquidGlass.init(el, options);
        } finally {
            restorePositionIfOverridden();
        }
    }

    /**
     * Initializes LiquidGlass on targeted elements matching a selector or direct HTMLElement.
     * Uses v2.5 direct HTMLElement initialization and shape-specific SDF primitives.
     *
     * @param target CSS selector string or HTMLElement instance
     * @param config Optional adapter configuration
     */
    public enhanceSurface(target: string | HTMLElement, config: LiquidGlassAdapterConfig = {}): void {
        if (typeof window === 'undefined' || typeof document === 'undefined' || this.isDestroyed) return;

        let elements: HTMLElement[] = [];
        try {
            if (typeof target === 'string') {
                elements = Array.from(document.querySelectorAll<HTMLElement>(target));
            } else if (target && typeof target === 'object' && 'nodeType' in target && target.nodeType === 1) {
                elements = [target as HTMLElement];
            } else {
                return;
            }

            if (elements.length === 0) return;

            // If liquid glass is not supported (e.g. reduced-transparency, unsupported backdrop-filter),
            // mark elements for solid color fallback immediately.
            if (!LiquidGlassAdapter.isSupported()) {
                LiquidGlassAdapter.markGlassFallback(elements);
                return;
            }

            this.ensureRuntimeSync();

            // Filter out already enhanced elements to avoid redundant attachment
            const unenhanced = elements.filter((el) => !this.enhancedSurfaces.has(el));
            if (unenhanced.length === 0) return;
            unenhanced.forEach((el) => this.enhancedSurfaces.add(el));

            const options = this.buildOptions(config);
            const caps = performanceManager.getCapabilities();
            const rippleColor = config.rippleColor ?? 'rgba(201, 162, 41, 0.32)'; // SJCCC Gold Accent
            const rippleRingColor = config.rippleRingColor ?? 'rgba(243, 215, 121, 0.65)';
            const allowGlowPulse = Boolean(config.enableGlowPulse)
                && !LiquidGlassAdapter.prefersReducedMotion()
                && !LiquidGlassAdapter.isMobileOrConstrained()
                && caps.allowComplexTransitions;

            unenhanced.forEach((el) => {
                // Initialize LiquidGlass v2.5 shape-specific primitive directly on HTMLElement
                this.initializeSurfacePrimitive(el, options, config);

                // Optional breathing specular rim orbit via v2.5 addGlowPulse API
                if (allowGlowPulse) {
                    try {
                        const pulse = LiquidGlass.addGlowPulse(el, config.glowPulse);
                        this.glowPulses.set(el, pulse);
                    } catch {
                        // Non-critical specular animation fallback
                    }
                }

                // Attach v2.5 physically layered click/tap ripple (origin flash + refraction ring + fill wave)
                const handlePointerDown = (event: MouseEvent | PointerEvent) => {
                    if (LiquidGlassAdapter.prefersReducedMotion()) return;

                    try {
                        LiquidGlass.addRipple(el, event, {
                            color: rippleColor,
                            ringColor: rippleRingColor,
                            originFlash: true,
                            originFlashColor: 'rgba(255, 248, 220, 0.85)',
                            aberration: caps.profile === 'full',
                            sizeMultiplier: 2.2,
                            durationMs: 1200,
                            startOpacity: 0.8,
                            endOpacity: 0,
                        });
                    } catch {
                        // Non-critical interactive ripple fallback
                    }
                };

                el.addEventListener('pointerdown', handlePointerDown as EventListener);
                this.cleanups.push(() => {
                    el.removeEventListener('pointerdown', handlePointerDown as EventListener);
                });
            });
        } catch (error) {
            // Graceful degradation: Mark elements with fallback so solid color styling takes over cleanly
            LiquidGlassAdapter.markGlassFallback(elements);
            if (typeof window !== 'undefined' && (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1')) {
                console.warn('[LiquidGlassAdapter] Initialization skipped; falling back to solid CSS glass:', error);
            }
        }
    }

    /**
     * Resolves the canonical popup preset for a given target element/selector.
     */
    private resolvePopupConfig(target: string | HTMLElement, config: LiquidGlassAdapterConfig = {}): LiquidGlassAdapterConfig {
        let preset: LiquidGlassAdapterConfig = {};

        const matchesSelector = (selector: string): boolean => {
            if (typeof target === 'string') return target === selector;
            return typeof target.matches === 'function' && target.matches(selector);
        };

        if (matchesSelector('#readingProgressBadge')) {
            preset = READING_PROGRESS_GLASS_CONFIG;
        } else if (matchesSelector('#sw-update-banner')) {
            preset = SW_UPDATE_BANNER_GLASS_CONFIG;
        }

        return { ...DEFAULT_POPUP_GLASS_CONFIG, ...preset, ...config };
    }

    /**
     * Enhances a modal dialog, floating notification card, or popup sheet
     * with physical liquid glass refractive effect, specular highlights, and gold ripple.
     */
    public enhancePopup(target: string | HTMLElement, config: LiquidGlassAdapterConfig = {}): void {
        const mergedConfig = this.resolvePopupConfig(target, config);
        this.enhanceSurface(target, mergedConfig);
    }

    /**
     * Static convenience method for enhancing popups via the shared adapter.
     */
    public static enhancePopup(target: string | HTMLElement, config: LiquidGlassAdapterConfig = {}): void {
        LiquidGlassAdapter.shared.enhancePopup(target, config);
    }

    /**
     * Enhances a floating dock container (#mobileBottomBar, #unifiedAssistanceDock)
     * with capsule pill SDF refraction, specular rim highlights, and gold ripple.
     */
    public enhanceDock(target: string | HTMLElement, config: LiquidGlassAdapterConfig = {}): void {
        const mergedConfig = { ...DEFAULT_DOCK_GLASS_CONFIG, ...config };
        this.enhanceSurface(target, mergedConfig);
    }

    /**
     * Static convenience method for enhancing floating docks via the shared adapter.
     */
    public static enhanceDock(target: string | HTMLElement, config: LiquidGlassAdapterConfig = {}): void {
        LiquidGlassAdapter.shared.enhanceDock(target, config);
    }

    /**
     * Refreshes dynamic CSS variable and optical parameters on active surfaces
     * without destroying or re-baking unchanged displacement maps.
     */
    public refreshLive(selector?: string): void {
        if (typeof window === 'undefined' || this.isDestroyed) return;
        try {
            LiquidGlass.refreshLive(selector);
        } catch {
            // Ignore live refresh errors in restricted environments
        }
    }

    /**
     * Clears the shared v2.5 optical map LRU cache and releases unreferenced object URLs.
     */
    public static clearFilterCache(): void {
        try {
            LiquidGlass.clearFilterCache();
        } catch {
            // Ignore cache clear errors
        }
    }

    /**
     * Returns live diagnostics for performance tier, backdrop engine, and LRU filter cache stats.
     */
    public getDiagnostics(): LiquidGlassDiagnostics {
        return {
            performanceMode: LiquidGlass.getPerformanceMode(),
            resolvedTier: LiquidGlass.getResolvedPerformanceTier(),
            reducedMotion: LiquidGlass.isReducedMotionActive(),
            backdropEngine: LiquidGlass.getEffectiveBackdropEngine(),
            cacheStats: LiquidGlass.getFilterCacheStats(),
            enhancedCount: this.enhancedSurfaces.size,
        };
    }

    /**
     * Initializes a MutationObserver that automatically detects when any popup,
     * update notification, or status indicator is added to the DOM
     * and enhances it with LiquidGlass immediately.
     */
    public initPopupObserver(): void {
        if (typeof window === 'undefined' || typeof document === 'undefined' || typeof MutationObserver === 'undefined' || this.isDestroyed) {
            return;
        }

        if (this.popupObserver) return;

        // Immediately enhance any existing popups currently mounted in DOM
        this.enhanceExistingPopups();

        this.popupObserver = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'childList') {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeType === 1) { // Node.ELEMENT_NODE
                            const el = node as HTMLElement;
                            for (const selector of POPUP_SELECTORS) {
                                if (typeof el.matches === 'function' && el.matches(selector)) {
                                    this.enhancePopupSurface(el);
                                }
                                if (typeof el.querySelectorAll === 'function') {
                                    const nested = el.querySelectorAll<HTMLElement>(selector);
                                    nested.forEach((match) => this.enhancePopupSurface(match));
                                }
                            }
                        }
                    });
                }
            }
        });

        this.popupObserver.observe(document.body, {
            childList: true,
            subtree: true,
        });

        this.cleanups.push(() => {
            this.popupObserver?.disconnect();
            this.popupObserver = null;
        });
    }

    private enhanceExistingPopups(): void {
        for (const selector of POPUP_SELECTORS) {
            const matches = document.querySelectorAll<HTMLElement>(selector);
            matches.forEach((el) => this.enhancePopupSurface(el));
        }
    }

    private enhancePopupSurface(target: HTMLElement): void {
        this.enhancePopup(target);
    }

    /**
     * Initializes targeted floating docks and popup observer on the SJCCC Homepage.
     */
    public initHomepageSurfaces(): void {
        if (typeof window === 'undefined' || this.isDestroyed) return;

        LiquidGlassAdapter.syncPerformanceMode();
        this.ensureRuntimeSync();

        // Enhance floating HUD docks (#mobileBottomBar, #unifiedAssistanceDock)
        for (const selector of DOCK_SELECTORS) {
            this.enhanceDock(selector);
        }

        // Auto-enhance popups (update available, offline status indicator, reading progress badge)
        this.initPopupObserver();
    }

    /**
     * Initializes targeted popup observer on the SJCCC Prospectus.
     */
    public initProspectusSurfaces(): void {
        if (typeof window === 'undefined' || this.isDestroyed) return;

        LiquidGlassAdapter.syncPerformanceMode();
        this.ensureRuntimeSync();

        // Auto-enhance popups (update available, offline status indicator)
        this.initPopupObserver();
    }

    /**
     * Lifecycle teardown: removes event listeners, stops glow pulses,
     * destroys owned LiquidGlass surfaces, and clears internal state.
     */
    public destroy(): void {
        this.isDestroyed = true;
        this.popupObserver?.disconnect();
        this.popupObserver = null;

        this.glowPulses.forEach((pulse) => {
            try {
                pulse.destroy();
            } catch {
                // Ignore glow pulse teardown error
            }
        });
        this.glowPulses.clear();

        this.enhancedSurfaces.forEach((el) => {
            try {
                LiquidGlass.destroy(el);
            } catch {
                // Ignore surface teardown error
            }
        });
        this.enhancedSurfaces.clear();

        this.cleanups.forEach((cleanup) => {
            try {
                cleanup();
            } catch {
                // Ignore teardown error
            }
        });
        this.cleanups = [];
        this.runtimeSynced = false;
    }
}
