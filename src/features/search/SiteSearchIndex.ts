/**
 * ============================================================================
 * SJCCC – Site-Wide Fuzzy & Synonym Search Index (SiteSearchIndex.ts)
 * Builds canonical, client-side search indices directly from SJCCC's single-
 * source-of-truth datasets for both the homepage and the official prospectus.
 *
 * Supports:
 * - Exact, prefix, and infix partial matching
 * - Damerau-Levenshtein typo tolerance (transpositions, insertions, deletions)
 * - Ordered subsequence matching for abbreviated/partial queries
 * - Comprehensive institutional synonym & phrase expansion
 * - Natural-question stopword filtering
 * ============================================================================
 */

import { SJCCC_KNOWLEDGE } from '../../data/sjcccKnowledge.ts';
import { FAQ_ITEMS } from '../../data/faqData.ts';
import { NEWS_STORIES } from '../../data/newsStories.ts';
import { CAMPUS_ZONES } from '../../data/campusZones.ts';
import { PAST_ANNOUNCEMENTS } from '../../data/pastAnnouncements.ts';
import { TESTIMONIALS_DATA } from '../../data/testimonialsData.ts';

export type SearchScope = 'home' | 'prospectus';

export type SearchCategory =
    | 'all'
    | 'academics'
    | 'admissions-fees'
    | 'dates-news'
    | 'campus-faq';

export type SearchResultAction =
    | { type: 'scroll'; targetSelector: string }
    | { type: 'faq'; faqId: string }
    | { type: 'campus-zone'; zoneId: string }
    | { type: 'news-story'; storyId: string }
    | { type: 'past-announcements' }
    | { type: 'enquiry' }
    | { type: 'navigate'; url: string };

export interface SearchIndexItem {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly category: Exclude<SearchCategory, 'all'>;
    readonly categoryLabel: string;
    readonly sourceLabel: string;
    readonly icon: string;
    readonly href: string;
    readonly sectionId: string;
    readonly keywords: readonly string[];
    readonly basePriority: number;
    readonly action: SearchResultAction;
}

export type MatchKind = 'exact' | 'synonym' | 'fuzzy';

export interface SearchResultMatch {
    readonly item: SearchIndexItem;
    readonly score: number;
    readonly matchedTerms?: readonly string[];
    readonly matchType?: MatchKind;
}

export interface SearchCategoryTab {
    readonly id: SearchCategory;
    readonly label: string;
    readonly icon: string;
}

export const SEARCH_CATEGORIES: readonly SearchCategoryTab[] = [
    { id: 'all', label: 'All', icon: 'bi-grid-fill' },
    { id: 'academics', label: 'Academics', icon: 'bi-mortarboard-fill' },
    { id: 'admissions-fees', label: 'Fees & Admissions', icon: 'bi-cash-coin' },
    { id: 'dates-news', label: 'Dates & News', icon: 'bi-calendar-event-fill' },
    { id: 'campus-faq', label: 'Campus & FAQ', icon: 'bi-compass-fill' },
] as const;

export const POPULAR_SEARCH_TERMS: readonly string[] = [
    'Tuition Fees',
    'OPSEC Bank',
    'Form 1 Admission',
    'Electrical',
    'GCE Results',
    'Resumption',
    'Visiting Sunday',
    'Uniform',
] as const;

export const PROSPECTUS_POPULAR_SEARCH_TERMS: readonly string[] = [
    'Fees & Estimator',
    'OPSEC Bank',
    'Boarding Checklist',
    'Uniform & Shoes',
    'Prohibited Items',
    'Books & Ledgers',
    'Technical Trades',
    'Pocket Money',
] as const;

export interface SearchSuggestion {
    readonly id: string;
    readonly label: string;
    readonly kind: 'category' | 'keyword';
    readonly category: SearchCategory;
    readonly query: string;
    readonly icon: string;
}

interface PopularSuggestionCategoryDef {
    readonly id: string;
    readonly label: string;
    readonly category: SearchCategory;
    readonly query: string;
    readonly icon: string;
    readonly keywords: readonly string[];
}

export const POPULAR_SUGGESTION_CATEGORIES: readonly PopularSuggestionCategoryDef[] = [
    {
        id: 'cat-admissions',
        label: 'Admissions',
        category: 'admissions-fees',
        query: 'admission',
        icon: 'bi-person-plus-fill',
        keywords: [
            'admission',
            'admissions',
            'apply',
            'application',
            'form 1',
            'lower sixth',
            'interview',
            'requirements',
            'enroll',
            'registration',
        ],
    },
    {
        id: 'cat-fees',
        label: 'Fees',
        category: 'admissions-fees',
        query: 'fees',
        icon: 'bi-cash-coin',
        keywords: [
            'fee',
            'fees',
            'tuition',
            'opsec',
            'bank',
            '100117',
            'payment',
            'installment',
            'fcfa',
            'cost',
            'price',
            'money',
        ],
    },
    {
        id: 'cat-boarding',
        label: 'Boarding',
        category: 'campus-faq',
        query: 'boarding',
        icon: 'bi-house-heart-fill',
        keywords: [
            'boarding',
            'boarder',
            'dormitory',
            'dorm',
            'hostel',
            'visiting',
            'sunday',
            'bepha',
            'infirmary',
            'uniform',
            'supplies',
            'diet',
            'mattress',
            'toiletry',
        ],
    },
    {
        id: 'cat-academics',
        label: 'Academics',
        category: 'academics',
        query: '',
        icon: 'bi-mortarboard-fill',
        keywords: [
            'academic',
            'academics',
            'grammar',
            'technical',
            'electrical',
            'construction',
            'fashion',
            'mechanics',
            'home economics',
            'gce',
            'results',
            'science',
            'arts',
        ],
    },
    {
        id: 'cat-dates-news',
        label: 'Dates & News',
        category: 'dates-news',
        query: '',
        icon: 'bi-calendar-event-fill',
        keywords: [
            'date',
            'dates',
            'calendar',
            'resumption',
            'reopening',
            'exam',
            'mock',
            'break',
            'holiday',
            'news',
            'announcement',
            'circular',
        ],
    },
    {
        id: 'cat-campus-faq',
        label: 'Campus & FAQ',
        category: 'campus-faq',
        query: '',
        icon: 'bi-compass-fill',
        keywords: [
            'campus',
            'map',
            'faq',
            'chapel',
            'lab',
            'workshop',
            'mbengwi',
            'location',
            'contact',
            'principal',
        ],
    },
] as const;

export const PROSPECTUS_SUGGESTION_CATEGORIES: readonly PopularSuggestionCategoryDef[] = [
    {
        id: 'pcat-fees',
        label: 'Fees & OPSEC',
        category: 'admissions-fees',
        query: 'fees',
        icon: 'bi-cash-coin',
        keywords: ['fee', 'fees', 'tuition', 'opsec', 'bank', '100117', 'cost', 'price', 'fcfa', 'estimator', '193000'],
    },
    {
        id: 'pcat-admissions',
        label: 'Entry & Trades',
        category: 'academics',
        query: 'entry',
        icon: 'bi-mortarboard-fill',
        keywords: ['admission', 'entry', 'requirements', 'form 1', 'lower sixth', 'technical', 'grammar', 'electrical', 'fashion'],
    },
    {
        id: 'pcat-uniform',
        label: 'Uniform',
        category: 'campus-faq',
        query: 'uniform',
        icon: 'bi-person-badge-fill',
        keywords: ['uniform', 'clothes', 'attire', 'sandals', 'shoes', 'pullover', 'skirt', 'trousers', 'sportswear'],
    },
    {
        id: 'pcat-boarding',
        label: 'Boarding',
        category: 'campus-faq',
        query: 'boarding',
        icon: 'bi-house-heart-fill',
        keywords: ['boarding', 'dorm', 'hostel', 'mattress', 'toiletry', 'cutlery', 'blanket', 'pyjamas', 'bucket'],
    },
    {
        id: 'pcat-rules',
        label: 'School Rules',
        category: 'campus-faq',
        query: 'prohibited',
        icon: 'bi-shield-check',
        keywords: ['rules', 'prohibited', 'banned', 'phones', 'visiting', 'parents', 'guardian', 'discipline'],
    },
    {
        id: 'pcat-books',
        label: 'Books',
        category: 'academics',
        query: 'books',
        icon: 'bi-journal-bookmark-fill',
        keywords: ['books', 'stationery', 'stationary', 'ledger', 'ledgers', 'pens', 'exercise'],
    },
    {
        id: 'pcat-dates-contact',
        label: 'Dates & Contact',
        category: 'dates-news',
        query: 'dates',
        icon: 'bi-calendar-event-fill',
        keywords: ['dates', 'interview', 'reopening', 'contact', 'phone', 'whatsapp', 'email', 'directions', 'health', 'bepha'],
    },
] as const;

