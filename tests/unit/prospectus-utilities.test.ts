import { describe, it, expect } from 'vitest';
import { buildFeeResponse, buildSjcccSystemPrompt } from '../../src/features/ai-assistant/knowledgeFormatter.ts';
import {
    formatFeeSummaryText,
    formatOpsecPaymentText,
} from '../../src/features/prospectus/prospectusUtilities.ts';
import { TUITION_FEES } from '../../src/data/tuitionFees.ts';

describe('Canonical Tuition & Prospectus Copy Utilities', () => {
    it('buildFeeResponse derives canonical tuition (63,000 FCFA) and boarding (112,000 FCFA)', () => {
        const response = buildFeeResponse();

        expect(response).toContain('193,000 FCFA');
        expect(response).toContain('200,500 FCFA');
        expect(response).toContain('112,000 FCFA');
        expect(response).toContain('63,000 FCFA');
        expect(response).not.toContain('40,000');
        expect(response).toContain(TUITION_FEES.banking.accountNumber);
    });

    it('buildSjcccSystemPrompt includes deduplicated canonical tuition (63,000 FCFA)', () => {
        const prompt = buildSjcccSystemPrompt({ todayCameroon: '2026-12-26' });
        const tuitionOccurrences = prompt.match(/Tuition \(1st or 2nd Cycle\): 63,000 FCFA/g) ?? [];

        expect(tuitionOccurrences.length).toBe(1);
        expect(prompt).toContain('Boarding & Catering: 112,000 FCFA');
        expect(prompt).not.toContain('40,000');
    });

    it('formatOpsecPaymentText includes official OPSEC banking details and no-cash notice', () => {
        const text = formatOpsecPaymentText(TUITION_FEES.banking);

        expect(text).toContain('OPUS SECURITATIS (OPSEC) Microfinance');
        expect(text).toContain('100117');
        expect(text).toContain('St. Joseph Cath. Col Mbengwi');
        expect(text).toContain('No cash is accepted');
    });

    it('formatFeeSummaryText outputs baseline and selected add-ons clearly', () => {
        const baseline = formatFeeSummaryText({
            cycleLabel: '1st Cycle',
            totalFormatted: '193,000',
            selectedAddons: [],
        });

        expect(baseline).toContain('2026/2027');
        expect(baseline).toContain('1st Cycle (Boarding)');
        expect(baseline).toContain('None (baseline boarding fees)');
        expect(baseline).toContain('193,000 FCFA');
        expect(baseline).toContain('100117');

        const withExtras = formatFeeSummaryText({
            cycleLabel: '2nd Cycle',
            totalFormatted: '200,500',
            selectedAddons: ['Form 3 or Lower Sixth +2,500', 'Offers a practical subject (Tech or Science) +5,000'],
        });

        expect(withExtras).toContain('2nd Cycle (Boarding)');
        expect(withExtras).toContain('200,500 FCFA');
        expect(withExtras).toContain('Form 3 or Lower Sixth +2,500');
        expect(withExtras).toContain('Offers a practical subject (Tech or Science) +5,000');
    });
});
