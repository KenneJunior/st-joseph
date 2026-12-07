/**
 * ============================================================================
 * SJCCC – Real-Time Homepage Text Highlighter (PageHighlighter.ts)
 * Safely highlights matching search terms directly inside the visible homepage
 * DOM as the user types, supports prev/next stepping across matches, auto-expands
 * collapsed FAQ/news containers when stepping to an inner match, and cleanly
 * restores original text nodes when cleared or closed.
 * ============================================================================
 */

const MARK_ATTR = 'data-gs-page-mark';
const HIGHLIGHT_CLASS = 'gs-page-highlight';
const ACTIVE_CLASS = 'gs-page-highlight--active';
const MAX_HIGHLIGHT_MARKS = 250;

const SKIPPED_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'SVG',
    'INPUT',
    'TEXTAREA',
    'SELECT',
    'OPTION',
    'CANVAS',
    'VIDEO',
    'AUDIO',
    'IFRAME',
    'IMG',
]);

const SKIPPED_ANCESTOR_SELECTOR = [
    '#globalSearchModal',
    '#mobileBottomBar',
    '#mainHeader',
    '#navMenu',
    '#enquiryModal',
    '#pastAnnouncementsModal',
    '#calendarActionSheet',
    '#sjcccAiWindow',
    '#unifiedAssistanceDock',
    '#quickActionsMenu',
    '#milestoneToastContainer',
    '#preloader',
    '#loader',
    '#progress',
    '.download-action-container',
    '.sr-only',
    '[hidden]',
    '[aria-hidden="true"]',
    '.blurred-img-placeholder',
    '.typing-indicator',
    '.hero-typing-caret',
    '.hero-type-char',
].join(', ');

export interface HighlightSummary {
    totalMarks: number;
    activeIndex: number;
}

export class PageHighlighter {
    private marks: HTMLElement[] = [];
    private activeIndex: number = -1;
    private lastQueryKey: string = '';

    /**
     * Highlights matching tokens (length >= 2) across the homepage content and
     * returns total match count and current active match index.
     */
    public highlight(rawQuery: string, tokens: readonly string[]): HighlightSummary {
        const cleanPhrase = rawQuery.trim();
        const candidateTerms = cleanPhrase.length >= 2 ? [cleanPhrase, ...tokens] : tokens;
        const usableTokens = Array.from(
            new Set(
                candidateTerms
                    .map((t) => t.trim())
                    .filter((t) => t.length >= 2)
            )
        ).sort((a, b) => b.length - a.length);

        const nextKey = usableTokens.join('|').toLowerCase();
        if (nextKey === this.lastQueryKey && this.marks.length > 0) {
            return {
                totalMarks: this.marks.length,
                activeIndex: this.activeIndex,
            };
        }

        this.clear();
        this.lastQueryKey = nextKey;

        if (typeof document === 'undefined' || usableTokens.length === 0) {
            return { totalMarks: 0, activeIndex: -1 };
        }

        const roots = this.getSearchRoots();
        if (roots.length === 0) {
            return { totalMarks: 0, activeIndex: -1 };
        }

        const escaped = usableTokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const regex = new RegExp(`(${escaped.join('|')})`, 'gi');

        // Collect eligible text nodes first before mutating DOM so TreeWalker stays stable
        const showText = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;
        const filterAccept = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_ACCEPT : 1;
        const filterReject = typeof NodeFilter !== 'undefined' ? NodeFilter.FILTER_REJECT : 2;
        const textNodes: Text[] = [];
        for (const root of roots) {
            const walker = document.createTreeWalker(root, showText, {
                acceptNode: (node) => {
                    const text = node.nodeValue;
                    if (!text || text.trim().length === 0) {
                        return filterReject;
                    }
                    const parent = node.parentElement;
                    if (!parent) return filterReject;
                    if (SKIPPED_TAGS.has(parent.tagName)) return filterReject;
                    if (parent.closest(SKIPPED_ANCESTOR_SELECTOR)) {
                        return filterReject;
                    }
                    return filterAccept;
                },
            });

            let current: Node | null;
            while ((current = walker.nextNode()) !== null) {
                textNodes.push(current as Text);
            }
        }

        for (const textNode of textNodes) {
            if (this.marks.length >= MAX_HIGHLIGHT_MARKS) break;

            const value = textNode.nodeValue ?? '';
            regex.lastIndex = 0;
            if (!regex.test(value)) continue;

            regex.lastIndex = 0;
            const fragment = document.createDocumentFragment();
            let lastOffset = 0;
            let match: RegExpExecArray | null;

            while ((match = regex.exec(value)) !== null) {
                if (this.marks.length >= MAX_HIGHLIGHT_MARKS) break;
                const matchText = match[0];
                if (!matchText) break;

                if (match.index > lastOffset) {
                    fragment.appendChild(document.createTextNode(value.slice(lastOffset, match.index)));
                }

                const mark = document.createElement('mark');
                mark.className = HIGHLIGHT_CLASS;
                mark.setAttribute(MARK_ATTR, 'true');
                mark.textContent = matchText;
                fragment.appendChild(mark);
                this.marks.push(mark);

                lastOffset = regex.lastIndex;
            }

            if (lastOffset < value.length) {
                fragment.appendChild(document.createTextNode(value.slice(lastOffset)));
            }

            textNode.parentNode?.replaceChild(fragment, textNode);
        }

        if (this.marks.length > 0) {
            this.setActiveIndex(0);
        }

        return {
            totalMarks: this.marks.length,
            activeIndex: this.activeIndex,
        };
    }