/**
 * Stopwords ignored during multi-word natural language matching unless the entire query consists of them.
 */
const STOP_WORDS = new Set([
    'a',
    'an',
    'and',
    'are',
    'at',
    'be',
    'by',
    'can',
    'do',
    'does',
    'for',
    'from',
    'how',
    'i',
    'in',
    'is',
    'it',
    'me',
    'much',
    'my',
    'of',
    'on',
    'or',
    'tell',
    'that',
    'the',
    'their',
    'there',
    'this',
    'to',
    'what',
    'when',
    'where',
    'which',
    'who',
    'with',
]);

/**
 * Bidirectional synonym groups covering SJCCC academic, financial, boarding, rules, and campus vocabulary.
 */
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
    ['fee', 'fees', 'tuition', 'cost', 'costs', 'price', 'pricing', 'money', 'payment', 'payments', 'pay', 'charge', 'charges', 'bill', 'bursar', 'fcfa', 'frs', 'francs', 'amount', 'installment', 'instalment', 'estimator', 'calculator'],
    ['opsec', 'opus', 'securitatis', 'bank', 'banking', 'microfinance', 'account', 'deposit', 'teller', 'receipt', 'transfer', '100117', 'nkwen'],
    ['admission', 'admissions', 'admit', 'apply', 'application', 'enroll', 'enrol', 'enrollment', 'enrolment', 'join', 'register', 'registration', 'entry', 'requirement', 'requirements', 'criteria', 'interview', 'entrance', 'candidate'],
    ['first', '1st', 'form1', 'junior', 'olevel', 'ordinary'],
    ['second', '2nd', 'sixth', 'lower', 'upper', 'l6', 'u6', 'alevel', 'advanced', 'highschool'],
    ['boarding', 'boarder', 'boarders', 'dormitory', 'dorm', 'dorms', 'hostel', 'lodging', 'residence', 'sleep', 'bedding', 'mattress', 'blanket', 'pillow', 'sheets', 'bedsheet', 'bucket', 'cutlery', 'toiletry', 'toiletries', 'pyjamas', 'pajamas', 'hygiene', 'soap', 'towels'],
    ['uniform', 'uniforms', 'attire', 'apparel', 'clothes', 'clothing', 'dress', 'dresscode', 'wear', 'shirt', 'shirts', 'trouser', 'trousers', 'pants', 'skirt', 'skirts', 'blouse', 'blouses', 'pullover', 'sweater', 'socks', 'shoe', 'shoes', 'sandals', 'footwear', 'sportswear', 'sports'],
    ['book', 'books', 'textbook', 'textbooks', 'notebook', 'notebooks', 'exercise', 'ledger', 'ledgers', 'stationery', 'stationary', 'pen', 'pens', 'pencil', 'pencils', 'ruler', 'eraser'],
    ['rule', 'rules', 'regulation', 'regulations', 'discipline', 'conduct', 'behavior', 'behaviour', 'prohibited', 'banned', 'forbidden', 'contraband', 'confiscate', 'confiscated', 'phone', 'phones', 'cellphone', 'cellphones', 'smartphone', 'smartphones', 'mobile', 'electronics', 'appliances', 'iron', 'jewelry', 'jewellery', 'makeup', 'haircut', 'punishment'],
    ['health', 'medical', 'infirmary', 'clinic', 'hospital', 'nurse', 'doctor', 'sick', 'illness', 'medicine', 'bepha', 'insurance', 'diet', 'food', 'meal', 'dining'],
    ['visiting', 'visit', 'visits', 'visitor', 'visitors', 'parent', 'parents', 'guardian', 'guardians', 'sunday', 'exit', 'leave', 'outing', 'mass'],
    ['pocket', 'allowance', 'stipend', '25000', 'bursar'],
    ['labour', 'labor', 'manual', 'cutlass', 'cutlasses', 'broom', 'brooms', 'hoe', 'hoes', 'rag', 'cleaning', '1500'],
    ['academic', 'academics', 'program', 'programs', 'programme', 'programmes', 'course', 'courses', 'curriculum', 'subject', 'subjects', 'department', 'departments', 'stream', 'streams', 'class', 'classes', 'grammar', 'arts', 'science', 'commercial', 'gce', 'exam', 'exams', 'examination', 'results', 'pass'],
    ['technical', 'vocational', 'trade', 'trades', 'workshop', 'workshops', 'practical', 'practicals', 'lab', 'labs', 'laboratory'],
    ['electrical', 'electricity', 'power', 'wiring', 'circuit', 'eps'],
    ['building', 'construction', 'masonry', 'civil', 'carpentry', 'brick', 'ce-bc'],
    ['automobile', 'auto', 'automotive', 'car', 'cars', 'mechanic', 'mechanics', 'repair', 'engine', 'arm'],
    ['fashion', 'design', 'sewing', 'tailoring', 'garment', 'textile', 'dressmaking'],
    ['home', 'economics', 'hec', 'cooking', 'catering', 'nutrition', 'culinary', 'domestic'],
    ['date', 'dates', 'calendar', 'schedule', 'timeline', 'resumption', 'reopening', 're-opening', 'start', 'break', 'holiday', 'holidays', 'term', 'trimester', 'vacation'],
    ['news', 'announcement', 'announcements', 'notice', 'notices', 'circular', 'circulars', 'bulletin', 'bulletins', 'archive', 'event', 'events', 'story'],
    ['location', 'address', 'direction', 'directions', 'map', 'gps', 'coordinates', 'mbengwi', 'momo', 'bamenda'],
    ['contact', 'phone', 'whatsapp', 'email', 'mail', 'call', 'reach', 'message', 'enquiry', 'enquiries', 'inquiry', 'principal', 'office'],
    ['about', 'history', 'founded', 'established', 'marist', 'archdiocese', 'catholic', 'christian', 'motto', 'edificamus', 'sjccc'],
    ['prospectus', 'handbook', 'brochure', 'pdf', 'download', 'print', 'document'],
];

const PHRASE_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
    'school fees': ['tuition', 'boarding', '193000'],
    'pocket money': ['allowance', 'bursar', '25000'],
    'common entrance': ['first cycle', 'form 1', 'admission'],
    'visiting day': ['visiting', 'sunday', 'parents'],
    'visiting days': ['visiting', 'sunday', 'parents'],
    'dress code': ['uniform', 'attire', 'sandals'],
    'manual labor': ['manual labour', '1500', 'brooms'],
    'home economics': ['hec', 'technical'],
    'cell phone': ['phones', 'prohibited'],
    'mobile phone': ['phones', 'prohibited'],
    'form one': ['form 1', 'first cycle'],
    'form 1': ['form one', 'first cycle'],
    'lower 6': ['lower sixth', 'second cycle'],
    'upper 6': ['upper sixth', 'second cycle'],
};

const SYNONYM_LOOKUP: Map<string, readonly string[]> = (() => {
    const map = new Map<string, Set<string>>();
    for (const group of SYNONYM_GROUPS) {
        for (const term of group) {
            const clean = term.toLowerCase();
            let set = map.get(clean);
            if (!set) {
                set = new Set<string>();
                map.set(clean, set);
            }
            for (const peer of group) {
                const peerClean = peer.toLowerCase();
                if (peerClean !== clean) {
                    set.add(peerClean);
                }
            }
        }
    }
    const frozen = new Map<string, readonly string[]>();
    map.forEach((set, key) => {
        frozen.set(key, Array.from(set));
    });
    return frozen;
})();

interface IndexedItemRecord {
    readonly item: SearchIndexItem;
    readonly titleLower: string;
    readonly summaryLower: string;
    readonly categoryLower: string;
    readonly sourceLower: string;
    readonly keywordsJoined: string;
    readonly combinedCorpus: string;
    readonly titleWords: readonly string[];
    readonly keywordWords: readonly string[];
    readonly metaWords: readonly string[];
    readonly summaryWords: readonly string[];
    readonly uniqueWords: readonly string[];
}

let cachedHomeIndex: readonly SearchIndexItem[] | null = null;
let cachedHomeRecords: readonly IndexedItemRecord[] | null = null;
let cachedProspectusIndex: readonly SearchIndexItem[] | null = null;
let cachedProspectusRecords: readonly IndexedItemRecord[] | null = null;

