// Auto-categorization, merchant rule learning, internal transfer detection, and deduplication.
import { BUILTIN_RULES, normalizeTransaction, uid } from './schema';
import { FALLBACK_RATES } from '../currencyService';

/**
 * Categorize a parsed raw transaction using user rules first, then built-in PL/KZ/global rules.
 */
export function categorizeTransaction(rawTx, rules = BUILTIN_RULES) {
    const haystack = `${rawTx.merchant || ''} ${rawTx.note || ''}`.toLowerCase();
    const amount = Number(rawTx.amount) || 0;

    // Respect explicit transfer or dividend/salary hints if already set by parser (e.g. IBKR XML)
    if (rawTx.type === 'transfer' || rawTx.categoryId === 'transfer') {
        return {
            categoryId: 'transfer',
            type: 'transfer',
            owner: rawTx.owner || 'Shared',
            needsReview: false,
            matchedRuleId: 'parser',
        };
    }

    for (const rule of rules) {
        if (!rule?.pattern) continue;
        try {
            const re = new RegExp(rule.pattern, 'i');
            if (re.test(haystack)) {
                // Guard: don't match expense rules onto positive inflows unless rule is transfer/income
                const ruleType = rule.type || (amount >= 0 ? 'income' : 'expense');
                if (amount > 0 && ruleType === 'expense') continue;
                return {
                    categoryId: rule.categoryId,
                    type: ruleType,
                    owner: rule.owner || rawTx.owner || 'Shared',
                    needsReview: false,
                    matchedRuleId: rule.id,
                };
            }
        } catch {
            if (haystack.includes(rule.pattern.toLowerCase())) {
                return {
                    categoryId: rule.categoryId,
                    type: rule.type || (amount >= 0 ? 'income' : 'expense'),
                    owner: rule.owner || rawTx.owner || 'Shared',
                    needsReview: false,
                    matchedRuleId: rule.id,
                };
            }
        }
    }

    // Positive inflow with no rule -> other_income (flagged for quick check)
    if (amount > 0) {
        return {
            categoryId: rawTx.categoryId && rawTx.categoryId !== 'uncategorized' ? rawTx.categoryId : 'other_income',
            type: 'income',
            owner: rawTx.owner || 'Shared',
            needsReview: !rawTx.categoryId || rawTx.categoryId === 'uncategorized',
            matchedRuleId: null,
        };
    }

    return {
        categoryId: rawTx.categoryId || 'uncategorized',
        type: 'expense',
        owner: rawTx.owner || 'Shared',
        needsReview: true,
        matchedRuleId: null,
    };
}

/**
 * Create a clean merchant keyword pattern for "always categorize this merchant as X".
 */
