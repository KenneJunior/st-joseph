/**
 * ============================================================================
 * SJCCC – Floating Quick Search Bar & Real-Time Page Highlighter Controller
 * Opens a compact, non-blocking search input bar with real-time popular &
 * keyword suggestions while dynamically highlighting matches directly on the
 * homepage as the user types.
 *
 * Accessible from:
 * - Mobile bottom navigation pill (#bottomSearchBtn)
 * - Desktop / tablet top header (#headerSearchBtn)
 * - Keyboard shortcut (Ctrl+K / Cmd+K, or '/' outside inputs)
 * ============================================================================
 */

import { HOME_SELECTORS } from '../../core/config/selectors.ts';
import { STORAGE_KEYS } from '../../core/storage/storageKeys.ts';
import { SearchHistoryStore, normalizeSearchQuery } from '../../core/storage/SearchHistoryStore.ts';
import { DockGlider } from '../../ui/navigation/DockGlider.ts';
import { MobileNavigation } from '../../ui/navigation/MobileNavigation.ts';
import { ScrollSpy } from '../../ui/navigation/ScrollSpy.ts';
import {
    SEARCH_CATEGORIES,
    getLiveSearchSuggestions,
    searchSite,
    tokenizeSearchQuery,
    type SearchCategory,
    type SearchIndexItem,
    type SearchResultMatch,
    type SearchScope,
    type SearchSuggestion,
} from './SiteSearchIndex.ts';
import { PageHighlighter, type HighlightSummary } from './PageHighlighter.ts';

const MAX_SNIPPET_LENGTH = 96;
const MAX_COMPACT_SUGGESTION_RESULTS = 5;

export interface GlobalSearchOptions {
    modalId?: string;
    bottomTriggerId?: string;
    headerTriggerId?: string;
    historyStorageKey?: string;
    scope?: SearchScope;
}

export class GlobalSearchModal {
    public static instance: GlobalSearchModal | null = null;

    private readonly modalId: string;
    private readonly bottomTriggerId: string;
    private readonly headerTriggerId: string;
    private readonly scope: SearchScope;
    private readonly historyStore: SearchHistoryStore;
    private readonly pageHighlighter: PageHighlighter;

    private modalEl: HTMLElement | null = null;
    private inputEl: HTMLInputElement | null = null;
    private matchControlsEl: HTMLElement | null = null;
    private matchCountEl: HTMLElement | null = null;
    private prevMatchBtn: HTMLButtonElement | null = null;
    private nextMatchBtn: HTMLButtonElement | null = null;
    private clearInputBtn: HTMLButtonElement | null = null;
    private closeBtn: HTMLButtonElement | null = null;
    private suggestionsContainer: HTMLElement | null = null;
    private bodyEl: HTMLElement | null = null;
    private liveRegionEl: HTMLElement | null = null;

    private bottomTriggerEl: HTMLElement | null = null;
    private headerTriggerEl: HTMLElement | null = null;

    private isOpenState: boolean = false;
    private currentQuery: string = '';
    private currentCategory: SearchCategory = 'all';
    private currentMatches: SearchResultMatch[] = [];
    private activeResultIndex: number = -1;
    private lastStaggerSignature: string = '';
    private lastFocusedEl: HTMLElement | null = null;

    private debounceTimer: number | null = null;
    private autoScrollTimer: number | null = null;
    private historyCommitTimer: number | null = null;
    private flashTimer: number | null = null;
    private closeTransitionTimer: number | null = null;
    private hiddenObserver: MutationObserver | null = null;

    private readonly boundOnKeyDown = (e: KeyboardEvent) => this.handleDocumentKeyDown(e);
    private readonly boundSyncKeyboardOffset = () => this.syncKeyboardOffset();

    constructor(options: GlobalSearchOptions = {}) {
        GlobalSearchModal.instance = this;
        this.modalId = options.modalId ?? HOME_SELECTORS.globalSearchModal;
        this.bottomTriggerId = options.bottomTriggerId ?? HOME_SELECTORS.bottomSearchBtn;
        this.headerTriggerId = options.headerTriggerId ?? HOME_SELECTORS.headerSearchBtn;
        this.scope =
            options.scope ??
            (typeof document !== 'undefined' && document.documentElement.classList.contains('prospectus-page')
                ? 'prospectus'
                : 'home');
        this.historyStore = new SearchHistoryStore(
            options.historyStorageKey ?? STORAGE_KEYS.GLOBAL_SEARCH_HISTORY,
            { maxEntries: 6 }
        );
        this.pageHighlighter = new PageHighlighter();

        this.init();
    }

    private init(): void {
        if (typeof document === 'undefined') return;

        this.bottomTriggerEl = document.getElementById(this.bottomTriggerId);
        this.headerTriggerEl = document.getElementById(this.headerTriggerId);
        this.modalEl = this.ensureSearchBarStructure();
        if (!this.modalEl) return;

        // Hidden by default; non-blocking floating bar slides in only when triggered
        this.modalEl.hidden = true;
        this.modalEl.classList.remove('is-open');
        this.modalEl.setAttribute('aria-hidden', 'true');
        this.modalEl.setAttribute('aria-modal', 'false');

        this.headerTriggerEl?.setAttribute('aria-expanded', 'false');
        this.bottomTriggerEl?.setAttribute('aria-expanded', 'false');

        this.inputEl = this.modalEl.querySelector<HTMLInputElement>('#globalSearchInput');
        this.matchControlsEl = this.modalEl.querySelector<HTMLElement>('#globalSearchMatchControls');
        this.matchCountEl = this.modalEl.querySelector<HTMLElement>('#globalSearchMatchCount');
        this.prevMatchBtn = this.modalEl.querySelector<HTMLButtonElement>('#globalSearchPrevMatchBtn');
        this.nextMatchBtn = this.modalEl.querySelector<HTMLButtonElement>('#globalSearchNextMatchBtn');
        this.clearInputBtn = this.modalEl.querySelector<HTMLButtonElement>('#globalSearchClearBtn');
        this.closeBtn = this.modalEl.querySelector<HTMLButtonElement>('#globalSearchCloseBtn');
        this.suggestionsContainer = this.modalEl.querySelector<HTMLElement>('#globalSearchSuggestions');
        this.bodyEl = this.modalEl.querySelector<HTMLElement>('#globalSearchBody');
        this.liveRegionEl = this.modalEl.querySelector<HTMLElement>('#globalSearchLiveStatus');

        this.bindEvents();
        this.observeExternalClose();
        this.renderSuggestions('');
    }