function extractNormalizedWords(text: string): string[] {
    const normalized = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s/-]+/gu, ' ');

    const rawParts = normalized.split(/\s+/).filter(Boolean);
    const out: string[] = [];
    for (const part of rawParts) {
        out.push(part);
        if (part.includes('-') || part.includes('/')) {
            for (const sub of part.split(/[-/]+/)) {
                if (sub.length > 0 && sub !== part) {
                    out.push(sub);
                }
            }
        }
    }
    return Array.from(new Set(out));
}

function buildIndexedRecord(item: SearchIndexItem): IndexedItemRecord {
    const titleLower = item.title.toLowerCase();
    const summaryLower = item.summary.toLowerCase();
    const categoryLower = item.categoryLabel.toLowerCase();
    const sourceLower = item.sourceLabel.toLowerCase();
    const keywordsJoined = item.keywords.join(' ').toLowerCase();
    const combinedCorpus = `${titleLower} ${summaryLower} ${categoryLower} ${sourceLower} ${keywordsJoined}`;

    const titleWords = extractNormalizedWords(titleLower);
    const keywordWords = extractNormalizedWords(keywordsJoined);
    const metaWords = extractNormalizedWords(`${categoryLower} ${sourceLower}`);
    const summaryWords = extractNormalizedWords(summaryLower);
    const uniqueWords = Array.from(new Set([...titleWords, ...keywordWords, ...metaWords, ...summaryWords]));

    return {
        item,
        titleLower,
        summaryLower,
        categoryLower,
        sourceLower,
        keywordsJoined,
        combinedCorpus,
        titleWords,
        keywordWords,
        metaWords,
        summaryWords,
        uniqueWords,
    };
}

function buildCoreSectionItems(): SearchIndexItem[] {
    const { identity, admissions, programs, fees, discipline, campus } = SJCCC_KNOWLEDGE;

    return [
        {
            id: 'core-college-overview',
            title: `${identity.name} (${identity.acronym}) — About & History`,
            summary: `${identity.schoolType} under the ${identity.proprietor}, established ${identity.establishedDisplay}. Motto: "${identity.mottoLatin}" (${identity.mottoEnglish}). Principal: ${identity.principalName}.`,
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'College Profile',
            icon: 'bi-bank2',
            href: '#about',
            sectionId: 'about',
            keywords: [
                'about',
                'history',
                '1999',
                'marist brothers',
                'archdiocese of bamenda',
                'principal',
                'gael kenne',
                'motto',
                'edificamus regnum dei',
                'mbengwi',
                'boarding college',
                'sjccc',
            ],
            basePriority: 16,
            action: { type: 'scroll', targetSelector: '#about' },
        },
        {
            id: 'core-tuition-overview',
            title: `2026/2027 Tuition Fees & Schedule (${fees.grammarTotal.toLocaleString()} / ${fees.technicalTotal.toLocaleString()} ${fees.currency})`,
            summary: `Annual boarding & tuition fee total is ${fees.grammarTotal.toLocaleString()} ${fees.currency} (Grammar) and ${fees.technicalTotal.toLocaleString()} ${fees.currency} (Technical/C.R.S.E). Includes boarding (${fees.items[0]?.amountFormatted}), tuition, PTA, health, ID card, and exam fees.`,
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Tuition & Fees',
            icon: 'bi-cash-stack',
            href: '#faq-q-fees-breakdown',
            sectionId: 'faq',
            keywords: [
                'fees',
                'tuition',
                'school fees',
                'cost',
                'price',
                'fcfa',
                '193000',
                '193,000',
                '200500',
                '200,500',
                'boarding fee',
                'registration fee',
                'pta',
                'practical fee',
                'installment',
                'bursar',
            ],
            basePriority: 20,
            action: { type: 'faq', faqId: 'faq-q-fees-breakdown' },
        },
        {
            id: 'core-opsec-banking',
            title: `Fee Payment Instructions — ${fees.banking.institution} (Account ${fees.banking.accountNumber})`,
            summary: `Pay to Account Name "${fees.banking.accountName}", Account No. ${fees.banking.accountNumber} at ${fees.banking.branch}. ${fees.banking.receiptNotice}`,
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Official Banking',
            icon: 'bi-credit-card-2-front-fill',
            href: '#faq-q-bank-details',
            sectionId: 'faq',
            keywords: [
                'opsec',
                'opus securitatis',
                'microfinance',
                'bank',
                'account number',
                '100117',
                'nkwen',
                'bamenda',
                'payment',
                'teller',
                'receipt',
                'installment',
                'bursar',
            ],
            basePriority: 19,
            action: { type: 'faq', faqId: 'faq-q-bank-details' },
        },
        {
            id: 'core-admissions-first-cycle',
            title: `${admissions.firstCycle.name} Admission Requirements`,
            summary: `${admissions.firstCycle.primaryRequirement} Required: ${admissions.firstCycle.requiredDocuments.join('; ')}. Interview: ${admissions.interview.dateDisplay} at ${admissions.interview.time}.`,
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Admissions Policy',
            icon: 'bi-person-plus-fill',
            href: '#faq-q-form1-requirements',
            sectionId: 'faq',
            keywords: [
                'admission',
                'apply',
                'enroll',
                'enrolment',
                'form 1',
                'form one',
                'first cycle',
                'common entrance',
                'birth certificate',
                'progress card',
                'transfer certificate',
                'interview',
                'august',
            ],
            basePriority: 19,
            action: { type: 'faq', faqId: 'faq-q-form1-requirements' },
        },
        {
            id: 'core-admissions-second-cycle',
            title: `${admissions.secondCycle.name} Entry Criteria`,
            summary: `${admissions.secondCycle.primaryRequirement} Required: ${admissions.secondCycle.requiredDocuments.join('; ')}. Streams: ${programs.grammarStreams.join(', ')}.`,
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Admissions Policy',
            icon: 'bi-journal-check',
            href: '#faq-q-lower6-requirements',
            sectionId: 'faq',
            keywords: [
                'lower sixth',
                'upper sixth',
                'second cycle',
                'high school',
                'a-level',
                'gce ordinary level',
                '4 subjects',
                'four papers',
                'application letter',
                'science',
                'arts',
                'commercial',
            ],
            basePriority: 18,
            action: { type: 'faq', faqId: 'faq-q-lower6-requirements' },
        },
        {
            id: 'core-grammar-academics',
            title: 'Grammar Academic Programmes — Arts, Science & Commercial (Forms 1–Upper Sixth)',
            summary: `${programs.grammarFirstCycle} ${programs.grammarSecondCycle} Streams offered: ${programs.grammarStreams.join(', ')}.`,
            category: 'academics',
            categoryLabel: 'Academics',
            sourceLabel: 'Academic Section',
            icon: 'bi-mortarboard-fill',
            href: '#academics',
            sectionId: 'academics',
            keywords: [
                'academics',
                'curriculum',
                'subjects',
                'grammar',
                'arts',
                'science',
                'commercial',
                'ordinary level',
                'advanced level',
                'gce',
                'forms 1 to 5',
                'sixth form',
            ],
            basePriority: 17,
            action: { type: 'scroll', targetSelector: '#academics' },
        },
        {
            id: 'core-gce-results',
            title: '2026 GCE Examination Results & Academic Performance',
            summary: 'Official Cameroon GCE Board 2026 performance highlights featuring a historic 100% pass rate at Ordinary Level and top scores across Science, Arts, and Commercial.',
            category: 'academics',
            categoryLabel: 'Academics',
            sourceLabel: 'GCE Results',
            icon: 'bi-award-fill',
            href: '#results',
            sectionId: 'results',
            keywords: [
                'gce',
                'results',
                '2026 results',
                '100%',
                'pass rate',
                'ordinary level',
                'advanced level',
                'exam',
                'performance',
                'distinction',
            ],
            basePriority: 18,
            action: { type: 'scroll', targetSelector: '#results' },
        },
        {
            id: 'core-prospectus-handbook',
            title: 'Student Prospectus & Official 2026/2027 Handbook',
            summary: 'Complete downloadable prospectus covering school history, regulations, uniform specifications, prohibited items, fee breakdowns, and academic pathways.',
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Prospectus Document',
            icon: 'bi-file-earmark-pdf-fill',
            href: '/prospectus.html',
            sectionId: 'academics',
            keywords: [
                'prospectus',
                'handbook',
                'pdf',
                'download',
                'rules',
                'regulations',
                'brochure',
                'vestiary',
                'requirements list',
            ],
            basePriority: 16,
            action: { type: 'navigate', url: '/prospectus.html' },
        },
        {
            id: 'core-uniform-discipline',
            title: 'School Uniforms, Dress Code, Discipline & Prohibited Items',
            summary: `Daily uniform: ${discipline.uniform.daily} Sports houses: ${discipline.uniform.sports} Phones and electric appliances are strictly prohibited.`,
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Campus Code',
            icon: 'bi-shield-check',
            href: '/prospectus.html#uniform-apparel',
            sectionId: 'faq',
            keywords: [
                'uniform',
                'dress code',
                'sky blue shirt',
                'navy blue',
                'sandals',
                'phones prohibited',
                'smartphones',
                'prohibited items',
                'discipline',
                'rules',
                'house colors',
                'champagnat',
            ],
            basePriority: 15,
            action: { type: 'faq', faqId: 'faq-q-prohibited-items' },
        },
        {
            id: 'core-visiting-healthcare',
            title: 'Boarding Visiting Sunday Hours, Infirmary & BEPHA Health Insurance',
            summary: `Visiting policy: ${campus.visitingPolicy.frequency} (${campus.visitingPolicy.hours}). Healthcare: ${campus.healthcare.infirmary} ${campus.healthcare.insurance}`,
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Boarding Life',
            icon: 'bi-heart-pulse-fill',
            href: '#faq-q-visiting-policy',
            sectionId: 'faq',
            keywords: [
                'visiting',
                'visiting sunday',
                'parents visit',
                'exit pass',
                'health',
                'infirmary',
                'nurse',
                'bepha',
                'insurance',
                'diet',
                'dining hall',
                'boarding',
            ],
            basePriority: 16,
            action: { type: 'faq', faqId: 'faq-q-visiting-policy' },
        },
        {
            id: 'core-location-contact',
            title: `Campus Location, Directions & Contact (${identity.contact.phoneFormatted})`,
            summary: `${identity.contact.postalAddress}. Phone/WhatsApp: ${identity.contact.phoneFormatted}. Email: ${identity.contact.email}. Interactive Mbengwi map & QR directions.`,
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Location & Contact',
            icon: 'bi-geo-alt-fill',
            href: '#location',
            sectionId: 'location',
            keywords: [
                'location',
                'address',
                'mbengwi',
                'momo',
                'bamenda',
                'directions',
                'map',
                'phone',
                'whatsapp',
                'call',
                'email',
                'contact',
                'p.o. box 23',
                '682760271',
            ],
            basePriority: 17,
            action: { type: 'scroll', targetSelector: '#location' },
        },
        {
            id: 'core-enquiry-action',
            title: 'Send Admissions Enquiry or Direct Message to Administration',
            summary: 'Open the official SJCCC Admissions & General Enquiry modal to contact the school administration via email or WhatsApp.',
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Direct Enquiry',
            icon: 'bi-envelope-paper-fill',
            href: '#enquiryModal',
            sectionId: 'contact',
            keywords: [
                'enquiry',
                'inquiry',
                'message',
                'ask administration',
                'contact form',
                'whatsapp',
                'talk to principal',
                'admissions office',
            ],
            basePriority: 14,
            action: { type: 'enquiry' },
        },
        {
            id: 'core-past-announcements',
            title: 'Official Circulars & Historical School Announcements Archive',
            summary: 'Browse all archived official circulars, admission bulletins, GCE examination returns, and campus notices.',
            category: 'dates-news',
            categoryLabel: 'Dates & News',
            sourceLabel: 'Announcements Archive',
            icon: 'bi-megaphone-fill',
            href: '#pastAnnouncementsModal',
            sectionId: 'news-events',
            keywords: [
                'announcements',
                'notices',
                'circulars',
                'archive',
                'bulletins',
                'past announcements',
            ],
            basePriority: 13,
            action: { type: 'past-announcements' },
        },
    ];
}

