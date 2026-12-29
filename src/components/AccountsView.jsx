import React, { useState } from 'react';
import { Plus, Upload, RefreshCw, Edit3 } from 'lucide-react';
import { formatMoney, fromPLN } from '../currencyService';
import { INSTITUTIONS, ACCOUNT_TYPES } from '../lib/schema';

const CUR_COLORS = {
    USD: '#34d399',
    KZT: '#fbbf24',
    PLN: '#60a5fa',
    EUR: '#a78bfa',
};

export default function AccountsView({
    data,
    summary,
    rates,
    displayCurrency,
    onEdit,
    onOpenImport,
    onSyncIbkr,
    ibkrSyncing,
}) {
    const [liquidOnly, setLiquidOnly] = useState(false);
    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const visibleAccounts = summary.accounts.filter((a) => !liquidOnly || a.liquid);
    const totalPLN = visibleAccounts.reduce((s, a) => s + a.pln, 0);

    const groups = [
        {
            id: 'PL',
            title: '🇵🇱 Polish Banks',
            items: visibleAccounts.filter((a) => a.country === 'PL' && a.type !== 'cash'),
        },
        {
            id: 'KZ',
            title: '🇰🇿 Kazakh Banks',
            items: visibleAccounts.filter((a) => a.country === 'KZ' && a.type !== 'property' && a.type !== 'cash'),
        },
        {
            id: 'WEALTH',
            title: '🌍 Shared Investments, Cash & Property',
            items: visibleAccounts.filter(
                (a) =>
                    (a.country !== 'PL' && a.country !== 'KZ') ||
                    a.type === 'property' ||
                    a.type === 'cash'
            ),
        },
    ].filter((g) => g.items.length > 0);

    const hasIbkrConfig = Boolean(data.settings?.ibkrToken && data.settings?.ibkrQueryId);

    return (
        <>
            {/* WEALTH & MULTI-CURRENCY EXPOSURE HERO */}
            <section className="hero-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
                    <div>
                        <div className="eyebrow">Total Family Wealth across {visibleAccounts.length} Accounts</div>
                        <div className="num" style={{ fontSize: 'clamp(1.9rem, 4vw, 2.5rem)', fontWeight: 800, marginTop: 4 }}>
                            {fmt(totalPLN)}
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                        <label className="toggle-label">
                            <input type="checkbox" checked={liquidOnly} onChange={(e) => setLiquidOnly(e.target.checked)} />
                            <span>Liquid only</span>
                        </label>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onEdit({ kind: 'account', id: null })}>
                            <Plus size={14} /> Add Account
                        </button>
                    </div>
                </div>

                {/* Multi-currency exposure bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: '0.78rem' }}>
                        <span className="muted" style={{ fontWeight: 600 }}>Currency Exposure</span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                            {summary.currencyExposure.map((c) => (
                                <span key={c.currency} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: CUR_COLORS[c.currency] || '#94a3b8' }} />
                                    {c.currency} <span className="num muted">{c.pct}%</span>
                                </span>
                            ))}
                        </div>
                    </div>
                    <div style={{ height: 10, borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 2, background: 'var(--surface-2)' }}>
                        {summary.currencyExposure.map((c) => (
                            <span
                                key={c.currency}
                                title={`${c.currency}: ${c.pct}% (${fmt(c.pln)})`}
                                style={{ width: `${c.pct}%`, background: CUR_COLORS[c.currency] || '#94a3b8' }}
                            />
                        ))}
                    </div>
                </div>
            </section>

            {/* GROUPED BANK-BRANDED CARDS */}
            {groups.map((group) => {
                const groupPLN = group.items.reduce((s, a) => s + a.pln, 0);
                return (
                    <section key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h2 className="card-title">{group.title}</h2>
                            <span className="muted num" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                                {fmt(groupPLN)}
                            </span>
                        </div>

                        <div className="grid-3">
                            {group.items.map((acc) => {
                                const inst = INSTITUTIONS[acc.institution] || INSTITUTIONS.other;
                                const isIbkr = acc.institution === 'ibkr';
                                const stale = acc.daysSinceUpdate !== null && acc.daysSinceUpdate > 30;
                                return (
                                    <div key={acc.id} className="card card-interactive" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
                                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                                                <span className="bank-badge lg" style={{ background: inst.color }}>
                                                    {inst.short}
                                                </span>
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ fontSize: '0.92rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {acc.name}
                                                    </div>
                                                    <div className="muted" style={{ fontSize: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {acc.note || ACCOUNT_TYPES[acc.type]?.label}
                                                    </div>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                style={{ width: 30, height: 30, borderRadius: 9 }}
                                                aria-label={`Edit ${acc.name}`}
                                                onClick={() => onEdit({ kind: 'account', id: acc.id })}
                                            >
                                                <Edit3 size={14} />
                                            </button>
                                        </div>

                                        <div>
                                            <div className="num" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                                                {formatMoney(acc.amount, acc.currency)}
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, fontSize: '0.75rem' }}>
                                                <span className="muted num">
                                                    {acc.currency !== displayCurrency ? `≈ ${fmt(acc.pln, { compact: true })}` : ACCOUNT_TYPES[acc.type]?.label}
                                                </span>
                                                <span className={stale ? 'text-gold' : 'faint'}>
                                                    {acc.daysSinceUpdate === null ? 'No updates' : acc.daysSinceUpdate === 0 ? 'Updated today' : `${acc.daysSinceUpdate}d ago`}
                                                </span>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                                            {acc.type !== 'property' && acc.type !== 'cash' && (
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    style={{ flex: 1 }}
                                                    onClick={() => onOpenImport(acc.id)}
                                                >
                                                    <Upload size={13} /> Import
                                                </button>
                                            )}
                                            {isIbkr && hasIbkrConfig && (
                                                <button
                                                    type="button"
                                                    className="btn btn-primary btn-sm"
                                                    style={{ flex: 1 }}
                                                    disabled={ibkrSyncing}
                                                    onClick={() => onSyncIbkr(acc.id)}
                                                >
                                                    <RefreshCw size={13} /> {ibkrSyncing ? 'Syncing…' : 'Flex Sync'}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                style={{ flex: 1 }}
                                                onClick={() => onEdit({ kind: 'account', id: acc.id })}
                                            >
                                                Update Balance
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </>
    );
}
