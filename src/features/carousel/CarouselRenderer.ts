/**
 * ============================================================================
 * SJCCC – Carousel Slide Renderer
 * Generates the 22 carousel slides markup into #carouselTrack synchronously
 * prior to Carousel controller instantiation.
 * ============================================================================
 */

import { type CampusSlide, CAMPUS_SLIDES } from '../../data/campusSlides.ts';
import { getBlurredPlaceholder } from '../../data/imagePlaceholders.ts';
import { initLazyImages } from '../../ui/utils/LazyImageLoader.ts';

const TRANSPARENT_PIXEL = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E";

export function renderCarouselSlides(
    trackEl: HTMLElement | null,
    slides: readonly CampusSlide[] = CAMPUS_SLIDES
): void {
    if (!trackEl) {
        console.warn('[CarouselRenderer] Target #carouselTrack element not found in DOM.');
        return;
    }

    const total = slides.length;
    const markup = slides.map((slide, index) => {
        const isActive = index === 0 ? ' active' : '';
        const slideNum = index + 1;
        const placeholderSrc = getBlurredPlaceholder(slide.imageSrc);

        return `
            <div class="carousel-slide${isActive}" role="group" aria-roledescription="slide" aria-label="${slideNum} of ${total}: ${slide.title}" data-short-caption="${slide.shortCaption}" id="${slide.id}">
              <div class="carousel-image-container blurred-img-container">
                <img alt="" aria-hidden="true" class="carousel-image-placeholder blurred-img-placeholder" src="${placeholderSrc}" loading="eager">
                <img alt="${slide.altText}" class="carousel-image blurred-img-full" loading="lazy" data-src="${slide.imageSrc}" src="${TRANSPARENT_PIXEL}" onload="this.classList.add('is-loaded'); this.parentElement?.classList.add('is-loaded');" onerror="this.onerror=null; this.src='/assets/Error-Image.jpeg'; this.dataset.fallbackApplied='true'; this.classList.add('is-loaded'); this.parentElement?.classList.add('is-loaded');">
              </div>
              <div class="carousel-overlay"></div>
              <div class="carousel-caption">
                <button type="button" class="carousel-caption-close" aria-label="Close caption to view photo" title="Close caption">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
                <span class="carousel-kicker">${slide.kicker}</span>
                <h3 class="carousel-title">${slide.title}</h3>
                <p class="carousel-text">${slide.description}</p>
              </div>
            </div>`;
    }).join('');

    trackEl.innerHTML = markup;
    initLazyImages(trackEl);
}