function buildTechnicalDepartmentItems(): SearchIndexItem[] {
    return SJCCC_KNOWLEDGE.programs.technicalDepartments.map((dept) => ({
        id: `tech-${dept.id}`,
        title: `Technical Trade: ${dept.fullName}`,
        summary: `${dept.description} Offered in the First Cycle Technical Section (Forms 1–3) at SJCCC Mbengwi.`,
        category: 'academics',
        categoryLabel: 'Academics',
        sourceLabel: `Technical Dept · ${dept.code}`,
        icon: 'bi-tools',
        href: '#academics',
        sectionId: 'academics',
        keywords: [
            'technical',
            'vocational',
            'trade',
            'workshop',
            dept.code.toLowerCase(),
            dept.name.toLowerCase(),
            dept.id.toLowerCase(),
            'practical',
            'forms 1 to 3',
        ],
        basePriority: 15,
        action: { type: 'scroll', targetSelector: '#academics' },
    }));
}

function buildScheduleItems(): SearchIndexItem[] {
    return SJCCC_KNOWLEDGE.schedule.milestones.map((milestone) => ({
        id: `date-${milestone.id}`,
        title: `${milestone.title} (${milestone.dateDisplay})`,
        summary: milestone.description,
        category: 'dates-news',
        categoryLabel: 'Dates & News',
        sourceLabel: '2026/2027 Calendar',
        icon: milestone.category === 'exam'
            ? 'bi-pencil-square'
            : milestone.category === 'resumption'
                ? 'bi-door-open-fill'
                : milestone.category === 'break'
                    ? 'bi-calendar2-week'
                    : 'bi-calendar-check-fill',
        href: `#${milestone.id}`,
        sectionId: 'schoolDatesSection',
        keywords: [
            'calendar',
            'date',
            'dates',
            'schedule',
            'milestone',
            '2026',
            '2027',
            milestone.category,
            milestone.dateDisplay.toLowerCase(),
            milestone.startDateISO,
        ],
        basePriority: milestone.isKeyMilestone ? 15 : 10,
        action: { type: 'scroll', targetSelector: `#${milestone.id}` },
    }));
}

function buildNewsItems(): SearchIndexItem[] {
    return NEWS_STORIES.map((story) => ({
        id: `news-${story.id}`,
        title: story.title,
        summary: `${story.date} — ${story.summary}`,
        category: 'dates-news',
        categoryLabel: 'Dates & News',
        sourceLabel: `News · ${story.category}`,
        icon: 'bi-newspaper',
        href: '#news-events',
        sectionId: 'news-events',
        keywords: [
            'news',
            'story',
            'event',
            'update',
            story.category.toLowerCase(),
            story.date.toLowerCase(),
            story.slug.replace(/-/g, ' '),
            ...(story.keyTakeaway ? [story.keyTakeaway.toLowerCase()] : []),
        ],
        basePriority: story.featured ? 15 : 11,
        action: { type: 'news-story', storyId: story.id },
    }));
}

function buildNoticeItems(): SearchIndexItem[] {
    return PAST_ANNOUNCEMENTS.map((notice) => ({
        id: `notice-${notice.id}`,
        title: `${notice.title} (${notice.date})`,
        summary: notice.summary,
        category: notice.category === 'admissions' ? 'admissions-fees' : 'dates-news',
        categoryLabel: notice.category === 'admissions' ? 'Fees & Admissions' : 'Dates & News',
        sourceLabel: `Notice · ${notice.badge}`,
        icon: 'bi-bell-fill',
        href: notice.linkHref || '#news-events',
        sectionId: 'news-events',
        keywords: [
            'announcement',
            'notice',
            'circular',
            notice.badge.toLowerCase(),
            notice.category.toLowerCase(),
            notice.priority.toLowerCase(),
            notice.date.toLowerCase(),
            notice.details.toLowerCase(),
        ],
        basePriority: notice.isPinned ? 13 : 9,
        action: { type: 'past-announcements' },
    }));
}

function buildCampusZoneItems(): SearchIndexItem[] {
    return CAMPUS_ZONES.map((zone) => ({
        id: `zone-${zone.id}`,
        title: `${zone.title} (${zone.category})`,
        summary: `${zone.tagline}. ${zone.description} Hours: ${zone.hours}.`,
        category: 'campus-faq',
        categoryLabel: 'Campus & FAQ',
        sourceLabel: 'Virtual Campus Map',
        icon: zone.icon || 'bi-map-fill',
        href: '#campusMapSection',
        sectionId: 'campusMapSection',
        keywords: [
            'campus',
            'map',
            'facility',
            'facilities',
            'building',
            zone.category.toLowerCase(),
            zone.headOfArea.toLowerCase(),
            ...zone.amenities.map((a) => a.toLowerCase()),
        ],
        basePriority: 14,
        action: { type: 'campus-zone', zoneId: zone.id },
    }));
}

