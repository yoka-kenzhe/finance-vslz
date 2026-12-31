// Pure financial analytics, pace calculations, recurring detection, and 12-month forecast engine.
import { FALLBACK_RATES, toPLN, toUSD, fromUSD } from '../currencyService';
import { ACCOUNT_TYPES, WEEKDAYS, monthKey, spreadWeeklyToDays } from './schema';

export function latestEntry(data, accountId) {
    let best = null;
    for (const b of data.balances || []) {
        if (b.accountId === accountId && (!best || b.at >= best.at)) best = b;
    }
    return best;
}

export function accountsWithBalances(data, rates = FALLBACK_RATES, now = new Date()) {
    const nowMs = now.getTime();
    return (data.accounts || [])
        .filter((a) => !a.archived)
        .map((a) => {
            const entry = latestEntry(data, a.id);
            const amount = entry ? Number(entry.amount) || 0 : 0;
            const usd = toUSD(amount, a.currency, rates);
            const pln = toPLN(amount, a.currency, rates);
            const updatedAt = entry ? entry.at : null;
            const daysSinceImport = a.lastImportedAt
                ? Math.floor((nowMs - new Date(a.lastImportedAt).getTime()) / 86_400_000)
                : null;
            const daysSinceUpdate = updatedAt
                ? Math.floor((nowMs - new Date(updatedAt).getTime()) / 86_400_000)
                : null;
            return {
                ...a,
                amount,
                usd,
                pln,
                updatedAt,
                daysSinceImport,
                daysSinceUpdate,
                goal: ACCOUNT_TYPES[a.type]?.goal ?? true,
                liquid: ACCOUNT_TYPES[a.type]?.liquid ?? true,
            };
        });
}

export function daysInMonth(key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m, 0).getDate();
}

export function shiftMonth(key, delta) {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return monthKey(d);
}

/**
 * Full monthly summary used across Today, Accounts, and Insights.
 */
export function summarizeMonth(data, rates = FALLBACK_RATES, targetMonth = monthKey(), now = new Date()) {
    const accounts = accountsWithBalances(data, rates, now);
    const totalNetWorthPLN = accounts.reduce((s, a) => s + a.pln, 0);
    const liquidNetWorthPLN = accounts.filter((a) => a.liquid).reduce((s, a) => s + a.pln, 0);
    // True Bank Cash: everyday + savings + physical cash ONLY (excludes volatile stocks/IBKR/crypto!)
    const trueCashPLN = accounts
        .filter((a) => ['everyday', 'savings', 'cash'].includes(a.type))
        .reduce((s, a) => s + Math.max(a.pln, 0), 0);
    const emergencyReservePLN = accounts
        .filter((a) => ['savings', 'cash'].includes(a.type))
        .reduce((s, a) => s + Math.max(a.pln, 0), 0);
    const totalNetWorthUSD = accounts.reduce((s, a) => s + a.usd, 0);
    const liquidNetWorthUSD = accounts.filter((a) => a.liquid).reduce((s, a) => s + a.usd, 0);

    const goalUSD = data.goal?.amountUSD || 120000;
    const goalPLN = fromUSD(goalUSD, 'PLN', rates);
    const goalPct = goalPLN > 0 ? Math.min(totalNetWorthPLN / goalPLN, 1) : 0;

    // Transactions in targetMonth
    const monthTx = (data.transactions || []).filter((t) => (t.date || '').slice(0, 7) === targetMonth);
    const incomePLN = monthTx
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + Math.abs(Number(t.amountPLN) || 0), 0);
    const expensePLN = monthTx
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + Math.abs(Number(t.amountPLN) || 0), 0);
    const transferPLN = monthTx
        .filter((t) => t.type === 'transfer')
        .reduce((s, t) => s + Math.abs(Number(t.amountPLN) || 0), 0);

    const netSavedPLN = incomePLN - expensePLN;
    const savingsRate = incomePLN > 0 ? Math.round((netSavedPLN / incomePLN) * 100) : 0;

    // Pace math
    const totalDays = daysInMonth(targetMonth);
    const currentKey = monthKey(now);
    const dayOfMonth =
        targetMonth === currentKey
            ? Math.min(now.getDate(), totalDays)
            : targetMonth < currentKey
            ? totalDays
            : 1;
    const remainingDays = Math.max(totalDays - dayOfMonth + 1, 1);
    const idealPaceRatio = dayOfMonth / totalDays;

    // Budget envelopes
    const budgetedCats = (data.categories || []).filter(
        (c) => c.kind === 'expense' && Number(c.monthlyBudgetPLN) > 0
    );
    const envelopes = budgetedCats.map((c) => {
        const spentPLN = monthTx
            .filter((t) => t.type === 'expense' && t.categoryId === c.id)
            .reduce((s, t) => s + Math.abs(Number(t.amountPLN) || 0), 0);
        const limitPLN = Number(c.monthlyBudgetPLN) || 0;
        const leftPLN = limitPLN - spentPLN;
        const pct = limitPLN > 0 ? Math.min((spentPLN / limitPLN) * 100, 100) : 0;
        return {
            ...c,
            limitPLN,
            spentPLN,
            leftPLN,
            overPLN: Math.max(-leftPLN, 0),
            pct,
        };
    });

    // Variable envelopes (exclude fixed housing for daily safe-to-spend!)
    const variableEnvelopes = envelopes.filter((e) => e.id !== 'housing');
    const varLimitPLN = variableEnvelopes.reduce((s, e) => s + e.limitPLN, 0);
    const varSpentPLN = variableEnvelopes.reduce((s, e) => s + e.spentPLN, 0);
    const varLeftPLN = Math.max(varLimitPLN - varSpentPLN, 0);
    const safeDailyPLN = varLeftPLN / remainingDays;
    const idealVarSpentPLN = varLimitPLN * idealPaceRatio;
    const paceDeltaPLN = idealVarSpentPLN - varSpentPLN; // positive = under budget (good!)

    // Daily cumulative variable spend curve for Sparkline
    const varCatIds = new Set(variableEnvelopes.map((e) => e.id));
    const dailySpend = new Array(totalDays + 1).fill(0);
    for (const t of monthTx) {
        if (t.type !== 'expense' || !varCatIds.has(t.categoryId)) continue;
        const d = Number((t.date || '').slice(8, 10));
        if (d >= 1 && d <= totalDays) {
            dailySpend[d] += Math.abs(Number(t.amountPLN) || 0);
        }
    }
    const paceCurve = [];
    let cum = 0;
    for (let d = 1; d <= dayOfMonth; d++) {
        cum += dailySpend[d];
        paceCurve.push({
            day: d,
            actualPLN: Math.round(cum),
            idealPLN: Math.round((varLimitPLN * d) / totalDays),
        });
    }

    // Currency exposure across all active accounts
    const curTotals = { PLN: 0, USD: 0, KZT: 0, EUR: 0 };
    for (const a of accounts) {
        curTotals[a.currency] = (curTotals[a.currency] || 0) + Math.max(a.pln, 0);
    }
    const totalPos = Object.values(curTotals).reduce((s, v) => s + v, 0) || 1;
    const currencyExposure = Object.entries(curTotals)
        .filter(([, pln]) => pln > 0)
        .map(([currency, pln]) => ({
            currency,
            pln,
            pct: Math.round((pln / totalPos) * 100),
        }))
        .sort((a, b) => b.pln - a.pln);

    const inboxCount = (data.transactions || []).filter((t) => t.needsReview).length;

    return {
        targetMonth,
        accounts,
        totalNetWorthPLN,
        liquidNetWorthPLN,
        trueCashPLN: Math.round(trueCashPLN),
        emergencyReservePLN: Math.round(emergencyReservePLN),
        totalNetWorthUSD,
        liquidNetWorthUSD,
        goalUSD,
        goalPLN,
        goalPct,
        incomePLN,
        expensePLN,
        transferPLN,
        netSavedPLN,
        savingsRate,
        dayOfMonth,
        totalDays,
        remainingDays,
        idealPaceRatio,
        envelopes,
        varLimitPLN,
        varSpentPLN,
        varLeftPLN,
        safeDailyPLN,
        paceDeltaPLN,
        paceCurve,
        currencyExposure,
        inboxCount,
    };
}

