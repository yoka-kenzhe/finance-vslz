import React, { useState } from 'react';
import { Plus, Check, Sparkles, ArrowRight, Upload, Edit3 } from 'lucide-react';
import { formatMoney, fromPLN } from '../currencyService';
import { INSTITUTIONS, monthLabel, shortCategoryLabel } from '../lib/schema';

export default function TodayView({
    data,
    summary,
    rates,
    displayCurrency,
    onChangeView,
    onOpenQuickLog,
    onOpenImport,
    onOpenTriage,
    onEdit,
    update,
}) {
    const [showPaycheck, setShowPaycheck] = useState(() => new Date().getDate() <= 5);
    const liquidOnly = Boolean(data.settings?.liquidOnly);
    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const nwPLN = liquidOnly ? summary.liquidNetWorthPLN : summary.totalNetWorthPLN;
    const paycheckDoneMap = data.paycheckProgress?.[summary.targetMonth] || {};
    const paycheckSteps = data.paycheckTemplate || [];
    const doneStepsCount = paycheckSteps.filter((s) => paycheckDoneMap[s.id]).length;
    const paycheckTotalPLN = paycheckSteps.reduce((s, x) => s + (Number(x.amountPLN) || 0), 0);

    const toggleLiquid = (checked) => {
        update((draft) => {
            draft.settings.liquidOnly = checked;
        });
    };

    const togglePaycheckStep = (step) => {
        const nextVal = !paycheckDoneMap[step.id];
        update(
            (draft) => {
                if (!draft.paycheckProgress) draft.paycheckProgress = {};
                if (!draft.paycheckProgress[summary.targetMonth]) draft.paycheckProgress[summary.targetMonth] = {};
                draft.paycheckProgress[summary.targetMonth][step.id] = nextVal;
            },
            nextVal ? `Checked off: ${step.title}` : `Unchecked: ${step.title}`
        );
    };

    // Pace Sparkline SVG points
    const W = 420;
    const H = 70;
    const curve = summary.paceCurve || [];
    const maxY = Math.max(summary.varLimitPLN, ...curve.map((p) => p.actualPLN), 100);
    const toX = (day) => ((day - 1) / Math.max(summary.totalDays - 1, 1)) * (W - 12) + 6;
    const toY = (val) => H - 6 - Math.min(val / maxY, 1) * (H - 14);
    const actualPath =
        curve.length > 0
            ? curve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.day).toFixed(1)} ${toY(p.actualPLN).toFixed(1)}`).join(' ')
            : `M 6 ${H - 6} L 6 ${H - 6}`;
    const lastPt = curve[curve.length - 1] || { day: 1, actualPLN: 0, idealPLN: 0 };
    const areaPath = `${actualPath} L ${toX(lastPt.day).toFixed(1)} ${H - 6} L 6 ${H - 6} Z`;

    // Recent 5 transactions
    const accMap = new Map(data.accounts.map((a) => [a.id, a]));
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    const recentTx = [...(data.transactions || [])]
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''))
        .slice(0, 5);

    const upcoming = (data.planned || [])
        .filter((p) => !p.done)
        .sort((a, b) => (a.month || '').localeCompare(b.month || ''))
        .slice(0, 4);

    return (
        <>
            {/* HERO COMMAND CARD */}
            <section className="hero-card">
                <div className="grid-12" style={{ alignItems: 'center', gap: 24 }}>
                    {/* Left: Safe-to-Spend Daily Pulse */}
                    <div className="col-7" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span className="pill">
                                    Day {summary.dayOfMonth} / {summary.totalDays}
                                </span>
                                <span className={`pill ${summary.paceDeltaPLN >= 0 ? 'pill-emerald' : 'pill-gold'}`}>
                                    {summary.paceDeltaPLN >= 0
                                        ? `✓ ${fmt(summary.paceDeltaPLN)} under pace`
                                        : `⚠ ${fmt(Math.abs(summary.paceDeltaPLN))} above pace`}
                                </span>
                            </div>
                            <button
                                type="button"
                                className="chip"
                                aria-pressed={showPaycheck}
                                onClick={() => setShowPaycheck((v) => !v)}
                            >
                                💸 Paycheck Ritual
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '8px 14px' }}>
                            <div className="num" style={{ fontSize: 'clamp(1.9rem, 4vw, 2.5rem)', fontWeight: 800, lineHeight: 1.05 }}>
                                {fmt(summary.safeDailyPLN)}
                            </div>
                            <div className="muted" style={{ fontSize: '0.82rem' }}>
                                safe per day · <strong className="num" style={{ color: 'var(--text)' }}>{fmt(summary.varLeftPLN)}</strong> left in variable envelopes
                            </div>
                        </div>

                        {/* Pace Sparkline */}
                        <div>
                            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 70, display: 'block' }} aria-label="Monthly spending pace chart">
                                <line
                                    x1="6"
                                    y1={H - 6}
                                    x2={W - 6}
                                    y2={toY(summary.varLimitPLN)}
                                    stroke="rgba(255,255,255,0.28)"
                                    strokeWidth="1.5"
                                    strokeDasharray="4 4"
                                />
                                <path d={areaPath} fill="rgba(52, 211, 153, 0.16)" />
                                <path d={actualPath} fill="none" stroke="var(--emerald)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                <circle cx={toX(lastPt.day)} cy={toY(lastPt.actualPLN)} r="4.5" fill="var(--emerald)" stroke="#07090f" strokeWidth="2" />
                            </svg>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--text-3)' }}>
                                <span>Day 1</span>
                                <span>Actual spend vs. ideal monthly pace</span>
                                <span>Day {summary.totalDays}</span>
                            </div>
                        </div>
                    </div>

                    {/* Right: Family Net Worth & Cashflow Snapshot */}
                    <div
                        className="col-5"
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 14,
                            paddingTop: 4,
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => onChangeView('accounts')}
                                style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                                Family Net Worth · {summary.accounts.length} Accounts <ArrowRight size={13} />
                            </button>
                            <label className="toggle-label">
                                <input type="checkbox" checked={liquidOnly} onChange={(e) => toggleLiquid(e.target.checked)} />
                                <span>Liquid</span>
                            </label>
                        </div>

                        <div>
                            <div className="num" style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1 }}>
                                {fmt(nwPLN)}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginTop: 8 }}>
                                <span className="muted">
                                    {data.goal.title} ({fmt(summary.goalPLN, { compact: true })})
                                </span>
                                <span className="num text-emerald" style={{ fontWeight: 700 }}>
                                    {Math.round(summary.goalPct * 100)}%
                                </span>
                            </div>
                            <div className="progress-track" style={{ marginTop: 6 }}>
                                <div
                                    className="progress-fill"
                                    style={{
                                        width: `${Math.round(summary.goalPct * 100)}%`,
                                        background: 'linear-gradient(90deg, #34d399, #a3e635, #fbbf24)',
                                    }}
                                />
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                            <div style={{ padding: '10px 10px', borderRadius: 13, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>Income</div>
                                <div className="num text-emerald" style={{ fontSize: '0.88rem', fontWeight: 700, marginTop: 2 }}>
                                    {fmt(summary.incomePLN, { compact: true })}
                                </div>
                            </div>
                            <div style={{ padding: '10px 10px', borderRadius: 13, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>Spent</div>
                                <div className="num" style={{ fontSize: '0.88rem', fontWeight: 700, marginTop: 2 }}>
                                    {fmt(summary.expensePLN, { compact: true })}
                                </div>
                            </div>
                            <div style={{ padding: '10px 10px', borderRadius: 13, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>Saved</div>
                                <div className="num text-emerald" style={{ fontSize: '0.88rem', fontWeight: 700, marginTop: 2 }}>
                                    {summary.incomePLN > 0 ? `${summary.savingsRate}%` : '—'}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* PAYCHECK DAY INTERACTIVE ALLOCATOR */}
            {showPaycheck && (
                <section className="card" style={{ borderColor: 'rgba(52, 211, 153, 0.45)' }}>
                    <div className="card-head">
                        <div>
                            <span className="pill pill-emerald" style={{ marginBottom: 6 }}>
                                <Sparkles size={12} /> Paycheck Ritual · {monthLabel(summary.targetMonth)}
                            </span>
                            <h2 className="card-title" style={{ marginTop: 4 }}>
                                Allocate {fmt(paycheckTotalPLN)} across your family buckets
                            </h2>
                        </div>
                        <div className="num" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                            {doneStepsCount} / {paycheckSteps.length} done
                        </div>
                    </div>

                    <div className="progress-track" style={{ marginBottom: 14 }}>
                        <div
                            className="progress-fill"
                            style={{
                                width: `${paycheckSteps.length ? (doneStepsCount / paycheckSteps.length) * 100 : 0}%`,
                                background: 'var(--emerald)',
                            }}
                        />
                    </div>

                    <div className="grid-2" style={{ gap: 10 }}>
                        {paycheckSteps.map((step) => {
                            const done = Boolean(paycheckDoneMap[step.id]);
                            return (
                                <button
                                    key={step.id}
                                    type="button"
                                    onClick={() => togglePaycheckStep(step)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: 12,
                                        padding: 13,
                                        borderRadius: 15,
                                        textAlign: 'left',
                                        background: done ? 'rgba(52, 211, 153, 0.1)' : 'var(--surface-2)',
                                        border: `1px solid ${done ? 'rgba(52, 211, 153, 0.45)' : 'var(--border)'}`,
                                        transition: 'border-color 0.15s, background 0.15s',
                                    }}
                                >
                                    <span
                                        style={{
                                            width: 22,
                                            height: 22,
                                            borderRadius: 7,
                                            display: 'grid',
                                            placeItems: 'center',
                                            flexShrink: 0,
                                            marginTop: 1,
                                            background: done ? 'var(--emerald)' : 'transparent',
                                            border: `1.5px solid ${done ? 'var(--emerald)' : 'var(--text-3)'}`,
                                            color: '#04281a',
                                        }}
                                    >
                                        {done && <Check size={14} strokeWidth={3} />}
                                    </span>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.84rem' }}>
                                            <strong style={{ textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.72 : 1 }}>
                                                {step.title}
                                            </strong>
                                            <strong className="num">{fmt(step.amountPLN)}</strong>
                                        </div>
                                        <div className="muted" style={{ fontSize: '0.75rem', marginTop: 3 }}>
                                            {step.sub}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* 2-TAP QUICK LOG BAR + INBOX SHORTCUT */}
            <section className="card" style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>⚡ Quick Log in 2 taps</div>
                    <div className="muted" style={{ fontSize: '0.75rem' }}>
                        Tap an envelope to log immediately, or drop bank statements on Sunday
                    </div>
                </div>
                <div className="chip-row">
                    {summary.envelopes.slice(0, 4).map((env) => (
                        <button key={env.id} type="button" className="chip" onClick={() => onOpenQuickLog(env.id)}>
                            {env.emoji} {shortCategoryLabel(env.label)}
                        </button>
                    ))}
                    {summary.inboxCount > 0 ? (
                        <button
                            type="button"
                            className="pill pill-gold"
                            onClick={onOpenTriage}
                        >
                            ⚡ Categorize {summary.inboxCount} →
                        </button>
                    ) : (
                        <button type="button" className="chip" onClick={() => onOpenImport()}>
                            <Upload size={13} /> Import CSV / PDF
                        </button>
                    )}
                </div>
            </section>

            {/* TACTILE BUDGET ENVELOPES GRID */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                        <h2 className="card-title">Monthly Envelopes</h2>
                        <span className="faint" style={{ fontSize: '0.75rem' }}>
                            White tick = today&apos;s ideal pace ({Math.round(summary.idealPaceRatio * 100)}%) · tap + to log
                        </span>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit({ kind: 'category', id: null })}>
                        <Plus size={14} /> Add Envelope
                    </button>
                </div>

                <div className="grid-3">
                    {summary.envelopes.map((env) => {
                        const isOver = env.overPLN > 0;
                        const isWarn = !isOver && env.pct > 80;
                        const barColor = isOver ? 'var(--rose)' : isWarn ? 'var(--gold)' : env.color || 'var(--emerald)';
                        return (
                            <div key={env.id} className="card card-interactive" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                        <span className="tx-icon">{env.emoji}</span>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: '0.86rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {env.label}
                                            </div>
                                            <div className="muted num" style={{ fontSize: '0.74rem' }}>
                                                {fmt(env.spentPLN)} of {fmt(env.limitPLN)}
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: 4 }}>
                                        <button
                                            type="button"
                                            className="icon-btn"
                                            style={{ width: 30, height: 30, borderRadius: 9 }}
                                            aria-label={`Edit ${env.label} budget`}
                                            onClick={() => onEdit({ kind: 'category', id: env.id })}
                                        >
                                            <Edit3 size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            className="icon-btn"
                                            style={{ width: 30, height: 30, borderRadius: 9, color: 'var(--emerald)' }}
                                            aria-label={`Log expense to ${env.label}`}
                                            onClick={() => onOpenQuickLog(env.id)}
                                        >
                                            <Plus size={15} />
                                        </button>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                                    <div className={`num ${isOver ? 'text-rose' : ''}`} style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                                        {fmt(isOver ? env.overPLN : env.leftPLN)}
                                    </div>
                                    <span className={isOver ? 'text-rose' : 'muted'} style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                                        {isOver ? 'over budget' : 'left'}
                                    </span>
                                </div>

                                <div className="progress-track">
                                    <div className="progress-fill" style={{ width: `${env.pct}%`, background: barColor }} />
                                    <div className="pace-tick" style={{ left: `${Math.round(summary.idealPaceRatio * 100)}%` }} />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* BOTTOM 2-COL: LATEST TRANSACTIONS & NEXT UP PLANNED */}
            <section className="grid-12">
                <div className="card col-7">
                    <div className="card-head">
                        <h2 className="card-title">Latest Activity</h2>
                        <button type="button" onClick={() => onChangeView('activity')} style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--emerald)' }}>
                            See all →
                        </button>
                    </div>
                    {recentTx.length === 0 ? (
                        <div style={{ padding: '24px 12px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                            <div className="muted" style={{ fontSize: '0.84rem' }}>
                                No transactions logged yet. Drop a bank statement (PKO, Millennium, Pekao, Kaspi, Freedom, IBKR) or log your first expense!
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => onOpenImport()}>
                                    <Upload size={14} /> Import Statement
                                </button>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenQuickLog()}>
                                    <Plus size={14} /> Log Expense
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {recentTx.map((t) => {
                                const acc = accMap.get(t.accountId);
                                const inst = INSTITUTIONS[acc?.institution || 'other'] || INSTITUTIONS.other;
                                const cat = catMap.get(t.categoryId) || { emoji: '💸', label: t.categoryId };
                                return (
                                    <button key={t.id} type="button" className="tx-row" onClick={() => onEdit({ kind: 'transaction', id: t.id })}>
                                        <span className="tx-icon">{cat.emoji}</span>
                                        <div className="tx-main">
                                            <div className="tx-title">{t.merchant}</div>
                                            <div className="tx-sub">
                                                <span className="bank-badge sm" style={{ background: inst.color }}>
                                                    {inst.short}
                                                </span>
                                                <span>{cat.label}</span>
                                                <span>·</span>
                                                <span>{t.date}</span>
                                            </div>
                                        </div>
                                        <div className="tx-end">
                                            <div className={`tx-amount num ${t.type === 'income' ? 'text-emerald' : t.type === 'transfer' ? 'muted' : ''}`}>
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
                    )}
                </div>

                <div className="card col-5">
                    <div className="card-head">
                        <h2 className="card-title">Upcoming Planned</h2>
                        <button type="button" onClick={() => onChangeView('plan')} style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--emerald)' }}>
                            2027 Roadmap →
                        </button>
                    </div>
                    {upcoming.length === 0 ? (
                        <div className="muted" style={{ padding: '20px 0', textAlign: 'center', fontSize: '0.82rem' }}>
                            No planned trips or big purchases yet.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {upcoming.map((p) => {
                                const amtPLN = p.amount ? fromPLN(1, 'PLN', rates) * p.amount : 0;
                                const pct = amtPLN > 0 ? Math.min(Math.round(((p.savedPLN || 0) / amtPLN) * 100), 100) : 0;
                                return (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => onEdit({ kind: 'planned', id: p.id })}
                                        style={{
                                            padding: 12,
                                            borderRadius: 14,
                                            background: 'var(--surface-2)',
                                            border: '1px solid var(--border)',
                                            textAlign: 'left',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: 7,
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.84rem' }}>
                                            <strong style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {p.emoji || '📌'} {p.label}
                                            </strong>
                                            <strong className="num">
                                                {p.amount ? formatMoney(p.amount, p.currency || 'PLN') : 'TBD'}
                                            </strong>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <div className="progress-track" style={{ flex: 1, height: 6 }}>
                                                <div className="progress-fill" style={{ width: `${pct}%`, background: 'var(--emerald)' }} />
                                            </div>
                                            <span className="faint num" style={{ fontSize: '0.72rem' }}>
                                                {monthLabel(p.month)} · {pct}%
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>
        </>
    );
}