export function buildMerchantPattern(merchant = '') {
    const cleaned = merchant
        .replace(/[#\d]{3,}/g, ' ') // strip store numbers like #4421
        .replace(/\b(sp\.?\s*z\s*o\.?\s*o\.?|s\.a\.?|warszawa|warsaw|krakow|astana|almaty|polska|pl|kz)\b/gi, ' ')
        .replace(/[^a-z0-9ąćęłńóśźżа-яёәіңғүұқөһ\s.-]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const tokens = cleaned.split(' ').filter((w) => w.length >= 2).slice(0, 3);
    const key = tokens.join(' ').trim();
    return key.length >= 3 ? key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
}

/**
 * Learn a rule from user categorization and optionally apply it to matching unreviewed items.
 */
export function learnMerchantRule(draft, merchant, { categoryId, type, owner }) {
    const pattern = buildMerchantPattern(merchant);
    if (!pattern) return null;
    const existing = draft.rules.find((r) => r.pattern.toLowerCase() === pattern.toLowerCase());
    if (existing) {
        existing.categoryId = categoryId;
        existing.type = type;
        if (owner) existing.owner = owner;
        return existing;
    }
    const rule = { id: `u_${uid()}`, pattern, categoryId, type, owner };
    // Put user-learned rules at the TOP so they override generic built-in rules
    draft.rules.unshift(rule);
    return rule;
}

/**
 * Find other pending transactions that share the same normalized merchant pattern
 * so weekly categorization can batch-categorize them in a single tap.
 */
export function findSimilarPending(tx, pendingList = []) {
    if (!tx) return [];
    const pattern = buildMerchantPattern(tx.merchant);
    if (!pattern) return [];
    let re;
    try {
        re = new RegExp(pattern, 'i');
    } catch {
        return [];
    }
    return pendingList.filter(
        (other) => other.id !== tx.id && re.test(`${other.merchant || ''} ${other.note || ''}`)
    );
}

/**
 * Guess a likely category based on previously categorized transactions with a similar merchant.
 */
export function suggestCategoryFromHistory(tx, allTransactions = []) {
    if (!tx) return null;
    const pattern = buildMerchantPattern(tx.merchant);
    if (!pattern) return null;
    let re;
    try {
        re = new RegExp(pattern, 'i');
    } catch {
        return null;
    }
    const counts = new Map();
    for (const prev of allTransactions) {
        if (prev.id === tx.id || prev.needsReview || !prev.categoryId || prev.categoryId === 'uncategorized') continue;
        if (re.test(`${prev.merchant || ''} ${prev.note || ''}`)) {
            counts.set(prev.categoryId, (counts.get(prev.categoryId) || 0) + 1);
        }
    }
    let bestId = null;
    let bestCount = 0;
    for (const [catId, cnt] of counts.entries()) {
        if (cnt > bestCount) {
            bestCount = cnt;
            bestId = catId;
        }
    }
    return bestId;
}

/**
 * Process a batch of parsed rows for a target account:
 * - Normalize amounts & frozen PLN value
 * - Categorize via rules
 * - Detect cross-account internal transfer pairs
 * - Deduplicate against existing transactions using fingerprints
 */
export function prepareImportBatch({
    rawRows,
    accountId,
    source,
    existingTransactions = [],
    rules = BUILTIN_RULES,
    rates = FALLBACK_RATES,
}) {
    const existingFingerprints = new Set(existingTransactions.map((t) => t.fingerprint));
    const batchFingerprints = new Set();

    const accepted = [];
    let skippedDuplicates = 0;

    for (const row of rawRows) {
        if (!row || !row.date || !Number.isFinite(Number(row.amount)) || Number(row.amount) === 0) {
            continue;
        }
        const catResult = categorizeTransaction(row, rules);
        const normalized = normalizeTransaction(
            {
                ...row,
                accountId,
                source: source || row.source || 'csv',
                categoryId: catResult.categoryId,
                type: catResult.type,
                owner: catResult.owner,
                needsReview: catResult.needsReview,
            },
            rates
        );

        if (existingFingerprints.has(normalized.fingerprint) || batchFingerprints.has(normalized.fingerprint)) {
            skippedDuplicates += 1;
            continue;
        }

        // Cross-account transfer check: opposite sign, different account, within 2 days, ~same PLN amount (within 3% FX spread)
        if (normalized.type !== 'transfer') {
            const absPLN = Math.abs(normalized.amountPLN);
            const tTime = new Date(normalized.date).getTime();
            const match = existingTransactions.find((e) => {
                if (e.accountId === normalized.accountId) return false;
                if (Math.sign(e.amountPLN) === Math.sign(normalized.amountPLN)) return false;
                const diffDays = Math.abs(new Date(e.date).getTime() - tTime) / 86_400_000;
                if (diffDays > 2.5) return false;
                const eAbs = Math.abs(e.amountPLN);
                const diffPct = Math.abs(eAbs - absPLN) / Math.max(absPLN, 1);
                return diffPct <= 0.03;
            });
            if (match) {
                normalized.type = 'transfer';
                normalized.categoryId = 'transfer';
                normalized.needsReview = false;
            }
        }

        batchFingerprints.add(normalized.fingerprint);
        accepted.push(normalized);
    }

    return {
        transactions: accepted,
        skippedDuplicates,
        needsReviewCount: accepted.filter((t) => t.needsReview).length,
    };
}