/** 6-month (or N-month) Income vs. Expense cashflow series (excluding transfers). */
export function monthlyCashflowSeries(data, monthsCount = 6, endMonth = monthKey()) {
    const keys = [];
    for (let i = monthsCount - 1; i >= 0; i--) {
        keys.push(shiftMonth(endMonth, -i));
    }
    const map = new Map(keys.map((k) => [k, { month: k, incomePLN: 0, expensePLN: 0 }]));
    for (const t of data.transactions || []) {
        const k = (t.date || '').slice(0, 7);
        const bucket = map.get(k);
        if (!bucket) continue;
        if (t.type === 'income') bucket.incomePLN += Math.abs(Number(t.amountPLN) || 0);
        else if (t.type === 'expense') bucket.expensePLN += Math.abs(Number(t.amountPLN) || 0);
    }
    return [...map.values()].map((b) => {
        const netPLN = b.incomePLN - b.expensePLN;
        const savingsRate = b.incomePLN > 0 ? Math.round((netPLN / b.incomePLN) * 100) : 0;
        const [y, m] = b.month.split('-').map(Number);
        const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
        return { ...b, label, netPLN, savingsRate };
    });
}

/** Expense breakdown by category for a given month. */
export function categoryBreakdown(data, targetMonth = monthKey()) {
    const catMap = new Map((data.categories || []).map((c) => [c.id, c]));
    const totals = new Map();
    for (const t of data.transactions || []) {
        if (t.type !== 'expense' || (t.date || '').slice(0, 7) !== targetMonth) continue;
        const prev = totals.get(t.categoryId) || { amountPLN: 0, count: 0 };
        prev.amountPLN += Math.abs(Number(t.amountPLN) || 0);
        prev.count += 1;
        totals.set(t.categoryId, prev);
    }
    const total = [...totals.values()].reduce((s, v) => s + v.amountPLN, 0) || 1;
    return [...totals.entries()]
        .map(([categoryId, stats]) => {
            const cat = catMap.get(categoryId) || { id: categoryId, label: categoryId, emoji: '💸', color: '#94a3b8' };
            return {
                categoryId,
                label: cat.label,
                emoji: cat.emoji,
                color: cat.color || '#94a3b8',
                amountPLN: Math.round(stats.amountPLN),
                count: stats.count,
                pct: Math.round((stats.amountPLN / total) * 100),
            };
        })
        .sort((a, b) => b.amountPLN - a.amountPLN);
}