function buildFaqItems(): SearchIndexItem[] {
    return FAQ_ITEMS.map((faq) => ({
        id: `faq-${faq.id}`,
        title: faq.question,
        summary: faq.jsonLdAnswer,
        category: faq.category === 'boarding' ? 'campus-faq' : 'admissions-fees',
        categoryLabel: faq.category === 'boarding' ? 'Campus & FAQ' : 'Fees & Admissions',
        sourceLabel: `FAQ · ${faq.categoryTag}`,
        icon: faq.categoryIcon || 'bi-question-circle-fill',
        href: `#${faq.id}`,
        sectionId: 'faq',
        keywords: [
            'faq',
            'question',
            faq.category.toLowerCase(),
            faq.categoryTag.toLowerCase(),
            faq.jsonLdAnswer.toLowerCase(),
        ],
        basePriority: 14,
        action: { type: 'faq', faqId: faq.id },
    }));
}

function buildTestimonialItems(): SearchIndexItem[] {
    return TESTIMONIALS_DATA.map((item) => ({
        id: `voice-${item.id}`,
        title: `${item.name} — ${item.highlight}`,
        summary: `${item.role} (${item.yearOrClass}): "${item.quote}"`,
        category: 'campus-faq',
        categoryLabel: 'Campus & FAQ',
        sourceLabel: `Voices · ${item.categoryLabel}`,
        icon: 'bi-chat-quote-fill',
        href: '#testimonials',
        sectionId: 'testimonials',
        keywords: [
            'testimonial',
            'voices',
            'community',
            item.category.toLowerCase(),
            item.virtue.toLowerCase(),
            item.yearOrClass.toLowerCase(),
            item.fullStory.toLowerCase(),
        ],
        basePriority: 8,
        action: { type: 'scroll', targetSelector: '#testimonials' },
    }));
}

function buildProspectusSectionItems(): SearchIndexItem[] {
    const { identity, fees, programs } = SJCCC_KNOWLEDGE;

    return [
        {
            id: 'prospectus-fees-schedule',
            title: 'Fees Schedule & Interactive Total Estimator (193,000 FCFA Baseline)',
            summary: '1st & 2nd Cycle breakdown in FCFA: Boarding 112,000, Tuition 63,000, Registration 5,000, Health 5,000, Exam 4,000, PTA 3,000, ID Card 1,000, C.R.S.E 2,500, Practical 5,000. Interactive calculator included.',
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Fees Section',
            icon: 'bi-cash-stack',
            href: '#fees-structure',
            sectionId: 'fees-structure',
            keywords: [
                'fees',
                'tuition',
                'school fees',
                'boarding',
                'fcfa',
                '193000',
                '112000',
                '63000',
                'crse',
                'practical',
                'pta',
                'estimator',
                'calculator',
                'cycle',
                'form five',
                'upper sixth',
                'deadline',
            ],
            basePriority: 22,
            action: { type: 'scroll', targetSelector: '#fees-structure' },
        },
        {
            id: 'prospectus-opsec-banking',
            title: `Bank Payment Instructions — ${fees.banking.institution} (Account ${fees.banking.accountNumber})`,
            summary: `All fees must be deposited at OPUS SECURITATIS (OPSEC) Microfinance, Account No: 100117 (St. Joseph Cath. Col Mbengwi), All Saints Business Center, Mile 2 Nkwen. No cash is accepted in the college.`,
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Bank Payment',
            icon: 'bi-credit-card-2-front-fill',
            href: '#fees-structure',
            sectionId: 'fees-structure',
            keywords: [
                'opsec',
                'opus securitatis',
                'microfinance',
                'bank',
                'account 100117',
                'nkwen',
                'no cash',
                'payment',
                'deposit',
            ],
            basePriority: 21,
            action: { type: 'scroll', targetSelector: '#fees-structure' },
        },
        {
            id: 'prospectus-departments-entry',
            title: 'Departments & Entry Requirements (First Cycle & Second Cycle)',
            summary: 'First Cycle requires Common Entrance pass, birth certificate, progress card, and transfer certificate. Second Cycle requires 4 GCE O/L subjects, birth certificate, O/L slip, and handwritten application. Offers O/L & A/L Grammar (Arts/Science).',
            category: 'academics',
            categoryLabel: 'Academics',
            sourceLabel: 'Departments & Entry',
            icon: 'bi-mortarboard-fill',
            href: '#departments-entry',
            sectionId: 'departments-entry',
            keywords: [
                'departments',
                'entry requirements',
                'admission',
                'first cycle',
                'second cycle',
                'common entrance',
                'form 1',
                'lower sixth',
                'gce',
                'grammar',
                'arts',
                'science',
                'transfer certificate',
                'birth certificate',
            ],
            basePriority: 20,
            action: { type: 'scroll', targetSelector: '#departments-entry' },
        },
        ...programs.technicalDepartments.map((dept) => ({
            id: `prospectus-tech-${dept.id}`,
            title: `Technical Department (Forms 1–3): ${dept.fullName}`,
            summary: `${dept.description} Part of SJCCC Technical Departments alongside Building Construction (CE-BC), Fashion Design (FE), Electrical Power System (EPS), Automobile Repair Mechanics (ARM), and Home Economics (HEc).`,
            category: 'academics' as const,
            categoryLabel: 'Academics',
            sourceLabel: `Technical Dept · ${dept.code}`,
            icon: 'bi-tools',
            href: '#departments-entry',
            sectionId: 'departments-entry',
            keywords: [
                'technical',
                'vocational',
                'trade',
                dept.code.toLowerCase(),
                dept.name.toLowerCase(),
                dept.id.toLowerCase(),
                'forms 1-3',
            ],
            basePriority: 16,
            action: { type: 'scroll' as const, targetSelector: '#departments-entry' },
        })),
        {
            id: 'prospectus-books-stationery',
            title: 'Books & Stationery Requirements (Exercise Books & Ledgers)',
            summary: 'Writing materials: blue, black, red pens, pencils, sharpeners, erasers, rulers. Form 1 & 2: 80 leaves exercise books. Form 3–Upper Sixth: at least 2 (600 type) ledgers per subject.',
            category: 'academics',
            categoryLabel: 'Academics',
            sourceLabel: 'Books & Stationery',
            icon: 'bi-journal-bookmark-fill',
            href: '#books-stationery',
            sectionId: 'books-stationery',
            keywords: [
                'books',
                'textbooks',
                'exercise books',
                '80 leaves',
                'ledgers',
                '600 type',
                'stationery',
                'pens',
                'pencils',
                'rulers',
                'erasers',
                'writing materials',
            ],
            basePriority: 18,
            action: { type: 'scroll', targetSelector: '#books-stationery' },
        },
        {
            id: 'prospectus-uniform-apparel',
            title: 'Uniform & Apparel — Boys, Girls, Official Brown Sandals & Sportswear',
            summary: 'Boys: 2 trousers, 2 white short-sleeve shirts, blue/white pullover. Girls: 2 navy blue pleated skirts, 2 square-neck white blouses. Official daily shoes: brown sandals; Sunday black shoes; house-colour sportswear & football boots.',
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Uniform & Apparel',
            icon: 'bi-person-badge-fill',
            href: '#uniform-apparel',
            sectionId: 'uniform-apparel',
            keywords: [
                'uniform',
                'apparel',
                'boys',
                'girls',
                'trousers',
                'skirts',
                'navy blue',
                'blouses',
                'shirts',
                'pullover',
                'compound wear',
                'brown sandals',
                'black shoes',
                'sports wear',
                'tennis shoes',
                'football boots',
            ],
            basePriority: 19,
            action: { type: 'scroll', targetSelector: '#uniform-apparel' },
        },
        {
            id: 'prospectus-boarding-toiletry',
            title: 'Boarding & Toiletry Equipment Checklist',
            summary: 'Thick blanket, mattress (1.90 x 70cm; Form 1 plastic cover mandatory), blue/green bed sheets, pillow, towels, bucket, umbrella/raincoat, torchlight, watch, padlock, cutlery set, pyjamas, toilet tissue, soap, sanitary pads, water flask, socks.',
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Boarding Checklist',
            icon: 'bi-house-heart-fill',
            href: '#boarding-toiletry',
            sectionId: 'boarding-toiletry',
            keywords: [
                'boarding',
                'dormitory',
                'toiletry',
                'mattress',
                'blanket',
                'bed sheets',
                'pillow',
                'bucket',
                'padlock',
                'cutlery',
                'plates',
                'spoons',
                'torchlight',
                'pyjamas',
                'soap',
                'sanitary pads',
                'socks',
                'black belt',
                'water flask',
            ],
            basePriority: 19,
            action: { type: 'scroll', targetSelector: '#boarding-toiletry' },
        },
        {
            id: 'prospectus-prohibited-items',
            title: 'School Rules — Strictly Prohibited Items & Discipline',
            summary: 'Confiscated & severely punished: cell phones, electric irons, radios, digital cameras, cooked food, garri, contraceptives, cigarettes, CDs, make-up, necklaces, jewelry, wrong uniforms/shoes. No scaling fences or breaking bounds.',
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'School Rules',
            icon: 'bi-shield-exclamation',
            href: '#school-rules',
            sectionId: 'school-rules',
            keywords: [
                'prohibited',
                'banned',
                'confiscated',
                'cell phones',
                'electrical appliances',
                'iron',
                'radios',
                'garri',
                'cigarettes',
                'jewelry',
                'makeup',
                'rules',
                'discipline',
                'haircut',
            ],
            basePriority: 18,
            action: { type: 'scroll', targetSelector: '#school-rules' },
        },
        {
            id: 'prospectus-parents-guide',
            title: 'Parents & Guardians Guide — Visiting Days, Guardianship & Exits',
            summary: 'Visiting days occur once a term (9:00 AM Holy Mass to 4:30 PM) for parents/immediate guardians only. Unscheduled visits prohibited. Non-Bamenda parents must provide a guardian in Mbengwi or Bamenda. Exits granted only for immediate family funerals.',
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Parents Guide',
            icon: 'bi-people-fill',
            href: '#school-rules',
            sectionId: 'school-rules',
            keywords: [
                'parents',
                'guardians',
                'visiting days',
                'holy mass',
                '4:30pm',
                'unscheduled visits',
                'exit',
                'mbengwi',
                'bamenda',
                'food from home',
            ],
            basePriority: 17,
            action: { type: 'scroll', targetSelector: '#school-rules' },
        },
        {
            id: 'prospectus-health-bepha',
            title: 'Health, Infirmary & BEPHA Mutual Health Scheme',
            summary: 'College has a nurse and infirmary; serious cases are referred to hospital. Students are registered in BEPHA (Catholic mutual health scheme). Students on a special diet shall not be admitted.',
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Health & Finance',
            icon: 'bi-heart-pulse-fill',
            href: '#health-finance',
            sectionId: 'health-finance',
            keywords: [
                'health',
                'nurse',
                'infirmary',
                'hospital',
                'bepha',
                'medical',
                'insurance',
                'special diet',
                'hygiene',
            ],
            basePriority: 17,
            action: { type: 'scroll', targetSelector: '#health-finance' },
        },
        {
            id: 'prospectus-pocket-money-labour',
            title: 'Pocket Money (Max 25,000 FCFA/Term) & Manual Labour Equipment',
            summary: 'All pocket money must be deposited with the bursar (none kept in dormitory/classroom; max 25,000 FCFA per term). New students pay 1,500 frs for manual labour equipment (floor rag, brooms, cutlasses, hoes).',
            category: 'admissions-fees',
            categoryLabel: 'Fees & Admissions',
            sourceLabel: 'Finance & Labour',
            icon: 'bi-wallet2',
            href: '#health-finance',
            sectionId: 'health-finance',
            keywords: [
                'pocket money',
                'allowance',
                'bursar',
                '25000',
                'manual labour',
                '1500',
                'floor rag',
                'brooms',
                'cutlasses',
                'hoes',
            ],
            basePriority: 17,
            action: { type: 'scroll', targetSelector: '#health-finance' },
        },
        {
            id: 'prospectus-about',
            title: `About SJCCC — History, Ownership & Admissions Ethos`,
            summary: `${identity.name} Mbengwi, founded 28th May 1999, owned by the Archdiocese of Bamenda (formerly Marist Brothers). Co-educational boarding school offering Christian and quality education.`,
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'About SJCCC',
            icon: 'bi-bank2',
            href: '#about-sjccc',
            sectionId: 'about-sjccc',
            keywords: [
                'about',
                'preamble',
                'ownership',
                '1999',
                'archdiocese of bamenda',
                'marist brothers',
                'christian education',
                'honesty',
                'motto',
                'edificamus regnum dei',
            ],
            basePriority: 15,
            action: { type: 'scroll', targetSelector: '#about-sjccc' },
        },
        {
            id: 'prospectus-important-dates',
            title: 'Important Dates — Form 1 Interview (4th August 2026) & Re-opening',
            summary: `Form 1 interview: Tuesday, 4th August 2026 at 9:00 AM. Tentative re-opening dates communicated to parents in advance. Signed by ${identity.principalName}, Principal.`,
            category: 'dates-news',
            categoryLabel: 'Dates & News',
            sourceLabel: 'Important Dates',
            icon: 'bi-calendar-event-fill',
            href: '#important-dates',
            sectionId: 'important-dates',
            keywords: [
                'important dates',
                'form 1 interview',
                'august 4',
                '2026',
                '9:00 am',
                're-opening',
                'reopening',
                'principal',
                'gael kenne',
            ],
            basePriority: 18,
            action: { type: 'scroll', targetSelector: '#important-dates' },
        },
        {
            id: 'prospectus-contact-notices',
            title: `Contact Admissions, GPS Directions & Statement of Account Notice`,
            summary: `Phone/WhatsApp: ${identity.contact.phoneFormatted} / +237 672 829 014. Email: ${identity.contact.email}. P.O. Box 23, Mbengwi, MOMO. Do not give school fees to children. Statement of Account issued end of First Term.`,
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Contact & Notices',
            icon: 'bi-geo-alt-fill',
            href: '#contact-notices',
            sectionId: 'contact-notices',
            keywords: [
                'contact',
                'phone',
                'whatsapp',
                'email',
                '682760271',
                '672829014',
                'directions',
                'coordinates',
                'mbengwi',
                'statement of account',
                'caution',
                'first term',
            ],
            basePriority: 16,
            action: { type: 'scroll', targetSelector: '#contact-notices' },
        },
        {
            id: 'prospectus-home-site',
            title: 'Return to SJCCC Homepage — Virtual Campus Map, News & Results',
            summary: 'Navigate back to the main SJCCC Mbengwi website for the interactive campus map, 2026 GCE results, news bulletins, and enquiry portal.',
            category: 'campus-faq',
            categoryLabel: 'Campus & FAQ',
            sourceLabel: 'Main Website',
            icon: 'bi-house-door-fill',
            href: '/',
            sectionId: 'about-sjccc',
            keywords: ['home', 'homepage', 'main site', 'campus map', 'website', 'news', 'results'],
            basePriority: 10,
            action: { type: 'navigate', url: '/' },
        },
    ];
}

