/**
 * ============================================================================
 * SJCCC – Student Study Resources & Past GCE Guide
 * Lightweight, data-saver, offline-ready study companion for students on
 * low-end Android phones. Zero heavy PDFs or external embeds.
 * ============================================================================
 */

import { STORAGE_KEYS } from '../../core/storage/storageKeys.ts';

export type StudyLevelId = 'olevel' | 'alevel' | 'technical';

export interface StudyTipCard {
    title: string;
    focus: string;
    routine: string;
    icon: string;
}

export interface StudyLevelGuide {
    id: StudyLevelId;
    label: string;
    subtitle: string;
    streams: string[];
    cards: StudyTipCard[];
}

export interface ChecklistItem {
    id: string;
    label: string;
}

export const STUDY_LEVEL_GUIDES: StudyLevelGuide[] = [
    {
        id: 'olevel',
        label: 'O-Level · Form 5',
        subtitle: 'Build speed and accuracy across core papers with timed past-question drills.',
        streams: ['English & French', 'Mathematics', 'Sciences', 'Arts & Commercial'],
        cards: [
            {
                title: 'Past Paper Timing',
                focus: 'Practise 5 years of GCE O-Level Paper 1 & Paper 2 booklets under strict exam clock.',
                routine: '45 min drill + 15 min marking scheme review.',
                icon: 'bi-stopwatch',
            },
            {
                title: 'Core Error Notebook',
                focus: 'Record every missed formula, grammar rule, or definition in one small pocket notebook.',
                routine: 'Review 10 missed notes every evening before prep.',
                icon: 'bi-journal-check',
            },
            {
                title: 'Practical & Diagrams',
                focus: 'Re-draw labelled Biology, Physics, Chemistry, and Geography diagrams cleanly from memory.',
                routine: '2 labelled sketches per study weekend.',
                icon: 'bi-pencil-square',
            },
        ],
    },
    {
        id: 'alevel',
        label: 'A-Level · Upper Sixth',
        subtitle: 'Deepen analytical writing, structured proofs, and university-ready exam technique.',
        streams: ['Arts', 'Science', 'Commercial'],
        cards: [
            {
                title: 'Essay & Proof Blueprints',
                focus: 'Outline thesis, arguments, evidence, and counter-points in 5 minutes before writing long essays.',
                routine: '2 timed Paper 2/3 essays each week.',
                icon: 'bi-diagram-3',
            },
            {
                title: 'Examiner Report Habits',
                focus: 'Check how marks are awarded for method steps, units, and clear concluding statements.',
                routine: 'Score one peer paper each week in study group.',
                icon: 'bi-clipboard2-check',
            },
            {
                title: 'Formula & Case Sheets',
                focus: 'Compress key theorems, constants, economic models, and literary quotes onto one card per subject.',
                routine: 'Revise one summary sheet every morning.',
                icon: 'bi-card-text',
            },
        ],
    },
    {
        id: 'technical',
        label: 'Technical · Form 1–3',
        subtitle: 'Balance workshop precision, safety discipline, and foundational technical theory.',
        streams: ['Woodwork', 'Metalwork', 'Electrical Installation', 'Building Construction', 'Mechanics'],
        cards: [
            {
                title: 'Workshop Safety First',
                focus: 'Review tool inspection, protective gear, and bench order rules before every practical session.',
                routine: '5-minute pre-practical safety check.',
                icon: 'bi-shield-check',
            },
            {
                title: 'Technical Drawing Drill',
                focus: 'Practise clean orthographic views, accurate dimensioning, and standard trade symbols.',
                routine: '1 neat drawing sheet per week.',
                icon: 'bi-rulers',
            },
            {
                title: 'Trade Maths & Terms',
                focus: 'Master unit conversions, measurement reading, angles, and key workshop vocabulary.',
                routine: '20 minutes of calculation drills twice a week.',
                icon: 'bi-calculator',
            },
        ],
    },
];

export const GCE_CHECKLIST_ITEMS: ChecklistItem[] = [
    { id: 'gather-past-papers', label: 'Gather 3–5 years of past GCE booklets and subject syllabi' },
    { id: 'weekly-timetable', label: 'Follow a balanced weekly revision timetable for weak subjects' },
    { id: 'timed-drills', label: 'Complete at least one timed past paper drill each week' },
    { id: 'formula-notebook', label: 'Maintain a concise formula, quote, or workshop-safety notebook' },
    { id: 'mock-corrections', label: 'Correct every mistake from mock exams with teachers or peers' },
    { id: 'exam-kit-rest', label: 'Prepare exam materials early and keep daily prayer & sleep habits' },
];

