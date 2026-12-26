/**
 * ============================================================================
 * SJCCC – Prospectus Page Bootstrap Orchestrator
 * Coordinates splash reveal, hero typography split, scroll progress & parallax,
 * card cursor spotlights, scroll-reveal counters, interactive fee cycle &
 * estimator table, mobile navigation drawer, PDF export, theme fade sync,
 * offline monitoring, LiquidGlass popups, and milestone push preferences.
 * ============================================================================
 */

import { PROSPECTUS_SELECTORS } from '../../core/config/selectors.ts';
import { ThemeManager } from '../../core/theme/ThemeManager.ts';
import { OfflineIndicator } from '../../features/offline/OfflineIndicator.ts';
import { LiquidGlassAdapter } from '../../ui/effects/LiquidGlassAdapter.ts';
import { downloadProspectusPdf } from '../../features/prospectus/prospectusPdfExport.ts';
import { GlobalSearchModal } from '../../features/search/GlobalSearchModal.ts';
import { ChristmasTheme } from '../../features/seasonal/ChristmasTheme.ts';
import { initFirebaseWebMessaging } from '../../services/firebaseMessaging.ts';
import { COLLEGE_PROFILE } from '../../data/collegeProfile.ts';
import { TUITION_FEES } from '../../data/tuitionFees.ts';
import { TECHNICAL_DEPARTMENTS } from '../../data/academicPrograms.ts';
import { ADMISSION_REQUIREMENTS } from '../../data/admissionRequirements.ts';
import { ACADEMIC_MILESTONES_2026_2027 } from '../../data/academicCalendar.ts';

// Re-export canonical datasets for document consumers and test validation
export {
    COLLEGE_PROFILE,
    TUITION_FEES,
    TECHNICAL_DEPARTMENTS,
    ADMISSION_REQUIREMENTS,
    ACADEMIC_MILESTONES_2026_2027,
};

interface NativeBridgeWindow extends Window {
    __sjcccSyncThemeToNative?: () => void;
}

/**
 * Handles PDF Export / Print triggering.
 * Downloads a canonical multi-page PDF directly and falls back to native browser print.
 */
export class PdfExporter {
    constructor(buttonId: string) {
        const button = document.getElementById(buttonId);
        if (!button) return;

        button.addEventListener('click', () => {
            const downloaded = downloadProspectusPdf();
            if (!downloaded) {
                try {
                    window.print();
                } catch {
                    // Print blocked in restricted context
                }
            }
        });
    }
}

/**
 * Development console welcome logging
 */
export class InitLogger {
    constructor() {
        if (!this.isLocalEnvironment()) return;

        const theme =
            document.documentElement.classList.contains('dark-mode') ||
            document.body.classList.contains('dark-mode')
                ? 'Dark'
                : 'Light';
        const message = `SJCCC Prospectus Initialized | Theme: ${theme} | ${new Date().toLocaleTimeString()}`;
        console.log(`%c${message}`, 'color: #C9A229; font-weight: bold;');
    }

    private isLocalEnvironment(): boolean {
        return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    }
}

export class ProspectusApp {
    private readonly reducedMotion: boolean;
    private cleanups: Array<() => void> = [];

    constructor() {
        this.reducedMotion =
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.init();
    }