    /**
     * Ensures the compact floating search bar container and internal elements exist.
     */
    private ensureSearchBarStructure(): HTMLElement | null {
        let container = document.getElementById(this.modalId);
        if (!container) {
            container = document.createElement('div');
            container.id = this.modalId;
            container.className = 'global-search-overlay';
            container.setAttribute('role', 'dialog');
            container.setAttribute('aria-modal', 'false');
            container.setAttribute('aria-labelledby', 'globalSearchTitle');
            container.hidden = true;
            document.body.appendChild(container);
        }

        if (!container.querySelector('#globalSearchInput')) {
            const searchScopeLabel =
                this.scope === 'prospectus' ? 'Search SJCCC prospectus' : 'Search SJCCC homepage';
            const inputPlaceholder =
                this.scope === 'prospectus'
                    ? 'Search fees, uniform, boarding, rules...'
                    : 'Search fees, OPSEC, boarding...';

            container.innerHTML = `
              <div class="global-search-dialog" role="search" aria-label="${searchScopeLabel}">
                <h2 id="globalSearchTitle" class="sr-only">Search SJCCC Mbengwi</h2>
                <div class="global-search-bar-row">
                  <div class="global-search-input-wrap">
                    <i class="bi bi-search global-search-input-icon" aria-hidden="true"></i>
                    <input
                      type="search"
                      id="globalSearchInput"
                      class="global-search-input"
                      placeholder="${inputPlaceholder}"
                      aria-label="Search site keywords"
                      autocomplete="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <div id="globalSearchMatchControls" class="global-search-match-controls" hidden>
                      <span id="globalSearchMatchCount" class="global-search-match-count" aria-live="polite">0</span>
                      <button type="button" id="globalSearchPrevMatchBtn" class="global-search-step-btn" aria-label="Previous highlight on page" title="Previous match (Shift+Enter)">
                        <i class="bi bi-chevron-up" aria-hidden="true"></i>
                      </button>
                      <button type="button" id="globalSearchNextMatchBtn" class="global-search-step-btn" aria-label="Next highlight on page" title="Next match (Enter)">
                        <i class="bi bi-chevron-down" aria-hidden="true"></i>
                      </button>
                    </div>
                    <button type="button" id="globalSearchClearBtn" class="global-search-clear-btn" aria-label="Clear search query" hidden>
                      <i class="bi bi-x-circle-fill" aria-hidden="true"></i>
                    </button>
                  </div>
                  <button type="button" id="globalSearchCloseBtn" class="global-search-close-btn" aria-label="Close site search" title="Close search (Esc)">
                    <i class="bi bi-x-lg" aria-hidden="true"></i>
                  </button>
                </div>
                <div id="globalSearchDropdown" class="global-search-dropdown">
                  <div id="globalSearchSuggestions" class="global-search-suggestions" role="region" aria-label="Popular categories and real-time search suggestions"></div>
                  <div id="globalSearchBody" class="global-search-body" tabindex="-1" hidden></div>
                </div>
                <div id="globalSearchLiveStatus" class="sr-only" aria-live="polite" aria-atomic="true"></div>
              </div>
            `;
        }

        return container;
    }

    private observeExternalClose(): void {
        if (!this.modalEl || typeof MutationObserver === 'undefined') return;
        this.hiddenObserver = new MutationObserver(() => {
            if (this.modalEl?.hidden && this.isOpenState) {
                this.isOpenState = false;
                this.pageHighlighter.clear();
                this.clearPendingTimers();
                document.body.classList.remove('global-search-open');
            }
        });
        this.hiddenObserver.observe(this.modalEl, { attributes: true, attributeFilter: ['hidden'] });
    }

