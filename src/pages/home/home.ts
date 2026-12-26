/**
 * ============================================================================
 * SJCCC – Home Page Bootstrap Orchestrator
 * Coordinates all UI components, features, and interactions for the landing page
 * ============================================================================
 */

import { HOME_SELECTORS } from '../../core/config/selectors.ts';
import { STORAGE_KEYS } from '../../core/storage/storageKeys.ts';
import { ThemeManager } from '../../core/theme/ThemeManager.ts';
import { HeaderScroll } from '../../ui/navigation/HeaderScroll.ts';
import { MobileNavigation } from '../../ui/navigation/MobileNavigation.ts';
import { ScrollSpy } from '../../ui/navigation/ScrollSpy.ts';
import { SmoothScroll } from '../../ui/utils/SmoothScroll.ts';
import { ScrollReveal } from '../../ui/utils/ScrollReveal.ts';
import { CounterAnimation } from '../../ui/utils/CounterAnimation.ts';
import { HeroParticles } from '../../features/hero/HeroParticles.ts';
import { HeroTitleTyping } from '../../features/hero/HeroTitleTyping.ts';
import { ScrollEngine } from '../../features/hero/ScrollEngine.ts';
import { TimedHeroRotator } from '../../features/hero/TimedHeroRotator.ts';
import { HERO_MESSAGES } from '../../features/hero/heroMessages.ts';
import { isApplePlatform } from '../../core/platform/platformDetection.ts';
import { Carousel } from '../../features/carousel/Carousel.ts';
import { renderCarouselSlides } from '../../features/carousel/CarouselRenderer.ts';
import { AnnouncementBar } from '../../features/announcement/AnnouncementBar.ts';
import { Preloader } from '../../features/preloader/Preloader.ts';
import { AcademicLevelToggles } from '../../features/academic/AcademicLevelToggles.ts';
import { FaqSection } from '../../features/faq/FaqSection.ts';
import { renderFaqItems } from '../../features/faq/FaqRenderer.ts';
import { SchoolDatesTimeline } from '../../features/calendar/SchoolDatesTimeline.ts';
import { renderTimelineMilestones } from '../../features/calendar/TimelineRenderer.ts';
import { myRemindersController } from '../../features/calendar/MyRemindersController.ts';
import { VirtualCampusMap } from '../../features/campus/VirtualCampusMap.ts';
import { LocationMapFacade } from '../../features/location/LocationMapFacade.ts';
import { LocationQrCode } from '../../features/location/LocationQrCode.ts';
import { renderNewsStories } from '../../features/news/NewsStoriesRenderer.ts';
import { EnquiryModal } from '../../features/enquiry/EnquiryModal.ts';
import { EnquiryForm } from '../../features/enquiry/EnquiryForm.ts';
import { SmoothTypingEffect } from '../../features/enquiry/SmoothTypingEffect.ts';
import { PwaInstallPrompt } from '../../features/pwa/PwaInstallPrompt.ts';
import { OfflineIndicator } from '../../features/offline/OfflineIndicator.ts';
import { LiquidGlassAdapter } from '../../ui/effects/LiquidGlassAdapter.ts';
import { CardSplitter } from '../../ui/utils/CardSplitter.ts';
import { initAllBlurredImages } from '../../ui/utils/BlurredImageLoader.ts';
import { TestimonialsSection } from '../../features/testimonials/TestimonialsSection.ts';
import { QuickActionsMenu } from '../../features/quick-actions/QuickActionsMenu.ts';
import { ReadingProgressIndicator } from '../../ui/navigation/ReadingProgressIndicator.ts';
import { GlobalSearchModal } from '../../features/search/GlobalSearchModal.ts';
import { EnquirySummaryBuilder } from '../../features/enquiry/EnquirySummaryBuilder.ts';
import { GceStudyGuide } from '../../features/academic/GceStudyGuide.ts';
import { ChristmasTheme } from '../../features/seasonal/ChristmasTheme.ts';

export class HomeApp {
    constructor() {
        this.init();
    }

