/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
    POPULAR_SUGGESTION_CATEGORIES,
    getAllSearchItems,
    getLiveSearchSuggestions,
    searchSite,
    tokenizeSearchQuery,
} from '../../src/features/search/SiteSearchIndex.ts';
import { GlobalSearchModal } from '../../src/features/search/GlobalSearchModal.ts';
import { PageHighlighter } from '../../src/features/search/PageHighlighter.ts';
import { DOCK_CANONICAL_ORDER, enforceDockOrder } from '../../src/core/config/navigation.ts';
import { BottomBarSwipeNavigator } from '../../src/ui/navigation/BottomBarSwipeNavigator.ts';
import { STORAGE_KEYS } from '../../src/core/storage/storageKeys.ts';

function setupSearchDomFixture(): void {
    document.body.innerHTML = `
      <header id="mainHeader">
        <div class="header-actions">
          <button type="button" class="header-action-btn header-search-btn" id="headerSearchBtn" aria-expanded="false">Search</button>
        </div>
      </header>
      <nav id="navMenu" aria-hidden="true">
        <a href="#heroSection" class="nav-link">Home</a>
        <a href="#academics" class="nav-link">Academics</a>
        <a href="#faq" class="nav-link">FAQ</a>
      </nav>
      <nav class="mobile-bottom-bar" id="mobileBottomBar">
        <div class="mobile-bottom-glider" id="mobileBottomGlider"></div>
        <button type="button" class="mobile-bottom-item mobile-bottom-item--theme" id="bottomThemeToggle">Theme</button>
        <a href="#heroSection" class="mobile-bottom-item mobile-bottom-item--home active" data-nav-target="heroSection" aria-current="location">Home</a>
        <a href="#academics" class="mobile-bottom-item mobile-bottom-item--academics" data-nav-target="academics">Academics</a>
        <a href="#campusMapSection" class="mobile-bottom-item mobile-bottom-item--map" data-nav-target="campusMapSection">Map</a>
        <a href="#location" class="mobile-bottom-item mobile-bottom-item--location" data-nav-target="location">Location</a>
        <button type="button" class="mobile-bottom-item mobile-bottom-item--search" id="bottomSearchBtn" aria-expanded="false">Search</button>
        <button type="button" class="mobile-bottom-item mobile-bottom-item--reminders" id="bottomMyRemindersBtn" aria-expanded="false">Reminders</button>
        <button type="button" class="mobile-bottom-item mobile-bottom-item--menu" id="bottomNavMenuToggle" aria-expanded="false">Menu</button>
      </nav>
      <main id="main-content">
        <section id="heroSection">
          <p>Welcome to SJCCC Mbengwi boarding college.</p>
        </section>
        <section id="academics">
          <h2>Academic Departments & Electrical Systems</h2>
          <p>Students master Electrical installation and workshop safety.</p>
        </section>
        <section id="news-events">
          <article class="news-card" data-story-id="story-gce-2026">
            <p>Historic GCE Ordinary Level 100% pass rate celebration.</p>
            <button type="button" class="news-card__expand-btn" aria-expanded="false">Read Full Story</button>
          </article>
        </section>
        <section id="campusMapSection">
          <button type="button" class="map-zone-btn" data-zone-id="chapel">Chapel</button>
          <button type="button" class="map-zone-btn" data-zone-id="workshops-electrical">Electrical</button>
        </section>
        <section id="location"></section>
        <section id="faq">
          <article class="faq-item" id="faq-q-bank-details">
            <button type="button" class="faq-question-btn" id="faq-q-bank-details-btn" aria-expanded="false">OPSEC Bank Details</button>
            <div class="faq-answer">
              <p>All school fees are payable into OPSEC Bank account 100117 for boarding students.</p>
            </div>
          </article>
        </section>
      </main>
      <div id="a11y-announcer" aria-live="polite"></div>
      <div class="global-search-overlay" id="globalSearchModal" role="dialog" aria-modal="true" aria-labelledby="globalSearchTitle" hidden></div>
    `;
}

