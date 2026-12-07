/**
 * ============================================================================
 * SJCCC – Dynamic Reading Progress Indicator
 * (src/ui/navigation/ReadingProgressIndicator.ts)
 *
 * Responsibilities:
 * - Tracks continuous reading progress across the ENTIRE document (0%–100%)
 *   using a fixed hairline gold bar at the top of the viewport.
 * - Displays a floating glassmorphic badge directly below the header (and
 *   below the announcement bar when visible) showing the active page section
 *   and overall document percentage.
 * - Automatically detects overflowing badge labels on ultra-narrow viewports
 *   and activates a smooth rotational pan effect so text is never clipped.
 * - Built for 60fps GPU-composited rendering with passive scroll listeners and
 *   requestAnimationFrame coordination.
 * ============================================================================
 */

export interface TrackedSectionConfig {
    id: string;
    label: string;
}

export interface ReadingProgressOptions {
    sections?: TrackedSectionConfig[];
    containerId?: string;
    threshold?: number;
}

export class ReadingProgressIndicator {
    private containerEl: HTMLElement | null = null;
    private progressBarEl: HTMLElement | null = null;
    private titleViewportEl: HTMLElement | null = null;
    private sectionNameEl: HTMLElement | null = null;
    private percentEl: HTMLElement | null = null;
    private activeSectionConfig: TrackedSectionConfig | null = null;
    private currentProgress: number = 0;
    private isActive: boolean = false;
    private scrollListener: (() => void) | null = null;
    private resizeListener: (() => void) | null = null;
    private rafId: number | null = null;
    private lastMeasuredWidth: number = -1;
    private lastMeasuredLabel: string = '';

    private readonly sections: TrackedSectionConfig[];

    constructor(options: ReadingProgressOptions = {}) {
        this.sections = options.sections || [
            { id: 'about', label: 'About SJCCC' },
            { id: 'academics', label: 'Academic Pathways' }
        ];

        this.init();
    }

    private init(): void {
        if (typeof document === 'undefined') return;

        this.renderDom();
        this.bindEvents();

        // Initial evaluation
        this.scheduleUpdate();
    }

    /**
     * Injects the reading progress indicator DOM at the top of the body
     */
    private renderDom(): void {
        let container = document.getElementById('readingProgressIndicator');
        if (!container) {
            container = document.createElement('div');
            container.id = 'readingProgressIndicator';
            container.className = 'reading-progress-indicator';
            container.setAttribute('role', 'progressbar');
            container.setAttribute('aria-label', 'Document reading progress');
            container.setAttribute('aria-valuemin', '0');
            container.setAttribute('aria-valuemax', '100');
            container.setAttribute('aria-valuenow', '0');

            container.innerHTML = `
                <div class="reading-progress-track">
                    <div class="reading-progress-bar" id="readingProgressBar"></div>
                </div>
                <div class="reading-progress-badge" id="readingProgressBadge">
                    <span class="reading-badge-icon" aria-hidden="true"><i class="bi bi-book-half"></i></span>
                    <span class="reading-badge-label">
                        <span class="reading-badge-prefix">Reading:</span>
                        <span class="reading-badge-title-viewport" id="readingSectionViewport">
                            <strong id="readingSectionName" class="reading-badge-title">Overview</strong>
                        </span>
                    </span>
                    <span class="reading-badge-divider" aria-hidden="true">·</span>
                    <span class="reading-badge-percent" id="readingProgressPercent">0%</span>
                </div>
            `;

            document.body.prepend(container);
        }

        this.containerEl = container;
        this.progressBarEl = container.querySelector('#readingProgressBar');
        this.titleViewportEl = container.querySelector('#readingSectionViewport');
        this.sectionNameEl = container.querySelector('#readingSectionName');
        this.percentEl = container.querySelector('#readingProgressPercent');
    }

    private bindEvents(): void {
        this.scrollListener = () => this.scheduleUpdate();
        this.resizeListener = () => this.scheduleUpdate();

        window.addEventListener('scroll', this.scrollListener, { passive: true });
        window.addEventListener('resize', this.resizeListener, { passive: true });
    }

    private scheduleUpdate(): void {
        if (this.rafId !== null) return;

        this.rafId = requestAnimationFrame(() => {
            this.rafId = null;
            this.update();
        });
    }

    /**
     * Calculates overall scroll progress across the entire document (0.0 to 1.0)
     */
    public getDocumentProgress(): number {
        if (typeof window === 'undefined' || typeof document === 'undefined') return 0;

        const docEl = document.documentElement;
        const body = document.body;
        const scrollTop = window.scrollY || docEl?.scrollTop || body?.scrollTop || 0;
        const scrollHeight = Math.max(
            docEl?.scrollHeight || 0,
            body?.scrollHeight || 0,
            docEl?.offsetHeight || 0,
            body?.offsetHeight || 0
        );
        const clientHeight = window.innerHeight || docEl?.clientHeight || 1;
        const maxScroll = Math.max(1, scrollHeight - clientHeight);
        return Math.min(1, Math.max(0, scrollTop / maxScroll));
    }

