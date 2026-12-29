import React, { useMemo, useState } from 'react';
import { Upload, Search, CheckCircle2, Sparkles } from 'lucide-react';
import { formatMoney, fromPLN } from '../currencyService';
import { INSTITUTIONS, shortCategoryLabel } from '../lib/schema';
import { learnMerchantRule } from '../lib/categorizer';

const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'expense', label: 'Expenses' },
    { id: 'income', label: 'Income' },
    { id: 'transfer', label: 'Transfers' },
    { id: 'PL', label: '🇵🇱 Poland' },
    { id: 'KZ', label: '🇰🇿 Kazakhstan' },
    { id: 'Yernar', label: 'Yernar' },
    { id: 'Aya', label: 'Aya' },
];

export default function ActivityView({
    data,
    summary,
    rates,
    displayCurrency,
    onOpenImport,
    onOpenTriage,
    onEdit,
    update,
}) {
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [monthScope, setMonthScope] = useState('all'); // 'month' | 'all'
    const [learnRules, setLearnRules] = useState(true);

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);
    const accMap = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);
    const catMap = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);

    const inboxItems = useMemo(
        () =>
            (data.transactions || [])
                .filter((t) => t.needsReview)
                .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
        [data.transactions]
    );

    const quickCategories = useMemo(
        () =>
            (data.categories || []).filter((c) =>
                ['groceries', 'dining', 'transport', 'aya', 'yernar', 'housing', 'health', 'travel', 'subscriptions', 'buffer', 'transfer', 'salary'].includes(c.id)
            ),
        [data.categories]
    );

    const categorizeInboxItem = (tx, cat) => {
        const nextType = cat.kind === 'transfer' ? 'transfer' : cat.kind === 'income' ? 'income' : 'expense';
        const nextOwner = cat.owner && cat.owner !== 'Shared' ? cat.owner : tx.owner || 'Shared';

        update((draft) => {
            const target = draft.transactions.find((x) => x.id === tx.id);
            if (!target) return;
            target.categoryId = cat.id;
            target.type = nextType;
            target.owner = nextOwner;
            target.needsReview = false;

            if (learnRules) {
                const rule = learnMerchantRule(draft, tx.merchant, {
                    categoryId: cat.id,
                    type: nextType,
                    owner: nextOwner,
                });
                // Auto-apply learned rule to other pending inbox rows with the same merchant!
                if (rule) {
                    const re = new RegExp(rule.pattern, 'i');
                    for (const other of draft.transactions) {
                        if (other.needsReview && re.test(`${other.merchant} ${other.note}`)) {
                            other.categoryId = cat.id;
                            other.type = nextType;
                            other.owner = nextOwner;
                            other.needsReview = false;
                        }
                    }
                }
            }
        }, `Categorized as ${cat.emoji} ${cat.label}`);
    };

    const filteredTx = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (data.transactions || [])
            .filter((t) => {
                if (monthScope === 'month' && (t.date || '').slice(0, 7) !== summary.targetMonth) return false;
                const acc = accMap.get(t.accountId);
                const cat = catMap.get(t.categoryId);
                if (filter === 'expense' && t.type !== 'expense') return false;
                if (filter === 'income' && t.type !== 'income') return false;
                if (filter === 'transfer' && t.type !== 'transfer') return false;
                if (filter === 'PL' && acc?.country !== 'PL') return false;
                if (filter === 'KZ' && acc?.country !== 'KZ') return false;
                if (filter === 'Yernar' && t.owner !== 'Yernar') return false;
                if (filter === 'Aya' && t.owner !== 'Aya') return false;
                if (q) {
                    const hay = `${t.merchant} ${t.note} ${acc?.name || ''} ${cat?.label || ''} ${t.owner}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            })
            .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''));
    }, [data.transactions, monthScope, summary.targetMonth, filter, search, accMap, catMap]);

    // Group by Day (Apple Wallet style)
    const groupedDays = useMemo(() => {
        const map = new Map();
        for (const t of filteredTx) {
            const day = t.date || 'Unknown';
            if (!map.has(day)) map.set(day, []);
            map.get(day).push(t);
        }
        return [...map.entries()].map(([day, list]) => {
            const spentPLN = list
                .filter((x) => x.type === 'expense')
                .reduce((s, x) => s + Math.abs(Number(x.amountPLN) || 0), 0);
            return { day, list, spentPLN };
        });
    }, [filteredTx]);

    const coreInsts = ['pko', 'millennium', 'pekao', 'kaspi', 'freedom', 'ibkr'];

    return (
        <>
            {/* SUNDAY IMPORT & BANK FRESHNESS STRIP */}
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                        <h2 className="card-title">Local Bank Statement Import</h2>
                        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                            100% private in-browser parsing (CSV, XLSX, PDF, IBKR XML) · auto-deduplicated
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenTriage}>
                            <Sparkles size={14} /> Weekly Categorize{inboxItems.length > 0 ? ` (${inboxItems.length})` : ' & Rules'}
                        </button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenImport()}>
                            <Upload size={14} /> Drop Statement File
                        </button>
                    </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                    {coreInsts.map((instId) => {
                        const meta = INSTITUTIONS[instId];
                        const acc = summary.accounts.find((a) => a.institution === instId);
                        const days = acc?.daysSinceImport;
                        const stale = days !== null && days !== undefined && days >= 7;
                        return (
                            <button
                                key={instId}
                                type="button"
                                onClick={() => onOpenImport(acc?.id || null)}
                                style={{
                                    padding: 11,
                                    borderRadius: 14,
                                    background: 'var(--surface-2)',
                                    border: `1px solid ${stale ? 'rgba(251, 191, 36, 0.45)' : 'var(--border)'}`,
                                    textAlign: 'left',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 6,
                                    transition: 'border-color 0.15s',
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span className="bank-badge sm" style={{ background: meta.color }}>
                                        {meta.short}
                                    </span>
                                    <span style={{ fontSize: '0.72rem', color: stale ? 'var(--gold)' : 'var(--text-3)', fontWeight: 600 }}>
                                        {days === null || days === undefined ? 'Never' : days === 0 ? 'Today ✓' : `${days}d ago`}
                                    </span>
                                </div>
                                <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>{meta.name}</div>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>{meta.formatHint}</div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* 1-TAP CATEGORIZATION INBOX */}
            {inboxItems.length > 0 && (
                <section className="card" style={{ borderLeft: '4px solid var(--gold)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div>
                            <h2 className="card-title">1-Tap Categorization Inbox ({inboxItems.length})</h2>
                            <div className="muted" style={{ fontSize: '0.76rem', marginTop: 2 }}>
                                Tap a category chip to classify & move straight into your envelopes
                            </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                            <label className="toggle-label">
                                <input type="checkbox" checked={learnRules} onChange={(e) => setLearnRules(e.target.checked)} />
                                <span>Remember rules</span>
                            </label>
                            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenTriage}>
                                <Sparkles size={14} /> Focus Mode (1–9 keys) →
                            </button>
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {inboxItems.slice(0, 10).map((item) => {
                            const acc = accMap.get(item.accountId);
                            const inst = INSTITUTIONS[acc?.institution || 'other'] || INSTITUTIONS.other;
                            return (
                                <div
                                    key={item.id}
                                    style={{
                                        padding: 13,
                                        borderRadius: 15,
                                        background: 'var(--surface-2)',
                                        border: '1px solid var(--border)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 10,
                                    }}
                                >
                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                            <span className="bank-badge sm" style={{ background: inst.color }}>
                                                {inst.short}
                                            </span>
                                            <strong style={{ fontSize: '0.86rem' }}>{item.merchant}</strong>
                                            <span className="faint" style={{ fontSize: '0.75rem' }}>· {item.date}</span>
                                        </div>
                                        <div className="num" style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                                            {formatMoney(item.amount, item.currency, { sign: true })}
                                        </div>
                                    </div>
                                    <div className="chip-row">
                                        {quickCategories.map((cat) => (
                                            <button
                                                key={cat.id}
                                                type="button"
                                                className="chip"
                                                onClick={() => categorizeInboxItem(item, cat)}
                                            >
                                                {cat.emoji} {shortCategoryLabel(cat.label)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                        {inboxItems.length > 10 && (
                            <div className="muted" style={{ fontSize: '0.76rem', textAlign: 'center' }}>
                                + {inboxItems.length - 10} more items waiting in inbox
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* SEARCH & FILTER BAR */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <div style={{ position: 'relative', flex: '1 1 220px' }}>
                        <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }} />
                        <input
                            type="search"
                            className="input"
                            style={{ paddingLeft: 36 }}
                            placeholder="Search Biedronka, Kaspi, rent, Aya, IBKR…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    <div className="segmented">
                        <button type="button" aria-pressed={monthScope === 'month'} onClick={() => setMonthScope('month')}>
                            This Month
                        </button>
                        <button type="button" aria-pressed={monthScope === 'all'} onClick={() => setMonthScope('all')}>
                            All Dates
                        </button>
                    </div>
                </div>

                <div className="chip-row">
                    {FILTERS.map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            className="chip"
                            aria-pressed={filter === f.id}
                            onClick={() => setFilter(f.id)}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </section>

            {/* GROUPED-BY-DAY WALLET FEED */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {groupedDays.length === 0 ? (
                    <div className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
                        <CheckCircle2 size={28} style={{ color: 'var(--text-3)', margin: '0 auto 10px' }} />
                        <div style={{ fontWeight: 700, marginBottom: 4 }}>No transactions found</div>
                        <div className="muted" style={{ fontSize: '0.82rem' }}>
                            Try switching to &ldquo;All Dates&rdquo;, clearing search, or dropping a bank CSV / PDF statement above.
                        </div>
                    </div>
                ) : (
                    groupedDays.map(({ day, list, spentPLN }) => (
                        <div key={day} className="card" style={{ padding: '14px 14px' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '2px 10px 10px',
                                    borderBottom: '1px solid var(--border)',
                                    marginBottom: 6,
                                    fontSize: '0.78rem',
                                }}
                            >
                                <strong className="num">{day}</strong>
                                <span className="muted num">
                                    {spentPLN > 0 ? `Spent ${fmt(spentPLN)}` : `${list.length} item${list.length > 1 ? 's' : ''}`}
                                </span>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {list.map((t) => {
                                    const acc = accMap.get(t.accountId);
                                    const inst = INSTITUTIONS[acc?.institution || 'other'] || INSTITUTIONS.other;
                                    const cat = catMap.get(t.categoryId) || { emoji: '💸', label: t.categoryId };
                                    return (
                                        <button
                                            key={t.id}
                                            type="button"
                                            className="tx-row"
                                            onClick={() => onEdit({ kind: 'transaction', id: t.id })}
                                        >
                                            <span className="tx-icon">{cat.emoji}</span>
                                            <div className="tx-main">
                                                <div className="tx-title">{t.merchant}</div>
                                                <div className="tx-sub">
                                                    <span className="bank-badge sm" style={{ background: inst.color }}>
                                                        {inst.short}
                                                    </span>
                                                    <span>{acc?.name || 'Account'}</span>
                                                    <span>·</span>
                                                    <span>{cat.label}</span>
                                                    <span>·</span>
                                                    <span>{t.owner}</span>
                                                    {t.needsReview && <span className="pill pill-gold" style={{ padding: '1px 6px', fontSize: '0.68rem' }}>Review</span>}
                                                </div>
                                            </div>
                                            <div className="tx-end">
                                                <div
                                                    className={`tx-amount num ${
                                                        t.type === 'income' ? 'text-emerald' : t.type === 'transfer' ? 'muted' : ''
                                                    }`}
                                                >
                                                    {formatMoney(t.amount, t.currency, { sign: true })}
                                                </div>
                                                {t.currency !== displayCurrency && (
                                                    <div className="tx-converted num">≈ {fmt(t.amountPLN, { sign: true })}</div>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))
                )}
            </section>
        </>
    );
}
