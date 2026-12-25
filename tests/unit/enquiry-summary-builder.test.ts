import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import {
    EnquirySummaryBuilder,
    buildEnquirySummary,
} from '../../src/features/enquiry/EnquirySummaryBuilder.ts';

describe('EnquirySummaryBuilder', () => {
    let dom: JSDOM;
    let window: any;
    let document: Document;

    beforeEach(() => {
        dom = new JSDOM(`
          <!DOCTYPE html>
          <html>
            <body>
              <details id="enquirySummaryBuilder" open>
                <select id="enqBuilderClass">
                  <option value="Form 1">Form 1</option>
                  <option value="Lower Sixth (Science)">Lower Sixth (Science)</option>
                </select>
                <select id="enqBuilderPathway">
                  <option value="General Grammar">General Grammar</option>
                  <option value="Technical (Form 1–3)">Technical (Form 1–3)</option>
                </select>
                <select id="enqBuilderBoarding">
                  <option value="Full Boarding">Full Boarding</option>
                </select>
                <select id="enqBuilderTopic">
                  <option value="Admission &amp; Entrance">Admission &amp; Entrance</option>
                  <option value="School Fees &amp; Installments">School Fees &amp; Installments</option>
                </select>
                <p id="enqBuilderPreview"></p>
                <button type="button" id="enqBuilderApplyBtn">Use in Message</button>
                <button type="button" id="enqBuilderCopyBtn">Copy Summary</button>
                <p id="enqBuilderStatus"></p>
              </details>
              <textarea id="enqMessage" maxlength="500"></textarea>
              <span id="enqMessageCharCount">0/500</span>
            </body>
          </html>
        `);
        window = dom.window;
        document = window.document;
        (globalThis as any).window = window;
        (globalThis as any).document = document;
        (globalThis as any).Event = window.Event;
        (globalThis as any).AbortController = window.AbortController;
    });

    afterEach(() => {
        dom.window.close();
    });

    it('builds a concise WhatsApp-ready summary within 500 chars', () => {
        const summary = buildEnquirySummary({
            entryClass: 'Lower Sixth (Science)',
            pathway: 'General Grammar',
            boarding: 'Full Boarding',
            topic: 'School Fees & Installments',
        });
        expect(summary.length).toBeLessThanOrEqual(500);
        expect(summary).toContain('Lower Sixth (Science)');
        expect(summary).toContain('2026/2027 school fees');
    });

    it('caps overly long values strictly at 500 characters', () => {
        const summary = buildEnquirySummary({
            entryClass: 'A'.repeat(240),
            pathway: 'B'.repeat(240),
            boarding: 'C'.repeat(120),
            topic: 'Admission & Entrance',
        });
        expect(summary.length).toBeLessThanOrEqual(500);
        expect(summary.endsWith('…')).toBe(true);
    });

    it('updates preview on select changes and syncs #enqMessage & char count with input event', () => {
        const builder = new EnquirySummaryBuilder();
        const classSelect = document.getElementById('enqBuilderClass') as HTMLSelectElement;
        const topicSelect = document.getElementById('enqBuilderTopic') as HTMLSelectElement;
        const preview = document.getElementById('enqBuilderPreview') as HTMLElement;
        const message = document.getElementById('enqMessage') as HTMLTextAreaElement;
        const charCount = document.getElementById('enqMessageCharCount') as HTMLElement;

        let inputFired = false;
        message.addEventListener('input', () => {
            inputFired = true;
        });

        classSelect.value = 'Lower Sixth (Science)';
        classSelect.dispatchEvent(new window.Event('change'));
        topicSelect.value = 'School Fees & Installments';
        topicSelect.dispatchEvent(new window.Event('change'));

        expect(preview.textContent).toContain('Lower Sixth (Science)');
        expect(preview.textContent).toContain('School Fees & Installments');

        (document.getElementById('enqBuilderApplyBtn') as HTMLButtonElement).click();
        expect(inputFired).toBe(true);
        expect(message.value).toBe(preview.textContent);
        expect(charCount.textContent).toBe(`${message.value.length}/500`);

        builder.destroy();
    });
});