    /**
     * Removes all in-page highlight <mark> elements and restores clean text nodes.
     */
    public clear(): void {
        this.marks = [];
        this.activeIndex = -1;
        this.lastQueryKey = '';

        if (typeof document === 'undefined') return;
        const existingMarks = document.querySelectorAll<HTMLElement>(`mark[${MARK_ATTR}="true"]`);
        if (existingMarks.length === 0) return;

        const parentsToNormalize = new Set<Node>();
        existingMarks.forEach((mark) => {
            const parent = mark.parentNode;
            if (!parent) return;
            parentsToNormalize.add(parent);
            const textNode = document.createTextNode(mark.textContent ?? '');
            parent.replaceChild(textNode, mark);
        });

        parentsToNormalize.forEach((parent) => {
            if (typeof (parent as Element).normalize === 'function') {
                (parent as Element).normalize();
            }
        });
    }

    public getSummary(): HighlightSummary {
        return {
            totalMarks: this.marks.length,
            activeIndex: this.activeIndex,
        };
    }

    /**
     * Steps to the next (+1) or previous (-1) highlighted occurrence on the page
     * and smoothly scrolls it into view.
     */
    public step(delta: 1 | -1): HighlightSummary {
        if (this.marks.length === 0) {
            return { totalMarks: 0, activeIndex: -1 };
        }

        const nextIdx =
            this.activeIndex < 0
                ? 0
                : (this.activeIndex + delta + this.marks.length) % this.marks.length;

        this.setActiveIndex(nextIdx);
        this.scrollToMark(this.marks[nextIdx]);

        return this.getSummary();
    }

    /**
     * Scrolls to the first visible match if none of the highlighted occurrences
     * are currently within the viewport (prevents unexpected jumps when already visible).
     */
    public scrollFirstMatchIntoViewIfOffscreen(): void {
        if (this.marks.length === 0) return;

        const anyVisibleInViewport = this.marks.some((mark) => this.isElementInViewport(mark));
        if (anyVisibleInViewport) return;

        const targetMark = this.marks[this.activeIndex >= 0 ? this.activeIndex : 0];
        if (targetMark) {
            this.scrollToMark(targetMark);
        }
    }

    /**
     * Finds the first highlighted mark inside a container (e.g. a section) and activates it.
     */
    public focusFirstMatchInside(container: Element | null): boolean {
        if (!container || this.marks.length === 0) return false;
        const idx = this.marks.findIndex((mark) => container.contains(mark));
        if (idx === -1) return false;

        this.setActiveIndex(idx);
        this.scrollToMark(this.marks[idx]);
        return true;
    }

    private setActiveIndex(index: number): void {
        this.marks.forEach((mark, i) => {
            mark.classList.toggle(ACTIVE_CLASS, i === index);
        });
        this.activeIndex = index;
    }

    private scrollToMark(mark: HTMLElement | undefined): void {
        if (!mark) return;

        // Auto-expand collapsed FAQ or News story containers if the match sits inside
        const faqItem = mark.closest<HTMLElement>('.faq-item');
        if (faqItem) {
            const faqTrigger = faqItem.querySelector<HTMLButtonElement>('.faq-question-btn');
            if (faqTrigger && faqTrigger.getAttribute('aria-expanded') !== 'true') {
                faqTrigger.click();
            }
        }

        const newsCard = mark.closest<HTMLElement>('.news-card');
        if (newsCard && !newsCard.classList.contains('is-expanded') && mark.closest('.news-card__expandable')) {
            newsCard.querySelector<HTMLButtonElement>('.news-card__expand-btn')?.click();
        }

        const rect = typeof mark.getBoundingClientRect === 'function' ? mark.getBoundingClientRect() : null;
        const headerEl = document.getElementById('mainHeader');
        const headerHeight = headerEl ? headerEl.offsetHeight : 72;
        const isDesktopTopBar = typeof window !== 'undefined' && window.innerWidth > 768;
        const topOffset = headerHeight + (isDesktopTopBar ? 88 : 20);

        const targetY = rect
            ? Math.max(0, rect.top + (window.scrollY || 0) - topOffset)
            : 0;

        if (typeof window.scrollTo === 'function') {
            try {
                window.scrollTo({ top: targetY, behavior: 'smooth' });
            } catch {
                window.scrollTo(0, targetY);
            }
        }
    }

    private isElementInViewport(el: HTMLElement): boolean {
        if (typeof el.getBoundingClientRect !== 'function') return false;
        // Consider collapsed FAQ answers / collapsed news drawers offscreen unless expanded
        if (el.closest('.news-card:not(.is-expanded) .news-card__expandable')) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return false;
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        return rect.top >= 110 && rect.bottom <= vh - 64;
    }

    private getSearchRoots(): Element[] {
        const roots: Element[] = [];
        const mainContent = document.getElementById('main-content');
        if (mainContent) roots.push(mainContent);

        const footer = document.querySelector('footer.footer');
        if (footer) roots.push(footer);

        if (roots.length === 0) {
            const prospectusHero = document.querySelector('section.hero');
            if (prospectusHero) roots.push(prospectusHero);

            const printableArea = document.getElementById('printableArea');
            if (printableArea) roots.push(printableArea);
        }

        if (roots.length === 0 && document.body) {
            roots.push(document.body);
        }
        return roots;
    }
}