    private init(): void {
        if (typeof document === 'undefined' || typeof window === 'undefined') return;

        document.documentElement.classList.add('js', 'prospectus-page');

        // 1. Theme Manager in smooth fade mode + native bridge theme sync
        new ThemeManager({
            toggleId: PROSPECTUS_SELECTORS.darkModeToggle,
            mode: 'fade',
        });
        this.initNativeThemeSync();

        // 2. Hero word reveal, loader dismissal, marquee cloning, stagger delays
        this.initHeroWordSplit();
        this.initSplashLoader();
        this.initTickerMarquee();
        this.initStaggerIndexes();

        // 3. Scroll reveal, numeric count-ups, scroll-spy, progress & parallax, spotlight
        this.initRevealAndCounters();
        this.initScrollSpy();
        this.initScrollEffects();
        this.initCardSpotlights();

        // 4. Mobile drawer menu
        this.initMobileDrawer();

        // 5. Interactive Fee Schedule & Cycle Estimator
        this.initFeeCalculator();

        // 6. Native PDF / Print Export Handler
        new PdfExporter(PROSPECTUS_SELECTORS.downloadPdfBtn);

        if (window.location.search.includes('action=download')) {
            const triggerAutoDownload = () => {
                downloadProspectusPdf();
            };
            if (document.readyState === 'complete') {
                setTimeout(triggerAutoDownload, 200);
            } else {
                const onLoad = () => setTimeout(triggerAutoDownload, 200);
                window.addEventListener('load', onLoad, { once: true });
            }
        }

        // 8. Global Fuzzy Keyword Search Modal & In-Page Highlighter
        const searchModal = new GlobalSearchModal({ scope: 'prospectus' });
        this.cleanups.push(() => searchModal.destroy());

        // 9. Offline connectivity status indicator & LiquidGlass popups
        new OfflineIndicator();
        const liquidGlass = new LiquidGlassAdapter();
        liquidGlass.initProspectusSurfaces();

        // 10. Firebase Cloud Messaging Web Push (Desktop & Mobile browsers)
        void initFirebaseWebMessaging();

        // 11. Automatic Seasonal Christmas Theme (Dec 1 – Jan 7, auto-off Jan 8)
        const christmasTheme = new ChristmasTheme({ page: 'prospectus' });
        this.cleanups.push(() => christmasTheme.destroy());

        // 12. Development logger
        new InitLogger();
    }

    private initNativeThemeSync(): void {
        const handleThemeChange = (e: Event) => {
            const detail = (e as CustomEvent<{ isDark?: boolean }>).detail;
            const isDark = Boolean(detail?.isDark);
            if (!isDark) {
                document.documentElement.classList.remove('sjccc-force-dark');
            }
            const win = window as NativeBridgeWindow;
            if (typeof win.__sjcccSyncThemeToNative === 'function') {
                win.__sjcccSyncThemeToNative();
            }
        };

        window.addEventListener('themechange', handleThemeChange);
        this.cleanups.push(() => window.removeEventListener('themechange', handleThemeChange));
    }

    private initHeroWordSplit(): void {
        const heading = document.querySelector<HTMLElement>('.hero h1');
        if (!heading) return;

        // Avoid re-splitting if already split
        if (heading.querySelector('.w')) return;

        const words = (heading.textContent || '').trim().split(/\s+/).filter(Boolean);
        if (!words.length) return;

        heading.setAttribute('aria-label', words.join(' '));
        heading.textContent = '';

        const frag = document.createDocumentFragment();
        words.forEach((word, index) => {
            if (index > 0) {
                frag.appendChild(document.createTextNode(' '));
            }
            const outer = document.createElement('span');
            outer.className = 'w';
            outer.setAttribute('aria-hidden', 'true');

            const inner = document.createElement('span');
            inner.style.setProperty('--i', String(index));
            inner.textContent = word;

            outer.appendChild(inner);
            frag.appendChild(outer);
        });

        heading.appendChild(frag);
    }

    private initSplashLoader(): void {
        const root = document.documentElement;
        const loader = document.getElementById('loader');

        const isLiteMode =
            root.classList.contains('lite-mode') ||
            root.dataset.performanceMode === 'lite';
        const instantExit = this.reducedMotion || isLiteMode;

        let cleanupTimer: number | null = null;
        let fallbackTimer: number | null = null;

        const dismissLoader = () => {
            if (root.classList.contains('ready')) return;
            root.classList.add('ready');
            if (fallbackTimer !== null) {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = null;
            }
            if (!loader) return;

            if (instantExit) {
                loader.classList.add('out');
                loader.remove();
                return;
            }

            loader.classList.add('out');
            const removeLoader = () => {
                if (cleanupTimer !== null) {
                    window.clearTimeout(cleanupTimer);
                    cleanupTimer = null;
                }
                loader.remove();
            };
            loader.addEventListener('transitionend', removeLoader, { once: true });
            cleanupTimer = window.setTimeout(removeLoader, 700);
        };

        if (instantExit || document.readyState === 'complete') {
            dismissLoader();
            return;
        }

        window.addEventListener('load', dismissLoader, { once: true });
        fallbackTimer = window.setTimeout(dismissLoader, 2400);

        this.cleanups.push(() => {
            window.removeEventListener('load', dismissLoader);
            if (fallbackTimer !== null) {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = null;
            }
            if (cleanupTimer !== null) {
                window.clearTimeout(cleanupTimer);
                cleanupTimer = null;
            }
        });
    }