    private bindEvents(): void {
        const handleTriggerClick = (e: Event, trigger: HTMLElement | null) => {
            e.preventDefault();
            e.stopPropagation();
            if (this.isOpenState) {
                this.close();
            } else {
                this.open(trigger);
            }
        };

        this.bottomTriggerEl?.addEventListener('click', (e) => handleTriggerClick(e, this.bottomTriggerEl));
        this.headerTriggerEl?.addEventListener('click', (e) => handleTriggerClick(e, this.headerTriggerEl));

        document.querySelectorAll<HTMLElement>('[data-open-global-search]').forEach((el) => {
            if (el !== this.bottomTriggerEl && el !== this.headerTriggerEl) {
                el.addEventListener('click', (e) => handleTriggerClick(e, el));
            }
        });

        this.closeBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            this.close();
        });

        this.clearInputBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            this.resetQuery();
            this.inputEl?.focus();
        });

        this.prevMatchBtn?.addEventListener('click', () => {
            const summary = this.pageHighlighter.step(-1);
            this.syncMatchControls(summary, this.currentQuery);
            this.inputEl?.focus();
        });

        this.nextMatchBtn?.addEventListener('click', () => {
            const summary = this.pageHighlighter.step(1);
            this.syncMatchControls(summary, this.currentQuery);
            this.inputEl?.focus();
        });

        this.inputEl?.addEventListener('input', () => {
            const value = this.inputEl?.value ?? '';
            this.syncClearButton(value);
            // Update category & keyword suggestion chips immediately on every keystroke
            this.renderSuggestions(value);

            if (this.debounceTimer !== null) {
                window.clearTimeout(this.debounceTimer);
            }
            this.debounceTimer = window.setTimeout(() => {
                this.executeSearch(value, this.currentCategory, { scrollIfOffscreen: true });
            }, 35);

            this.scheduleHistoryCommit(value);
        });

        this.inputEl?.addEventListener('keydown', (e: KeyboardEvent) => {
            this.handleInputKeyDown(e);
        });

        document.addEventListener('keydown', this.boundOnKeyDown);
        if (typeof window !== 'undefined' && window.visualViewport) {
            window.visualViewport.addEventListener('resize', this.boundSyncKeyboardOffset);
            window.visualViewport.addEventListener('scroll', this.boundSyncKeyboardOffset);
        }
    }

    private syncKeyboardOffset(): void {
        if (!this.modalEl || typeof window === 'undefined' || !window.visualViewport) return;
        if (!this.isOpenState) {
            this.modalEl.style.removeProperty('--gs-keyboard-offset');
            return;
        }
        const vv = window.visualViewport;
        const inset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
        this.modalEl.style.setProperty('--gs-keyboard-offset', `${inset}px`);
    }

    public isOpen(): boolean {
        return this.isOpenState;
    }

    public open(triggerEl?: HTMLElement | null): void {
        if (!this.modalEl) return;

        this.lastFocusedEl = triggerEl || (document.activeElement as HTMLElement | null);

        // Close slide-out navigation drawer if currently open (homepage uses .active, prospectus uses .open)
        const navMenu = document.getElementById('navMenu');
        if (navMenu && (navMenu.classList.contains('active') || navMenu.classList.contains('open'))) {
            navMenu.classList.remove('active', 'open');
            if (this.scope === 'home') {
                navMenu.setAttribute('aria-hidden', 'true');
            }
            document.body.classList.remove('drawer-open');
            const menuToggle = document.getElementById('menuToggle');
            if (menuToggle) {
                menuToggle.setAttribute('aria-expanded', 'false');
                const icon = menuToggle.querySelector('i');
                if (icon && icon.classList.contains('bi')) {
                    icon.className = 'bi bi-list';
                }
            }
            const bottomMenuToggle = document.getElementById('bottomNavMenuToggle');
            if (bottomMenuToggle) {
                bottomMenuToggle.classList.remove('active');
                bottomMenuToggle.setAttribute('aria-expanded', 'false');
                const icon = bottomMenuToggle.querySelector('i');
                if (icon) icon.className = 'bi bi-grid-fill';
            }
        }

        this.ensureBottomBarExpanded();
        this.activateSearchDockState();

        if (this.closeTransitionTimer !== null) {
            window.clearTimeout(this.closeTransitionTimer);
            this.closeTransitionTimer = null;
        }

        this.isOpenState = true;
        this.modalEl.hidden = false;
        this.modalEl.setAttribute('aria-hidden', 'false');
        document.body.classList.add('global-search-open');
        this.syncKeyboardOffset();

        // Commit initial hidden-translate frame before adding `.is-open` so slide-in transitions reliably
        void this.modalEl.offsetHeight;
        this.modalEl.classList.add('is-open');

        this.lastStaggerSignature = '';
        const existingQuery = this.inputEl?.value ?? '';
        this.syncClearButton(existingQuery);
        this.executeSearch(existingQuery, this.currentCategory, { scrollIfOffscreen: false });

        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                this.inputEl?.focus();
                this.inputEl?.select();
            });
        } else {
            this.inputEl?.focus();
        }
    }

    public close(options: {
        restoreTab?: boolean;
        restoreFocus?: boolean;
        clearHighlights?: boolean;
        immediate?: boolean;
    } = {}): void {
        const {
            restoreTab = true,
            restoreFocus = true,
            clearHighlights = true,
            immediate = false,
        } = options;
        if (!this.modalEl || !this.isOpenState) return;

        this.isOpenState = false;
        this.activeResultIndex = -1;
        this.modalEl.setAttribute('aria-hidden', 'true');
        this.modalEl.classList.remove('is-open');
        this.modalEl.style.removeProperty('--gs-keyboard-offset');
        document.body.classList.remove('global-search-open');

        if (clearHighlights) {
            this.pageHighlighter.clear();
        }
        this.clearPendingTimers();

        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (immediate || prefersReducedMotion) {
            this.modalEl.hidden = true;
        } else {
            this.closeTransitionTimer = window.setTimeout(() => {
                this.closeTransitionTimer = null;
                if (!this.isOpenState && this.modalEl) {
                    this.modalEl.hidden = true;
                }
            }, 240);
        }

        this.headerTriggerEl?.classList.remove('active');
        this.headerTriggerEl?.setAttribute('aria-expanded', 'false');
        this.bottomTriggerEl?.classList.remove('active');
        this.bottomTriggerEl?.setAttribute('aria-expanded', 'false');

        if (restoreTab) {
            MobileNavigation.restoreActiveSectionTab();
        }

        if (restoreFocus && this.lastFocusedEl && typeof this.lastFocusedEl.focus === 'function') {
            this.lastFocusedEl.focus();
        }
        this.lastFocusedEl = null;
    }

    public resetQuery(): void {
        this.currentQuery = '';
        this.currentCategory = 'all';
        this.activeResultIndex = -1;
        if (this.inputEl) {
            this.inputEl.value = '';
        }
        this.syncClearButton('');
        this.pageHighlighter.clear();
        this.executeSearch('', 'all', { scrollIfOffscreen: false });
    }

    private clearPendingTimers(): void {
        if (this.debounceTimer !== null) {
            window.clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
        if (this.autoScrollTimer !== null) {
            window.clearTimeout(this.autoScrollTimer);
            this.autoScrollTimer = null;
        }
        if (this.historyCommitTimer !== null) {
            window.clearTimeout(this.historyCommitTimer);
            this.historyCommitTimer = null;
        }
        if (this.closeTransitionTimer !== null) {
            window.clearTimeout(this.closeTransitionTimer);
            this.closeTransitionTimer = null;
        }
    }

    private ensureBottomBarExpanded(): void {
        const bottomBar = document.getElementById('mobileBottomBar');
        if (!bottomBar || !bottomBar.classList.contains('bottom-bar--hidden')) return;

        bottomBar.classList.remove('bottom-bar--hidden', 'bottom-bar--collapsing');
        document.body.classList.remove('bottom-bar-collapsed', 'bottom-bar-hidden');
        document.documentElement.classList.remove('bottom-bar-hidden');
        const assistanceDock = document.getElementById('unifiedAssistanceDock');
        if (assistanceDock) {
            assistanceDock.classList.remove('dock-retracted');
            assistanceDock.classList.add('dock-pushed');
        }
        const quickMenu = document.getElementById('quickActionsMenu');
        if (quickMenu) {
            quickMenu.classList.remove('dock-retracted');
            quickMenu.classList.add('dock-pushed');
        }
    }

    private activateSearchDockState(): void {
        this.headerTriggerEl?.classList.add('active');
        this.headerTriggerEl?.setAttribute('aria-expanded', 'true');

        const bottomBar = document.getElementById('mobileBottomBar');
        if (bottomBar && this.bottomTriggerEl) {
            bottomBar.querySelectorAll<HTMLElement>('.mobile-bottom-item').forEach((item) => {
                if (item !== this.bottomTriggerEl) {
                    item.classList.remove('active');
                    item.removeAttribute('aria-current');
                    if (item.id === 'bottomNavMenuToggle' || item.id === 'bottomMyRemindersBtn') {
                        item.setAttribute('aria-expanded', 'false');
                    }
                }
            });
            this.bottomTriggerEl.classList.add('active');
            this.bottomTriggerEl.setAttribute('aria-expanded', 'true');
            DockGlider.instance?.update(this.bottomTriggerEl);
        }
    }

    private syncClearButton(val: string): void {
        if (!this.clearInputBtn) return;
        this.clearInputBtn.hidden = val.trim().length === 0;
    }

    private scheduleHistoryCommit(rawQuery: string): void {
        if (this.historyCommitTimer !== null) {
            window.clearTimeout(this.historyCommitTimer);
            this.historyCommitTimer = null;
        }
        const clean = normalizeSearchQuery(rawQuery);
        if (clean.length < 2) return;

        this.historyCommitTimer = window.setTimeout(() => {
            if (this.currentMatches.length > 0 || this.pageHighlighter.getSummary().totalMarks > 0) {
                this.historyStore.addQuery(clean);
            }
        }, 900);
    }

    private commitCurrentQuery(rawQuery?: string): void {
        const clean = normalizeSearchQuery(rawQuery ?? this.currentQuery);
        if (clean.length >= 2) {
            this.historyStore.addQuery(clean);
        }
    }

    /**
     * Runs live search suggestions + highlights matching phrases directly in the
     * homepage DOM as the user types.
     */
    public executeSearch(
        query: string,
        category: SearchCategory = this.currentCategory,
        options: { scrollIfOffscreen?: boolean } = {}
    ): void {
        this.currentQuery = query;
        this.currentCategory = category;
        this.activeResultIndex = -1;

        const { matches, tokens, expandedTerms } = searchSite(query, category, this.scope);
        const trimmed = query.trim();
        this.currentMatches = trimmed.length > 0 ? matches.slice(0, MAX_COMPACT_SUGGESTION_RESULTS) : [];

        const shouldBridgeExpandedTerms = tokens.some((t) => t.length >= 3);
        const pageHighlightTerms = shouldBridgeExpandedTerms
            ? Array.from(new Set([...tokens, ...expandedTerms]))
            : tokens;

        // Real-time in-page text highlighting for queries >= 2 chars
        const highlightSummary = this.pageHighlighter.highlight(query, pageHighlightTerms);
        this.syncMatchControls(highlightSummary, query);

        const nextSignature = `${category}::${normalizeSearchQuery(query).toLowerCase()}`;
        const shouldAnimateResults = this.lastStaggerSignature !== nextSignature;
        this.lastStaggerSignature = nextSignature;

        this.renderSuggestions(query);
        this.renderDropdownBody(
            this.currentMatches,
            tokens,
            highlightSummary.totalMarks,
            shouldAnimateResults
        );

        // Gently bring offscreen highlight into view after typing settles
        if (options.scrollIfOffscreen && highlightSummary.totalMarks > 0) {
            if (this.autoScrollTimer !== null) {
                window.clearTimeout(this.autoScrollTimer);
            }
            this.autoScrollTimer = window.setTimeout(() => {
                this.pageHighlighter.scrollFirstMatchIntoViewIfOffscreen();
            }, 180);
        }

        const pageNoun = this.scope === 'prospectus' ? 'prospectus' : 'homepage';
        if (this.liveRegionEl) {
            if (trimmed.length === 0) {
                this.liveRegionEl.textContent = `Search bar ready. Type to highlight matching text on the ${pageNoun} or choose a suggested category.`;
            } else if (highlightSummary.totalMarks > 0) {
                this.liveRegionEl.textContent = `Highlighted ${highlightSummary.totalMarks} match${highlightSummary.totalMarks === 1 ? '' : 'es'} on the page for "${trimmed}".`;
            } else if (matches.length > 0) {
                this.liveRegionEl.textContent = `${matches.length} quick jump suggestion${matches.length === 1 ? '' : 's'} for "${trimmed}".`;
            } else {
                this.liveRegionEl.textContent = `No matches found for "${trimmed}".`;
            }
        }
    }

    private syncMatchControls(summary: HighlightSummary, rawQuery: string): void {
        if (!this.matchControlsEl || !this.matchCountEl) return;

        const hasHighlightableQuery = rawQuery.trim().length >= 2;
        if (!hasHighlightableQuery) {
            this.matchControlsEl.hidden = true;
            return;
        }

        this.matchControlsEl.hidden = false;
        if (summary.totalMarks === 0) {
            this.matchCountEl.textContent = '0 found';
            if (this.prevMatchBtn) this.prevMatchBtn.disabled = true;
            if (this.nextMatchBtn) this.nextMatchBtn.disabled = true;
        } else {
            this.matchCountEl.textContent = `${summary.activeIndex + 1}/${summary.totalMarks}`;
            if (this.prevMatchBtn) this.prevMatchBtn.disabled = false;
            if (this.nextMatchBtn) this.nextMatchBtn.disabled = false;
        }
    }

    private renderSuggestions(rawQuery: string): void {
        if (!this.suggestionsContainer) return;
        this.suggestionsContainer.textContent = '';

        const suggestions = getLiveSearchSuggestions(rawQuery, 7, this.scope);
        const history = rawQuery.trim().length === 0 ? this.historyStore.getHistory() : [];

        if (suggestions.length === 0 && history.length === 0) {
            this.suggestionsContainer.hidden = true;
            return;
        }
        this.suggestionsContainer.hidden = false;

        const tokens = tokenizeSearchQuery(rawQuery);
        const highlightTerms = this.buildHighlightTerms(rawQuery, tokens);
        const normalizedQuery = normalizeSearchQuery(rawQuery).toLowerCase();

        // Compact recent query chips only when bar opens empty and user has history
        if (history.length > 0) {
            const recentRow = document.createElement('div');
            recentRow.className = 'global-search-recent-row';

            const recentLabel = document.createElement('span');
            recentLabel.className = 'global-search-suggestions-label';
            recentLabel.textContent = 'Recent:';
            recentRow.appendChild(recentLabel);

            const recentTrack = document.createElement('div');
            recentTrack.className = 'global-search-suggestions-track';

            history.forEach((term) => {
                const chipWrap = document.createElement('div');
                chipWrap.className = 'global-search-history-chip';

                const termBtn = document.createElement('button');
                termBtn.type = 'button';
                termBtn.className = 'global-search-history-term';
                termBtn.textContent = term;
                termBtn.setAttribute('aria-label', `Search again for ${term}`);
                termBtn.addEventListener('click', () => {
                    this.applyQuickQuery(term);
                });

                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'global-search-history-remove';
                removeBtn.setAttribute('aria-label', `Remove ${term} from recent searches`);
                const xIcon = document.createElement('i');
                xIcon.className = 'bi bi-x';
                xIcon.setAttribute('aria-hidden', 'true');
                removeBtn.appendChild(xIcon);
                removeBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.historyStore.removeQuery(term);
                    this.renderSuggestions(this.inputEl?.value ?? '');
                    this.inputEl?.focus();
                });

                chipWrap.appendChild(termBtn);
                chipWrap.appendChild(removeBtn);
                recentTrack.appendChild(chipWrap);
            });

            recentRow.appendChild(recentTrack);
            this.suggestionsContainer.appendChild(recentRow);
        }

        const catRow = document.createElement('div');
        catRow.className = 'global-search-suggestions-row';

        const labelEl = document.createElement('span');
        labelEl.className = 'global-search-suggestions-label';
        labelEl.textContent = tokens.length > 0 ? 'Suggestions:' : 'Popular:';
        catRow.appendChild(labelEl);

        const track = document.createElement('div');
        track.className = 'global-search-suggestions-track';

        for (const suggestion of suggestions) {
            const isSelectedCategory =
                suggestion.kind === 'category' &&
                this.currentCategory === suggestion.category &&
                (suggestion.query === '' || normalizedQuery === suggestion.query.toLowerCase());

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `global-search-suggestion-btn global-search-suggestion-btn--${suggestion.kind}${isSelectedCategory ? ' is-active' : ''}`;
            btn.dataset.suggestionId = suggestion.id;
            btn.dataset.suggestionKind = suggestion.kind;
            btn.dataset.suggestionCategory = suggestion.category;
            btn.setAttribute(
                'aria-label',
                suggestion.kind === 'category'
                    ? `Search ${suggestion.label} on homepage`
                    : `Search for ${suggestion.label}`
            );

            const icon = document.createElement('i');
            icon.className = `bi ${suggestion.icon}`;
            icon.setAttribute('aria-hidden', 'true');

            const textSpan = document.createElement('span');
            textSpan.className = 'global-search-suggestion-text';
            this.appendHighlightedText(textSpan, suggestion.label, highlightTerms);

            btn.appendChild(icon);
            btn.appendChild(textSpan);

            btn.addEventListener('click', () => {
                this.applySuggestion(suggestion);
            });

            track.appendChild(btn);
        }

        catRow.appendChild(track);
        this.suggestionsContainer.appendChild(catRow);
    }

    private applySuggestion(suggestion: SearchSuggestion): void {
        const fallbackTopicQuery = suggestion.query || suggestion.label;
        const nextQuery = suggestion.query || (suggestion.category === 'dates-news' ? 'resumption' : fallbackTopicQuery);

        if (this.inputEl) {
            this.inputEl.value = nextQuery;
        }
        this.syncClearButton(nextQuery);
        if (normalizeSearchQuery(nextQuery).length >= 2) {
            this.commitCurrentQuery(nextQuery);
        }

        this.executeSearch(nextQuery, suggestion.category, { scrollIfOffscreen: false });

        // Jump smoothly to the best matching section / highlighted text on the homepage
        const summary = this.pageHighlighter.getSummary();
        if (summary.totalMarks > 0) {
            this.pageHighlighter.scrollFirstMatchIntoViewIfOffscreen();
            const firstMatch = this.currentMatches[0];
            if (firstMatch) {
                const sectionEl = document.getElementById(firstMatch.item.sectionId);
                if (sectionEl) {
                    this.pageHighlighter.focusFirstMatchInside(sectionEl);
                }
            }
        } else if (this.currentMatches[0]) {
            this.activateResult(this.currentMatches[0].item, { keepBarOpen: true });
        }

        this.inputEl?.focus();
    }

    private renderDropdownBody(
        matches: readonly SearchResultMatch[],
        tokens: readonly string[],
        pageMarkCount: number,
        animateResults: boolean
    ): void {
        if (!this.bodyEl) return;
        this.bodyEl.textContent = '';

        // Keep the homepage uncluttered when the input is empty
        if (tokens.length === 0) {
            this.bodyEl.hidden = true;
            return;
        }

        this.bodyEl.hidden = false;

        if (matches.length === 0) {
            if (pageMarkCount === 0) {
                this.bodyEl.appendChild(this.buildCompactEmptyNotice());
            } else {
                // Only live page highlights matched (show subtle status bar count)
                const hint = document.createElement('p');
                hint.className = 'global-search-inline-note';
                hint.textContent = `Highlighted ${pageMarkCount} matching term${pageMarkCount === 1 ? '' : 's'} on this page. Use ↑ / ↓ or Enter to step through.`;
                this.bodyEl.appendChild(hint);
            }
            return;
        }

        const hasExactMatch = matches.some((m) => m.matchType === 'exact');
        if (!hasExactMatch) {
            const bridgedTerms = Array.from(
                new Set(
                    matches
                        .flatMap((m) => m.matchedTerms ?? [])
                        .filter((term) => term.length >= 3 && !tokens.includes(term))
                )
            ).slice(0, 3);

            if (bridgedTerms.length > 0) {
                const fuzzyNote = document.createElement('p');
                fuzzyNote.className = 'global-search-inline-note';
                fuzzyNote.textContent = `Showing closest matches for "${this.currentQuery.trim()}" (${bridgedTerms.join(', ')})`;
                this.bodyEl.appendChild(fuzzyNote);
            }
        }

        const list = document.createElement('ul');
        list.className = animateResults
            ? 'global-search-results-list global-search-results-list--stagger'
            : 'global-search-results-list';
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', 'Suggested quick jumps');

        const baseHighlightTerms = this.buildHighlightTerms(this.currentQuery, tokens);
        matches.forEach((match, index) => {
            const rowHighlightTerms = Array.from(
                new Set([...baseHighlightTerms, ...(match.matchedTerms ?? [])])
            );
            list.appendChild(this.buildCompactResultRow(match.item, index, rowHighlightTerms));
        });

        this.bodyEl.appendChild(list);
    }

    private buildCompactEmptyNotice(): HTMLElement {
        const empty = document.createElement('div');
        empty.className = 'global-search-empty-inline';

        const desc = document.createElement('p');
        desc.className = 'global-search-empty-desc';
        const examples =
            this.scope === 'prospectus'
                ? '"fees", "uniform", "boarding", or "prohibited"'
                : '"fees", "OPSEC", "boarding", or "Form 1"';
        desc.textContent = `No matches found on this page for "${this.currentQuery.trim()}". Try ${examples}.`;

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'global-search-empty-btn';
        resetBtn.textContent = 'Clear';
        resetBtn.addEventListener('click', () => {
            this.resetQuery();
            this.inputEl?.focus();
        });

        empty.appendChild(desc);
        empty.appendChild(resetBtn);
        return empty;
    }

    private buildHighlightTerms(rawQuery: string, tokens: readonly string[]): string[] {
        const terms = new Set<string>();
        const trimmed = rawQuery.trim();
        if (trimmed.length > 0) {
            terms.add(trimmed);
        }
        for (const token of tokens) {
            if (token.length > 0) {
                terms.add(token);
            }
        }
        return Array.from(terms);
    }

    private buildCompactResultRow(item: SearchIndexItem, index: number, tokens: readonly string[]): HTMLElement {
        const li = document.createElement('li');
        li.className = 'global-search-result-item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(index === this.activeResultIndex));
        li.dataset.staggerIndex = String(index);
        li.style.setProperty('--gs-item-index', String(index));

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `global-search-result-btn${index === this.activeResultIndex ? ' is-selected' : ''}`;
        btn.dataset.resultIndex = String(index);

        const iconBox = document.createElement('span');
        iconBox.className = 'global-search-result-icon';
        iconBox.setAttribute('aria-hidden', 'true');
        const icon = document.createElement('i');
        icon.className = `bi ${item.icon}`;
        iconBox.appendChild(icon);

        const content = document.createElement('span');
        content.className = 'global-search-result-content';

        const titleEl = document.createElement('span');
        titleEl.className = 'global-search-result-title';
        this.appendHighlightedText(titleEl, item.title, tokens);

        const metaSnippet = document.createElement('span');
        metaSnippet.className = 'global-search-result-desc';
        const snippet = this.extractSnippet(item.summary, tokens);
        this.appendHighlightedText(metaSnippet, item.sourceLabel, tokens);
        metaSnippet.appendChild(document.createTextNode(' · '));
        this.appendHighlightedText(metaSnippet, snippet, tokens);

        content.appendChild(titleEl);
        content.appendChild(metaSnippet);

        const arrow = document.createElement('span');
        arrow.className = 'global-search-result-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        const arrowIcon = document.createElement('i');
        arrowIcon.className = item.action.type === 'navigate' ? 'bi bi-box-arrow-up-right' : 'bi bi-arrow-right';
        arrow.appendChild(arrowIcon);

        btn.appendChild(iconBox);
        btn.appendChild(content);
        btn.appendChild(arrow);

        btn.addEventListener('click', () => {
            this.activateResult(item, { keepBarOpen: true });
        });

        li.appendChild(btn);
        return li;
    }

    /**
     * Safely renders text fragments with highlighted search tokens (<mark>) — zero raw HTML injection.
     */
    private appendHighlightedText(container: HTMLElement, text: string, tokens: readonly string[]): void {
        if (!tokens.length) {
            container.textContent = text;
            return;
        }

        const escaped = tokens
            .filter((t) => t.length > 0)
            .sort((a, b) => b.length - a.length)
            .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

        if (!escaped.length) {
            container.textContent = text;
            return;
        }

        const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
        let lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = regex.exec(text)) !== null) {
            if (match.index > lastIndex) {
                container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
            }
            const mark = document.createElement('mark');
            mark.className = 'gs-highlight';
            mark.textContent = match[0];
            container.appendChild(mark);
            lastIndex = regex.lastIndex;
            if (match[0].length === 0) break;
        }

        if (lastIndex < text.length) {
            container.appendChild(document.createTextNode(text.slice(lastIndex)));
        }
    }

    private extractSnippet(summary: string, tokens: readonly string[]): string {
        if (summary.length <= MAX_SNIPPET_LENGTH) return summary;

        const lower = summary.toLowerCase();
        let bestPos = -1;
        for (const token of tokens) {
            const idx = lower.indexOf(token);
            if (idx !== -1 && (bestPos === -1 || idx < bestPos)) {
                bestPos = idx;
            }
        }

        if (bestPos <= 24) {
            return `${summary.slice(0, MAX_SNIPPET_LENGTH).trimEnd()}…`;
        }

        const start = Math.max(0, bestPos - 26);
        const end = Math.min(summary.length, start + MAX_SNIPPET_LENGTH);
        const prefix = start > 0 ? '…' : '';
        const suffix = end < summary.length ? '…' : '';
        return `${prefix}${summary.slice(start, end).trim()}${suffix}`;
    }

    private applyQuickQuery(query: string): void {
        if (this.inputEl) {
            this.inputEl.value = query;
        }
        this.syncClearButton(query);
        this.commitCurrentQuery(query);
        this.executeSearch(query, this.currentCategory, { scrollIfOffscreen: true });
        this.inputEl?.focus();
    }

    public activateResult(
        item: SearchIndexItem,
        options: { keepBarOpen?: boolean } = {}
    ): void {
        const { keepBarOpen = false } = options;
        this.commitCurrentQuery(this.inputEl?.value ?? this.currentQuery);

        const isModalOrExternalAction =
            item.action.type === 'enquiry' ||
            item.action.type === 'past-announcements' ||
            item.action.type === 'navigate';

        if (!keepBarOpen || isModalOrExternalAction) {
            this.close({
                restoreTab: isModalOrExternalAction,
                restoreFocus: false,
                clearHighlights: !keepBarOpen || isModalOrExternalAction,
            });
        }

        this.announceSelection(item.title);

        switch (item.action.type) {
            case 'navigate': {
                const isTest = typeof process !== 'undefined' && process.env && (process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST));
                if (!isTest) {
                    window.location.href = item.action.url;
                }
                return;
            }
            case 'enquiry': {
                const enquiryTrigger =
                    document.getElementById('enquiryFab') ||
                    document.getElementById('getInTouchBtn') ||
                    document.getElementById('faqEnquiryBtn');
                if (enquiryTrigger) {
                    enquiryTrigger.click();
                } else {
                    this.scrollToTarget('#contact', 'contact');
                }
                return;
            }
            case 'past-announcements': {
                const pastBtn = document.getElementById('viewPastAnnouncementsBtn');
                if (pastBtn) {
                    pastBtn.click();
                } else {
                    this.scrollToTarget('#news-events', 'news-events');
                }
                return;
            }
            case 'campus-zone': {
                const zoneId = item.action.zoneId;
                this.scrollToTarget('#campusMapSection', 'campusMapSection');
                const zoneBtn = document.querySelector<HTMLElement>(
                    `.map-zone-btn[data-zone-id="${zoneId}"], .map-hotspot-pin[data-zone-id="${zoneId}"]`
                );
                zoneBtn?.click();
                return;
            }
            case 'news-story': {
                const storyId = item.action.storyId;
                const card = document.querySelector<HTMLElement>(`.news-card[data-story-id="${storyId}"]`);
                if (card) {
                    if (!card.classList.contains('is-expanded')) {
                        card.querySelector<HTMLButtonElement>('.news-card__expand-btn')?.click();
                    }
                    this.scrollToElement(card, 'news-events');
                    this.flashTarget(card);
                    this.pageHighlighter.focusFirstMatchInside(card);
                } else {
                    this.scrollToTarget('#news-events', 'news-events');
                }
                return;
            }
            case 'faq': {
                const faqId = item.action.faqId;
                const faqEl = document.getElementById(faqId);
                if (faqEl?.hidden) {
                    const allFilterBtn = document.querySelector<HTMLButtonElement>('[data-faq-filter="all"]');
                    allFilterBtn?.click();
                }
                const trigger = document.getElementById(`${faqId}-btn`) as HTMLButtonElement | null;
                if (trigger && trigger.getAttribute('aria-expanded') !== 'true') {
                    trigger.click();
                }
                if (faqEl) {
                    this.scrollToElement(faqEl, 'faq');
                    this.flashTarget(faqEl);
                    this.pageHighlighter.focusFirstMatchInside(faqEl);
                } else {
                    this.scrollToTarget('#faq', 'faq');
                }
                return;
            }
            case 'scroll': {
                this.scrollToTarget(item.action.targetSelector, item.sectionId);
                const sectionEl = document.querySelector<HTMLElement>(item.action.targetSelector) || document.getElementById(item.sectionId);
                if (sectionEl) {
                    this.pageHighlighter.focusFirstMatchInside(sectionEl);
                }
                return;
            }
        }
    }

    private scrollToTarget(selector: string, sectionId: string): void {
        const targetEl = document.querySelector<HTMLElement>(selector) || document.getElementById(sectionId);
        if (!targetEl) return;
        this.scrollToElement(targetEl, sectionId);
        this.flashTarget(targetEl);
    }

    private scrollToElement(el: HTMLElement, sectionId: string): void {
        if (ScrollSpy.instance) {
            ScrollSpy.instance.lockActiveTarget(sectionId, 950);
        }

        const headerEl = document.getElementById(HOME_SELECTORS.mainHeader);
        const headerHeight = headerEl ? headerEl.offsetHeight : 72;
        const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        const top = rect
            ? Math.max(0, rect.top + (window.scrollY || 0) - headerHeight - 84)
            : Math.max(0, (el.offsetTop || 0) - headerHeight - 84);

        if (typeof window.scrollTo === 'function') {
            try {
                window.scrollTo({ top, behavior: 'smooth' });
            } catch {
                window.scrollTo(0, top);
            }
        }
    }

    private flashTarget(el: HTMLElement): void {
        if (this.flashTimer !== null) {
            window.clearTimeout(this.flashTimer);
        }
        document.querySelectorAll('.gs-target-flash').forEach((prev) => prev.classList.remove('gs-target-flash'));
        el.classList.add('gs-target-flash');
        this.flashTimer = window.setTimeout(() => {
            el.classList.remove('gs-target-flash');
        }, 1800);
    }

    private announceSelection(title: string): void {
        const announcer = document.getElementById(HOME_SELECTORS.a11yAnnouncer);
        if (announcer) {
            announcer.textContent = `Navigated to search match: ${title}`;
        }
    }

    private handleInputKeyDown(e: KeyboardEvent): void {
        if (!this.isOpenState) return;

        if (e.key === 'ArrowDown') {
            if (this.currentMatches.length === 0) return;
            e.preventDefault();
            this.activeResultIndex = (this.activeResultIndex + 1) % this.currentMatches.length;
            this.syncActiveResultVisual();
        } else if (e.key === 'ArrowUp') {
            if (this.currentMatches.length === 0) return;
            e.preventDefault();
            this.activeResultIndex = this.activeResultIndex <= 0
                ? this.currentMatches.length - 1
                : this.activeResultIndex - 1;
            this.syncActiveResultVisual();
        } else if (e.key === 'Enter') {
            this.commitCurrentQuery();
            if (this.activeResultIndex >= 0 && this.currentMatches[this.activeResultIndex]) {
                e.preventDefault();
                this.activateResult(this.currentMatches[this.activeResultIndex].item, { keepBarOpen: true });
                return;
            }
            const summary = this.pageHighlighter.getSummary();
            if (summary.totalMarks > 0) {
                e.preventDefault();
                const nextSummary = this.pageHighlighter.step(e.shiftKey ? -1 : 1);
                this.syncMatchControls(nextSummary, this.currentQuery);
                return;
            }
            if (this.currentMatches[0]) {
                e.preventDefault();
                this.activateResult(this.currentMatches[0].item, { keepBarOpen: true });
            }
        }
    }

    private syncActiveResultVisual(): void {
        if (!this.bodyEl) return;
        const buttons = this.bodyEl.querySelectorAll<HTMLButtonElement>('.global-search-result-btn');
        buttons.forEach((btn, idx) => {
            const isSelected = idx === this.activeResultIndex;
            btn.classList.toggle('is-selected', isSelected);
            btn.parentElement?.setAttribute('aria-selected', String(isSelected));
            if (isSelected && typeof btn.scrollIntoView === 'function') {
                btn.scrollIntoView({ block: 'nearest' });
            }
        });
    }

    private handleDocumentKeyDown(e: KeyboardEvent): void {
        if (e.key === 'Escape' && this.isOpenState) {
            e.preventDefault();
            e.stopPropagation();
            this.close();
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (this.isOpenState) {
                this.close();
            } else {
                this.open(document.activeElement as HTMLElement | null);
            }
            return;
        }

        if (
            e.key === '/' &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            !this.isOpenState &&
            !this.isTypingTarget(e.target) &&
            !this.isOtherModalOpen()
        ) {
            e.preventDefault();
            this.open(document.activeElement as HTMLElement | null);
        }
    }

    private isTypingTarget(target: EventTarget | null): boolean {
        if (!target || typeof target !== 'object') return false;
        const el = target as HTMLElement;
        if (typeof HTMLElement !== 'undefined' && !(target instanceof HTMLElement)) {
            return false;
        }
        const tag = (el.tagName || '').toLowerCase();
        return (
            tag === 'input' ||
            tag === 'textarea' ||
            tag === 'select' ||
            Boolean(el.isContentEditable)
        );
    }

    private isOtherModalOpen(): boolean {
        return Boolean(
            document.querySelector(
                'dialog[open], .enquiry-modal.is-active, .past-modal-overlay:not([hidden]), .my-reminders-overlay:not([hidden]), .sjccc-ai-window.is-open'
            )
        );
    }

    /**
     * Kept for category-label lookups if needed.
     */
    public getCategoryLabel(category: SearchCategory): string {
        return SEARCH_CATEGORIES.find((c) => c.id === category)?.label ?? '';
    }

    public destroy(): void {
        this.clearPendingTimers();
        if (this.flashTimer !== null) {
            window.clearTimeout(this.flashTimer);
            this.flashTimer = null;
        }
        this.hiddenObserver?.disconnect();
        this.hiddenObserver = null;
        this.pageHighlighter.clear();
        document.removeEventListener('keydown', this.boundOnKeyDown);
        if (typeof window !== 'undefined' && window.visualViewport) {
            window.visualViewport.removeEventListener('resize', this.boundSyncKeyboardOffset);
            window.visualViewport.removeEventListener('scroll', this.boundSyncKeyboardOffset);
        }
        document.body.classList.remove('global-search-open');
        GlobalSearchModal.instance = null;
    }
}