    /**
     * Evaluates whole-document progress and identifies the active section label
     */
    public update(): void {
        if (typeof window === 'undefined' || !this.containerEl) return;

        const viewportHeight = window.innerHeight || 800;
        const docEl = document.documentElement;
        const body = document.body;
        const scrollTop = window.scrollY || docEl?.scrollTop || body?.scrollTop || 0;
        const docProgress = this.getDocumentProgress();

        let detectedSection: TrackedSectionConfig | null = null;
        let lastPassedSection: TrackedSectionConfig | null = null;
        const readingHorizon = viewportHeight * 0.45;

        for (const config of this.sections) {
            const sectionEl = document.getElementById(config.id);
            if (!sectionEl) continue;

            const rect = sectionEl.getBoundingClientRect();
            const sectionHeight = sectionEl.offsetHeight || rect.height;
            if (sectionHeight <= 0) continue;

            const topPassed = readingHorizon - rect.top;

            if (topPassed >= 0) {
                lastPassedSection = config;
                if (rect.bottom >= viewportHeight * 0.2) {
                    detectedSection = config;
                    break;
                }
            }
        }

        const shouldShow = scrollTop > 0 || detectedSection !== null;

        if (shouldShow) {
            const resolvedSection =
                detectedSection ||
                lastPassedSection ||
                { id: 'heroSection', label: 'Overview' };

            this.activeSectionConfig = resolvedSection;
            this.currentProgress = docProgress;
            this.applyProgressState(true);
        } else {
            this.activeSectionConfig = null;
            this.currentProgress = 0;
            this.applyProgressState(false);
        }
    }

    /**
     * Applies the computed full-document progress and active section label to the DOM
     */
    private applyProgressState(active: boolean): void {
        if (!this.containerEl) return;

        if (active !== this.isActive) {
            this.isActive = active;
            this.containerEl.classList.toggle('is-active', active);
        }

        const percent = active ? Math.round(this.currentProgress * 100) : 0;

        // Update ARIA
        this.containerEl.setAttribute('aria-valuenow', percent.toString());

        // Update progress line using GPU-accelerated scaleX
        if (this.progressBarEl) {
            this.progressBarEl.style.transform = `scaleX(${active ? this.currentProgress : 0})`;
        }

        if (active && this.activeSectionConfig) {
            const nextLabel = this.activeSectionConfig.label;
            const labelChanged = this.sectionNameEl && this.sectionNameEl.textContent !== nextLabel;

            if (labelChanged && this.sectionNameEl) {
                this.sectionNameEl.textContent = nextLabel;
            }

            if (this.percentEl) {
                this.percentEl.textContent = `${percent}%`;
            }

            const viewportWidth = window.innerWidth || 0;
            if (labelChanged || nextLabel !== this.lastMeasuredLabel || viewportWidth !== this.lastMeasuredWidth) {
                this.lastMeasuredLabel = nextLabel;
                this.lastMeasuredWidth = viewportWidth;
                this.syncBadgeTextRotation();
            }
        }
    }

    /**
     * Activates a gentle horizontal marquee pan if the section title still exceeds
     * available badge space on narrow viewports so text is never clipped with ellipsis.
     */
    public syncBadgeTextRotation(): void {
        if (!this.titleViewportEl || !this.sectionNameEl) return;

        this.titleViewportEl.classList.remove('is-rotating');
        this.sectionNameEl.style.removeProperty('--badge-overflow-x');

        const availableWidth = this.titleViewportEl.clientWidth;
        const fullWidth = this.sectionNameEl.scrollWidth;

        if (availableWidth > 0 && fullWidth > availableWidth + 2) {
            const overflowPx = Math.ceil(fullWidth - availableWidth + 4);
            this.sectionNameEl.style.setProperty('--badge-overflow-x', `-${overflowPx}px`);
            this.titleViewportEl.classList.add('is-rotating');
        }
    }

    public getActiveSection(): TrackedSectionConfig | null {
        return this.activeSectionConfig;
    }

    public getProgress(): number {
        return this.currentProgress;
    }

    public isVisible(): boolean {
        return this.isActive;
    }

    public destroy(): void {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }

        if (this.scrollListener) {
            window.removeEventListener('scroll', this.scrollListener);
            this.scrollListener = null;
        }

        if (this.resizeListener) {
            window.removeEventListener('resize', this.resizeListener);
            this.resizeListener = null;
        }

        this.containerEl?.remove();
        this.containerEl = null;
        this.progressBarEl = null;
        this.titleViewportEl = null;
        this.sectionNameEl = null;
        this.percentEl = null;
    }
}