    private initTickerMarquee(): void {
        const trackWrapper = document.querySelector<HTMLElement>('.ticker > div');
        const firstTrack = trackWrapper?.firstElementChild;
        if (!trackWrapper || !firstTrack || trackWrapper.dataset.cloned === 'true') return;

        const clone = firstTrack.cloneNode(true) as HTMLElement;
        clone.setAttribute('aria-hidden', 'true');
        trackWrapper.appendChild(clone);
        trackWrapper.dataset.cloned = 'true';
    }

    private initStaggerIndexes(): void {
        document.querySelectorAll<HTMLElement>('.card ul').forEach((list) => {
            Array.from(list.children).forEach((item, index) => {
                (item as HTMLElement).style.setProperty('--i', String(index));
            });
        });

        document.querySelectorAll<HTMLElement>('#navMenu a').forEach((link, index) => {
            link.style.setProperty('--i', String(index));
        });
    }

    private animateCount(el: HTMLElement): void {
        const target = Number(el.dataset.count || 0);
        if (!Number.isFinite(target)) return;

        if (this.reducedMotion || typeof requestAnimationFrame === 'undefined') {
            el.textContent = target.toLocaleString('en-US');
            return;
        }

        const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const duration = 1800;

        const frame = (now: number) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
            el.textContent = Math.round(target * eased).toLocaleString('en-US');
            if (progress < 1) {
                requestAnimationFrame(frame);
            }
        };