/** Poland vs Kazakhstan vs International spending + per-account spending for targetMonth. */
export function regionBreakdown(data, targetMonth = monthKey()) {
    const accMap = new Map((data.accounts || []).map((a) => [a.id, a]));
    const byCountry = { PL: 0, KZ: 0, INTL: 0 };
    const byAccount = new Map();

    for (const t of data.transactions || []) {
        if (t.type !== 'expense' || (t.date || '').slice(0, 7) !== targetMonth) continue;
        const acc = accMap.get(t.accountId);
        const country = acc?.country || (t.currency === 'PLN' ? 'PL' : t.currency === 'KZT' ? 'KZ' : 'INTL');
        const amt = Math.abs(Number(t.amountPLN) || 0);
        byCountry[country] = (byCountry[country] || 0) + amt;

        const aKey = acc?.name || 'Other';
        byAccount.set(aKey, (byAccount.get(aKey) || 0) + amt);
    }

    const total = byCountry.PL + byCountry.KZ + byCountry.INTL || 1;
    return {
        countries: [
            { code: 'PL', label: '🇵🇱 Poland (PKO · Millennium · Pekao)', amountPLN: Math.round(byCountry.PL), pct: Math.round((byCountry.PL / total) * 100), color: '#3b82f6' },
            { code: 'KZ', label: '🇰🇿 Kazakhstan (Kaspi · Freedom)', amountPLN: Math.round(byCountry.KZ), pct: Math.round((byCountry.KZ / total) * 100), color: '#ef4444' },
            { code: 'INTL', label: '🌍 International / Other', amountPLN: Math.round(byCountry.INTL), pct: Math.round((byCountry.INTL / total) * 100), color: '#8b5cf6' },
        ].filter((c) => c.amountPLN > 0 || c.code !== 'INTL'),
        byAccount: [...byAccount.entries()]
            .map(([name, amountPLN]) => ({ name, amountPLN: Math.round(amountPLN) }))
            .sort((a, b) => b.amountPLN - a.amountPLN),
    };
}

