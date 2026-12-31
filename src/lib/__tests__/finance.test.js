import { describe, it, expect } from 'vitest';
import { convert, toPLN, fromPLN, formatMoney, FALLBACK_RATES } from '../../currencyService';
import { migrateToV3, seedDataV3, normalizeTransaction } from '../schema';
import { parseAmount, parseDate, parseTabularRows, parseStatementPdfText } from '../importers';
import { prepareImportBatch, categorizeTransaction, findSimilarPending, suggestCategoryFromHistory } from '../categorizer';
import {
    summarizeMonth,
    buildYearForecast,
    accountsWithBalances,
    reorderAccount,
    moveGroupOrder,
    computeRealUsdApy,
    summarizeWorkingVsIdle,
    evaluateProfile,
    evaluateCouple,
    evaluateCommonProfile,
    recurringToMonthlyPLN,
} from '../analytics';

describe('Currency service', () => {
    it('converts between PLN, USD, KZT, and EUR accurately', () => {
        const rates = { USD: 1, PLN: 4.0, KZT: 500, EUR: 0.9 };
        expect(toPLN(100, 'USD', rates)).toBeCloseTo(400, 5);
        expect(toPLN(50000, 'KZT', rates)).toBeCloseTo(400, 5);
        expect(fromPLN(400, 'USD', rates)).toBeCloseTo(100, 5);
        expect(convert(90, 'EUR', 'PLN', rates)).toBeCloseTo(400, 5);
    });

    it('formats currencies cleanly with tabular spacing', () => {
        expect(formatMoney(12500, 'PLN')).toContain('zł');
        expect(formatMoney(12500, 'USD', { compact: true })).toBe('$12.5k');
        expect(formatMoney(-450, 'EUR')).toBe('−€450');
        expect(formatMoney(2500000, 'KZT', { compact: true })).toBe('2.5M ₸');
    });
});

describe('Schema v2 -> v3 migration', () => {
    it('preserves v2 balances, budgets, spends, and ensures all 6 core institutions exist', () => {
        const v2 = {
            version: 2,
            goal: { amountUSD: 100000, deadline: '2027-01-01', title: 'Road to $100K' },
            accounts: [
                { id: 'a1', name: 'Safe Stocks', type: 'investments', currency: 'USD', archived: false },
                { id: 'a2', name: 'Kaspi', type: 'savings', currency: 'KZT', archived: false },
                { id: 'a3', name: 'Millennium', type: 'everyday', currency: 'PLN', archived: false },
            ],
            balances: [
                { id: 'b1', accountId: 'a1', amount: 38000, at: '2026-12-01T00:00:00.000Z' },
                { id: 'b2', accountId: 'a2', amount: 2500000, at: '2026-12-01T00:00:00.000Z' },
                { id: 'b3', accountId: 'a3', amount: 7200, at: '2026-12-01T00:00:00.000Z' },
            ],
            budgets: [{ id: 'bg1', label: 'Food', amount: 2800, emoji: '🛒' }],
            spends: [{ id: 'sp1', budgetId: 'bg1', amount: 240, at: '2026-12-15T10:00:00.000Z', note: 'Lidl' }],
            planned: [{ id: 'pl1', label: 'Italy Trip', month: '2027-04', amount: 5000, done: false }],
        };

        const v3 = migrateToV3(v2, FALLBACK_RATES);
        expect(v3.version).toBe(3);
        const insts = new Set(v3.accounts.map((a) => a.institution));
        expect(insts.has('pko')).toBe(true);
        expect(insts.has('millennium')).toBe(true);
        expect(insts.has('pekao')).toBe(true);
        expect(insts.has('kaspi')).toBe(true);
        expect(insts.has('freedom')).toBe(true);
        expect(insts.has('ibkr')).toBe(true);
        expect(v3.categories.find((c) => c.id === 'groceries')?.monthlyBudgetPLN).toBe(2800);
        expect(v3.transactions).toHaveLength(1);
        expect(v3.transactions[0].categoryId).toBe('groceries');
        expect(v3.transactions[0].amount).toBe(-240);
    });
});