        requestAnimationFrame(frame);
    }

    private initRevealAndCounters(): void {
        const revealEls = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
        if (revealEls.length) {
            if (typeof IntersectionObserver !== 'undefined') {
                const observer = new IntersectionObserver(
                    (entries) => {
                        entries.forEach((entry) => {
                            if (!entry.isIntersecting) return;
                            const target = entry.target as HTMLElement;
                            target.classList.add('in');
                            observer.unobserve(target);
                            target.querySelectorAll<HTMLElement>('[data-count]').forEach((counterEl) => {
                                this.animateCount(counterEl);
                            });
                        });
                    },
                    { threshold: 0.1, rootMargin: '0px 0px -6% 0px' }
                );
                revealEls.forEach((el) => observer.observe(el));
                this.cleanups.push(() => observer.disconnect());
            } else {
                revealEls.forEach((el) => el.classList.add('in'));
            }
        }

        const handleBeforePrint = () => {
            document.querySelectorAll<HTMLElement>('.reveal').forEach((el) => el.classList.add('in'));
            document.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
                const target = Number(el.dataset.count || 0);
                if (Number.isFinite(target)) {
                    el.textContent = target.toLocaleString('en-US');
                }
            });
        };

        window.addEventListener('beforeprint', handleBeforePrint);
        this.cleanups.push(() => window.removeEventListener('beforeprint', handleBeforePrint));
    }

    private initScrollSpy(): void {
        if (typeof IntersectionObserver === 'undefined') return;

        const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('#navMenu a[href^="#"]'));
        if (!links.length) return;

        const targets = Array.from(document.querySelectorAll<HTMLElement>('[id]')).filter((el) =>
            links.some((link) => link.getAttribute('href') === `#${el.id}`)
        );
        if (!targets.length) return;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const activeHref = `#${entry.target.id}`;
                    links.forEach((link) => {
                        const isMatch = link.getAttribute('href') === activeHref;
                        link.classList.toggle('active', isMatch);
                        if (isMatch) {
                            link.setAttribute('aria-current', 'location');
                        } else {
                            link.removeAttribute('aria-current');
                        }
                    });
                });
            },
            { rootMargin: '-40% 0px -55% 0px' }
        );

        targets.forEach((el) => observer.observe(el));
        this.cleanups.push(() => observer.disconnect());
    }

    private initScrollEffects(): void {
        const header = document.getElementById('mainHeader');
        const progress = document.getElementById('progress');
        const hero = document.querySelector<HTMLElement>('.hero');
        const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('#navMenu a[href^="#"]'));
        let rafPending = false;

        const updateOnScroll = () => {
            rafPending = false;
            const y = window.scrollY || document.documentElement.scrollTop || 0;
            const maxScroll = document.documentElement.scrollHeight - window.innerHeight;

            if (progress) {
                const scale = maxScroll > 0 ? Math.min(1, Math.max(0, y / maxScroll)) : 0;
                progress.style.transform = `scaleX(${scale})`;
            }

            if (header) {
                header.classList.toggle('scrolled', y > 24);
            }

            if (y < 400) {
                navLinks.forEach((link) => {
                    link.classList.remove('active');
                    link.removeAttribute('aria-current');
                });
            }

            if (hero && y < 1400) {
                hero.style.setProperty('--sy', String(y));
            }
        };

        const handleScroll = () => {
            if (!rafPending) {
                rafPending = true;
                requestAnimationFrame(updateOnScroll);
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        this.cleanups.push(() => window.removeEventListener('scroll', handleScroll));
        updateOnScroll();
    }

    private initCardSpotlights(): void {
        const container = document.querySelector<HTMLElement>('.container');
        if (!container) return;

        const handlePointerMove = (e: PointerEvent) => {
            const target = e.target as HTMLElement | null;
            const card = target?.closest?.('.card') as HTMLElement | null;
            if (!card) return;

            const rect = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
            card.style.setProperty('--my', `${e.clientY - rect.top}px`);
        };

        container.addEventListener('pointermove', handlePointerMove);
        this.cleanups.push(() => container.removeEventListener('pointermove', handlePointerMove));
    }

    private initMobileDrawer(): void {
        const menuBtn = document.getElementById(PROSPECTUS_SELECTORS.menuToggle);
        const navMenu = document.getElementById(PROSPECTUS_SELECTORS.navMenu);
        const header = document.getElementById(PROSPECTUS_SELECTORS.mainHeader);
        if (!menuBtn || !navMenu) return;

        const closeDrawer = () => {
            if (!navMenu.classList.contains('open')) return false;
            navMenu.classList.remove('open');
            menuBtn.setAttribute('aria-expanded', 'false');
            return true;
        };

        const handleToggleClick = () => {
            const isOpen = navMenu.classList.toggle('open');
            menuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        };

        const handleNavClick = (e: Event) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('a')) {
                closeDrawer();
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && closeDrawer()) {
                menuBtn.focus();
            }
        };

        const handleDocClick = (e: MouseEvent) => {
            const target = e.target as Node | null;
            if (header && target && !header.contains(target)) {
                closeDrawer();
            }
        };

        menuBtn.addEventListener('click', handleToggleClick);
        navMenu.addEventListener('click', handleNavClick);
        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('click', handleDocClick);

        this.cleanups.push(() => {
            menuBtn.removeEventListener('click', handleToggleClick);
            navMenu.removeEventListener('click', handleNavClick);
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('click', handleDocClick);
        });
    }

    private initFeeCalculator(): void {
        const estEl = document.getElementById('estTotal');
        const srEl = document.getElementById('estSr');
        const estCyEl = document.getElementById('estCy');
        const bodyRows = Array.from(document.querySelectorAll<HTMLTableRowElement>('.dt tbody tr'));
        const footRows = Array.from(document.querySelectorAll<HTMLTableRowElement>('.dt tfoot tr'));
        const optInputs = Array.from(document.querySelectorAll<HTMLInputElement>('.opt input'));
        const segInputs = Array.from(document.querySelectorAll<HTMLInputElement>('.seg input'));

        if (!bodyRows.length && !estEl) return;

        const formatAmount = (amount: number) => amount.toLocaleString('en-US');
        const totals: Record<number, number> = { 1: 0, 2: 0 };

        bodyRows.forEach((row) => {
            if (row.dataset.fee) return;
            const amountText = row.cells[1]?.textContent || '0';
            const value = Number(amountText.replace(/\D/g, '')) || 0;
            const cy = row.dataset.cy;
            if (cy === '1' || cy === '2') {
                totals[Number(cy)] += value;
            } else {
                totals[1] += value;
                totals[2] += value;
            }
        });

        footRows.forEach((row) => {
            const totalKey = Number(row.dataset.total || 0);
            const span = row.querySelector<HTMLElement>('[data-count]');
            const val = totals[totalKey];
            if (span && val) {
                span.dataset.count = String(val);
                span.textContent = formatAmount(val);
            }
        });

        const checkedCycleInput = segInputs.find((input) => input.checked);
        let cycle = checkedCycleInput ? Number(checkedCycleInput.value) || 1 : 1;
        let currentDisplayed = totals[cycle] || 0;
        let estRafId = 0;

        const paintCycle = () => {
            footRows.forEach((row) => {
                row.classList.toggle('sel', Number(row.dataset.total || 0) === cycle);
            });
            bodyRows.forEach((row) => {
                const rowCy = row.dataset.cy;
                if (rowCy) {
                    row.classList.toggle('on', Number(rowCy) === cycle);
                    row.classList.toggle('dim', Number(rowCy) !== cycle);
                }
            });
            if (estCyEl) {
                estCyEl.textContent = cycle === 1 ? '1st Cycle' : '2nd Cycle';
            }
        };

        const updateEstimate = () => {
            if (!estEl) return;
            let sum = totals[cycle] || 0;

            optInputs.forEach((input) => {
                if (input.checked) {
                    sum += Number(input.value) || 0;
                }
                const feeRowKey = input.dataset.row;
                if (feeRowKey) {
                    const feeRow = document.querySelector<HTMLElement>(`[data-fee="${feeRowKey}"]`);
                    feeRow?.classList.toggle('on', input.checked);
                }
            });

            if (srEl) {
                srEl.textContent = `Estimated total: ${formatAmount(sum)} FCFA`;
            }

            if (typeof cancelAnimationFrame !== 'undefined' && estRafId) {
                cancelAnimationFrame(estRafId);
            }

            if (this.reducedMotion || Math.round(currentDisplayed) === sum || typeof requestAnimationFrame === 'undefined') {
                currentDisplayed = sum;
                estEl.textContent = formatAmount(sum);
                return;
            }

            const from = currentDisplayed;
            const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

            if (typeof estEl.animate === 'function') {
                estEl.animate(
                    [
                        { transform: 'scale(1)' },
                        { transform: 'scale(1.08)' },
                        { transform: 'scale(1)' },
                    ],
                    { duration: 500, easing: 'cubic-bezier(.22,1,.36,1)' }
                );
            }

            const step = (now: number) => {
                const progress = Math.min(1, (now - start) / 750);
                const eased = 1 - Math.pow(1 - progress, 4);
                currentDisplayed = from + (sum - from) * eased;
                estEl.textContent = formatAmount(Math.round(currentDisplayed));
                if (progress < 1) {
                    estRafId = requestAnimationFrame(step);
                }
            };

            estRafId = requestAnimationFrame(step);
        };

        paintCycle();
        if (estEl) {
            estEl.textContent = formatAmount(totals[cycle] || 0);
        }

        segInputs.forEach((input) => {
            const onCycleChange = () => {
                cycle = Number(input.value) || 1;
                paintCycle();
                updateEstimate();
            };
            input.addEventListener('change', onCycleChange);
            this.cleanups.push(() => input.removeEventListener('change', onCycleChange));
        });

        optInputs.forEach((input) => {
            input.addEventListener('change', updateEstimate);
            this.cleanups.push(() => input.removeEventListener('change', updateEstimate));
        });

        if (optInputs.some((input) => input.checked)) {
            updateEstimate();
        }
    }

    public destroy(): void {
        this.cleanups.forEach((fn) => {
            try {
                fn();
            } catch {
                // Ignore cleanup failure
            }
        });
        this.cleanups = [];
    }
}

export function initProspectusPage(): void {
    new ProspectusApp();
}