/** Spot recurring bills & subscriptions across history (or current housing/subscriptions). */
export function detectRecurring(data) {
    const accMap = new Map((data.accounts || []).map((a) => [a.id, a]));
    const groups = new Map();

    for (const t of data.transactions || []) {
        if (t.type !== 'expense') continue;
        const norm = (t.merchant || '').toLowerCase().replace(/[#\d]+/g, '').trim();
        if (!norm) continue;
        const m = (t.date || '').slice(0, 7);
        if (!groups.has(norm)) {
            groups.set(norm, {
                merchant: t.merchant,
                bank: accMap.get(t.accountId)?.name || 'Bank',
                categoryId: t.categoryId,
                months: new Set(),
                amounts: [],
                lastDate: t.date,
            });
        }
        const g = groups.get(norm);
        g.months.add(m);
        g.amounts.push(Math.abs(Number(t.amountPLN) || 0));
        if (t.date > g.lastDate) g.lastDate = t.date;
    }

    const detected = [];
    for (const g of groups.values()) {
        const isMultiMonth = g.months.size >= 2;
        const isKnownFixed = g.categoryId === 'subscriptions' || g.categoryId === 'housing';
        if (isMultiMonth || isKnownFixed) {
            const avgPLN = g.amounts.reduce((s, v) => s + v, 0) / g.amounts.length;
            detected.push({
                merchant: g.merchant,
                bank: g.bank,
                categoryId: g.categoryId,
                avgPLN: Math.round(avgPLN),
                monthsSeen: g.months.size,
                dayOfMonth: Number((g.lastDate || '2027-01-01').slice(8, 10)),
            });
        }
    }

    return detected.sort((a, b) => b.avgPLN - a.avgPLN).slice(0, 8);
}

/** Net Worth over time (in PLN) reconstructed from append-only balances. */
export function netWorthSeries(data, rates = FALLBACK_RATES) {
    const activeIds = new Set((data.accounts || []).filter((a) => !a.archived).map((a) => a.id));
    const curMap = new Map((data.accounts || []).map((a) => [a.id, a.currency]));
    const entries = (data.balances || [])
        .filter((b) => activeIds.has(b.accountId))
        .sort((a, b) => (a.at || '').localeCompare(b.at || ''));

    const latest = new Map();
    const byDay = new Map();
    for (const e of entries) {
        const cur = curMap.get(e.accountId) || 'PLN';
        latest.set(e.accountId, toPLN(Number(e.amount) || 0, cur, rates));
        const day = (e.at || '').slice(0, 10);
        let total = 0;
        latest.forEach((v) => {
            total += v;
        });
        byDay.set(day, Math.round(total));
    }
    return [...byDay.entries()].map(([day, pln]) => ({
        day,
        t: new Date(day).getTime(),
        pln,
    }));
}

/**
 * 12-Month Roadmap & What-If Simulator (defaults to 2027).
 */
export function buildYearForecast(
    data,
    rates = FALLBACK_RATES,
    {
        year = 2027,
        spendAdjustPct = 0,
        ibkrMonthlyPLN = null,
        ibkrReturnPct = null,
        extraShockPLN = 0,
        extraShockMonth = 7,
    } = {}
) {
    const accounts = accountsWithBalances(data, rates);
    const startNetWorthPLN = accounts.reduce((s, a) => s + a.pln, 0);
    const startInvestPLN = accounts
        .filter((a) => a.type === 'investments' || a.institution === 'ibkr')
        .reduce((s, a) => s + a.pln, 0);

    // Auto-derive live net household income from Us profiles if present (keeps Plan 2027 automatically in sync!)
    let derivedProfileIncomePLN = 0;
    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
        const c = evaluateCouple(data.profiles, rates);
        const cm = data.commonProfile ? evaluateProfile(data.commonProfile, rates) : null;
        derivedProfileIncomePLN = (c?.combinedIncomePLN || 0) + (cm?.totalIncomePLN || 0);
    }
    const baseIncomePLN = derivedProfileIncomePLN > 0
        ? derivedProfileIncomePLN
        : Number(data.settings?.expectedIncomePLN) || 34500;
    const budgetedLivingPLN = (data.categories || [])
        .filter((c) => c.kind === 'expense' && Number(c.monthlyBudgetPLN) > 0)
        .reduce((s, c) => s + Number(c.monthlyBudgetPLN), 0) || 15500;

    const monthlySpendPLN = budgetedLivingPLN * (1 + spendAdjustPct / 100);
    const monthlyIbkr = ibkrMonthlyPLN !== null ? ibkrMonthlyPLN : (Number(data.settings?.ibkrMonthlyTargetPLN) || 14000);
    const annualRet = ibkrReturnPct !== null ? ibkrReturnPct : (Number(data.settings?.ibkrExpectedReturnPct) || 8);
    const monthlyRet = annualRet / 100 / 12;

    const openPlanned = (data.planned || []).filter((p) => !p.done);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    let runningNW = startNetWorthPLN;
    let runningInvest = startInvestPLN;
    const months = [];

    for (let m = 1; m <= 12; m++) {
        const key = `${year}-${String(m).padStart(2, '0')}`;
        const events = openPlanned
            .filter((p) => p.month === key)
            .map((p) => ({
                ...p,
                amountPLN: p.amount ? Math.round(toPLN(Number(p.amount), p.currency || 'PLN', rates)) : 0,
            }));
        const plannedPLN = events.reduce((s, e) => s + e.amountPLN, 0);
        const shockPLN = m === extraShockMonth ? extraShockPLN : 0;

        const investGainPLN = runningInvest * monthlyRet;
        const cashSurplusPLN = baseIncomePLN - monthlySpendPLN - plannedPLN - shockPLN;
        // Contribution is genuinely capped by available positive cash surplus in shock months
        const actualContributionPLN = Math.min(monthlyIbkr, Math.max(cashSurplusPLN, 0));
        runningInvest = Math.max(runningInvest + actualContributionPLN + investGainPLN, 0);
        runningNW += cashSurplusPLN + investGainPLN;

        months.push({
            key,
            index: m,
            name: monthNames[m - 1],
            incomePLN: Math.round(baseIncomePLN),
            livingSpendPLN: Math.round(monthlySpendPLN),
            plannedPLN: Math.round(plannedPLN),
            shockPLN: Math.round(shockPLN),
            events,
            cashSurplusPLN: Math.round(cashSurplusPLN),
            investGainPLN: Math.round(investGainPLN),
            projectedNetWorthPLN: Math.round(runningNW),
        });
    }

    const totalPlannedYearPLN = months.reduce((s, m) => s + m.plannedPLN, 0);
    const totalCashSurplusPLN = months.reduce((s, m) => s + m.cashSurplusPLN, 0);
    const endNetWorthPLN = months[11]?.projectedNetWorthPLN || startNetWorthPLN;

    return {
        year,
        startNetWorthPLN: Math.round(startNetWorthPLN),
        endNetWorthPLN,
        netWorthGainPLN: Math.round(endNetWorthPLN - startNetWorthPLN),
        totalPlannedYearPLN,
        sinkingPerMonthPLN: Math.round(totalPlannedYearPLN / 12),
        totalCashSurplusPLN,
        baseIncomePLN,
        monthlySpendPLN: Math.round(monthlySpendPLN),
        months,
    };
}

/**
 * Reorder an account inside a group or move it into another group.
 * Mutates `draft.accounts` in-place cleanly with normalized 0..N-1 `order` values.
 */
export function reorderAccount(draft, draggedId, targetGroupId, beforeAccountId = null) {
    const accounts = draft.accounts || [];
    const dragged = accounts.find((a) => a.id === draggedId && !a.archived);
    if (!dragged || !targetGroupId) return false;
    if (draggedId === beforeAccountId) return false;

    const prevGroupId = dragged.groupId;
    dragged.groupId = targetGroupId;

    // Sort target group siblings (excluding dragged)
    const targetList = accounts
        .filter((a) => !a.archived && a.groupId === targetGroupId && a.id !== draggedId)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    let insertIdx = targetList.length;
    if (beforeAccountId) {
        const foundIdx = targetList.findIndex((a) => a.id === beforeAccountId);
        if (foundIdx !== -1) insertIdx = foundIdx;
    }
    targetList.splice(insertIdx, 0, dragged);
    targetList.forEach((a, i) => {
        a.order = i;
    });

    // Re-index previous group if moved across groups
    if (prevGroupId && prevGroupId !== targetGroupId) {
        accounts
            .filter((a) => !a.archived && a.groupId === prevGroupId)
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
            .forEach((a, i) => {
                a.order = i;
            });
    }
    return true;
}

/** Move a custom account group up (-1) or down (+1). */
export function moveGroupOrder(draft, groupId, delta) {
    const groups = draft.accountGroups || [];
    const idx = groups.findIndex((g) => g.id === groupId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= groups.length) return false;
    const [item] = groups.splice(idx, 1);
    groups.splice(nextIdx, 0, item);
    return true;
}

// Historical/structural annual currency drift vs USD (conservative long-run FX drag estimates)
export const FX_ANNUAL_DRIFT_VS_USD = {
    USD: 0,
    EUR: -0.5,
    PLN: -1.0,
    KZT: -7.0,
};

/**
 * Compute FX- & Polish-tax-adjusted Real USD APY for an account.
 * - Savings/deposit accounts incur 19% interest tax (Belka tax) unless marked taxFree.
 * - Accumulating ETFs/investments & equity defer dividend/cap-gains tax until sale.
 * - Non-USD currencies apply long-run FX drift vs USD (e.g. KZT ~ -7%/yr).
 */
export function computeRealUsdApy(account) {
    const nominalApy = Math.max(Number(account?.apy) || 0, 0);
    const fxDrift = FX_ANNUAL_DRIFT_VS_USD[account?.currency] ?? 0;
    const isTaxedInterest = account?.type === 'savings' && !account?.taxFree;
    const afterTaxNominal = isTaxedInterest ? nominalApy * 0.81 : nominalApy;
    const realUsd = ((1 + afterTaxNominal / 100) * (1 + fxDrift / 100) - 1) * 100;
    return Math.round(realUsd * 10) / 10;
}

/** Determine whether an account counts as "Working" (actively earning positive yield) vs "Lying Idle". */
export function isAccountWorking(account, groupMap) {
    if (account.yieldMode === 'idle') return false;
    if (Number(account.apy) > 0) return true;
    if (account.yieldMode === 'working') return true;
    // Do NOT count 0% APY accounts (e.g. 0% crypto dust or unrented cash) as earning return
    const grp = groupMap.get(account.groupId);
    return grp?.role === 'working' && account.type !== 'cash' && account.type !== 'everyday' && account.type !== 'crypto';
}

/** Capital-efficiency summary: Money Working vs. Lying Idle + Real-USD FX/Tax Yield + Risk Radar. */
export function summarizeWorkingVsIdle(accounts = [], accountGroups = []) {
    const groupMap = new Map(accountGroups.map((g) => [g.id, g]));
    const workingAccounts = [];
    const idleAccounts = [];

    for (const acc of accounts) {
        const apy = Math.max(Number(acc.apy) || 0, 0);
        const realUsdApy = computeRealUsdApy(acc);
        const estAnnualPLN = (Math.max(acc.pln, 0) * apy) / 100;
        const realAnnualPLN = (Math.max(acc.pln, 0) * realUsdApy) / 100;
        const enriched = {
            ...acc,
            apy,
            realUsdApy,
            estAnnualPLN,
            realAnnualPLN,
            isValueDrag: realUsdApy < 0 && Math.max(acc.pln, 0) > 0,
        };
        if (isAccountWorking(acc, groupMap)) {
            workingAccounts.push(enriched);
        } else {
            idleAccounts.push(enriched);
        }
    }

    workingAccounts.sort((a, b) => b.pln - a.pln);
    idleAccounts.sort((a, b) => b.pln - a.pln);

    const workingPLN = workingAccounts.reduce((s, a) => s + Math.max(a.pln, 0), 0);
    const idlePLN = idleAccounts.reduce((s, a) => s + Math.max(a.pln, 0), 0);
    const totalPLN = workingPLN + idlePLN || 1;

    const estAnnualReturnPLN = workingAccounts.reduce((s, a) => s + a.estAnnualPLN, 0);
    const realAnnualReturnPLN = workingAccounts.reduce((s, a) => s + a.realAnnualPLN, 0);
    const weightedApy = workingPLN > 0 ? (estAnnualReturnPLN / workingPLN) * 100 : 0;
    const weightedRealUsdApy = workingPLN > 0 ? (realAnnualReturnPLN / workingPLN) * 100 : 0;

    // Capital Risk Radar: surface concentration, EM currency, and negative real-yield drags
    const riskAlerts = [];
    const kztPLN = accounts.filter((a) => a.currency === 'KZT').reduce((s, a) => s + Math.max(a.pln, 0), 0);
    const kztPct = Math.round((kztPLN / totalPLN) * 100);
    if (kztPct > 15) {
        riskAlerts.push({
            id: 'risk_kzt',
            severity: kztPct >= 30 ? 'high' : 'warn',
            title: `KZT Currency Exposure: ${kztPct}%`,
            detail: 'EM FX drift (~−7%/yr vs USD) erodes nominal KZT yields. Target <15% KZT.',
        });
    }

    for (const acc of accounts) {
        const sharePct = Math.round((Math.max(acc.pln, 0) / totalPLN) * 100);
        if (!acc.liquid && sharePct > 20) {
            riskAlerts.push({
                id: `risk_illiq_${acc.id}`,
                severity: 'high',
                title: `Illiquid Concentration: ${acc.name} (${sharePct}%)`,
                detail: 'Single illiquid asset exceeds 20% of net worth. Verify cash yield or exit thesis.',
            });
        }
    }

    const valueDragList = workingAccounts.filter((a) => a.isValueDrag);
    if (valueDragList.length > 0) {
        riskAlerts.push({
            id: 'risk_drag',
            severity: 'warn',
            title: `${valueDragList.length} Negative Real-USD Asset${valueDragList.length > 1 ? 's' : ''}`,
            detail: `${valueDragList.map((a) => `${a.name} (${a.realUsdApy}% real USD)`).join(', ')} — loses USD purchasing power after FX drift.`,
        });
    }

    return {
        workingAccounts,
        idleAccounts,
        workingPLN: Math.round(workingPLN),
        idlePLN: Math.round(idlePLN),
        workingPct: Math.round((workingPLN / totalPLN) * 100),
        idlePct: Math.round((idlePLN / totalPLN) * 100),
        estAnnualReturnPLN: Math.round(estAnnualReturnPLN),
        estMonthlyReturnPLN: Math.round(estAnnualReturnPLN / 12),
        realAnnualReturnPLN: Math.round(realAnnualReturnPLN),
        realMonthlyReturnPLN: Math.round(realAnnualReturnPLN / 12),
        weightedApy: Math.round(weightedApy * 10) / 10,
        weightedRealUsdApy: Math.round(weightedRealUsdApy * 10) / 10,
        idleOpportunity6PctPLN: Math.round(idlePLN * 0.6 * 0.06),
        riskAlerts,
    };
}

export const WEEKS_PER_MONTH = 4.3333;
export const HOURS_PER_WEEK = 168;

/** Convert a recurring expense (monthly / weekly / annual) to its monthly PLN equivalent. */
export function recurringToMonthlyPLN(item, rates = FALLBACK_RATES) {
    const basePLN = toPLN(Math.max(Number(item?.amount) || 0, 0), item?.currency || 'PLN', rates);
    if (item?.frequency === 'weekly') return basePLN * WEEKS_PER_MONTH;
    if (item?.frequency === 'annual') return basePLN / 12;
    return basePLN;
}

/**
 * Evaluate a personal profile (Yernar or Ayazhan):
 * - Income streams (fixed salary + hourly side gigs)
 * - Effective hourly worth (base job rate vs blended rate vs net after personal recurring)
 * - Personal recurring expenses + time-cost in work hours
 * - 168-hour weekly time budget & remaining free hours
 */
export function evaluateProfile(profile, rates = FALLBACK_RATES) {
    if (!profile) return null;

    let salaryIncomePLN = 0;
    let salaryHoursPerMonth = 0;
    let sideIncomePLN = 0;
    let sideHoursPerMonth = 0;

    const streams = (profile.incomeStreams || []).map((s) => {
        const amt = Math.max(Number(s.amount) || 0, 0);
        const taxPct = Math.min(Math.max(Number(s.taxPct) || 0, 0), 60);
        const netMult = 1 - taxPct / 100;
        if (s.kind === 'hourly') {
            const hrsMo = Math.max(Number(s.hoursPerMonth) || 0, 0);
            const ratePLN = toPLN(amt, s.currency || 'PLN', rates) * netMult;
            const monthlyPLN = ratePLN * hrsMo;
            sideIncomePLN += monthlyPLN;
            sideHoursPerMonth += hrsMo;
            return {
                ...s,
                taxPct,
                monthlyPLN: Math.round(monthlyPLN),
                hoursPerWeekCalc: hrsMo / WEEKS_PER_MONTH,
                hoursPerMonthCalc: hrsMo,
                hourlyRatePLN: Math.round(ratePLN),
            };
        }
        // Fixed monthly salary
        const hrsWk = Math.max(Number(s.hoursPerWeek) || 0, 0);
        const hrsMo = hrsWk * WEEKS_PER_MONTH;
        const monthlyPLN = toPLN(amt, s.currency || 'PLN', rates) * netMult;
        const ratePLN = hrsMo > 0 ? monthlyPLN / hrsMo : 0;
        salaryIncomePLN += monthlyPLN;
        salaryHoursPerMonth += hrsMo;
        return {
            ...s,
            taxPct,
            monthlyPLN: Math.round(monthlyPLN),
            hoursPerWeekCalc: hrsWk,
            hoursPerMonthCalc: hrsMo,
            hourlyRatePLN: Math.round(ratePLN),
        };
    });

    const blocks = (profile.timeBlocks || []).map((b) => {
        const days = b.days && typeof b.days === 'object'
            ? b.days
            : spreadWeeklyToDays(b.hoursPerWeek, b.label);
        const normDays = {};
        let weeklySum = 0;
        for (const wd of WEEKDAYS) {
            const v = Math.max(Number(days[wd.key]) || 0, 0);
            normDays[wd.key] = Math.round(v * 10) / 10;
            weeklySum += normDays[wd.key];
        }
        return {
            ...b,
            hourKind: b.hourKind || (b.isWork ? 'work' : 'life'),
            days: normDays,
            hoursPerWeek: Math.round(weeklySum * 10) / 10,
        };
    });

    const hasExplicitWorkBlock = blocks.some((b) => b.isWork);
    const workBlockHoursWk = blocks
        .filter((b) => b.isWork)
        .reduce((s, b) => s + b.hoursPerWeek, 0);
    const builderHoursPerWeek = blocks
        .filter((b) => b.hourKind === 'builder')
        .reduce((s, b) => s + b.hoursPerWeek, 0);
    const scheduledNonWorkPerWeek = blocks
        .filter((b) => !b.isWork)
        .reduce((s, b) => s + b.hoursPerWeek, 0);

    const totalIncomePLN = salaryIncomePLN + sideIncomePLN;
    const streamWorkHoursPerMonth = salaryHoursPerMonth + sideHoursPerMonth;
    // Single source of truth: if the profile schedules Work hours in the 7-day Week Plan,
    // use those live hours so editing Monday Work immediately updates Blended Hourly Worth!
    const effectiveWorkHoursPerWeek =
        hasExplicitWorkBlock && workBlockHoursWk > 0
            ? workBlockHoursWk
            : streamWorkHoursPerMonth / WEEKS_PER_MONTH;
    const totalWorkHoursPerMonth = effectiveWorkHoursPerWeek * WEEKS_PER_MONTH;

    const baseHourlyPLN = salaryHoursPerMonth > 0 ? salaryIncomePLN / salaryHoursPerMonth : 0;
    const blendedHourlyPLN = totalWorkHoursPerMonth > 0 ? totalIncomePLN / totalWorkHoursPerMonth : 0;

    const recurring = (profile.recurringExpenses || []).map((r) => {
        const monthlyPLN = recurringToMonthlyPLN(r, rates);
        const workHoursCost = blendedHourlyPLN > 0 ? monthlyPLN / blendedHourlyPLN : 0;
        return {
            ...r,
            monthlyPLN: Math.round(monthlyPLN),
            workHoursCost: Math.round(workHoursCost * 10) / 10,
        };
    });

    const totalRecurringPLN = recurring.reduce((sum, r) => sum + r.monthlyPLN, 0);
    const netContributionPLN = totalIncomePLN - totalRecurringPLN;
    const netHourlyPLN = totalWorkHoursPerMonth > 0 ? netContributionPLN / totalWorkHoursPerMonth : 0;

    // Per-day 24h breakdown for the 7-day colored block week planner
    const dayBreakdown = WEEKDAYS.map((wd) => {
        const dayBlocks = blocks.map((b) => ({
            id: b.id,
            label: b.label,
            emoji: b.emoji,
            color: b.color || '#60a5fa',
            isWork: Boolean(b.isWork),
            hourKind: b.hourKind || (b.isWork ? 'work' : 'life'),
            hours: b.days[wd.key] || 0,
        }));
        const allocated = Math.round(dayBlocks.reduce((s, x) => s + x.hours, 0) * 10) / 10;
        const free = Math.round((24 - allocated) * 10) / 10;
        return {
            ...wd,
            blocks: dayBlocks,
            allocated,
            free,
            over: free < 0,
        };
    });

    const allocatedHoursPerWeek = hasExplicitWorkBlock
        ? workBlockHoursWk + scheduledNonWorkPerWeek
        : effectiveWorkHoursPerWeek + scheduledNonWorkPerWeek;
    const freeHoursPerWeek = HOURS_PER_WEEK - allocatedHoursPerWeek;
    const freeHoursPerDay = freeHoursPerWeek / 7;

    const timeStatus = freeHoursPerWeek < 0 ? 'burnout' : freeHoursPerWeek < 10 ? 'tight' : 'healthy';

    return {
        ...profile,
        streams,
        recurring,
        blocks,
        dayBreakdown,
        salaryIncomePLN: Math.round(salaryIncomePLN),
        sideIncomePLN: Math.round(sideIncomePLN),
        totalIncomePLN: Math.round(totalIncomePLN),
        totalRecurringPLN: Math.round(totalRecurringPLN),
        netContributionPLN: Math.round(netContributionPLN),
        totalWorkHoursPerWeek: Math.round(effectiveWorkHoursPerWeek * 10) / 10,
        totalWorkHoursPerMonth: Math.round(totalWorkHoursPerMonth * 10) / 10,
        workBlockHoursWk: Math.round(workBlockHoursWk * 10) / 10,
        builderHoursPerWeek: Math.round(builderHoursPerWeek * 10) / 10,
        builderHours5Yr: Math.round(builderHoursPerWeek * 260),
        baseHourlyPLN: Math.round(baseHourlyPLN),
        blendedHourlyPLN: Math.round(blendedHourlyPLN),
        netHourlyPLN: Math.round(netHourlyPLN),
        allocatedHoursPerWeek: Math.round(allocatedHoursPerWeek * 10) / 10,
        freeHoursPerWeek: Math.round(freeHoursPerWeek * 10) / 10,
        freeHoursPerDay: Math.round(freeHoursPerDay * 10) / 10,
        timeStatus,
    };
}

/** Household combined metrics across all profiles (Yernar + Ayazhan). */
export function evaluateCouple(profiles = [], rates = FALLBACK_RATES) {
    const evaluated = profiles.map((p) => evaluateProfile(p, rates)).filter(Boolean);
    const combinedIncomePLN = evaluated.reduce((s, p) => s + p.totalIncomePLN, 0);
    const combinedRecurringPLN = evaluated.reduce((s, p) => s + p.totalRecurringPLN, 0);
    const combinedWorkHoursMo = evaluated.reduce((s, p) => s + p.totalWorkHoursPerMonth, 0);
    const combinedHourlyPLN = combinedWorkHoursMo > 0 ? Math.round(combinedIncomePLN / combinedWorkHoursMo) : 0;
    const totalFreeHoursWk = Math.round(evaluated.reduce((s, p) => s + Math.max(p.freeHoursPerWeek, 0), 0) * 10) / 10;
    const combinedBuilderHoursWk = Math.round(evaluated.reduce((s, p) => s + (p.builderHoursPerWeek || 0), 0) * 10) / 10;

    return {
        profiles: evaluated,
        combinedIncomePLN,
        combinedRecurringPLN,
        combinedNetPLN: combinedIncomePLN - combinedRecurringPLN,
        combinedHourlyPLN,
        totalFreeHoursWk,
        combinedBuilderHoursWk,
        combinedBuilderHours5Yr: Math.round(combinedBuilderHoursWk * 260),
    };
}

function monthsUntilMonthKey(targetKey, now = new Date()) {
    if (!targetKey || !targetKey.includes('-')) return 12;
    const [y, m] = targetKey.split('-').map(Number);
    const diff = (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1));
    return Math.max(1, Math.min(diff, 12));
}