    private init(): void {
        // 0. Image Fallback Safety Guard
        this.initImageFallbackGuards();

        // 1. Preloader
        new Preloader();

        // 2. Theme Manager (Animated multi-shape overlay)
        new ThemeManager(HOME_SELECTORS.themeToggle);

        // 3. Header scroll with progressive blur
        const headerEl = document.getElementById(HOME_SELECTORS.mainHeader);
        if (headerEl) new HeaderScroll(headerEl);

        // 4. Mobile navigation
        new MobileNavigation(
            HOME_SELECTORS.menuToggle,
            HOME_SELECTORS.navMenu,
            HOME_SELECTORS.mainHeader
        );

        // Clear legacy dismissal storage so user can immediately test the new announcement implementation
        try {
            localStorage.removeItem('announcement_dismissed');
            localStorage.removeItem('Interview_announcement_dismissed');
            localStorage.removeItem(STORAGE_KEYS.INTERVIEW_ANNOUNCEMENT_DISMISSED);
            localStorage.removeItem(STORAGE_KEYS.ANNOUNCEMENT_DISMISSED);
        } catch {
            // Storage access fallback
        }

        // 5. Announcement bar
        new AnnouncementBar({
            barSelector: HOME_SELECTORS.announcementBar,
            closeBtnSelector: HOME_SELECTORS.announcementClose,
            storageKey: STORAGE_KEYS.ANNOUNCEMENT_DISMISSED,
            headerSelector: `#${HOME_SELECTORS.mainHeader}`,
            dismissForDays: 3,
            announcementId: 'school-resumption-2026',
            priority: 'urgent',
            publishedAt: '2026-08-21T08:00:00Z',
            enableNewNoticePulse: true,
        });

        // 6. Carousel (Synchronously render slides, then initialize controller)
        renderCarouselSlides(document.getElementById('carouselTrack'));
        new Carousel(
            HOME_SELECTORS.carouselSlide,
            HOME_SELECTORS.prevBtn,
            HOME_SELECTORS.nextBtn,
            HOME_SELECTORS.carouselContainer
        );

        // 7. Counters
        new CounterAnimation(HOME_SELECTORS.statNumbers);

        // 8. Scroll reveal & Staggered Section Entrances
        const scrollReveal = new ScrollReveal(HOME_SELECTORS.reveal);

        // Staggered entrance for Academics header (label, title, subtitle)
        scrollReveal.initStaggerGroup({
            container: HOME_SELECTORS.academicsSection,
            itemSelector: '.section-label, .section-title, .section-subtitle',
            baseDelay: 90,
            initialDelay: 0,
            threshold: 0.1,
            rootMargin: '0px 0px -30px 0px',
        });

        // Staggered entrance for Academic Pillars (cards)
        scrollReveal.initStaggerGroup({
            container: HOME_SELECTORS.academicsPillars,
            itemSelector: '.pillar',
            baseDelay: 140,
            initialDelay: 60,
            threshold: 0.1,
            rootMargin: '0px 0px -40px 0px',
        });

        // Staggered entrance for News & Events header (label, title, divider)
        renderNewsStories(document.getElementById('newsEventsGrid'), undefined, { scrollReveal });
        scrollReveal.initStaggerGroup({
            container: HOME_SELECTORS.newsEventsSection,
            itemSelector: '.section-label, .section-title, .section-divider',
            baseDelay: 90,
            initialDelay: 0,
            threshold: 0.1,
            rootMargin: '0px 0px -30px 0px',
        });

        // Staggered entrance for Event Cards
        scrollReveal.initStaggerGroup({
            container: HOME_SELECTORS.newsEventsGrid,
            itemSelector: '.event-card',
            baseDelay: 150,
            initialDelay: 60,
            threshold: 0.1,
            rootMargin: '0px 0px -40px 0px',
        });

        // 9. Scroll spy & Active Section Tracker (Synchronizes Desktop Nav & Mobile Bottom Dock)
        new ScrollSpy(HOME_SELECTORS.navLinks);

        // 10. Smooth scroll
        new SmoothScroll(HOME_SELECTORS.mainHeader, HOME_SELECTORS.smoothScrollLinks);

        // 10b. Hero school heading typing animation
        new HeroTitleTyping();

        // 10c. Hero particles
        new HeroParticles(HOME_SELECTORS.heroParticles, 60);

        // 11. Academic toggles
        new AcademicLevelToggles(HOME_SELECTORS.levelToggle);

        // 12. Upcoming School Dates & Milestones Timeline
        renderTimelineMilestones(document.getElementById('timelineMilestonesList'));
        new SchoolDatesTimeline(HOME_SELECTORS.schoolDates);
        myRemindersController.init();

        // 13. Virtual Campus Map interactive explorer
        new VirtualCampusMap(HOME_SELECTORS.campusMapContainer);

        // 14. Campus Location & Google Map Interactive Facade & Dynamic Navigation QR Code
        new LocationMapFacade();
        new LocationQrCode();

        // 14b. Interactive Testimonials & Community Voices (Spotlight, category glider, story drawers)
        new TestimonialsSection('#testimonials');

        // 15. FAQ Accordion & Filtering
        renderFaqItems(document.getElementById('faqAccordion'));
        new FaqSection();

        // 16. Enquiry modal
        new EnquiryModal(
            [...HOME_SELECTORS.enquiryFabSelectors],
            HOME_SELECTORS.enquiryModal,
            HOME_SELECTORS.modalClose
        );

        // 15. Enquiry form (Formspree & WhatsApp)
        new EnquiryForm(
            HOME_SELECTORS.enquiryForm,
            HOME_SELECTORS.formStatus,
            HOME_SELECTORS.submitBtn,
            HOME_SELECTORS.whatsappRoutingToggle
        );

        // 15b. WhatsApp-ready admission enquiry summary builder
        new EnquirySummaryBuilder();

        // 16. Smooth typing micro-interactions
        new SmoothTypingEffect(HOME_SELECTORS.formInputs);

        // 17. Hero Message Presentation
        // Mode A (Apple devices: iOS / iPadOS / macOS): Lightweight timed message rotator, no scroll-driven engine or listeners
        // Mode B (Desktop / Non-Apple): Kinetic 3D physics ScrollEngine with scroll-driven progression
        if (isApplePlatform()) {
            new TimedHeroRotator({
                heroId: HOME_SELECTORS.heroSection,
                containerId: HOME_SELECTORS.messageContainer,
                messages: HERO_MESSAGES,
                intervalMs: 5000,
            });
        } else {
            new ScrollEngine({
                heroId: HOME_SELECTORS.heroSection,
                containerId: HOME_SELECTORS.messageContainer,
                navId: HOME_SELECTORS.scrollProgress,
                fillId: HOME_SELECTORS.progressFill,
                counterId: HOME_SELECTORS.hudCounter,
                a11yId: HOME_SELECTORS.a11yAnnouncer,
                canvasId: HOME_SELECTORS.dustCanvas,
                dustConfig: {
                    density: 0.65,
                    speed: 0.55,
                    opacity: 0.42,
                    minOpacity: 0.08,
                    maxOpacity: 0.48,
                    scrollReactive: true,
                },
                messages: [...HERO_MESSAGES],
                scrollResponse: 0.1,
                snapResponse: 0.1,
            });
        }

        // 18. Institutional PWA installation prompt (14-day automatic cooldown, non-modal card)
        new PwaInstallPrompt({
            title: 'Install SJCCC Academic Portal',
            message: 'Access the college prospectus, academic calendar, and campus handbook anytime — even without internet.',
            confirmText: 'Install App',
            cancelText: 'Later',
            type: 'info',
            afterInteraction: true,
            storageKey: STORAGE_KEYS.PWA_PROMPT,
            dismissDays: 14,
        });

        // 19. Offline connectivity status indicator with Service Worker cache validation
        new OfflineIndicator();

        // 20. External LiquidGlass integration (Targeted focal surfaces: FAB, Back to Top, Hero CTA)
        const liquidGlass = new LiquidGlassAdapter();
        liquidGlass.initHomepageSurfaces();

        // 21. Interactive card splitters & visual feedback boundaries
        new CardSplitter();

        // 22. Progressive blurred-image placeholders initialization
        initAllBlurredImages();

        // 23. Quick Actions floating menu within unified assistance dock
        new QuickActionsMenu({
            triggerSelector: `#${HOME_SELECTORS.quickActionsFab}`,
            dockSelector: '#unifiedAssistanceDock',
        });

        // 24. Dynamic reading progress indicator across major editorial sections
        new ReadingProgressIndicator({
            sections: [
                { id: 'about', label: 'About SJCCC' },
                { id: 'academics', label: 'Academic Pathways' },
                { id: 'schoolDatesSection', label: 'Dates & Milestones' },
                { id: 'news-events', label: 'News & Announcements' },
                { id: 'results', label: 'GCE Academic Results' },
                { id: 'gceStudyGuideSection', label: 'Study Resources & GCE Guide' },
                { id: 'campus', label: 'Campus Life & Facilities' },
                { id: 'campusMapSection', label: 'Virtual Campus Map' },
                { id: 'testimonials', label: 'Voices of SJCCC' },
                { id: 'faq', label: 'Frequently Asked Questions' },
                { id: 'location', label: 'Campus Location & Contact' },
            ],
        });

        // 25. Global Keyword Search Modal (Bottom Pill Search, Header Search, Ctrl+K)
        new GlobalSearchModal();

        // 25b. Student Study Resources & Past GCE Guide (offline-ready, low-data)
        new GceStudyGuide();

        // 26. Automatic Seasonal Christmas Theme (Dec 1 – Jan 7, auto-off Jan 8)
        new ChristmasTheme({ page: 'home' });
    }

    /**
     * Installs global capture-phase error listeners to automatically redirect
     * any broken image request to the canonical fallback image.
     */
    private initImageFallbackGuards(): void {
        const DEFAULT_IMG = '/assets/Error-Image.jpeg';
        const AVATAR_FALLBACK = '/assets/icons/icon.svg';

        const applyFallback = (img: HTMLImageElement): void => {
            const fallback = img.classList.contains('testimonial-avatar') ? AVATAR_FALLBACK : DEFAULT_IMG;
            if (!img.dataset.fallbackApplied && img.src !== fallback) {
                img.dataset.fallbackApplied = 'true';
                img.src = fallback;
            }
        };

        // Capture phase catches errors on non-bubbling resource elements (<img>)
        window.addEventListener(
            'error',
            (event: Event) => {
                const target = event.target as HTMLElement | null;
                if (target && target.tagName === 'IMG') {
                    applyFallback(target as HTMLImageElement);
                }
            },
            true
        );

        // Immediate check for any images that failed before hydration
        document.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
            if (img.complete && img.naturalWidth === 0 && !img.dataset.src && img.src && !img.src.startsWith('data:image/svg+xml')) {
                applyFallback(img);
            }
        });
    }
}

export function initHomePage(): void {
    new HomeApp();
}