describe('Local bank statement parsers', () => {
    it('parses localized amounts and dates across Polish/Kazakh/US formats', () => {
        expect(parseAmount('-1 234,56 PLN')).toBeCloseTo(-1234.56, 2);
        expect(parseAmount('+ 250 000,00 ₸')).toBeCloseTo(250000, 2);
        expect(parseAmount('(450.25)')).toBeCloseTo(-450.25, 2);
        expect(parseDate('14.01.27')).toBe('2027-01-14');
        expect(parseDate('14.01.2027')).toBe('2027-01-14');
        expect(parseDate('20270114')).toBe('2027-01-14');
    });

    it('parses PKO BP iPKO CSV including ending balance and merchant', () => {
        const rows = [
            ['Data operacji', 'Data waluty', 'Typ transakcji', 'Kwota', 'Waluta', 'Saldo po transakcji', 'Opis transakcji'],
            ['2027-01-14', '2027-01-14', 'Płatność kartą', '-248,50', 'PLN', '18 420,00', 'Lokalizacja: Adres: BIEDRONKA 4421 WARSZAWA'],
            ['2027-01-02', '2027-01-02', 'Przelew na rachunek', '+21 500,00', 'PLN', '18 668,50', 'Tytuł: Wynagrodzenie Styczeń'],
        ];
        const res = parseTabularRows(rows, { filename: 'ipko_history.csv' });
        expect(res.institution).toBe('pko');
        expect(res.transactions).toHaveLength(2);
        expect(res.transactions[0].amount).toBeCloseTo(-248.5, 2);
        expect(res.transactions[0].merchant).toContain('BIEDRONKA');
        expect(res.endingBalance?.amount).toBeCloseTo(18420, 2);
    });

    it('parses Bank Millennium CSV with split Obciążenia / Uznania columns', () => {
        const rows = [
            ['Numer rachunku/karty', 'Data transakcji', 'Data rozliczenia', 'Rodzaj transakcji', 'Na konto/Z konta', 'Odbiorca/Zleceniodawca', 'Opis', 'Obciążenia', 'Uznania', 'Saldo', 'Waluta'],
            ['PL1234', '2027-01-10', '2027-01-11', 'Płatność kartą', '', 'LIDL POLSKA', 'Zakupy', '-412,00', '', '7 150,00', 'PLN'],
            ['PL1234', '2027-01-02', '2027-01-02', 'Przelew przychodzący', '', 'EMPLOYER SP ZOO', 'Wynagrodzenie', '', '12 800,00', '7 562,00', 'PLN'],
        ];
        const res = parseTabularRows(rows, { filename: 'millennium.csv' });
        expect(res.institution).toBe('millennium');
        expect(res.transactions).toHaveLength(2);
        expect(res.transactions[0].amount).toBe(-412);
        expect(res.transactions[1].amount).toBe(12800);
        expect(res.endingBalance?.amount).toBe(7150);
    });

    it('parses Bank Pekao CSV even with preamble metadata rows', () => {
        const rows = [
            ['Pekao24 - Historia operacji'],
            ['Rachunek: PL999'],
            ['Data księgowania', 'Data waluty', 'Nadawca / Odbiorca', 'Tytułem', 'Kwota operacji', 'Waluta'],
            ['12.01.2027', '12.01.2027', 'SPOTIFY AB', 'Subscription', '-49,99', 'PLN'],
        ];
        const res = parseTabularRows(rows, { filename: 'pekao_export.csv' });
        expect(res.institution).toBe('pekao');
        expect(res.transactions).toHaveLength(1);
        expect(res.transactions[0].amount).toBeCloseTo(-49.99, 2);
        expect(res.transactions[0].merchant).toBe('SPOTIFY AB');
    });

    it('parses Kaspi Gold PDF text including KZT amounts and ending balance', () => {
        const pdfText = `
Kaspi Gold Выписка по счету
Доступно на 14.01.27: 2 840 000,00 ₸
14.01.27 - 9 800,00 ₸ Покупка Coffee Boom
13.01.27 - 38 500,00 ₸ Покупка Magnum Cash & Carry
02.01.27 + 250 000,00 ₸ Пополнение Kaspi Deposit
        `;
        const res = parseStatementPdfText(pdfText, { filename: 'kaspi_gold.pdf' });
        expect(res.institution).toBe('kaspi');
        expect(res.transactions).toHaveLength(3);
        expect(res.transactions[0].date).toBe('2027-01-14');
        expect(res.transactions[0].amount).toBe(-9800);
        expect(res.transactions[0].currency).toBe('KZT');
        expect(res.transactions[0].merchant).toBe('Coffee Boom');
        expect(res.endingBalance?.amount).toBe(2840000);
    });

    it('parses Freedom Bank Russian XLSX/CSV rows', () => {
        const rows = [
            ['Дата', 'Операция', 'Детали', 'Дебет', 'Кредит', 'Валюта'],
            ['11.01.2027', 'Покупка', 'AIR ASTANA TICKETS', '420.00', '', 'USD'],
        ];
        const res = parseTabularRows(rows, { filename: 'freedom_statement.xlsx' });
        expect(res.institution).toBe('freedom');
        expect(res.transactions).toHaveLength(1);
        expect(res.transactions[0].amount).toBe(-420);
        expect(res.transactions[0].currency).toBe('USD');
    });

    it('parses IBKR Activity Statement multi-section CSV', () => {
        const rows = [
            ['Statement', 'Header', 'Field Name', 'Field Value'],
            ['Net Asset Value', 'Data', 'Total', '0', '0', '0', '44800.50'],
            ['Deposits & Withdrawals', 'Data', 'USD', '2027-01-10', 'Electronic Fund Transfer', '3000'],
            ['Dividends', 'Data', 'USD', '2027-01-05', 'VWRA Cash Dividend', '185.40'],
        ];
        const res = parseTabularRows(rows, { filename: 'ibkr_activity.csv' });
        expect(res.institution).toBe('ibkr');
        expect(res.endingBalance?.amount).toBeCloseTo(44800.5, 2);
        expect(res.transactions).toHaveLength(2);
        expect(res.transactions[0].type).toBe('transfer');
        expect(res.transactions[1].categoryId).toBe('dividends');
    });
});