describe('SJCCC Global Keyword Search Feature', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    });

    afterEach(() => {
        GlobalSearchModal.instance?.destroy();
        BottomBarSwipeNavigator.instance?.destroy();
        vi.restoreAllMocks();
        document.body.innerHTML = '';
        document.body.className = '';
    });

    describe('SiteSearchIndex', () => {
        it('indexes canonical SJCCC content across all categories', () => {
            const items = getAllSearchItems();
            expect(items.length).toBeGreaterThan(30);

            const categories = new Set(items.map((i) => i.category));
            expect(categories.has('academics')).toBe(true);
            expect(categories.has('admissions-fees')).toBe(true);
            expect(categories.has('dates-news')).toBe(true);
            expect(categories.has('campus-faq')).toBe(true);
        });

        it('matches core institutional keywords accurately with multi-token ranking', () => {
            const opsec = searchSite('OPSEC 100117');
            expect(opsec.matches.length).toBeGreaterThan(0);
            expect(opsec.matches[0].item.id).toBe('core-opsec-banking');

            const fees = searchSite('fees');
            expect(fees.matches.length).toBeGreaterThan(0);
            expect(fees.matches.some((m) => m.item.id === 'core-tuition-overview')).toBe(true);

            const electrical = searchSite('electrical');
            expect(electrical.matches.some((m) => m.item.id === 'tech-electrical')).toBe(true);

            const gce = searchSite('GCE');
            expect(gce.matches.length).toBeGreaterThan(0);

            const form1 = searchSite('form 1');
            expect(form1.matches.length).toBeGreaterThan(0);

            const visiting = searchSite('visiting');
            expect(visiting.matches.some((m) => m.item.href.includes('faq-q-visiting-policy'))).toBe(true);

            const bepha = searchSite('BEPHA');
            expect(bepha.matches.length).toBeGreaterThan(0);
        });

        it('filters matches by category while reporting cross-category counts', () => {
            const allRes = searchSite('tuition', 'all');
            const academicsRes = searchSite('tuition', 'academics');
            const feesRes = searchSite('tuition', 'admissions-fees');

            expect(allRes.countsByCategory.all).toBeGreaterThan(0);
            expect(feesRes.matches.length).toBe(allRes.countsByCategory['admissions-fees']);
            expect(academicsRes.matches.length).toBe(allRes.countsByCategory.academics);
            expect(feesRes.matches.every((m) => m.item.category === 'admissions-fees')).toBe(true);
        });

        it('returns zero matches for nonsense queries and tokenizes safely', () => {
            const tokens = tokenizeSearchQuery('  <script>opsec</script>  fees!! ');
            expect(tokens).toContain('fees');
            const none = searchSite('zzzznonexistentkeyword999');
            expect(none.matches).toHaveLength(0);
        });

        it('computes real-time popular category and keyword suggestions as the user types', () => {
            const initial = getLiveSearchSuggestions('');
            const initialLabels = initial.map((s) => s.label);
            expect(initialLabels).toContain('Admissions');
            expect(initialLabels).toContain('Fees');
            expect(initialLabels).toContain('Boarding');
            expect(initial.length).toBe(POPULAR_SUGGESTION_CATEGORIES.length);

            const feeSuggestions = getLiveSearchSuggestions('fe');
            expect(feeSuggestions[0].label).toBe('Fees');
            expect(feeSuggestions[0].kind).toBe('category');

            const admissionSuggestions = getLiveSearchSuggestions('adm');
            expect(admissionSuggestions[0].label).toBe('Admissions');

            const boardingSuggestions = getLiveSearchSuggestions('bo');
            expect(boardingSuggestions[0].label).toBe('Boarding');
        });

        it('supports real-time fuzzy typo tolerance, partial abbreviations, and domain synonyms', () => {
            // Typos & transpositions
            const typoTuition = searchSite('tuiton');
            expect(typoTuition.matches.length).toBeGreaterThan(0);
            expect(typoTuition.matches.some((m) => m.item.id === 'core-tuition-overview')).toBe(true);

            const typoBoarding = searchSite('bording');
            expect(typoBoarding.matches.length).toBeGreaterThan(0);
            expect(typoBoarding.matches[0].matchType).toBe('fuzzy');

            const typoElectrical = searchSite('elctrical');
            expect(typoElectrical.matches.some((m) => m.item.id === 'tech-electrical')).toBe(true);

            // Synonyms
            const synonymHostel = searchSite('hostel');
            expect(synonymHostel.matches.length).toBeGreaterThan(0);
            expect(synonymHostel.matches.some((m) => m.item.category === 'campus-faq')).toBe(true);

            const synonymCost = searchSite('money');
            expect(synonymCost.matches.some((m) => m.item.id === 'core-tuition-overview')).toBe(true);

            const synonymClinic = searchSite('hospital');
            expect(synonymClinic.matches.some((m) => m.item.id === 'core-visiting-healthcare')).toBe(true);

            // Natural language stopword-filtered query & abbreviated subsequence
            const naturalFees = searchSite('what is the tuition');
            expect(naturalFees.matches.some((m) => m.item.id === 'core-tuition-overview')).toBe(true);

            const subseqOpsec = searchSite('opsc');
            expect(subseqOpsec.matches.some((m) => m.item.id === 'core-opsec-banking')).toBe(true);

            // Fuzzy/synonym live suggestion chips
            expect(getLiveSearchSuggestions('hostel').some((s) => s.label === 'Boarding')).toBe(true);
            expect(getLiveSearchSuggestions('tuiton').some((s) => s.label === 'Fees')).toBe(true);
        });

        it('indexes prospectus-specific sections and supports fuzzy & synonym search in prospectus scope', () => {
            const mattress = searchSite('mattress', 'all', 'prospectus');
            expect(mattress.matches[0].item.href).toBe('#boarding-toiletry');

            const pocketMoney = searchSite('allowance', 'all', 'prospectus');
            expect(pocketMoney.matches.some((m) => m.item.href === '#health-finance')).toBe(true);

            const banned = searchSite('banned phones', 'all', 'prospectus');
            expect(banned.matches.some((m) => m.item.href === '#school-rules')).toBe(true);

            const typoUniform = searchSite('unifrom', 'all', 'prospectus');
            expect(typoUniform.matches.some((m) => m.item.href === '#uniform-apparel')).toBe(true);
        });
    });

    describe('PageHighlighter Real-Time In-Page Marks', () => {
        it('highlights matching words directly in #main-content, steps between occurrences, and restores clean text nodes on clear', () => {
            setupSearchDomFixture();
            const highlighter = new PageHighlighter();

            const summary = highlighter.highlight('boarding', ['boarding']);
            expect(summary.totalMarks).toBe(2);
            expect(summary.activeIndex).toBe(0);

            const marks = Array.from(document.querySelectorAll<HTMLElement>('mark.gs-page-highlight'));
            expect(marks).toHaveLength(2);
            expect(marks[0].classList.contains('gs-page-highlight--active')).toBe(true);
            expect(marks[1].classList.contains('gs-page-highlight--active')).toBe(false);

            // Step to second occurrence inside collapsed FAQ and verify auto-expansion
            const faqBtn = document.getElementById('faq-q-bank-details-btn') as HTMLButtonElement;
            let faqExpanded = false;
            faqBtn.addEventListener('click', () => {
                faqExpanded = true;
                faqBtn.setAttribute('aria-expanded', 'true');
            });

            const nextSummary = highlighter.step(1);
            expect(nextSummary.activeIndex).toBe(1);
            expect(marks[1].classList.contains('gs-page-highlight--active')).toBe(true);
            expect(faqExpanded).toBe(true);

            // Clear removes all <mark> elements and restores clean text nodes
            highlighter.clear();
            expect(document.querySelectorAll('mark.gs-page-highlight')).toHaveLength(0);
            expect(document.querySelector('#heroSection p')?.textContent).toBe('Welcome to SJCCC Mbengwi boarding college.');
        });
    });

    describe('Floating Quick Search Bar & Live Homepage Highlighting UI', () => {
        it('is hidden by default, slides in when triggered, and slides out + clears highlights on Escape', () => {
            vi.useFakeTimers();
            setupSearchDomFixture();
            const modal = new GlobalSearchModal();

            const bottomBtn = document.getElementById('bottomSearchBtn')!;
            const headerBtn = document.getElementById('headerSearchBtn')!;
            const homeLink = document.querySelector<HTMLElement>('.mobile-bottom-item--home')!;
            const modalEl = document.getElementById('globalSearchModal')!;
            const bodyEl = document.getElementById('globalSearchBody')!;

            expect(modal.isOpen()).toBe(false);
            expect(modalEl.hidden).toBe(true);
            expect(modalEl.getAttribute('aria-hidden')).toBe('true');
            expect(modalEl.getAttribute('aria-modal')).toBe('false');
            expect(modalEl.classList.contains('is-open')).toBe(false);
            expect(headerBtn.getAttribute('aria-expanded')).toBe('false');
            expect(bottomBtn.getAttribute('aria-expanded')).toBe('false');

            bottomBtn.click();

            expect(modal.isOpen()).toBe(true);
            expect(modalEl.hidden).toBe(false);
            expect(modalEl.getAttribute('aria-hidden')).toBe('false');
            expect(modalEl.classList.contains('is-open')).toBe(true);
            // Initially empty: no oversized 24-card directory covering homepage
            expect(bodyEl.hidden).toBe(true);
            expect(bottomBtn.classList.contains('active')).toBe(true);
            expect(bottomBtn.getAttribute('aria-expanded')).toBe('true');
            expect(headerBtn.getAttribute('aria-expanded')).toBe('true');
            expect(homeLink.classList.contains('active')).toBe(false);

            // Type query -> highlights appear right on the homepage
            modal.executeSearch('OPSEC', 'all');
            expect(document.querySelectorAll('#main-content mark.gs-page-highlight').length).toBeGreaterThan(0);

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

            expect(modal.isOpen()).toBe(false);
            expect(modalEl.getAttribute('aria-hidden')).toBe('true');
            expect(modalEl.classList.contains('is-open')).toBe(false);
            expect(document.querySelectorAll('mark.gs-page-highlight')).toHaveLength(0);
            expect(bottomBtn.classList.contains('active')).toBe(false);
            expect(bottomBtn.getAttribute('aria-expanded')).toBe('false');
            expect(headerBtn.getAttribute('aria-expanded')).toBe('false');
            expect(homeLink.classList.contains('active')).toBe(true);

            // Hidden attribute is applied smoothly after the slide-out transition completes
            vi.advanceTimersByTime(250);
            expect(modalEl.hidden).toBe(true);
            vi.useRealTimers();
        });

        it('opens from header search icon #headerSearchBtn, toggles via Ctrl+K, and ignores / inside inputs', () => {
            vi.useFakeTimers();
            setupSearchDomFixture();
            const externalInput = document.createElement('input');
            document.body.appendChild(externalInput);

            const modal = new GlobalSearchModal();
            const modalEl = document.getElementById('globalSearchModal')!;
            const headerBtn = document.getElementById('headerSearchBtn')!;

            // '/' inside text input should NOT open bar
            externalInput.focus();
            externalInput.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
            expect(modal.isOpen()).toBe(false);
            expect(modalEl.hidden).toBe(true);

            // Click header search icon slides bar open smoothly
            headerBtn.click();
            expect(modal.isOpen()).toBe(true);
            expect(modalEl.hidden).toBe(false);
            expect(modalEl.classList.contains('is-open')).toBe(true);
            expect(headerBtn.classList.contains('active')).toBe(true);
            expect(headerBtn.getAttribute('aria-expanded')).toBe('true');

            // Ctrl+K toggles bar closed
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
            expect(modal.isOpen()).toBe(false);
            expect(modalEl.classList.contains('is-open')).toBe(false);
            expect(headerBtn.classList.contains('active')).toBe(false);
            vi.advanceTimersByTime(250);
            expect(modalEl.hidden).toBe(true);

            // Ctrl+K again slides bar back open
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
            expect(modal.isOpen()).toBe(true);
            expect(modalEl.hidden).toBe(false);
            expect(modalEl.classList.contains('is-open')).toBe(true);
            vi.useRealTimers();
        });

        it('highlights typed query inside suggestions, result items, and homepage content while supporting stepper and blur styling', () => {
            vi.useFakeTimers();
            setupSearchDomFixture();
            const modal = new GlobalSearchModal();
            document.getElementById('headerSearchBtn')!.click();

            const modalEl = document.getElementById('globalSearchModal')!;
            const input = document.getElementById('globalSearchInput') as HTMLInputElement;
            const suggestionsEl = document.getElementById('globalSearchSuggestions')!;
            const matchCountEl = document.getElementById('globalSearchMatchCount')!;

            // Empty query -> shows Popular category suggestions (Admissions, Fees, Boarding...)
            const initialLabels = Array.from(
                suggestionsEl.querySelectorAll<HTMLButtonElement>('.global-search-suggestion-btn')
            ).map((btn) => btn.textContent?.trim());
            expect(initialLabels).toContain('Admissions');
            expect(initialLabels).toContain('Fees');
            expect(initialLabels).toContain('Boarding');

            // User starts typing "bo" -> suggestions update and highlight typed text immediately
            input.value = 'bo';
            input.dispatchEvent(new Event('input', { bubbles: true }));

            const firstSuggestion = suggestionsEl.querySelector<HTMLButtonElement>('.global-search-suggestion-btn');
            expect(firstSuggestion?.textContent?.trim()).toBe('Boarding');
            expect(firstSuggestion?.querySelector('mark.gs-highlight')?.textContent?.toLowerCase()).toBe('bo');

            // Debounced live homepage highlighting & compact result suggestions fire
            vi.advanceTimersByTime(45);

            expect(document.querySelectorAll('#main-content mark.gs-page-highlight').length).toBeGreaterThanOrEqual(2);
            expect(matchCountEl.textContent).toBe('1/2');

            // Result suggestions inside #globalSearchBody also highlight the typed query text
            const resultHighlights = Array.from(modalEl.querySelectorAll<HTMLElement>('.global-search-result-btn mark.gs-highlight'));
            expect(resultHighlights.length).toBeGreaterThan(0);
            expect(resultHighlights.some((m) => m.textContent?.toLowerCase().includes('bo'))).toBe(true);

            // Next button steps to match 2/2 on the homepage
            document.getElementById('globalSearchNextMatchBtn')?.click();
            expect(matchCountEl.textContent).toBe('2/2');

            // Compact suggestion dropdown carries stagger animation indices
            const staggerList = modalEl.querySelector('ul.global-search-results-list');
            expect(staggerList?.classList.contains('global-search-results-list--stagger')).toBe(true);
            const resultItems = Array.from(modalEl.querySelectorAll<HTMLLIElement>('.global-search-result-item'));
            expect(resultItems.length).toBeGreaterThan(0);
            expect(resultItems.length).toBeLessThanOrEqual(5);
            resultItems.forEach((item, index) => {
                expect(item.dataset.staggerIndex).toBe(String(index));
                expect(item.style.getPropertyValue('--gs-item-index')).toBe(String(index));
            });

            // XSS escaping check when query has no matches
            const xssPayload = '<img src=x onerror=alert(1)>';
            modal.executeSearch(xssPayload, 'all');
            expect(modalEl.querySelector('img[onerror]')).toBeNull();
            expect(modalEl.querySelector('.global-search-empty-desc')?.textContent).toContain(xssPayload);

            // Clicking Boarding suggestion populates query, commits history, and highlights page
            modal.resetQuery();
            expect(document.querySelectorAll('mark.gs-page-highlight')).toHaveLength(0);
            const boardingBtn = Array.from(suggestionsEl.querySelectorAll<HTMLButtonElement>('.global-search-suggestion-btn'))
                .find((btn) => btn.textContent?.trim() === 'Boarding');
            boardingBtn?.click();
            expect(input.value).toBe('boarding');
            expect(localStorage.getItem(STORAGE_KEYS.GLOBAL_SEARCH_HISTORY)).toContain('boarding');
            expect(document.querySelectorAll('#main-content mark.gs-page-highlight').length).toBeGreaterThan(0);

            // CSS includes frosted glass blur on dialog without parent Backdrop Root transform, slide transform on dialog, highlight styles, stagger keyframes, and reduced-motion override
            const cssText = fs.readFileSync(
                path.join(process.cwd(), 'src/css/features/global-search.css'),
                'utf-8'
            );
            expect(cssText).toContain('backdrop-filter: blur(15px) saturate(180%)');
            expect(cssText).toContain('-webkit-backdrop-filter: blur(15px) saturate(180%)');
            expect(cssText).toContain('transform: translateY(-24px)');
            expect(cssText).toContain('transform: translateY(28px)');
            expect(cssText).not.toMatch(/\.global-search-overlay(?:\.is-open)?\s*\{[^}]*(?:transform:|will-change:)/);
            expect(cssText).toContain('mark.gs-page-highlight');
            expect(cssText).toContain('@keyframes gsResultFadeSlideIn');
            expect(cssText).toContain('--gs-item-index');
            expect(cssText).toContain('prefers-reduced-motion: reduce');
            expect(cssText).toContain('data-performance-mode="lite"');

            vi.useRealTimers();
        });

        it('navigates and triggers deep handlers for FAQ, Campus Map zones, and News cards', () => {
            setupSearchDomFixture();
            const modal = new GlobalSearchModal();

            const faqBtn = document.getElementById('faq-q-bank-details-btn') as HTMLButtonElement;
            let faqClicked = false;
            faqBtn.addEventListener('click', () => {
                faqClicked = true;
                faqBtn.setAttribute('aria-expanded', 'true');
            });

            const zoneBtn = document.querySelector<HTMLButtonElement>('.map-zone-btn[data-zone-id="workshops-electrical"]')!;
            let zoneClicked = false;
            zoneBtn.addEventListener('click', () => {
                zoneClicked = true;
            });

            const newsExpandBtn = document.querySelector<HTMLButtonElement>('.news-card[data-story-id="story-gce-2026"] .news-card__expand-btn')!;
            let newsClicked = false;
            newsExpandBtn.addEventListener('click', () => {
                newsClicked = true;
            });

            // 1. Activate FAQ result
            const faqMatch = searchSite('OPSEC 100117').matches[0].item;
            modal.activateResult(faqMatch);
            expect(faqClicked).toBe(true);
            expect(window.scrollTo).toHaveBeenCalled();

            // 2. Activate Campus Zone result
            const zoneMatch = searchSite('electrical').matches.find((m) => m.item.action.type === 'campus-zone')!.item;
            modal.activateResult(zoneMatch);
            expect(zoneClicked).toBe(true);

            // 3. Activate News Story result
            const storyMatch = searchSite('historic gce results 2026').matches.find((m) => m.item.action.type === 'news-story')!.item;
            modal.activateResult(storyMatch);
            expect(newsClicked).toBe(true);
        });
    });

    describe('Bottom Dock Canonical Order & Swipe Exclusion', () => {
        it('places bottomSearchBtn directly before bottomMyRemindersBtn in DOCK_CANONICAL_ORDER', () => {
            const searchIdx = DOCK_CANONICAL_ORDER.indexOf('bottomSearchBtn');
            const remindersIdx = DOCK_CANONICAL_ORDER.indexOf('bottomMyRemindersBtn');
            const locationIdx = DOCK_CANONICAL_ORDER.indexOf('location');

            expect(searchIdx).toBeGreaterThan(locationIdx);
            expect(searchIdx).toBe(remindersIdx - 1);

            setupSearchDomFixture();
            const bottomBar = document.getElementById('mobileBottomBar')!;
            enforceDockOrder(bottomBar);
            const ids = Array.from(bottomBar.children).map((el) => el.id || el.getAttribute('data-nav-target'));
            expect(ids.indexOf('bottomSearchBtn')).toBeLessThan(ids.indexOf('bottomMyRemindersBtn'));
            expect(ids.indexOf('bottomSearchBtn')).toBeGreaterThan(ids.indexOf('location'));
        });

        it('excludes bottomSearchBtn from swipe section cycling and ignores gestures inside #globalSearchModal', () => {
            setupSearchDomFixture();
            const bottomBar = document.getElementById('mobileBottomBar')!;
            const swipeNav = new BottomBarSwipeNavigator(bottomBar);

            const sectionIds = swipeNav.getSectionItems().map((el) => el.id || el.getAttribute('data-nav-target'));
            expect(sectionIds).not.toContain('bottomSearchBtn');
            expect(sectionIds).toContain('heroSection');
            expect(sectionIds).toContain('location');

            const modal = new GlobalSearchModal();
            document.getElementById('bottomSearchBtn')!.click();
            const inputEl = document.getElementById('globalSearchInput')!;
            expect(swipeNav.isInteractiveElement(inputEl)).toBe(true);
            modal.close();
        });

        it('verifies index.html includes #bottomSearchBtn, #headerSearchBtn, #globalSearchModal, and exactly one <h1>', () => {
            const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
            expect(indexHtml).toContain('id="bottomSearchBtn"');
            expect(indexHtml).toContain('id="headerSearchBtn"');
            expect(indexHtml).toContain('id="globalSearchModal"');
            expect((indexHtml.match(/<h1[\s>]/gi) || []).length).toBe(1);
        });
    });
});