/**
 * Returns the complete cached list of searchable entries for the requested scope.
 */
export function getAllSearchItems(scope: SearchScope = 'home'): readonly SearchIndexItem[] {
    if (scope === 'prospectus') {
        if (cachedProspectusIndex) return cachedProspectusIndex;
        cachedProspectusIndex = buildProspectusSectionItems();
        return cachedProspectusIndex;
    }

    if (cachedHomeIndex) return cachedHomeIndex;
    cachedHomeIndex = [
        ...buildCoreSectionItems(),
        ...buildTechnicalDepartmentItems(),
        ...buildFaqItems(),
        ...buildCampusZoneItems(),
        ...buildScheduleItems(),
        ...buildNewsItems(),
        ...buildNoticeItems(),
        ...buildTestimonialItems(),
    ];
    return cachedHomeIndex;
}

function getIndexedRecords(scope: SearchScope = 'home'): readonly IndexedItemRecord[] {
    if (scope === 'prospectus') {
        if (!cachedProspectusRecords) {
            cachedProspectusRecords = getAllSearchItems('prospectus').map(buildIndexedRecord);
        }
        return cachedProspectusRecords;
    }

    if (!cachedHomeRecords) {
        cachedHomeRecords = getAllSearchItems('home').map(buildIndexedRecord);
    }
    return cachedHomeRecords;
}

/**
 * Normalizes and tokenizes a user search string into clean lowercase query terms.
 */
export function tokenizeSearchQuery(query: string): string[] {
    const cleaned = query
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s/-]+/gu, ' ')
        .replace(/\s+/g, ' ');

    if (!cleaned) return [];
    return Array.from(new Set(cleaned.split(' ').filter((t) => t.length > 0)));
}

/**
 * Optimal string alignment / Damerau-Levenshtein distance with early threshold bailout.
 * Treats adjacent transpositions (e.g., "tuiton" vs "tuition") as edit distance 1.
 */