describe('Categorization, deduplication, and analytics', () => {
    it('auto-categorizes PL/KZ merchants, deduplicates overlaps, and excludes transfers from expenses', () => {
        const doc = seedDataV3();
        const batch1 = prepareImportBatch({
            rawRows: [
                { date: '2027-01-14', amount: -250, currency: 'PLN', merchant: 'Biedronka #4421' },
                { date: '2027-01-13', amount: -10000, currency: 'KZT', merchant: 'Magnum Astana' },
                { date: '2027-01-10', amount: -12000, currency: 'PLN', merchant: 'Przelew własny IBKR' },
                { date: '2027-01-02', amount: 21500, currency: 'PLN', merchant: 'Wynagrodzenie' },
            ],
            accountId: 'acc_pko',
            source: 'pko',
            existingTransactions: [],
            rules: doc.rules,
            rates: FALLBACK_RATES,
        });

        expect(batch1.transactions).toHaveLength(4);
        expect(batch1.transactions[0].categoryId).toBe('groceries');
        expect(batch1.transactions[1].categoryId).toBe('groceries');
        expect(batch1.transactions[2].type).toBe('transfer');
        expect(batch1.transactions[3].type).toBe('income');

        // Re-importing the exact same rows skips 100% as duplicates
        const batch2 = prepareImportBatch({
            rawRows: [{ date: '2027-01-14', amount: -250, currency: 'PLN', merchant: 'Biedronka #4421' }],
            accountId: 'acc_pko',
            source: 'pko',
            existingTransactions: batch1.transactions,
            rules: doc.rules,
            rates: FALLBACK_RATES,
        });
        expect(batch2.transactions).toHaveLength(0);
        expect(batch2.skippedDuplicates).toBe(1);

        // Analytics excludes internal transfer from monthly expenses
        doc.transactions = batch1.transactions;
        const summary = summarizeMonth(doc, FALLBACK_RATES, '2027-01', new Date('2027-01-14T12:00:00Z'));
        expect(summary.incomePLN).toBe(21500);
        expect(summary.expensePLN).toBeLessThan(400); // Biedronka 250 + Magnum ~79 PLN, NOT 12,000 transfer!
        expect(summary.transferPLN).toBe(12000);
        expect(summary.safeDailyPLN).toBeGreaterThan(0);
    });

    it('builds a 12-month 2027 forecast incorporating planned trips, profile income sync, and shock-month IBKR cap', () => {
        const doc = seedDataV3();
        const fBase = buildYearForecast(doc, FALLBACK_RATES, { year: 2027, spendAdjustPct: 0, ibkrMonthlyPLN: 14000, ibkrReturnPct: 8 });
        const fCut = buildYearForecast(doc, FALLBACK_RATES, { year: 2027, spendAdjustPct: -15, ibkrMonthlyPLN: 14000, ibkrReturnPct: 8 });

        expect(fBase.months).toHaveLength(12);
        expect(fBase.totalPlannedYearPLN).toBeGreaterThan(0);
        expect(fCut.endNetWorthPLN).toBeGreaterThan(fBase.endNetWorthPLN);
        // Auto-derived from Us profiles (Yernar + Ayazhan)
        expect(fBase.baseIncomePLN).toBeGreaterThan(50000);

        // Huge negative cashflow shock in July should NOT compound phantom IBKR contributions
        const fShock = buildYearForecast(doc, FALLBACK_RATES, {
            year: 2027,
            ibkrMonthlyPLN: 14000,
            ibkrReturnPct: 8,
            extraShockPLN: 120000,
            extraShockMonth: 7,
        });
        expect(fShock.months[6].cashSurplusPLN).toBeLessThan(0);
        // Net worth drops by 120,000 shock PLUS lost compounding on the skipped 14,000 July IBKR contribution
        expect(fShock.endNetWorthPLN).toBeLessThan(fBase.endNetWorthPLN - 120000);
    });

    it('separates True Bank Cash (excluding IBKR equities) from liquidNetWorthPLN', () => {
        const doc = seedDataV3();
        const summary = summarizeMonth(doc, FALLBACK_RATES, '2026-12');
        expect(summary.trueCashPLN).toBeGreaterThan(0);
        // Liquid Net Worth includes IBKR stocks (~170k+ PLN), True Bank Cash must be strictly smaller
        expect(summary.trueCashPLN).toBeLessThan(summary.liquidNetWorthPLN);
    });

    it('flags unknown expense merchants for 1-tap inbox review', () => {
        const res = categorizeTransaction({ amount: -99, merchant: 'RANDOM LOCAL SHOP XYZ' });
        expect(res.categoryId).toBe('uncategorized');
        expect(res.needsReview).toBe(true);
    });

    it('groups similar pending merchants for 1-tap batch categorization and suggests from history', () => {
        const pending = [
            { id: '1', merchant: 'KAWIARNIA AROMA #102', note: '', needsReview: true },
            { id: '2', merchant: 'KAWIARNIA AROMA #204', note: '', needsReview: true },
            { id: '3', merchant: 'COMPLETELY DIFFERENT SHOP', note: '', needsReview: true },
        ];
        const similar = findSimilarPending(pending[0], pending);
        expect(similar).toHaveLength(1);
        expect(similar[0].id).toBe('2');

        const history = [
            ...pending,
            { id: 'h1', merchant: 'KAWIARNIA AROMA WARSAW', note: '', categoryId: 'dining', needsReview: false },
        ];
        expect(suggestCategoryFromHistory(pending[0], history)).toBe('dining');
    });
});