/**
 * Pure helper to build a compact WhatsApp/SMS-ready study plan summary.
 */
export function buildStudyPlanShareText(level: StudyLevelGuide, completedIds: ReadonlySet<string>): string {
    const remaining = GCE_CHECKLIST_ITEMS.filter((item) => !completedIds.has(item.id));
    const lines = [
        `SJCCC Study Guide — ${level.label}`,
        `Focus: ${level.subtitle}`,
        '',
        'Top Habits:',
        ...level.cards.map((c) => `• ${c.title}: ${c.routine}`),
        '',
        remaining.length > 0
            ? `Next Checklist Steps (${completedIds.size}/${GCE_CHECKLIST_ITEMS.length} done):`
            : `All ${GCE_CHECKLIST_ITEMS.length}/${GCE_CHECKLIST_ITEMS.length} readiness items complete!`,
        ...remaining.slice(0, 3).map((item) => `[ ] ${item.label}`),
    ];
    return lines.join('\n');
}

export class GceStudyGuide {
    private readonly mountEl: HTMLElement | null;
    private activeLevel: StudyLevelId = 'olevel';
    private completed: Set<string> = new Set();
    private readonly abortController = new AbortController();
    private statusTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(mountId: string = 'gceStudyGuideMount') {
        this.mountEl = document.getElementById(mountId);
        if (this.mountEl) {
            this.completed = this.readChecklist();
            this.render();
        }
    }

    public getActiveLevel(): StudyLevelId {
        return this.activeLevel;
    }

    public getCompletedCount(): number {
        return this.completed.size;
    }

