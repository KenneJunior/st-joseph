/**
 * ============================================================================
 * SJCCC – WhatsApp-Ready Admission Enquiry Summary Builder
 * Helps parents & students on mobile quickly draft a concise, structured
 * enquiry message (<= 500 chars) synced with #enqMessage validation.
 * ============================================================================
 */

export interface EnquirySummarySelection {
    entryClass: string;
    pathway: string;
    boarding: string;
    topic: string;
}

const MAX_MESSAGE_LENGTH = 500;

/**
 * Generates a polite, concise WhatsApp-ready enquiry summary strictly <= 500 chars.
 */
export function buildEnquirySummary(selection: EnquirySummarySelection): string {
    const entryClass = selection.entryClass.trim() || 'Form 1';
    const pathway = selection.pathway.trim() || 'General Grammar';
    const boarding = selection.boarding.trim() || 'Full Boarding';
    const topic = selection.topic.trim() || 'Admission & Entrance';

    let questionLine: string;
    switch (topic) {
        case 'School Fees & Installments':
            questionLine = 'Could you please share the 2026/2027 school fees schedule and installment plan?';
            break;
        case 'Transfer Request':
            questionLine = 'Could you please share the requirements and documents needed for a transfer?';
            break;
        case 'Campus Visit':
            questionLine = 'Could we arrange a visit to see the campus and meet the admissions office?';
            break;
        case 'General Question':
            questionLine = 'Could you kindly share more details and next steps?';
            break;
        default:
            questionLine = 'Could you please share admission requirements, entrance dates, and next steps?';
            break;
    }

    const summary =
        `Hello SJCCC Mbengwi Admissions,\n` +
        `Topic: ${topic}\n` +
        `Entry Class: ${entryClass}\n` +
        `Pathway: ${pathway}\n` +
        `Boarding: ${boarding}\n\n` +
        questionLine;

    if (summary.length <= MAX_MESSAGE_LENGTH) {
        return summary;
    }
    return summary.slice(0, MAX_MESSAGE_LENGTH - 1).trimEnd() + '…';
}

export class EnquirySummaryBuilder {
    private readonly root: HTMLDetailsElement | null;
    private readonly classSelect: HTMLSelectElement | null;
    private readonly pathwaySelect: HTMLSelectElement | null;
    private readonly boardingSelect: HTMLSelectElement | null;
    private readonly topicSelect: HTMLSelectElement | null;
    private readonly previewEl: HTMLElement | null;
    private readonly applyBtn: HTMLButtonElement | null;
    private readonly copyBtn: HTMLButtonElement | null;
    private readonly statusEl: HTMLElement | null;
    private readonly messageInput: HTMLTextAreaElement | null;
    private readonly charCountEl: HTMLElement | null;
    private readonly abortController = new AbortController();
    private statusTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(rootId: string = 'enquirySummaryBuilder') {
        this.root = document.getElementById(rootId) as HTMLDetailsElement | null;
        this.classSelect = document.getElementById('enqBuilderClass') as HTMLSelectElement | null;
        this.pathwaySelect = document.getElementById('enqBuilderPathway') as HTMLSelectElement | null;
        this.boardingSelect = document.getElementById('enqBuilderBoarding') as HTMLSelectElement | null;
        this.topicSelect = document.getElementById('enqBuilderTopic') as HTMLSelectElement | null;
        this.previewEl = document.getElementById('enqBuilderPreview');
        this.applyBtn = document.getElementById('enqBuilderApplyBtn') as HTMLButtonElement | null;
        this.copyBtn = document.getElementById('enqBuilderCopyBtn') as HTMLButtonElement | null;
        this.statusEl = document.getElementById('enqBuilderStatus');
        this.messageInput = document.getElementById('enqMessage') as HTMLTextAreaElement | null;
        this.charCountEl = document.getElementById('enqMessageCharCount');
        this.init();
    }

    private init(): void {
        if (!this.root) return;
        const { signal } = this.abortController;

        const selects = [this.classSelect, this.pathwaySelect, this.boardingSelect, this.topicSelect];
        for (const select of selects) {
            select?.addEventListener('change', () => this.refreshPreview(), { signal });
        }

        this.applyBtn?.addEventListener('click', () => this.applyToMessage(), { signal });
        this.copyBtn?.addEventListener('click', () => {
            void this.copySummary();
        }, { signal });

        this.refreshPreview();
    }

    public getSelection(): EnquirySummarySelection {
        return {
            entryClass: this.classSelect?.value ?? 'Form 1',
            pathway: this.pathwaySelect?.value ?? 'General Grammar',
            boarding: this.boardingSelect?.value ?? 'Full Boarding',
            topic: this.topicSelect?.value ?? 'Admission & Entrance',
        };
    }

    public getCurrentSummary(): string {
        return buildEnquirySummary(this.getSelection());
    }

    private refreshPreview(): void {
        if (!this.previewEl) return;
        this.previewEl.textContent = this.getCurrentSummary();
    }

    public applyToMessage(): void {
        if (!this.messageInput) return;
        const summary = this.getCurrentSummary();
        this.messageInput.value = summary;
        this.messageInput.dispatchEvent(new Event('input', { bubbles: true }));
        this.messageInput.dispatchEvent(new Event('change', { bubbles: true }));

        if (this.charCountEl) {
            this.charCountEl.textContent = `${summary.length}/${MAX_MESSAGE_LENGTH}`;
        }

        // Collapse on compact screens so users immediately see the filled textarea & Send button
        if (this.root && typeof window !== 'undefined' && window.innerWidth <= 520) {
            this.root.open = false;
        }

        // Scroll textarea back to line 1 so parents read the full summary immediately
        this.messageInput.scrollTop = 0;
        if (typeof this.messageInput.setSelectionRange === 'function') {
            this.messageInput.setSelectionRange(0, 0);
        }

        this.showStatus('Added to your message. You can edit or add extra details below.');
    }

    private async copySummary(): Promise<void> {
        const text = this.getCurrentSummary();
        let copied = false;

        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                copied = true;
            }
        } catch {
            copied = false;
        }

        if (!copied) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', 'true');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                copied = document.execCommand('copy');
                ta.remove();
            } catch {
                copied = false;
            }
        }

        this.showStatus(copied ? 'Summary copied! Ready to paste in WhatsApp.' : 'Tap "Use in Message" to add it below.');
    }

    private showStatus(message: string): void {
        if (!this.statusEl) return;
        this.statusEl.textContent = message;
        if (this.statusTimer !== null) {
            clearTimeout(this.statusTimer);
        }
        this.statusTimer = setTimeout(() => {
            if (this.statusEl) this.statusEl.textContent = '';
            this.statusTimer = null;
        }, 3500);
    }

    public destroy(): void {
        this.abortController.abort();
        if (this.statusTimer !== null) {
            clearTimeout(this.statusTimer);
            this.statusTimer = null;
        }
    }
}