describe('Account groups, drag reorder, and Working vs Idle capital efficiency', () => {
    it('reorders accounts within a group and moves accounts across groups cleanly', () => {
        const doc = seedDataV3();
        // Move PKO from grp_idle into grp_working right before acc_kaspi
        const moved = reorderAccount(doc, 'acc_pko', 'grp_working', 'acc_kaspi');
        expect(moved).toBe(true);
        const workingIds = doc.accounts
            .filter((a) => a.groupId === 'grp_working')
            .sort((a, b) => a.order - b.order)
            .map((a) => a.id);
        expect(workingIds[0]).toBe('acc_ibkr');
        expect(workingIds[1]).toBe('acc_pko');
        expect(workingIds[2]).toBe('acc_kaspi');

        // Reorder groups
        expect(moveGroupOrder(doc, 'grp_idle', -1)).toBe(true);
        expect(doc.accountGroups[0].id).toBe('grp_idle');
    });

    it('computes Working vs Idle split, FX/tax-adjusted Real USD APY, and Capital Risk Radar alerts', () => {
        // Real USD APY math:
        // Kaspi KZT 14% savings: 14 * 0.81 = 11.34% after-tax -> (1.1134 * 0.93 - 1) * 100 = 3.5% real USD
        expect(computeRealUsdApy({ type: 'savings', currency: 'KZT', apy: 14 })).toBeCloseTo(3.5, 1);
        // Astana KZT 6% rental property (no savings Belka tax, -7% FX drift): (1.06 * 0.93 - 1) = -1.4% real USD (value drag!)
        expect(computeRealUsdApy({ type: 'property', currency: 'KZT', apy: 6 })).toBeCloseTo(-1.4, 1);
        // IBKR USD 8% ETF: 0% FX drift, deferred cap-gains = 8.0% real USD
        expect(computeRealUsdApy({ type: 'investments', currency: 'USD', apy: 8 })).toBe(8);

        const doc = seedDataV3();
        const enriched = accountsWithBalances(doc, FALLBACK_RATES);
        const eff = summarizeWorkingVsIdle(enriched, doc.accountGroups);

        expect(eff.workingAccounts.length).toBeGreaterThan(0);
        expect(eff.idleAccounts.length).toBeGreaterThan(0);
        expect(eff.workingPct + eff.idlePct).toBeGreaterThanOrEqual(99);
        expect(eff.workingPct + eff.idlePct).toBeLessThanOrEqual(101);
        expect(eff.estAnnualReturnPLN).toBeGreaterThan(0);
        expect(eff.weightedApy).toBeGreaterThan(0);
        expect(eff.weightedRealUsdApy).toBeLessThan(eff.weightedApy);
        expect(eff.idleOpportunity6PctPLN).toBeGreaterThan(0);

        // Risk Radar triggers KZT exposure & illiquid concentration warnings when thresholds exceeded
        const riskyAccounts = [
            { id: 'a_apt', name: 'Astana Apt', type: 'property', currency: 'KZT', apy: 6, liquid: false, pln: 500000, groupId: 'grp_working' },
            { id: 'a_ibkr', name: 'IBKR', type: 'investments', currency: 'USD', apy: 8, liquid: true, pln: 200000, groupId: 'grp_working' },
        ];
        const riskyEff = summarizeWorkingVsIdle(riskyAccounts, doc.accountGroups);
        expect(riskyEff.riskAlerts.some((r) => r.id === 'risk_kzt')).toBe(true);
        expect(riskyEff.riskAlerts.some((r) => r.id === 'risk_illiq_a_apt')).toBe(true);
        expect(riskyEff.riskAlerts.some((r) => r.id === 'risk_drag')).toBe(true);
    });
});