    private readChecklist(): Set<string> {
        try {
            const raw = window.localStorage?.getItem(STORAGE_KEYS.GCE_STUDY_CHECKLIST);
            if (!raw) return new Set();
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return new Set();
            const validIds = new Set(GCE_CHECKLIST_ITEMS.map((item) => item.id));
            return new Set(parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id)));
        } catch {
            return new Set();
        }
    }

    private saveChecklist(): void {
        try {
            window.localStorage?.setItem(
                STORAGE_KEYS.GCE_STUDY_CHECKLIST,
                JSON.stringify(Array.from(this.completed))
            );
        } catch {
            // Storage unavailable
        }
    }

    private setLevel(next: StudyLevelId): void {
        if (this.activeLevel === next) return;
        this.activeLevel = next;
        this.updateActiveTabAndCards();
    }

    private toggleChecklistItem(id: string, checked: boolean): void {
        if (checked) {
            this.completed.add(id);
        } else {
            this.completed.delete(id);
        }
        this.saveChecklist();
        this.updateChecklistProgress();
    }

    private resetChecklist(): void {
        this.completed.clear();
        this.saveChecklist();
        if (!this.mountEl) return;
        this.mountEl.querySelectorAll<HTMLInputElement>('[data-checklist-id]').forEach((input) => {
            input.checked = false;
        });
        this.updateChecklistProgress();
        this.showStatus('Checklist cleared for a fresh term.');
    }

    private render(): void {
        if (!this.mountEl) return;
        const { signal } = this.abortController;

        this.mountEl.textContent = '';

        // Tablist
        const tablist = document.createElement('div');
        tablist.className = 'gce-study-tabs';
        tablist.setAttribute('role', 'tablist');
        tablist.setAttribute('aria-label', 'Study guide level');

        STUDY_LEVEL_GUIDES.forEach((guide, idx) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.id = `gceStudyTab-${guide.id}`;
            tab.className = 'gce-study-tab';
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-selected', String(guide.id === this.activeLevel));
            tab.setAttribute('aria-controls', 'gceStudyPanel');
            tab.setAttribute('data-level-id', guide.id);
            tab.tabIndex = guide.id === this.activeLevel ? 0 : -1;
            tab.textContent = guide.label;

            tab.addEventListener('click', () => this.setLevel(guide.id), { signal });
            tab.addEventListener('keydown', (e: KeyboardEvent) => {
                let targetIdx = idx;
                if (e.key === 'ArrowRight') targetIdx = (idx + 1) % STUDY_LEVEL_GUIDES.length;
                else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + STUDY_LEVEL_GUIDES.length) % STUDY_LEVEL_GUIDES.length;
                else if (e.key === 'Home') targetIdx = 0;
                else if (e.key === 'End') targetIdx = STUDY_LEVEL_GUIDES.length - 1;
                else return;
                e.preventDefault();
                const nextGuide = STUDY_LEVEL_GUIDES[targetIdx];
                this.setLevel(nextGuide.id);
                this.mountEl?.querySelector<HTMLButtonElement>(`#gceStudyTab-${nextGuide.id}`)?.focus();
            }, { signal });

            tablist.appendChild(tab);
        });

        // Main panel
        const panel = document.createElement('div');
        panel.id = 'gceStudyPanel';
        panel.className = 'gce-study-panel';
        panel.setAttribute('role', 'tabpanel');

        const panelMeta = document.createElement('div');
        panelMeta.className = 'gce-study-panel-meta';
        const subtitleEl = document.createElement('p');
        subtitleEl.className = 'gce-study-panel-subtitle';
        subtitleEl.id = 'gceStudySubtitle';
        const streamsEl = document.createElement('p');
        streamsEl.className = 'gce-study-streams';
        streamsEl.id = 'gceStudyStreams';
        panelMeta.appendChild(subtitleEl);
        panelMeta.appendChild(streamsEl);

        const cardsGrid = document.createElement('div');
        cardsGrid.className = 'gce-study-cards';
        cardsGrid.id = 'gceStudyCards';

        panel.appendChild(panelMeta);
        panel.appendChild(cardsGrid);

        // Readiness checklist + utility bar
        const checklistCard = document.createElement('div');
        checklistCard.className = 'gce-study-checklist';

        const checklistHeader = document.createElement('div');
        checklistHeader.className = 'gce-study-checklist-header';
        const checklistTitle = document.createElement('h3');
        checklistTitle.className = 'gce-study-checklist-title';
        checklistTitle.textContent = 'Exam Readiness Checklist';

        const countBadge = document.createElement('span');
        countBadge.id = 'gceStudyProgressText';
        countBadge.className = 'gce-study-progress-text';
        countBadge.setAttribute('aria-live', 'polite');

        checklistHeader.appendChild(checklistTitle);
        checklistHeader.appendChild(countBadge);

        const progressTrack = document.createElement('div');
        progressTrack.className = 'gce-study-progress-track';
        progressTrack.setAttribute('aria-hidden', 'true');
        const progressBar = document.createElement('div');
        progressBar.id = 'gceStudyProgressBar';
        progressBar.className = 'gce-study-progress-bar';
        progressTrack.appendChild(progressBar);

        const list = document.createElement('ul');
        list.className = 'gce-study-checklist-list';
        list.setAttribute('role', 'list');

        for (const item of GCE_CHECKLIST_ITEMS) {
            const li = document.createElement('li');
            const label = document.createElement('label');
            label.className = 'gce-study-check-item';
            label.htmlFor = `gceCheck-${item.id}`;

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.id = `gceCheck-${item.id}`;
            checkbox.checked = this.completed.has(item.id);
            checkbox.setAttribute('data-checklist-id', item.id);
            checkbox.addEventListener('change', () => {
                this.toggleChecklistItem(item.id, checkbox.checked);
            }, { signal });

            const textSpan = document.createElement('span');
            textSpan.textContent = item.label;

            label.appendChild(checkbox);
            label.appendChild(textSpan);
            li.appendChild(label);
            list.appendChild(li);
        }

        const actions = document.createElement('div');
        actions.className = 'gce-study-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.id = 'gceStudyCopyPlanBtn';
        copyBtn.className = 'gce-study-btn gce-study-btn--primary';
        copyBtn.innerHTML = '<i class="bi bi-whatsapp" aria-hidden="true"></i><span>Copy Study Plan</span>';
        copyBtn.addEventListener('click', () => {
            void this.copyStudyPlan();
        }, { signal });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.id = 'gceStudyResetBtn';
        resetBtn.className = 'gce-study-btn gce-study-btn--ghost';
        resetBtn.innerHTML = '<i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i><span>Reset</span>';
        resetBtn.addEventListener('click', () => this.resetChecklist(), { signal });

        const datesLink = document.createElement('a');
        datesLink.href = '#schoolDatesSection';
        datesLink.className = 'gce-study-btn gce-study-btn--link';
        datesLink.innerHTML = '<i class="bi bi-calendar-event" aria-hidden="true"></i><span>Exam Dates</span>';

        const handbookLink = document.createElement('a');
        handbookLink.href = 'prospectus.html';
        handbookLink.className = 'gce-study-btn gce-study-btn--link';
        handbookLink.innerHTML = '<i class="bi bi-book" aria-hidden="true"></i><span>Handbook</span>';

        actions.appendChild(copyBtn);
        actions.appendChild(datesLink);
        actions.appendChild(handbookLink);
        actions.appendChild(resetBtn);

        const statusEl = document.createElement('p');
        statusEl.id = 'gceStudyStatus';
        statusEl.className = 'gce-study-status';
        statusEl.setAttribute('role', 'status');
        statusEl.setAttribute('aria-live', 'polite');

        checklistCard.appendChild(checklistHeader);
        checklistCard.appendChild(progressTrack);
        checklistCard.appendChild(list);
        checklistCard.appendChild(actions);
        checklistCard.appendChild(statusEl);

        this.mountEl.appendChild(tablist);
        this.mountEl.appendChild(panel);
        this.mountEl.appendChild(checklistCard);

        this.updateActiveTabAndCards();
        this.updateChecklistProgress();
    }

    private updateActiveTabAndCards(): void {
        if (!this.mountEl) return;
        const guide = STUDY_LEVEL_GUIDES.find((g) => g.id === this.activeLevel) ?? STUDY_LEVEL_GUIDES[0];

        this.mountEl.querySelectorAll<HTMLButtonElement>('.gce-study-tab').forEach((tab) => {
            const isSelected = tab.getAttribute('data-level-id') === guide.id;
            tab.setAttribute('aria-selected', String(isSelected));
            tab.tabIndex = isSelected ? 0 : -1;
        });

        const panel = this.mountEl.querySelector<HTMLElement>('#gceStudyPanel');
        if (panel) {
            panel.setAttribute('aria-labelledby', `gceStudyTab-${guide.id}`);
        }

        const subtitleEl = this.mountEl.querySelector<HTMLElement>('#gceStudySubtitle');
        if (subtitleEl) subtitleEl.textContent = guide.subtitle;

        const streamsEl = this.mountEl.querySelector<HTMLElement>('#gceStudyStreams');
        if (streamsEl) streamsEl.textContent = `Key Focus Areas: ${guide.streams.join(' · ')}`;

        const cardsGrid = this.mountEl.querySelector<HTMLElement>('#gceStudyCards');
        if (!cardsGrid) return;
        cardsGrid.textContent = '';

        for (const card of guide.cards) {
            const article = document.createElement('article');
            article.className = 'gce-study-card';

            const iconWrap = document.createElement('span');
            iconWrap.className = 'gce-study-card-icon';
            iconWrap.setAttribute('aria-hidden', 'true');
            const icon = document.createElement('i');
            icon.className = `bi ${card.icon}`;
            iconWrap.appendChild(icon);

            const title = document.createElement('h3');
            title.className = 'gce-study-card-title';
            title.textContent = card.title;

            const focus = document.createElement('p');
            focus.className = 'gce-study-card-focus';
            focus.textContent = card.focus;

            const routine = document.createElement('p');
            routine.className = 'gce-study-card-routine';
            const strong = document.createElement('strong');
            strong.textContent = 'Routine: ';
            routine.appendChild(strong);
            routine.appendChild(document.createTextNode(card.routine));

            article.appendChild(iconWrap);
            article.appendChild(title);
            article.appendChild(focus);
            article.appendChild(routine);
            cardsGrid.appendChild(article);
        }
    }

    private updateChecklistProgress(): void {
        if (!this.mountEl) return;
        const total = GCE_CHECKLIST_ITEMS.length;
        const done = this.completed.size;
        const pct = total === 0 ? 0 : Math.round((done / total) * 100);

        const textEl = this.mountEl.querySelector<HTMLElement>('#gceStudyProgressText');
        if (textEl) textEl.textContent = `${done} / ${total} complete`;

        const barEl = this.mountEl.querySelector<HTMLElement>('#gceStudyProgressBar');
        if (barEl) barEl.style.width = `${pct}%`;
    }

    private async copyStudyPlan(): Promise<void> {
        const guide = STUDY_LEVEL_GUIDES.find((g) => g.id === this.activeLevel) ?? STUDY_LEVEL_GUIDES[0];
        const text = buildStudyPlanShareText(guide, this.completed);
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

        this.showStatus(copied ? 'Study plan copied! Share it in your class WhatsApp group.' : 'Unable to copy automatically.');
    }

    private showStatus(message: string): void {
        const statusEl = this.mountEl?.querySelector<HTMLElement>('#gceStudyStatus');
        if (!statusEl) return;
        statusEl.textContent = message;
        if (this.statusTimer !== null) {
            clearTimeout(this.statusTimer);
        }
        this.statusTimer = setTimeout(() => {
            if (statusEl) statusEl.textContent = '';
            this.statusTimer = null;
        }, 3500);
    }

    public destroy(): void {
        this.abortController.abort();
        if (this.statusTimer !== null) {
            clearTimeout(this.statusTimer);
            this.statusTimer = null;
        }
        if (this.mountEl) {
            this.mountEl.textContent = '';
        }
    }
}