export function damerauLevenshtein(a: string, b: string, maxDist: number = 2): number {
    const lenA = a.length;
    const lenB = b.length;
    if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
    if (a === b) return 0;
    if (lenA === 0) return lenB;
    if (lenB === 0) return lenA;

    const dp: number[][] = Array.from({ length: lenA + 1 }, () => new Array<number>(lenB + 1).fill(0));
    for (let i = 0; i <= lenA; i++) dp[i][0] = i;
    for (let j = 0; j <= lenB; j++) dp[0][j] = j;

    for (let i = 1; i <= lenA; i++) {
        let rowMin = Infinity;
        for (let j = 1; j <= lenB; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            let best = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
            if (
                i > 1 &&
                j > 1 &&
                a[i - 1] === b[j - 2] &&
                a[i - 2] === b[j - 1]
            ) {
                best = Math.min(best, dp[i - 2][j - 2] + 1);
            }
            dp[i][j] = best;
            if (best < rowMin) rowMin = best;
        }
        if (rowMin > maxDist) return maxDist + 1;
    }

    return dp[lenA][lenB];
}

/**
 * Checks whether all characters of `needle` appear in order inside `haystack`
 * within a compact span (useful for partial abbreviations like "brdg" -> "boarding").
 */
function hasTightSubsequence(needle: string, haystack: string): boolean {
    if (needle.length < 4 || haystack.length <= needle.length) return false;
    let qi = 0;
    let firstIdx = -1;
    let lastIdx = -1;

    for (let hi = 0; hi < haystack.length && qi < needle.length; hi++) {
        if (haystack[hi] === needle[qi]) {
            if (firstIdx === -1) {
                if (hi > 2) return false;
                firstIdx = hi;
            }
            lastIdx = hi;
            qi++;
        }
    }

    if (qi !== needle.length) return false;
    const span = lastIdx - firstIdx + 1;
    return span <= needle.length * 2 + 1;
}

/**
 * Collects synonym terms for a single token (including prefix-based synonym lookup for partials >= 4 chars).
 */
export function getTokenSynonyms(token: string): readonly string[] {
    const direct = SYNONYM_LOOKUP.get(token);
    if (direct) return direct;

    if (token.length >= 4) {
        const prefixMatches = new Set<string>();
        for (const [key, peers] of SYNONYM_LOOKUP.entries()) {
            if (key.startsWith(token) && key.length - token.length <= 5) {
                prefixMatches.add(key);
                for (const peer of peers) {
                    prefixMatches.add(peer);
                }
            }
        }
        if (prefixMatches.size > 0) {
            return Array.from(prefixMatches);
        }
    }

    return [];
}

interface TokenMatchEvaluation {
    score: number;
    kind: MatchKind | null;
    matchedWords: string[];
}

function getAllowedEditDistance(tokenLength: number): number {
    if (tokenLength < 4) return 0;
    if (tokenLength <= 6) return 1;
    return 2;
}

function evaluateFuzzyWordMatch(token: string, words: readonly string[]): { dist: number; matchedWord: string } | null {
    const maxDist = getAllowedEditDistance(token.length);
    if (maxDist === 0) return null;

    let bestDist = maxDist + 1;
    let bestWord = '';

    for (const word of words) {
        if (word.length < 3) continue;
        // Skip very long compound tokens when comparing short query terms
        if (Math.abs(word.length - token.length) > maxDist) continue;
        const dist = damerauLevenshtein(token, word, maxDist);
        if (dist <= maxDist) {
            const maxLen = Math.max(token.length, word.length);
            const similarity = 1 - dist / maxLen;
            if (similarity >= 0.62 && dist < bestDist) {
                bestDist = dist;
                bestWord = word;
            }
        }
    }

    if (bestWord) {
        return { dist: bestDist, matchedWord: bestWord };
    }
    return null;
}

function evaluateSubsequenceMatch(token: string, words: readonly string[]): string | null {
    if (token.length < 4) return null;
    for (const word of words) {
        if (hasTightSubsequence(token, word)) {
            return word;
        }
    }
    return null;
}

function evaluateTokenAgainstRecord(token: string, record: IndexedItemRecord): TokenMatchEvaluation {
    // 1. Direct literal / substring match
    if (record.combinedCorpus.includes(token)) {
        let score = 0;
        if (record.titleLower.includes(token)) {
            score += 48;
            if (record.titleWords.includes(token)) score += 16;
            else if (record.titleLower.startsWith(token) || record.titleLower.includes(` ${token}`)) score += 12;
        }
        if (record.keywordsJoined.includes(token)) {
            score += 28;
            if (record.keywordWords.includes(token)) score += 8;
        }
        if (record.categoryLower.includes(token) || record.sourceLower.includes(token)) {
            score += 18;
        }
        if (record.summaryLower.includes(token)) {
            score += 14;
        }
        return {
            score: Math.max(score, 12),
            kind: 'exact',
            matchedWords: [token],
        };
    }

    // 2. Synonym expansion match
    const synonyms = getTokenSynonyms(token);
    if (synonyms.length > 0) {
        let bestSynScore = 0;
        const matchedSynWords = new Set<string>();

        for (const syn of synonyms) {
            if (!record.combinedCorpus.includes(syn)) continue;
            let s = 0;
            if (record.titleLower.includes(syn)) s += 38;
            if (record.keywordsJoined.includes(syn)) s += 26;
            if (record.categoryLower.includes(syn) || record.sourceLower.includes(syn)) s += 14;
            if (record.summaryLower.includes(syn)) s += 12;
            if (s > 0) {
                matchedSynWords.add(syn);
                if (s > bestSynScore) bestSynScore = s;
            }
        }

        if (bestSynScore > 0) {
            return {
                score: bestSynScore,
                kind: 'synonym',
                matchedWords: Array.from(matchedSynWords).slice(0, 4),
            };
        }
    }

    // 3. Fuzzy edit-distance typo tolerance (e.g. "bording" -> "boarding", "tuiton" -> "tuition")
    const titleFuzzy = evaluateFuzzyWordMatch(token, record.titleWords);
    const keywordFuzzy = evaluateFuzzyWordMatch(token, record.keywordWords);
    const metaFuzzy = evaluateFuzzyWordMatch(token, record.metaWords);
    const summaryFuzzy = evaluateFuzzyWordMatch(token, record.summaryWords);

    if (titleFuzzy || keywordFuzzy || metaFuzzy || summaryFuzzy) {
        let score = 0;
        const matched = new Set<string>();

        if (titleFuzzy) {
            score += titleFuzzy.dist === 1 ? 32 : 21;
            matched.add(titleFuzzy.matchedWord);
        }
        if (keywordFuzzy) {
            score += keywordFuzzy.dist === 1 ? 23 : 15;
            matched.add(keywordFuzzy.matchedWord);
        }
        if (metaFuzzy) {
            score += metaFuzzy.dist === 1 ? 14 : 9;
            matched.add(metaFuzzy.matchedWord);
        }
        if (summaryFuzzy) {
            score += summaryFuzzy.dist === 1 ? 12 : 7;
            matched.add(summaryFuzzy.matchedWord);
        }

        return {
            score,
            kind: 'fuzzy',
            matchedWords: Array.from(matched),
        };
    }

    // 4. Compact subsequence match (e.g. "opsc" -> "opsec", "brdg" -> "boarding")
    const titleSubseq = evaluateSubsequenceMatch(token, record.titleWords);
    const kwSubseq = evaluateSubsequenceMatch(token, record.keywordWords);
    if (titleSubseq || kwSubseq) {
        const matched = [titleSubseq, kwSubseq].filter((w): w is string => Boolean(w));
        return {
            score: (titleSubseq ? 16 : 0) + (kwSubseq ? 11 : 0),
            kind: 'fuzzy',
            matchedWords: Array.from(new Set(matched)),
        };
    }

    return { score: 0, kind: null, matchedWords: [] };
}

/**
 * Scores a single indexed record against raw query and tokenized terms using exact, synonym, and fuzzy matching.
 */
