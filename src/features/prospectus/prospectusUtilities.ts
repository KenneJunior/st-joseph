/**
 * ============================================================================
 * SJCCC – Prospectus Fee & Banking Copy Utilities
 * Formats verified OPSEC payment details and live estimated fee summaries
 * from the canonical tuitionFees dataset for one-tap sharing on mobile.
 * ============================================================================
 */

import { BANKING_INFO, TUITION_FEES, type BankingDetails } from '../../data/tuitionFees.ts';

export interface FeeSummaryOptions {
    cycleLabel: string;
    totalFormatted: string;
    selectedAddons?: string[];
    banking?: BankingDetails;
    session?: string;
    currency?: string;
}

/**
 * Formats official OPSEC bank payment instructions for clipboard copy/sharing.
 */
export function formatOpsecPaymentText(banking: BankingDetails = BANKING_INFO): string {
    return [
        "SJCCC Mbengwi – Official Fee Payment Details",
        `Bank: ${banking.institution}`,
        `Account Name: ${banking.accountName}`,
        `Account Number: ${banking.accountNumber}`,
        `Branch: ${banking.branch}`,
        "Note: No cash is accepted in the college. Present the stamped bank teller to the Bursar upon resumption.",
    ].join('\n');
}

/**
 * Formats a concise, WhatsApp-ready fee summary matching the current estimator selection.
 */
export function formatFeeSummaryText(options: FeeSummaryOptions): string {
    const session = options.session ?? TUITION_FEES.session;
    const currency = options.currency ?? TUITION_FEES.currency;
    const banking = options.banking ?? BANKING_INFO;
    const addons = (options.selectedAddons ?? []).filter(Boolean);

    const lines: string[] = [
        `SJCCC Mbengwi – Fee Estimate (${session})`,
        `Cycle: ${options.cycleLabel} (Boarding)`,
    ];

    if (addons.length > 0) {
        lines.push(`Extras: ${addons.join('; ')}`);
    } else {
        lines.push('Extras: None (baseline boarding fees)');
    }

    lines.push(`Estimated Total: ${options.totalFormatted} ${currency}`);
    lines.push(`Pay at: ${banking.institution} | Acc No: ${banking.accountNumber} (${banking.accountName})`);

    return lines.join('\n');
}

/**
 * Copies text to the clipboard using Clipboard API with a safe textarea fallback.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to legacy textarea copy fallback
        }
    }

    if (typeof document === 'undefined' || !document.body) {
        return false;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
        copied = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    } catch {
        copied = false;
    } finally {
        textarea.remove();
    }

    return copied;
}
