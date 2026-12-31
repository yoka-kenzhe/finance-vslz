// Schema v3 definitions, institution metadata, default categories, rules, and v2->v3 migration.
import { FALLBACK_RATES, toPLN } from '../currencyService';

export const uid = () =>
    Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const monthKey = (d = new Date()) => {
    const dt = d instanceof Date ? d : new Date(d);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

export const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const monthLabel = (key, opts = { month: 'short', year: 'numeric' }) => {
    if (!key || !key.includes('-')) return key || '';
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', opts);
};

/** Compact label for category chips: "Personal · Aya" -> "Aya", "Health & Pharmacy" -> "Health". */
export const shortCategoryLabel = (label = '') => {
    if (label.includes('·')) return label.split('·').pop().trim();
    if (label.includes('&')) return label.split('&')[0].trim();
    return label.trim();
};

export const OWNERS = ['Shared', 'Yernar', 'Aya'];

export const INSTITUTIONS = {
    pko: { id: 'pko', name: 'PKO BP', short: 'PKO', country: 'PL', defaultCurrency: 'PLN', color: '#2563eb', formatHint: 'iPKO CSV' },
    millennium: { id: 'millennium', name: 'Bank Millennium', short: 'ML', country: 'PL', defaultCurrency: 'PLN', color: '#db2777', formatHint: 'Millenet CSV' },
    pekao: { id: 'pekao', name: 'Bank Pekao', short: 'PK', country: 'PL', defaultCurrency: 'PLN', color: '#dc2626', formatHint: 'Pekao24 CSV' },
    kaspi: { id: 'kaspi', name: 'Kaspi Bank', short: 'KS', country: 'KZ', defaultCurrency: 'KZT', color: '#ef4444', formatHint: 'Kaspi PDF / CSV' },
    freedom: { id: 'freedom', name: 'Freedom Bank', short: 'FR', country: 'KZ', defaultCurrency: 'USD', color: '#16a34a', formatHint: 'Freedom XLSX / PDF' },
    ibkr: { id: 'ibkr', name: 'IBKR', short: 'IB', country: 'INTL', defaultCurrency: 'USD', color: '#64748b', formatHint: 'Flex XML / CSV' },
    other: { id: 'other', name: 'Other / Manual', short: 'OT', country: 'INTL', defaultCurrency: 'PLN', color: '#8b5cf6', formatHint: 'Manual / CSV' },
};

export const ACCOUNT_TYPES = {
    everyday: { label: 'Everyday', hint: 'Checking & daily cards', goal: false, liquid: true },
    savings: { label: 'Savings', hint: 'Deposits & sinking funds', goal: true, liquid: true },
    investments: { label: 'Investments', hint: 'IBKR, ETFs, stocks', goal: true, liquid: true },
    equity: { label: 'Equity / RSU', hint: 'RSUs, startup equity, angel bets', goal: true, liquid: false },
    cash: { label: 'Cash', hint: 'Physical cash', goal: true, liquid: true },
    crypto: { label: 'Crypto', hint: 'Wallets & exchanges', goal: true, liquid: true },
    property: { label: 'Property', hint: 'Real estate (illiquid)', goal: true, liquid: false },
};

export const TYPE_ORDER = ['everyday', 'savings', 'investments', 'equity', 'cash', 'crypto', 'property'];

export const GROUP_ROLES = {
    working: { id: 'working', label: 'Working (Earning Return)', short: 'Working', emoji: '📈', color: '#34d399' },
    idle: { id: 'idle', label: 'Lying Idle (0% / Cash)', short: 'Idle', emoji: '💤', color: '#fbbf24' },
    reserve: { id: 'reserve', label: 'Reserve & Buffers', short: 'Reserve', emoji: '🛟', color: '#60a5fa' },
};

export const DEFAULT_ACCOUNT_GROUPS = [
    {
        id: 'grp_working',
        name: 'Working Money',
        emoji: '📈',
        role: 'working',
        color: '#34d399',
        description: 'Stocks, ETFs, interest deposits & assets earning returns',
    },
    {
        id: 'grp_idle',
        name: 'Lying Idle',
        emoji: '💤',
        role: 'idle',
        color: '#fbbf24',
        description: '0% checking accounts & cash sitting unused',
    },
    {
        id: 'grp_reserve',
        name: 'Emergency & Sinking Funds',
        emoji: '🛟',
        role: 'reserve',
        color: '#60a5fa',
        description: 'Safety net & planned 2027 goals',
    },
];

export function inferDefaultGroupId(acc) {
    if (!acc) return 'grp_idle';
    if (acc.type === 'investments' || acc.type === 'equity' || acc.type === 'crypto' || acc.type === 'property' || acc.institution === 'ibkr') {
        return 'grp_working';
    }
    if (acc.type === 'savings') {
        return acc.institution === 'kaspi' ? 'grp_working' : 'grp_reserve';
    }
    return 'grp_idle';
}

export function inferDefaultApy(acc) {
    if (!acc) return 0;
    if (acc.type === 'investments' || acc.institution === 'ibkr') return 8;
    if (acc.type === 'equity') return 15;
    if (acc.institution === 'kaspi' && acc.type === 'savings') return 14;
    if (acc.type === 'savings') return 4.5;
    if (acc.type === 'property') return 6;
    return 0;
}

export const DEFAULT_CATEGORIES = [
    { id: 'groceries', label: 'Groceries', emoji: '🛒', color: '#34d399', kind: 'expense', monthlyBudgetPLN: 2500, owner: 'Shared' },
    { id: 'aya', label: 'Personal · Aya', emoji: '✨', color: '#c084fc', kind: 'expense', monthlyBudgetPLN: 3000, owner: 'Aya' },
    { id: 'yernar', label: 'Personal · Yernar', emoji: '🎧', color: '#38bdf8', kind: 'expense', monthlyBudgetPLN: 1700, owner: 'Yernar' },
    { id: 'dining', label: 'Dining & Coffee', emoji: '☕', color: '#fbbf24', kind: 'expense', monthlyBudgetPLN: 1100, owner: 'Shared' },
    { id: 'transport', label: 'Transport', emoji: '🚕', color: '#22d3ee', kind: 'expense', monthlyBudgetPLN: 650, owner: 'Shared' },
    { id: 'buffer', label: 'Family Buffer', emoji: '🛟', color: '#fb7185', kind: 'expense', monthlyBudgetPLN: 2000, owner: 'Shared' },
    { id: 'housing', label: 'Rent & Housing', emoji: '🏠', color: '#60a5fa', kind: 'expense', monthlyBudgetPLN: 5250, owner: 'Shared' },
    { id: 'health', label: 'Health & Pharmacy', emoji: '💊', color: '#2dd4bf', kind: 'expense', monthlyBudgetPLN: 400, owner: 'Shared' },
    { id: 'travel', label: 'Travel & Trips', emoji: '✈️', color: '#a78bfa', kind: 'expense', monthlyBudgetPLN: null, owner: 'Shared' },
    { id: 'gifts', label: 'Gifts & Family', emoji: '🎁', color: '#f472b6', kind: 'expense', monthlyBudgetPLN: null, owner: 'Shared' },
    { id: 'subscriptions', label: 'Subscriptions', emoji: '📱', color: '#818cf8', kind: 'expense', monthlyBudgetPLN: 350, owner: 'Shared' },
    { id: 'uncategorized', label: 'Uncategorized', emoji: '❓', color: '#94a3b8', kind: 'expense', monthlyBudgetPLN: null, owner: 'Shared' },
    { id: 'salary', label: 'Salary', emoji: '💰', color: '#34d399', kind: 'income', monthlyBudgetPLN: null, owner: 'Shared' },
    { id: 'dividends', label: 'Dividends & Interest', emoji: '📈', color: '#a3e635', kind: 'income', monthlyBudgetPLN: null, owner: 'Shared' },
    { id: 'other_income', label: 'Other Income', emoji: '💵', color: '#10b981', kind: 'income', monthlyBudgetPLN: null, owner: 'Shared' },
    { id: 'transfer', label: 'Internal Transfer', emoji: '🔁', color: '#64748b', kind: 'transfer', monthlyBudgetPLN: null, owner: 'Shared' },
];

export const BUILTIN_RULES = [
    // Polish groceries
    { id: 'r_biedronka', pattern: 'biedronka|lidl|auchan|carrefour|dino|kaufland|netto|stokrotka|żabka|zabka|lewiatan|delikatesy|frisco|hebe|rossmann', categoryId: 'groceries', type: 'expense' },
    // Kazakh groceries
    { id: 'r_kz_groc', pattern: 'magnum|small|galmart|anvar|arbuz\\.kz|airba|bazis|супермаркет|продукты', categoryId: 'groceries', type: 'expense' },
    // Dining & delivery (PL + KZ)
    { id: 'r_dining', pattern: 'glovo|wolt|pyszne|uber eats|ubereats|starbucks|costa|green caffe|coffee|kawiarnia|restauracja|bistro|mcdonald|kfc|burger|sushi|pizza|kaspi qr.*cafe|coffee boom|dodo|bahandi|qaganat', categoryId: 'dining', type: 'expense' },
    // Transport (PL + KZ)
    { id: 'r_transport', pattern: 'uber|bolt|freenow|jakdojade|ztm|mpk|pkp|intercity|orlen|bp |shell|circle k|moya|yandex go|яндекс|indrive|onay|азс|helios|qazaq oil|sinooil', categoryId: 'transport', type: 'expense' },
    // Housing & utilities
    { id: 'r_housing', pattern: 'czynsz|wynajem|rent|tauron|pge|innogy|eon|pgnig|vectra|upc|orange|play|t-mobile|plus|netia|ikea|leroy|castorama|obi|комунал|алсеко|астана ерц', categoryId: 'housing', type: 'expense' },
    // Health
    { id: 'r_health', pattern: 'apteka|doz|gemini|luxmed|medicover|enel-med|diagnostyka|stomatolog|dent|europharma|аптека|клиника', categoryId: 'health', type: 'expense' },
    // Subscriptions
    { id: 'r_subs', pattern: 'netflix|spotify|apple\\.com|icloud|youtube|google one|openai|chatgpt|claude|github|amazon prime|disney|hbo|allegro smart|multisport|zdrofit|cityfit', categoryId: 'subscriptions', type: 'expense' },
    // Travel
    { id: 'r_travel', pattern: 'ryanair|wizz|lot polish|air astana|flyarystan|scat|booking\\.com|airbnb|hotel|expedia|skyscanner|lufthansa', categoryId: 'travel', type: 'expense' },
    // Internal Transfers (own accounts / IBKR / FX)
    { id: 'r_transfer', pattern: 'przelew własny|przelew wlasny|interactive brokers|ibkr|revolut|wise|cinkciarz|walutomat|kantor|перевод между счетами|пополнение депозита|kaspi deposit|freedom finance|freedom broker', categoryId: 'transfer', type: 'transfer' },
    // Income
    { id: 'r_salary', pattern: 'wynagrodzenie|salary|payroll|wypłata|wyplata|зарплата|оплата труда', categoryId: 'salary', type: 'income' },
    { id: 'r_dividends', pattern: 'dividend|dywidenda|odsetki|interest|вознаграждение по депозиту|cashback|кешбэк', categoryId: 'dividends', type: 'income' },
];

export const DEFAULT_PAYCHECK_STEPS = [
    { id: 'pc_bills', title: 'Reserve Rent & Fixed Bills', sub: 'Keep on PKO BP for monthly auto-debits', amountPLN: 5450, kind: 'bills' },
    { id: 'pc_envelopes', title: 'Fund Monthly Envelopes', sub: 'Groceries, Personal (Aya & Yernar), Dining, Buffer', amountPLN: 10950, kind: 'envelopes' },
    { id: 'pc_sinking', title: 'Park 2027 Sinking Funds', sub: 'Move to Pekao Savings for planned trips & birthdays', amountPLN: 2500, kind: 'sinking' },
    { id: 'pc_ibkr', title: 'Wire Surplus to Shared IBKR', sub: 'Convert PLN → USD & invest (logged as Internal Transfer)', amountPLN: 14000, kind: 'invest' },
];

export const WEEKDAYS = [
    { key: 'mon', short: 'Mon', label: 'Monday' },
    { key: 'tue', short: 'Tue', label: 'Tuesday' },
    { key: 'wed', short: 'Wed', label: 'Wednesday' },
    { key: 'thu', short: 'Thu', label: 'Thursday' },
    { key: 'fri', short: 'Fri', label: 'Friday' },
    { key: 'sat', short: 'Sat', label: 'Saturday' },
    { key: 'sun', short: 'Sun', label: 'Sunday' },
];

export function makeDays(mon, tue, wed, thu, fri, sat, sun) {
    return { mon, tue, wed, thu, fri, sat, sun };
}

export function spreadWeeklyToDays(hoursPerWeek = 0, label = '') {
    const h = Math.max(Number(hoursPerWeek) || 0, 0);
    const l = label.toLowerCase();
    if (l.includes('work')) {
        const wd = Math.round((h / 5) * 2) / 2;
        return makeDays(wd, wd, wd, wd, wd, 0, 0);
    }
    if (l.includes('gym') || l.includes('movement')) {
        const per = Math.round((h / 4) * 2) / 2;
        return makeDays(per, 0, per, 0, per, per, 0);
    }
    if (l.includes('family')) {
        const wd = Math.round(((h * 0.45) / 5) * 2) / 2;
        const we = Math.round(((h * 0.55) / 2) * 2) / 2;
        return makeDays(wd, wd, wd, wd, wd, we, we);
    }
    const perDay = Math.round((h / 7) * 2) / 2;
    return makeDays(perDay, perDay, perDay, perDay, perDay, perDay, perDay);
}

export const DEFAULT_PROFILES = [
    {
        id: 'yernar',
        name: 'Yernar',
        avatar: 'man',
        accent: '#34d399',
        age: 30,
        incomeStreams: [
            { id: 'inc_y_netflix', label: 'Netflix', kind: 'salary', amount: 40000, currency: 'PLN', hoursPerWeek: 50, note: 'Full-time engineering' },
            { id: 'inc_y_mentor', label: 'Mentorship', kind: 'hourly', amount: 100, currency: 'USD', hoursPerMonth: 4, note: '1-on-1 sessions' },
        ],
        recurringExpenses: [
            { id: 'rec_y_gym', label: 'Gym & Fitness', emoji: '🏋️', amount: 280, currency: 'PLN', frequency: 'monthly' },
            { id: 'rec_y_hair', label: 'Barber & Care', emoji: '✂️', amount: 160, currency: 'PLN', frequency: 'monthly' },
            { id: 'rec_y_tools', label: 'AI & Dev Tools', emoji: '💻', amount: 40, currency: 'USD', frequency: 'monthly' },
        ],
        timeBlocks: [
            { id: 'tb_y_sleep', label: 'Sleep', emoji: '😴', color: '#6366f1', hourKind: 'life', days: makeDays(7.5, 7.5, 7.5, 7.5, 7.5, 8.5, 8.5) },
            { id: 'tb_y_work', label: 'Work & Side Gigs', emoji: '💼', color: '#f97316', isWork: true, hourKind: 'work', days: makeDays(10, 10, 10, 10, 10, 1, 0) },
            { id: 'tb_y_build', label: 'Builder / Asymmetric', emoji: '🚀', color: '#34d399', hourKind: 'builder', days: makeDays(0, 1, 0, 1, 0, 3, 3) },
            { id: 'tb_y_gym', label: 'Gym & Health', emoji: '🏋️', color: '#22d3ee', hourKind: 'life', days: makeDays(1.5, 0, 1.5, 0, 1.5, 1.5, 0) },
            { id: 'tb_y_rest', label: 'Rest & Recharge', emoji: '🛋️', color: '#a78bfa', hourKind: 'life', days: makeDays(1.5, 1.5, 1.5, 1.5, 1.5, 2, 2.5) },
            { id: 'tb_y_family', label: 'Family & Couple', emoji: '❤️', color: '#fb7185', hourKind: 'life', days: makeDays(2, 2, 2, 2, 2.5, 6, 6) },
        ],
    },
    {
        id: 'ayazhan',
        name: 'Ayazhan',
        avatar: 'woman',
        accent: '#c084fc',
        age: 29,
        incomeStreams: [
            { id: 'inc_a_main', label: 'Main Role', kind: 'salary', amount: 18000, currency: 'PLN', hoursPerWeek: 40, note: 'Tap to customize' },
        ],
        recurringExpenses: [
            { id: 'rec_a_pilates', label: 'Pilates & Wellness', emoji: '🧘', amount: 450, currency: 'PLN', frequency: 'monthly' },
            { id: 'rec_a_care', label: 'Beauty & Self-Care', emoji: '✨', amount: 650, currency: 'PLN', frequency: 'monthly' },
            { id: 'rec_a_subs', label: 'Apps & Learning', emoji: '📚', amount: 120, currency: 'PLN', frequency: 'monthly' },
        ],
        timeBlocks: [
            { id: 'tb_a_sleep', label: 'Sleep', emoji: '😴', color: '#6366f1', hourKind: 'life', days: makeDays(8, 8, 8, 8, 8, 8.5, 8.5) },
            { id: 'tb_a_work', label: 'Work', emoji: '💼', color: '#f97316', isWork: true, hourKind: 'work', days: makeDays(8, 8, 8, 8, 8, 0, 0) },
            { id: 'tb_a_build', label: 'Growth & Projects', emoji: '🚀', color: '#34d399', hourKind: 'builder', days: makeDays(0, 1, 0, 1, 0, 2, 2) },
            { id: 'tb_a_gym', label: 'Movement & Health', emoji: '🧘', color: '#22d3ee', hourKind: 'life', days: makeDays(1, 0, 1.5, 0, 1, 1.5, 0) },
            { id: 'tb_a_rest', label: 'Rest & Self-Time', emoji: '☕', color: '#a78bfa', hourKind: 'life', days: makeDays(2, 2, 2, 2, 2, 3, 3) },
            { id: 'tb_a_family', label: 'Family & Couple', emoji: '❤️', color: '#fb7185', hourKind: 'life', days: makeDays(2, 2, 2, 2, 2.5, 6, 6) },
        ],
    },
];

/** Guess institution code from an account name (useful during v2->v3 migration). */
export function inferInstitution(name = '') {
    const n = name.toLowerCase();
    if (n.includes('pko') || n.includes('main account')) return 'pko';
    if (n.includes('millen')) return 'millennium';
    if (n.includes('pekao')) return 'pekao';
    if (n.includes('kaspi')) return 'kaspi';
    if (n.includes('freedom') || n.includes('risky')) return 'freedom';
    if (n.includes('ibkr') || n.includes('safe stock') || n.includes('etf')) return 'ibkr';
    return 'other';
}

export function inferCountry(institution, currency) {
    if (INSTITUTIONS[institution]?.country && institution !== 'other') {
        return INSTITUTIONS[institution].country;
    }
    if (currency === 'PLN') return 'PL';
    if (currency === 'KZT') return 'KZ';
    return 'INTL';
}

export const DEFAULT_COMMON_PROFILE = {
    id: 'family',
    name: 'Family',
    avatar: 'family',
    accent: '#38bdf8',
    incomeStreams: [
        { id: 'inc_f_rent', label: 'Astana Space / Dividends', kind: 'salary', amount: 0, currency: 'PLN', hoursPerWeek: 0, note: 'Optional shared passive income' },
    ],
    recurringExpenses: [
        { id: 'rec_f_rent', label: 'Apartment Rent', emoji: '🏠', amount: 4600, currency: 'PLN', frequency: 'monthly' },
        { id: 'rec_f_food', label: 'Groceries & Food', emoji: '🛒', amount: 2500, currency: 'PLN', frequency: 'monthly' },
        { id: 'rec_f_utils', label: 'Utilities & Internet', emoji: '⚡', amount: 650, currency: 'PLN', frequency: 'monthly' },
        { id: 'rec_f_dining', label: 'Dining & Delivery', emoji: '🍽️', amount: 1100, currency: 'PLN', frequency: 'monthly' },
        { id: 'rec_f_transport', label: 'Transport & Car', emoji: '🚗', amount: 650, currency: 'PLN', frequency: 'monthly' },
        { id: 'rec_f_buffer', label: 'Family Buffer', emoji: '🛟', amount: 2000, currency: 'PLN', frequency: 'monthly' },
    ],
    timeBlocks: [
        { id: 'tb_f_quality', label: 'Couple & Quality Time', emoji: '❤️', color: '#fb7185', days: makeDays(2, 2, 2, 2, 2.5, 6, 6) },
        { id: 'tb_f_home', label: 'Cooking & Home Admin', emoji: '🍳', color: '#fbbf24', days: makeDays(1.5, 1.5, 1.5, 1.5, 1, 2, 2) },
        { id: 'tb_f_outings', label: 'Outings & Social', emoji: '🎉', color: '#22d3ee', days: makeDays(0, 0, 0, 0, 1.5, 3, 2) },
    ],
};

export function seedDataV3() {
    const at = new Date().toISOString();
    const acc = (id, name, institution, type, currency, amount, note, owner = 'Shared', groupId = null, apy = null, order = 0) => {
        const draftAcc = { id, name, institution, type, currency };
        return {
            account: {
                id,
                name,
                institution,
                country: inferCountry(institution, currency),
                type,
                currency,
                owner,
                note,
                groupId: groupId || inferDefaultGroupId(draftAcc),
                apy: apy !== null ? apy : inferDefaultApy(draftAcc),
                order,
                lastImportedAt: null,
                archived: false,
            },
            entry: { id: uid(), accountId: id, amount, at },
        };
    };

    const seeded = [
        acc('acc_ibkr', 'IBKR (Shared)', 'ibkr', 'investments', 'USD', 37600, 'Shared portfolio · ETFs & stocks', 'Shared', 'grp_working', 8, 0),
        acc('acc_kaspi', 'Kaspi Bank', 'kaspi', 'savings', 'KZT', 2760000, 'Kaspi Gold + Deposit', 'Shared', 'grp_working', 14, 1),
        acc('acc_freedom', 'Freedom Bank', 'freedom', 'investments', 'USD', 1500, 'Multi-currency + KZ broker', 'Shared', 'grp_working', 7, 2),
        acc('acc_crypto', 'Crypto', 'other', 'crypto', 'USD', 2100, 'Wallets & exchanges', 'Shared', 'grp_working', 0, 3),
        acc('acc_prop', 'Commercial space, Astana', 'other', 'property', 'KZT', 16000000, '60 m² · illiquid', 'Shared', 'grp_working', 6, 4),
        acc('acc_pko', 'PKO BP', 'pko', 'everyday', 'PLN', 18520, 'Main salary + rent', 'Shared', 'grp_idle', 0, 0),
        acc('acc_mill', 'Bank Millennium', 'millennium', 'everyday', 'PLN', 7200, 'Everyday card & groceries', 'Shared', 'grp_idle', 0, 1),
        acc('acc_cash_usd', 'Cash USD', 'other', 'cash', 'USD', 2000, 'Physical cash', 'Shared', 'grp_idle', 0, 2),
        acc('acc_cash_pln', 'Cash PLN', 'other', 'cash', 'PLN', 760, 'Physical cash', 'Shared', 'grp_idle', 0, 3),
        acc('acc_pekao', 'Bank Pekao', 'pekao', 'savings', 'PLN', 12000, 'Emergency & 2027 sinking funds', 'Shared', 'grp_reserve', 4.5, 0),
    ];

    return {
        version: 3,
        updatedAt: at,
        goal: {
            title: '2027 Family Wealth Goal',
            amountUSD: 120000,
            deadline: '2027-12-31',
        },
        settings: {
            currency: 'PLN',
            liquidOnly: false,
            expectedIncomePLN: 34500,
            ibkrMonthlyTargetPLN: 14000,
            ibkrExpectedReturnPct: 8,
            googleScriptUrl: '',
            ibkrQueryId: '',
            ibkrToken: '',
        },
        accountGroups: DEFAULT_ACCOUNT_GROUPS.map((g) => ({ ...g })),
        accounts: seeded.map((s) => s.account),
        balances: seeded.map((s) => s.entry),
        categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
        transactions: [],
        rules: BUILTIN_RULES.map((r) => ({ ...r })),
        planned: [
            { id: uid(), emoji: '✈️', label: 'Spring Trip', month: '2027-04', amount: 6000, currency: 'PLN', savedPLN: 1200, done: false },
            { id: uid(), emoji: '🇰🇿', label: 'Summer Visit to Kazakhstan', month: '2027-07', amount: 9000, currency: 'PLN', savedPLN: 1000, done: false },
            { id: uid(), emoji: '🎂', label: "Aya's Birthday Trip", month: '2027-10', amount: 3500, currency: 'PLN', savedPLN: 0, done: false },
            { id: uid(), emoji: '🎁', label: 'November Family Birthdays', month: '2027-11', amount: 4000, currency: 'PLN', savedPLN: 0, done: false },
        ],
        paycheckTemplate: DEFAULT_PAYCHECK_STEPS.map((s) => ({ ...s })),
        paycheckProgress: {},
        profiles: structuredClone(DEFAULT_PROFILES),
        commonProfile: structuredClone(DEFAULT_COMMON_PROFILE),
    };
}

/**
 * Seamlessly upgrade v1 or v2 docs (or partial v3 docs) into a complete, valid v3 document.
 * Preserves existing balances, accounts, planned items, and spends without data loss.
 */
export function migrateToV3(raw, rates = FALLBACK_RATES) {
    if (!raw || typeof raw !== 'object') return seedDataV3();
    const base = seedDataV3();

    if (raw.version === 3) {
        const categories = Array.isArray(raw.categories) && raw.categories.length > 0
            ? raw.categories
            : base.categories;
        // Ensure essential system categories exist
        const catIds = new Set(categories.map((c) => c.id));
        const mergedCats = [...categories];
        for (const req of ['uncategorized', 'transfer', 'salary']) {
            if (!catIds.has(req)) {
                const def = DEFAULT_CATEGORIES.find((c) => c.id === req);
                if (def) mergedCats.push({ ...def });
            }
        }
        const accountGroups =
            Array.isArray(raw.accountGroups) && raw.accountGroups.length > 0
                ? raw.accountGroups
                : base.accountGroups;
        const validGroupIds = new Set(accountGroups.map((g) => g.id));
        const fallbackGroupId = accountGroups[0]?.id || 'grp_idle';

        return {
            ...base,
            ...raw,
            goal: { ...base.goal, ...raw.goal },
            settings: { ...base.settings, ...raw.settings },
            accountGroups,
            accounts: (raw.accounts || base.accounts).map((a, idx) => {
                const institution = a.institution || inferInstitution(a.name);
                const enriched = { ...a, institution };
                const resolvedGroupId =
                    a.groupId && validGroupIds.has(a.groupId)
                        ? a.groupId
                        : validGroupIds.has(inferDefaultGroupId(enriched))
                        ? inferDefaultGroupId(enriched)
                        : fallbackGroupId;
                return {
                    owner: 'Shared',
                    lastImportedAt: null,
                    archived: false,
                    ...a,
                    institution,
                    country: a.country || inferCountry(institution, a.currency),
                    groupId: resolvedGroupId,
                    apy: Number.isFinite(Number(a.apy)) ? Number(a.apy) : inferDefaultApy(enriched),
                    order: Number.isFinite(Number(a.order)) ? Number(a.order) : idx,
                };
            }),
            balances: Array.isArray(raw.balances) ? raw.balances : [],
            categories: mergedCats,
            transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
            rules: Array.isArray(raw.rules) && raw.rules.length > 0 ? raw.rules : base.rules,
            planned: Array.isArray(raw.planned) ? raw.planned : [],
            paycheckTemplate: Array.isArray(raw.paycheckTemplate) && raw.paycheckTemplate.length > 0
                ? raw.paycheckTemplate
                : base.paycheckTemplate,
            paycheckProgress: raw.paycheckProgress || {},
            profiles:
                Array.isArray(raw.profiles) && raw.profiles.length > 0
                    ? raw.profiles.map((p) => {
                          const rawBlocks = Array.isArray(p.timeBlocks) ? p.timeBlocks : [];
                          const blocksWithDays = rawBlocks.map((b) =>
                              b.days && typeof b.days === 'object'
                                  ? b
                                  : { ...b, days: spreadWeeklyToDays(b.hoursPerWeek, b.label) }
                          );
                          // Ensure a Work block exists in the 7-day planner if migrating from slider-based blocks
                          if (!blocksWithDays.some((b) => b.isWork)) {
                              const workHrs = (p.incomeStreams || []).reduce(
                                  (sum, s) =>
                                      sum +
                                      (s.kind === 'hourly'
                                          ? (Number(s.hoursPerMonth) || 0) / 4.3333
                                          : Number(s.hoursPerWeek) || 0),
                                  0
                              );
                              blocksWithDays.splice(1, 0, {
                                  id: `tb_${p.id}_work`,
                                  label: 'Work & Side Gigs',
                                  emoji: '💼',
                                  color: '#f97316',
                                  isWork: true,
                                  days: spreadWeeklyToDays(workHrs || 40, 'work'),
                              });
                          }
                          return {
                              incomeStreams: [],
                              recurringExpenses: [],
                              ...p,
                              timeBlocks: blocksWithDays,
                          };
                      })
                    : base.profiles,
            commonProfile: raw.commonProfile
                ? {
                      ...structuredClone(DEFAULT_COMMON_PROFILE),
                      ...raw.commonProfile,
                      incomeStreams: Array.isArray(raw.commonProfile.incomeStreams)
                          ? raw.commonProfile.incomeStreams
                          : structuredClone(DEFAULT_COMMON_PROFILE.incomeStreams),
                      recurringExpenses: Array.isArray(raw.commonProfile.recurringExpenses)
                          ? raw.commonProfile.recurringExpenses
                          : structuredClone(DEFAULT_COMMON_PROFILE.recurringExpenses),
                      timeBlocks: Array.isArray(raw.commonProfile.timeBlocks)
                          ? raw.commonProfile.timeBlocks
                          : structuredClone(DEFAULT_COMMON_PROFILE.timeBlocks),
                  }
                : structuredClone(DEFAULT_COMMON_PROFILE),
        };
    }

    if (raw.version === 2) {
        const at = new Date().toISOString();
        const accounts = (raw.accounts || []).map((a, idx) => {
            const institution = inferInstitution(a.name);
            const enriched = { ...a, institution };
            return {
                ...a,
                institution,
                country: inferCountry(institution, a.currency),
                groupId: inferDefaultGroupId(enriched),
                apy: inferDefaultApy(enriched),
                order: idx,
                owner: 'Shared',
                lastImportedAt: null,
                archived: Boolean(a.archived),
            };
        });

        // Ensure all 6 core institutions requested by the user exist (without duplicating if already present)
        const existingInst = new Set(accounts.filter((a) => !a.archived).map((a) => a.institution));
        const balances = [...(raw.balances || [])];
        const ensureInst = (inst, name, type, currency, note) => {
            if (!existingInst.has(inst)) {
                const id = uid();
                const enriched = { institution: inst, type, currency };
                accounts.push({
                    id,
                    name,
                    institution: inst,
                    country: inferCountry(inst, currency),
                    type,
                    currency,
                    groupId: inferDefaultGroupId(enriched),
                    apy: inferDefaultApy(enriched),
                    order: accounts.length,
                    owner: 'Shared',
                    note,
                    lastImportedAt: null,
                    archived: false,
                });
                balances.push({ id: uid(), accountId: id, amount: 0, at });
            }
        };
        ensureInst('pko', 'PKO BP', 'everyday', 'PLN', 'Polish main account');
        ensureInst('millennium', 'Bank Millennium', 'everyday', 'PLN', 'Polish everyday account');
        ensureInst('pekao', 'Bank Pekao', 'savings', 'PLN', 'Polish savings / sinking funds');
        ensureInst('kaspi', 'Kaspi Bank', 'savings', 'KZT', 'Kazakh everyday & deposit');
        ensureInst('freedom', 'Freedom Bank', 'investments', 'USD', 'Kazakh multi-currency & broker');
        ensureInst('ibkr', 'IBKR (Shared)', 'investments', 'USD', 'Shared brokerage');

        // Merge v2 budgets into v3 categories
        const categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
        const budgetToCat = new Map();
        for (const b of raw.budgets || []) {
            const lbl = (b.label || '').toLowerCase();
            let target =
                lbl.includes('food') ? categories.find((c) => c.id === 'groceries') :
                lbl.includes('aya') ? categories.find((c) => c.id === 'aya') :
                lbl.includes('yernar') ? categories.find((c) => c.id === 'yernar') :
                lbl.includes('buffer') ? categories.find((c) => c.id === 'buffer') : null;
            if (target) {
                target.monthlyBudgetPLN = b.amount;
                if (b.emoji) target.emoji = b.emoji;
                budgetToCat.set(b.id, target.id);
            } else {
                const newId = `cat_${b.id}`;
                categories.push({
                    id: newId,
                    label: b.label,
                    emoji: b.emoji || '💸',
                    color: '#a78bfa',
                    kind: 'expense',
                    monthlyBudgetPLN: b.amount || 0,
                    owner: 'Shared',
                });
                budgetToCat.set(b.id, newId);
            }
        }

        // Convert v2 spends into v3 transactions
        const defaultEverydayAcc = accounts.find((a) => !a.archived && a.type === 'everyday') || accounts[0];
        const transactions = (raw.spends || []).map((s) => ({
            id: s.id || uid(),
            date: (s.at || at).slice(0, 10),
            at: s.at || at,
            accountId: defaultEverydayAcc?.id || 'acc_pko',
            amount: -Math.abs(Number(s.amount) || 0),
            currency: 'PLN',
            amountPLN: -Math.abs(Number(s.amount) || 0),
            type: 'expense',
            categoryId: budgetToCat.get(s.budgetId) || 'uncategorized',
            merchant: s.note || 'Logged spend',
            note: s.note || '',
            owner: 'Shared',
            needsReview: false,
            source: 'manual',
            fingerprint: `v2_${s.id || uid()}`,
        }));

        const planned = (raw.planned || []).map((p) => ({
            id: p.id || uid(),
            emoji: '📌',
            label: p.label,
            month: p.month,
            amount: p.amount || null,
            currency: 'PLN',
            savedPLN: 0,
            done: Boolean(p.done),
        }));

        return {
            ...base,
            goal: {
                title: raw.goal?.title || base.goal.title,
                amountUSD: raw.goal?.amountUSD || base.goal.amountUSD,
                deadline: raw.goal?.deadline && raw.goal.deadline > '2027-01-01' ? raw.goal.deadline : '2027-12-31',
            },
            settings: {
                ...base.settings,
                currency: 'PLN',
                liquidOnly: Boolean(raw.settings?.liquidOnly),
            },
            accounts,
            balances,
            categories,
            transactions,
            planned: planned.length > 0 ? planned : base.planned,
            updatedAt: raw.updatedAt || at,
            legacy: { v2MigratedAt: at, prevGoal: raw.goal },
        };
    }

    // Legacy v1 fallback
    const fresh = seedDataV3();
    return { ...fresh, legacy: raw };
}

/** Deterministic fingerprint to prevent duplicate transaction imports. */
export function txFingerprint({ date, amount, currency, accountId, merchant }) {
    const cleanMerchant = String(merchant || '')
        .toLowerCase()
        .replace(/[^a-z0-9ąćęłńóśźżа-яёәіңғүұқөһ]+/gi, ' ')
        .trim()
        .slice(0, 36);
    const roundedAmt = (Math.round(Number(amount || 0) * 100) / 100).toFixed(2);
    return `${date}|${accountId}|${roundedAmt}|${currency}|${cleanMerchant}`;
}

export function normalizeTransaction(rawTx, rates = FALLBACK_RATES) {
    const amt = Number(rawTx.amount) || 0;
    const cur = rawTx.currency || 'PLN';
    const amountPLN = Number.isFinite(rawTx.amountPLN) ? rawTx.amountPLN : toPLN(amt, cur, rates);
    const date = (rawTx.date || todayISO()).slice(0, 10);
    const base = {
        id: rawTx.id || uid(),
        date,
        at: rawTx.at || `${date}T12:00:00.000Z`,
        accountId: rawTx.accountId,
        amount: amt,
        currency: cur,
        amountPLN: Math.round(amountPLN * 100) / 100,
        type: rawTx.type || (amt >= 0 ? 'income' : 'expense'),
        categoryId: rawTx.categoryId || 'uncategorized',
        merchant: String(rawTx.merchant || '').trim() || 'Transaction',
        note: String(rawTx.note || '').trim(),
        owner: rawTx.owner || 'Shared',
        needsReview: Boolean(rawTx.needsReview),
        source: rawTx.source || 'manual',
    };
    return { ...base, fingerprint: rawTx.fingerprint || txFingerprint(base) };
}