function scoreRecord(
    record: IndexedItemRecord,
    rawQuery: string,
    tokens: readonly string[]
): { score: number; matchedTerms: string[]; matchType: MatchKind } | null {
    if (tokens.length === 0) {
        return {
            score: record.item.basePriority,
            matchedTerms: [],
            matchType: 'exact',
        };
    }

    const filtered = tokens.filter((t) => !STOP_WORDS.has(t));
    const effectiveTokens = filtered.length > 0 ? filtered : tokens;

    const phrase = rawQuery.trim().toLowerCase();
    const phraseSynonyms = PHRASE_SYNONYMS[phrase] ?? [];

    let totalTokenScore = 0;
    let matchedTokenCount = 0;
    let hasSynonym = false;
    let hasFuzzy = false;
    const matchedTerms = new Set<string>();

    for (const token of effectiveTokens) {
        const evalRes = evaluateTokenAgainstRecord(token, record);
        if (evalRes.score > 0 && evalRes.kind) {
            matchedTokenCount++;
            totalTokenScore += evalRes.score;
            if (evalRes.kind === 'synonym') hasSynonym = true;
            if (evalRes.kind === 'fuzzy') hasFuzzy = true;
            for (const word of evalRes.matchedWords) {
                matchedTerms.add(word);
            }
        }
    }

    // Check multi-word phrase synonym matches (e.g., "pocket money" -> "allowance")
    let phraseBonus = 0;
    if (phrase.length >= 2) {
        if (record.titleLower === phrase) phraseBonus += 160;
        else if (record.titleLower.includes(phrase)) phraseBonus += 110;

        if (record.titleLower.startsWith(phrase)) phraseBonus += 45;
        if (record.summaryLower.includes(phrase)) phraseBonus += 30;
        if (record.keywordsJoined.includes(phrase)) phraseBonus += 40;

        for (const pSyn of phraseSynonyms) {
            if (record.combinedCorpus.includes(pSyn)) {
                phraseBonus += 55;
                hasSynonym = true;
                matchedTerms.add(pSyn);
            }
        }
    }

    // Require all effective tokens for short 1-2 word queries; >= 70% quorum for 3+ word queries
    const minRequired =
        effectiveTokens.length <= 2
            ? effectiveTokens.length
            : Math.ceil(effectiveTokens.length * 0.7);

    if (matchedTokenCount < minRequired && phraseBonus === 0) {
        return null;
    }

    const completenessBonus = matchedTokenCount === effectiveTokens.length ? 25 : 0;
    const matchType: MatchKind = hasFuzzy
        ? 'fuzzy'
        : hasSynonym
            ? 'synonym'
            : 'exact';

    return {
        score: record.item.basePriority + totalTokenScore + phraseBonus + completenessBonus,
        matchedTerms: Array.from(matchedTerms),
        matchType,
    };
}

/**
 * Searches the site index (homepage or prospectus) with exact, partial, synonym, and fuzzy matching.
 * Returns ranked matches along with per-category counts for the current query.
 */
export function searchSite(
    query: string,
    category: SearchCategory = 'all',
    scope: SearchScope = 'home'
): {
    matches: SearchResultMatch[];
    countsByCategory: Record<SearchCategory, number>;
    tokens: string[];
    expandedTerms: string[];
} {
    const records = getIndexedRecords(scope);
    const tokens = tokenizeSearchQuery(query);

    const countsByCategory: Record<SearchCategory, number> = {
        all: 0,
        academics: 0,
        'admissions-fees': 0,
        'dates-news': 0,
        'campus-faq': 0,
    };

    const allScored: SearchResultMatch[] = [];
    const expandedSet = new Set<string>();

    for (const record of records) {
        const result = scoreRecord(record, query, tokens);
        if (result) {
            countsByCategory.all += 1;
            countsByCategory[record.item.category] += 1;
            for (const term of result.matchedTerms) {
                if (term.length >= 3) {
                    expandedSet.add(term);
                }
            }
            if (category === 'all' || record.item.category === category) {
                allScored.push({
                    item: record.item,
                    score: result.score,
                    matchedTerms: result.matchedTerms,
                    matchType: result.matchType,
                });
            }
        }
    }

    allScored.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.item.title.localeCompare(b.item.title);
    });

    return {
        matches: allScored,
        countsByCategory,
        tokens,
        expandedTerms: Array.from(expandedSet),
    };
}

function scoreSuggestionCandidate(candidate: string, trimmed: string, searchTerms: readonly string[]): number {
    const lower = candidate.toLowerCase();
    let score = 0;

    if (lower === trimmed) score += 120;
    else if (lower.startsWith(trimmed)) score += 90;
    else if (lower.includes(trimmed)) score += 60;

    for (const token of searchTerms) {
        if (lower === token) {
            score += 56;
            continue;
        }
        if (lower.startsWith(token)) {
            score += 48;
            continue;
        }
        if (lower.includes(token)) {
            score += 30;
            continue;
        }

        // Check synonym alignment
        const synonyms = getTokenSynonyms(token);
        if (synonyms.some((syn) => lower.includes(syn))) {
            score += 24;
            continue;
        }

        // Check fuzzy edit distance against words in candidate
        const words = extractNormalizedWords(lower);
        const fuzzy = evaluateFuzzyWordMatch(token, words);
        if (fuzzy) {
            score += fuzzy.dist === 1 ? 26 : 16;
        } else if (evaluateSubsequenceMatch(token, words)) {
            score += 14;
        }
    }

    return score;
}

/**
 * Generates real-time search suggestions (popular categories plus fuzzy & synonym
 * keyword completions) as the user types.
 */
export function getLiveSearchSuggestions(
    rawQuery: string,
    limit: number = 8,
    scope: SearchScope = 'home'
): SearchSuggestion[] {
    const trimmed = rawQuery.trim().toLowerCase();
    const categoryDefs =
        scope === 'prospectus' ? PROSPECTUS_SUGGESTION_CATEGORIES : POPULAR_SUGGESTION_CATEGORIES;
    const popularTerms =
        scope === 'prospectus' ? PROSPECTUS_POPULAR_SEARCH_TERMS : POPULAR_SEARCH_TERMS;

    if (!trimmed) {
        return categoryDefs.slice(0, limit).map((cat) => ({
            id: cat.id,
            label: cat.label,
            kind: 'category' as const,
            category: cat.category,
            query: cat.query,
            icon: cat.icon,
        }));
    }

    const tokens = tokenizeSearchQuery(trimmed);
    const searchTerms = tokens.length > 0 ? tokens : [trimmed];
    const results: SearchSuggestion[] = [];
    const seenLabels = new Set<string>();

    const pushSuggestion = (suggestion: SearchSuggestion) => {
        const key = suggestion.label.toLowerCase();
        if (seenLabels.has(key) || results.length >= limit) return;
        seenLabels.add(key);
        results.push(suggestion);
    };

    // 1. Score and rank popular categories using exact, prefix, synonym, and fuzzy matching
    const scoredCategories = categoryDefs.map((cat, idx) => {
        let score = scoreSuggestionCandidate(cat.label, trimmed, searchTerms);

        for (const kw of cat.keywords) {
            const kwScore = scoreSuggestionCandidate(kw, trimmed, searchTerms);
            if (kwScore > 0) {
                score = Math.max(score, Math.round(kwScore * 0.72));
            }
        }

        return { cat, score, idx };
    });

    const matchedCategories = scoredCategories
        .filter((entry) => entry.score > 0)
        .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));

    for (const { cat } of matchedCategories) {
        pushSuggestion({
            id: cat.id,
            label: cat.label,
            kind: 'category',
            category: cat.category,
            query: cat.query,
            icon: cat.icon,
        });
    }

    // 2. Add matching keyword completions from popular topics (including fuzzy & synonym matches)
    const scoredPopularTerms = popularTerms
        .map((term, idx) => ({
            term,
            score: scoreSuggestionCandidate(term, trimmed, searchTerms),
            idx,
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));

    for (const { term } of scoredPopularTerms) {
        pushSuggestion({
            id: `kw-${term.toLowerCase().replace(/\s+/g, '-')}`,
            label: term,
            kind: 'keyword',
            category: 'all',
            query: term,
            icon: 'bi-search',
        });
    }

    // 3. Surface keyword completions from top fuzzy/synonym-matched index items
    if (results.length < limit) {
        const { matches } = searchSite(trimmed, 'all', scope);
        for (const { item, matchedTerms } of matches) {
            if (results.length >= limit) break;
            for (const kw of item.keywords) {
                const kwClean = kw.trim();
                const kwLower = kwClean.toLowerCase();
                const matchesTypedOrExpanded =
                    searchTerms.some((t) => kwLower.startsWith(t)) ||
                    (matchedTerms ?? []).some((mt) => kwLower.includes(mt));
                if (kwClean.length >= 3 && kwClean.length <= 28 && matchesTypedOrExpanded) {
                    const formattedLabel = kwClean.replace(/\b\w/g, (ch) => ch.toUpperCase());
                    pushSuggestion({
                        id: `idx-${item.id}-${kwLower.replace(/\s+/g, '-')}`,
                        label: formattedLabel,
                        kind: 'keyword',
                        category: item.category,
                        query: kwClean,
                        icon: item.icon,
                    });
                }
                if (results.length >= limit) break;
            }
        }
    }

    // 4. Keep core popular categories accessible if room remains
    if (results.length < Math.min(limit, 5)) {
        for (const cat of categoryDefs) {
            if (results.length >= limit) break;
            pushSuggestion({
                id: cat.id,
                label: cat.label,
                kind: 'category',
                category: cat.category,
                query: cat.query,
                icon: cat.icon,
            });
        }
    }

    return results;
}