/**
 * Evaluate the Common / Household profile:
 * - Shared recurring bills (Apartment, Food, Utilities, Car, Buffer)
 * - Accurate sinking-fund monthly reserve = sum((amount - saved) / monthsUntil) + TBD count
 * - Real 5-year passive compounding projection vs $13M age-35 target ("Equity Gap")
 * - Net monthly household investable cashflow
 */
export function evaluateCommonProfile(
    commonProfile,
    coupleEval,
    planned = [],
    rates = FALLBACK_RATES,
    { currentNetWorthUSD = 0, targetAge35USD = 13_000_000, now = new Date() } = {}
) {
    const base = evaluateProfile(commonProfile, rates);
    if (!base) return null;

    const combinedHourlyPLN = coupleEval?.combinedHourlyPLN || 1;
    const sharedRecurring = (commonProfile.recurringExpenses || []).map((r) => {
        const monthlyPLN = recurringToMonthlyPLN(r, rates);
        const workHoursCost = combinedHourlyPLN > 0 ? Math.round((monthlyPLN / combinedHourlyPLN) * 10) / 10 : 0;
        return { ...r, monthlyPLN: Math.round(monthlyPLN), workHoursCost };
    });
    const sharedRecurringPLN = sharedRecurring.reduce((s, r) => s + r.monthlyPLN, 0);

    const openPlanned = (planned || [])
        .filter((p) => !p.done)
        .map((p) => {
            const hasAmount = Number(p.amount) > 0;
            const amountPLN = hasAmount ? Math.round(toPLN(Number(p.amount), p.currency || 'PLN', rates)) : 0;
            const unfundedPLN = Math.max(amountPLN - (Number(p.savedPLN) || 0), 0);
            const monthsLeft = monthsUntilMonthKey(p.month, now);
            const neededPerMonthPLN = hasAmount ? Math.round(unfundedPLN / monthsLeft) : 0;
            return { ...p, hasAmount, amountPLN, unfundedPLN, monthsLeft, neededPerMonthPLN };
        })
        .sort((a, b) => (a.month || '').localeCompare(b.month || ''));

    const tbdCount = openPlanned.filter((p) => !p.hasAmount).length;
    const plannedTotalPLN = openPlanned.reduce((s, p) => s + p.amountPLN, 0);
    const plannedMonthlyReservePLN = openPlanned.reduce((s, p) => s + p.neededPerMonthPLN, 0);

    const totalHouseholdIncomePLN = (coupleEval?.combinedIncomePLN || 0) + base.totalIncomePLN;
    const personalRecurringTotalPLN = coupleEval?.combinedRecurringPLN || 0;
    const totalAllExpensesPLN = sharedRecurringPLN + personalRecurringTotalPLN;
    const monthlyCashflowBeforePlannedPLN = totalHouseholdIncomePLN - totalAllExpensesPLN;
    const monthlyInvestableCashflowPLN = monthlyCashflowBeforePlannedPLN - plannedMonthlyReservePLN;

    // 5-Year passive projection @ 10% USD CAGR vs $13M target (shows Equity Gap honestly)
    const monthlyInvestUSD = Math.max(toUSD(monthlyInvestableCashflowPLN, 'PLN', rates), 0);
    const rMo = 0.1 / 12;
    let proj5YrUSD = Math.max(currentNetWorthUSD, 0);
    for (let i = 0; i < 60; i++) {
        proj5YrUSD = proj5YrUSD * (1 + rMo) + monthlyInvestUSD;
    }
    const equityGap5YrUSD = Math.max(targetAge35USD - proj5YrUSD, 0);

    return {
        ...base,
        recurring: sharedRecurring,
        sharedRecurringPLN,
        sharedIncomePLN: base.totalIncomePLN,
        totalHouseholdIncomePLN,
        personalRecurringTotalPLN,
        totalAllExpensesPLN,
        openPlanned,
        tbdCount,
        plannedTotalPLN,
        plannedMonthlyReservePLN,
        monthlyCashflowBeforePlannedPLN,
        monthlyInvestableCashflowPLN,
        combinedHourlyPLN,
        proj5YrPassiveUSD: Math.round(proj5YrUSD),
        targetAge35USD,
        equityGap5YrUSD: Math.round(equityGap5YrUSD),
    };
}