describe('Personal evaluations (Us tab: income, hourly worth, recurring, 168h budget)', () => {
    it('computes blended hourly worth from fixed salary + hourly mentorship and time-cost per expense', () => {
        const rates = { USD: 1, PLN: 4.0, KZT: 500, EUR: 0.9 };
        const yernar = {
            id: 'yernar',
            name: 'Yernar',
            incomeStreams: [
                { id: 's1', label: 'Netflix', kind: 'salary', amount: 40000, currency: 'PLN', hoursPerWeek: 50 },
                { id: 's2', label: 'Mentorship', kind: 'hourly', amount: 100, currency: 'USD', hoursPerMonth: 4 },
            ],
            recurringExpenses: [
                { id: 'r1', label: 'Gym', amount: 280, currency: 'PLN', frequency: 'monthly' },
                { id: 'r2', label: 'Annual Club', amount: 2400, currency: 'PLN', frequency: 'annual' },
            ],
            timeBlocks: [
                { id: 't1', label: 'Sleep', hoursPerWeek: 56 },
                { id: 't2', label: 'Gym', hoursPerWeek: 6 },
                { id: 't3', label: 'Rest', hoursPerWeek: 12 },
                { id: 't4', label: 'Family', hoursPerWeek: 20 },
            ],
        };

        expect(recurringToMonthlyPLN(yernar.recurringExpenses[1], rates)).toBeCloseTo(200, 1);
        const ev = evaluateProfile(yernar, rates);

        // 40,000 + (100 * 4 * 4.0) = 41,600 PLN/mo
        expect(ev.totalIncomePLN).toBe(41600);
        expect(ev.sideIncomePLN).toBe(1600);
        // Base Netflix rate ~ 40,000 / (50 * 4.3333) = ~185 PLN/hr; blended slightly higher due to 400 PLN/hr mentorship
        expect(ev.baseHourlyPLN).toBeGreaterThan(180);
        expect(ev.blendedHourlyPLN).toBeGreaterThan(ev.baseHourlyPLN);
        expect(ev.totalRecurringPLN).toBe(480);
        expect(ev.recurring[0].workHoursCost).toBeGreaterThan(1);
        // 168 - (50 + 4/4.3333 + 56 + 6 + 12 + 20) = ~23.1h free
        expect(ev.freeHoursPerWeek).toBeGreaterThan(20);
        expect(ev.timeStatus).toBe('healthy');
        expect(ev.dayBreakdown).toHaveLength(7);
        expect(ev.dayBreakdown[0].key).toBe('mon');
    });

    it('computes per-weekday 24h colored blocks accurately and flags overbooked days', () => {
        const doc = seedDataV3();
        const yernar = evaluateProfile(doc.profiles[0], FALLBACK_RATES);
        expect(yernar.dayBreakdown).toHaveLength(7);
        const mon = yernar.dayBreakdown.find((d) => d.key === 'mon');
        // Mon: 7.5 sleep + 10 work + 1.5 gym + 1.5 rest + 2 family = 22.5h -> 1.5h free
        expect(mon.allocated).toBe(22.5);
        expect(mon.free).toBe(1.5);
        expect(mon.over).toBe(false);
        const sat = yernar.dayBreakdown.find((d) => d.key === 'sat');
        // Sat has way more free time than Mon
        expect(sat.free).toBeGreaterThan(mon.free);
    });

    it('detects burnout when weekly allocated hours exceed 168 and aggregates couple totals', () => {
        const doc = seedDataV3();
        const couple = evaluateCouple(doc.profiles, FALLBACK_RATES);
        expect(couple.profiles).toHaveLength(2);
        expect(couple.combinedIncomePLN).toBeGreaterThan(50000);
        expect(couple.combinedHourlyPLN).toBeGreaterThan(100);

        const overworked = evaluateProfile(
            {
                id: 'burn',
                incomeStreams: [{ id: 's', kind: 'salary', amount: 10000, currency: 'PLN', hoursPerWeek: 80 }],
                recurringExpenses: [],
                timeBlocks: [
                    { id: 't1', label: 'Sleep', hoursPerWeek: 56 },
                    { id: 't2', label: 'Family', hoursPerWeek: 40 },
                ],
            },
            FALLBACK_RATES
        );
        expect(overworked.freeHoursPerWeek).toBeLessThan(0);
        expect(overworked.timeStatus).toBe('burnout');
    });

    it('syncs Week Plan Work hours into Blended Hourly Worth, applies optional taxPct, and tracks Builder hours', () => {
        const rates = { USD: 1, PLN: 4.0, KZT: 500, EUR: 0.9 };
        const profile = {
            id: 'yernar',
            incomeStreams: [
                { id: 's1', label: 'Netflix', kind: 'salary', amount: 50000, currency: 'PLN', hoursPerWeek: 50, taxPct: 20 },
            ],
            recurringExpenses: [],
            timeBlocks: [
                { id: 'w1', label: 'Work', isWork: true, hourKind: 'work', days: { mon: 8, tue: 8, wed: 8, thu: 8, fri: 8, sat: 0, sun: 0 } }, // 40h/wk override!
                { id: 'b1', label: 'Builder', hourKind: 'builder', days: { mon: 0, tue: 1, wed: 1, thu: 1, fri: 0, sat: 3, sun: 3 } }, // 9h/wk
                { id: 'sl', label: 'Sleep', hourKind: 'life', days: { mon: 8, tue: 8, wed: 8, thu: 8, fri: 8, sat: 8, sun: 8 } },
            ],
        };
        const ev = evaluateProfile(profile, rates);
        // 50,000 gross * (1 - 0.20) = 40,000 net
        expect(ev.totalIncomePLN).toBe(40000);
        // Uses 40h/wk from Week Plan Work block (NOT 50h/wk from salary stream)
        expect(ev.totalWorkHoursPerWeek).toBe(40);
        expect(ev.blendedHourlyPLN).toBe(Math.round(40000 / (40 * 4.3333)));
        expect(ev.builderHoursPerWeek).toBe(9);
        expect(ev.builderHours5Yr).toBe(9 * 260);
    });

    it('evaluates Common / Family profile with per-item sinking reserve, TBD count, and 5-year $13M equity gap', () => {
        const doc = seedDataV3();
        const couple = evaluateCouple(doc.profiles, FALLBACK_RATES);
        const now = new Date('2026-12-31T12:00:00Z');
        const planned = [
            { id: 'p1', label: 'Italy Trip', month: '2027-04', amount: 8000, savedPLN: 2000, currency: 'PLN', done: false }, // 4 mo away -> 6000/4 = 1500/mo
            { id: 'p2', label: 'Parents Visit', month: '2027-07', amount: null, currency: 'PLN', done: false }, // TBD
        ];
        const common = evaluateCommonProfile(doc.commonProfile, couple, planned, FALLBACK_RATES, {
            currentNetWorthUSD: 100000,
            targetAge35USD: 13_000_000,
            now,
        });

        expect(common.sharedRecurringPLN).toBeGreaterThan(10000);
        expect(common.openPlanned).toHaveLength(2);
        expect(common.tbdCount).toBe(1);
        expect(common.plannedTotalPLN).toBe(8000);
        expect(common.plannedMonthlyReservePLN).toBe(1500);
        expect(common.monthlyInvestableCashflowPLN).toBe(
            common.totalHouseholdIncomePLN -
                common.sharedRecurringPLN -
                common.personalRecurringTotalPLN -
                common.plannedMonthlyReservePLN
        );
        expect(common.proj5YrPassiveUSD).toBeGreaterThan(100000);
        expect(common.equityGap5YrUSD).toBe(13_000_000 - common.proj5YrPassiveUSD);
    });
});
