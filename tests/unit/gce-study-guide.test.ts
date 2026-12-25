import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import {
    GceStudyGuide,
    GCE_CHECKLIST_ITEMS,
    STUDY_LEVEL_GUIDES,
    buildStudyPlanShareText,
} from '../../src/features/academic/GceStudyGuide.ts';
import { STORAGE_KEYS } from '../../src/core/storage/storageKeys.ts';

describe('GceStudyGuide — Offline Study Tabs & Checklist', () => {
    let dom: JSDOM;
    let window: any;
    let document: Document;

    beforeEach(() => {
        dom = new JSDOM('<!DOCTYPE html><html><body><div id="gceStudyGuideMount"></div></body></html>', {
            url: 'https://saintjosephcollege.vercel.app/',
        });
        window = dom.window;
        document = window.document;
        (globalThis as any).window = window;
        (globalThis as any).document = document;
        (globalThis as any).localStorage = window.localStorage;
        (globalThis as any).AbortController = window.AbortController;
    });

    afterEach(() => {
        window.localStorage.clear();
        dom.window.close();
    });

    it('switches levels via tab buttons and updates focus cards', () => {
        const guide = new GceStudyGuide();
        expect(guide.getActiveLevel()).toBe('olevel');
        expect(document.getElementById('gceStudyStreams')?.textContent).toContain('Mathematics');

        const techTab = document.getElementById('gceStudyTab-technical') as HTMLButtonElement;
        techTab.click();
        expect(guide.getActiveLevel()).toBe('technical');
        expect(techTab.getAttribute('aria-selected')).toBe('true');
        expect(document.getElementById('gceStudyStreams')?.textContent).toContain('Woodwork');
        expect(document.querySelectorAll('.gce-study-card').length).toBe(3);

        guide.destroy();
    });

    it('persists checklist progress in localStorage and resets cleanly', () => {
        const guide = new GceStudyGuide();
        const firstId = GCE_CHECKLIST_ITEMS[0].id;
        const firstBox = document.getElementById(`gceCheck-${firstId}`) as HTMLInputElement;
        firstBox.checked = true;
        firstBox.dispatchEvent(new window.Event('change'));

        expect(guide.getCompletedCount()).toBe(1);
        expect(document.getElementById('gceStudyProgressText')?.textContent).toBe(`1 / ${GCE_CHECKLIST_ITEMS.length} complete`);
        expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.GCE_STUDY_CHECKLIST) || '[]')).toContain(firstId);
        guide.destroy();

        // Reload restores saved progress
        const reloaded = new GceStudyGuide();
        expect(reloaded.getCompletedCount()).toBe(1);
        (document.getElementById('gceStudyResetBtn') as HTMLButtonElement).click();
        expect(reloaded.getCompletedCount()).toBe(0);
        expect(document.getElementById('gceStudyProgressText')?.textContent).toBe(`0 / ${GCE_CHECKLIST_ITEMS.length} complete`);
        reloaded.destroy();
    });

    it('builds compact WhatsApp-ready study plan text with remaining items', () => {
        const completed = new Set([GCE_CHECKLIST_ITEMS[0].id]);
        const text = buildStudyPlanShareText(STUDY_LEVEL_GUIDES[1], completed);
        expect(text).toContain('A-Level · Upper Sixth');
        expect(text).toContain(`1/${GCE_CHECKLIST_ITEMS.length} done`);
        expect(text).toContain(GCE_CHECKLIST_ITEMS[1].label);
    });
});
