/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderCarouselSlides } from '../../src/features/carousel/CarouselRenderer.ts';
import { Carousel } from '../../src/features/carousel/Carousel.ts';

describe('Carousel Caption Close (X) Control', () => {
    let container: HTMLElement;
    let carousel: Carousel | null = null;

    beforeEach(() => {
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            configurable: true,
            value: (query: string) => ({
                matches: false,
                media: query,
                onchange: null,
                addListener: () => {},
                removeListener: () => {},
                addEventListener: () => {},
                removeEventListener: () => {},
                dispatchEvent: () => false,
            }),
        });

        if (!HTMLElement.prototype.scrollTo) {
            HTMLElement.prototype.scrollTo = () => {};
        }

        document.body.innerHTML = `
            <section id="campus">
                <div class="carousel-wrapper">
                    <div class="carousel-container">
                        <div class="carousel-track" id="carouselTrack"></div>
                        <button class="carousel-btn prev" id="prevBtn" type="button">Prev</button>
                        <button class="carousel-btn next" id="nextBtn" type="button">Next</button>
                    </div>
                    <div id="carouselThumbnails" class="carousel-thumbnails"></div>
                </div>
            </section>
        `;

        container = document.querySelector('.carousel-container') as HTMLElement;
        Object.defineProperty(container, 'clientWidth', { value: 900, configurable: true });
        renderCarouselSlides(document.getElementById('carouselTrack'));
        carousel = new Carousel('.carousel-slide', 'prevBtn', 'nextBtn', '.carousel-container', {
            autoplayDelay: 0,
        });
    });

    afterEach(() => {
        carousel?.destroy();
        carousel = null;
        document.body.innerHTML = '';
    });

    it('renders a small X close button inside every slide caption including #main-entrance', () => {
        const mainEntranceCaption = document.querySelector('#main-entrance .carousel-caption');
        expect(mainEntranceCaption).not.toBeNull();

        const closeBtn = mainEntranceCaption?.querySelector<HTMLButtonElement>('.carousel-caption-close');
        expect(closeBtn).not.toBeNull();
        expect(closeBtn?.getAttribute('aria-label')).toContain('Close caption');

        const allCloseBtns = document.querySelectorAll('#carouselTrack .carousel-caption .carousel-caption-close');
        const allSlides = document.querySelectorAll('#carouselTrack .carousel-slide');
        expect(allCloseBtns.length).toBe(allSlides.length);
    });

    it('closes captions when clicking the X button and allows restoring them', () => {
        const closeBtn = document.querySelector<HTMLButtonElement>('#main-entrance .carousel-caption-close')!;
        const restoreBtn = container.querySelector<HTMLButtonElement>('.carousel-caption-restore')!;

        expect(carousel?.areCaptionsHidden()).toBe(false);
        expect(container.classList.contains('captions-hidden')).toBe(false);
        expect(restoreBtn.hidden).toBe(true);

        closeBtn.click();

        expect(carousel?.areCaptionsHidden()).toBe(true);
        expect(container.classList.contains('captions-hidden')).toBe(true);
        expect(restoreBtn.hidden).toBe(false);

        restoreBtn.click();

        expect(carousel?.areCaptionsHidden()).toBe(false);
        expect(container.classList.contains('captions-hidden')).toBe(false);
        expect(restoreBtn.hidden).toBe(true);
    });
});
