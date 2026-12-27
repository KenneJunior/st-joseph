/**
 * ============================================================================
 * SJCCC – Academic Level Toggles
 * Accessible accordion triggers for educational program curriculum sections
 * ============================================================================
 */

export class AcademicLevelToggles {
    private static readonly PILLAR_TRANSITION_NAMES = [
        { selector: '.pillar-general', name: 'pillar-general' },
        { selector: '.pillar-technical', name: 'pillar-technical' },
    ];

    constructor(selector: string = '.level__toggle') {
        const toggles = document.querySelectorAll<HTMLButtonElement>(selector);
        toggles.forEach((btn) => this.bindToggle(btn));
        this.bindPillarGlassTracking();
    }

    private canAnimate(): boolean {
        if (typeof window === 'undefined' || typeof document === 'undefined') return false;
        const root = document.documentElement;
        if (
            root.classList.contains('lite-mode') ||
            root.classList.contains('perf-mode-lite') ||
            root.dataset.performanceMode === 'lite'
        ) {
            return false;
        }
        if (
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            return false;
        }
        return true;
    }

    private bindToggle(btn: HTMLButtonElement): void {
        btn.addEventListener('click', () => {
            const applyToggle = () => {
                const expanded = btn.getAttribute('aria-expanded') === 'true';
                btn.setAttribute('aria-expanded', String(!expanded));
                const content = btn.nextElementSibling as HTMLElement | null;
                if (content) {
                    expanded ? content.setAttribute('hidden', '') : content.removeAttribute('hidden');
                }
            };

            if (!this.canAnimate() || typeof document.startViewTransition !== 'function') {
                applyToggle();
                return;
            }

            const namedElements: HTMLElement[] = [];
            AcademicLevelToggles.PILLAR_TRANSITION_NAMES.forEach(({ selector, name }) => {
                const el = document.querySelector<HTMLElement>(selector);
                if (el) {
                    el.style.viewTransitionName = name;
                    namedElements.push(el);
                }
            });

            const clearNames = () => {
                namedElements.forEach((el) => {
                    el.style.viewTransitionName = '';
                });
            };

            try {
                const transition = document.startViewTransition(applyToggle);
                void transition.finished.finally(clearNames);
            } catch {
                clearNames();
                applyToggle();
            }
        });
    }

    private bindPillarGlassTracking(): void {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;
        const container = document.querySelector<HTMLElement>('#academics .academics-pillars');
        if (!container) return;

        const supportsHoverPointer =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        if (!supportsHoverPointer) return;

        let rafPending = false;
        let lastEvent: PointerEvent | null = null;

        container.addEventListener('pointermove', (e: PointerEvent) => {
            if (!this.canAnimate()) return;
            lastEvent = e;
            if (rafPending) return;
            rafPending = true;

            requestAnimationFrame(() => {
                rafPending = false;
                if (!lastEvent) return;
                const target = lastEvent.target as HTMLElement | null;
                const pillar = target?.closest?.('.pillar') as HTMLElement | null;
                if (!pillar) return;

                const rect = pillar.getBoundingClientRect();
                const x = lastEvent.clientX - rect.left;
                const y = lastEvent.clientY - rect.top;
                pillar.style.setProperty('--pillar-mx', `${Math.round(x)}px`);
                pillar.style.setProperty('--pillar-my', `${Math.round(y)}px`);
            });
        }, { passive: true });
    }
}
