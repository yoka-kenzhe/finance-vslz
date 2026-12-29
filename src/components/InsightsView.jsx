import React, { useMemo, useState } from 'react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    AreaChart,
    Area,
    CartesianGrid,
} from 'recharts';
import { formatMoney, fromPLN } from '../currencyService';
import {
    monthlyCashflowSeries,
    categoryBreakdown,
    regionBreakdown,
    detectRecurring,
    netWorthSeries,
} from '../lib/analytics';

export default function InsightsView({ data, summary, rates, displayCurrency }) {
    const [activeCat, setActiveCat] = useState(null);
    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const cashflow = useMemo(
        () =>
            monthlyCashflowSeries(data, 6, summary.targetMonth).map((m) => ({
                ...m,
                incomeDisp: Math.round(fromPLN(m.incomePLN, displayCurrency, rates)),
                expenseDisp: Math.round(fromPLN(m.expensePLN, displayCurrency, rates)),
            })),
        [data, summary.targetMonth, displayCurrency, rates]
    );

    const cats = useMemo(() => categoryBreakdown(data, summary.targetMonth), [data, summary.targetMonth]);
    const regions = useMemo(() => regionBreakdown(data, summary.targetMonth), [data, summary.targetMonth]);
    const recurring = useMemo(() => detectRecurring(data), [data]);
    const nwPoints = useMemo(
        () =>
            netWorthSeries(data, rates).map((p) => ({
                ...p,
                valDisp: Math.round(fromPLN(p.pln, displayCurrency, rates)),
                label: new Date(p.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            })),
        [data, rates, displayCurrency]
    );

    const totalExpPLN = cats.reduce((s, c) => s + c.amountPLN, 0);
    const focused = activeCat ? cats.find((c) => c.categoryId === activeCat) : null;
    const topCat = cats[0];
    const recurringTotalPLN = recurring.reduce((s, r) => s + r.avgPLN, 0);

    // SVG Donut calculations
    const R = 60;
    const C = 2 * Math.PI * R;
    let offset = 0;

    return (
        <>
            {/* 3 SMART INSIGHT CALLOUTS */}
            <section className="grid-3">
                <div className="card" style={{ padding: 18 }}>
                    <div className="eyebrow">Monthly Savings Rate</div>
                    <div className={`num ${summary.savingsRate >= 25 ? 'text-emerald' : 'text-gold'}`} style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: 4 }}>
                        {summary.incomePLN > 0 ? `${summary.savingsRate}%` : '—'}
                    </div>
                    <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                        {summary.incomePLN > 0
                            ? `Net saved ${fmt(summary.netSavedPLN)} (transfers excluded)`
                            : 'Log or import salary income to compute savings rate'}
                    </div>
                </div>

                <div className="card" style={{ padding: 18 }}>
                    <div className="eyebrow">Biggest Expense Category</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {topCat ? `${topCat.emoji} ${topCat.label}` : 'No expenses yet'}
                    </div>
                    <div className="muted num" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                        {topCat ? `${fmt(topCat.amountPLN)} (${topCat.pct}% of monthly spend)` : 'Import statements to unlock breakdown'}
                    </div>
                </div>

                <div className="card" style={{ padding: 18 }}>
                    <div className="eyebrow">Daily Burn Rate</div>
                    <div className="num" style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: 4 }}>
                        {fmt(summary.expensePLN / Math.max(summary.dayOfMonth, 1))}
                    </div>
                    <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                        Avg per day over {summary.dayOfMonth} day{summary.dayOfMonth > 1 ? 's' : ''} this month
                    </div>
                </div>
            </section>

            {/* DONUT + 6-MONTH CASHFLOW */}
            <section className="grid-12">
                <div className="card col-5" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div className="card-head" style={{ marginBottom: 0 }}>
                        <h2 className="card-title">Where Money Went</h2>
                        {focused && (
                            <button type="button" onClick={() => setActiveCat(null)} style={{ fontSize: '0.74rem', color: 'var(--emerald)', fontWeight: 700 }}>
                                Reset
                            </button>
                        )}
                    </div>

                    {cats.length === 0 ? (
                        <div className="muted" style={{ padding: '40px 10px', textAlign: 'center', fontSize: '0.82rem' }}>
                            No categorized expenses in this month yet.
                        </div>
                    ) : (
                        <>
                            <div style={{ position: 'relative', width: 170, height: 170, margin: '0 auto' }}>
                                <svg viewBox="0 0 160 160" style={{ width: '100%', height: '100%' }}>
                                    {cats.map((c) => {
                                        const dash = totalExpPLN > 0 ? (c.amountPLN / totalExpPLN) * C : 0;
                                        const isSel = activeCat === c.categoryId;
                                        const el = (
                                            <circle
                                                key={c.categoryId}
                                                cx="80"
                                                cy="80"
                                                r={R}
                                                fill="none"
                                                stroke={c.color}
                                                strokeWidth={isSel ? 22 : 16}
                                                strokeDasharray={`${dash.toFixed(1)} ${(C - dash).toFixed(1)}`}
                                                strokeDashoffset={(-offset).toFixed(1)}
                                                transform="rotate(-90 80 80)"
                                                style={{ cursor: 'pointer', transition: 'stroke-width 0.18s' }}
                                                onClick={() => setActiveCat(isSel ? null : c.categoryId)}
                                            />
                                        );
                                        offset += dash;
                                        return el;
                                    })}
                                </svg>
                                <div
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        pointerEvents: 'none',
                                        textAlign: 'center',
                                        padding: 16,
                                    }}
                                >
                                    <div className="muted" style={{ fontSize: '0.72rem' }}>
                                        {focused ? focused.label : 'Total Spend'}
                                    </div>
                                    <div className="num" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                                        {fmt(focused ? focused.amountPLN : totalExpPLN, { compact: true })}
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {cats.slice(0, 7).map((c) => {
                                    const isSel = activeCat === c.categoryId;
                                    return (
                                        <button
                                            key={c.categoryId}
                                            type="button"
                                            onClick={() => setActiveCat(isSel ? null : c.categoryId)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '7px 10px',
                                                borderRadius: 10,
                                                background: isSel ? 'var(--surface-2)' : 'transparent',
                                                fontSize: '0.8rem',
                                            }}
                                        >
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <span style={{ width: 9, height: 9, borderRadius: '50%', background: c.color }} />
                                                <span>{c.emoji} {c.label}</span>
                                            </span>
                                            <span className="num">
                                                <strong>{fmt(c.amountPLN)}</strong>{' '}
                                                <span className="muted">{c.pct}%</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>

                <div className="card col-7" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="card-head" style={{ marginBottom: 0 }}>
                        <div>
                            <h2 className="card-title">6-Month Cashflow</h2>
                            <div className="muted" style={{ fontSize: '0.75rem' }}>Income vs. Spending (internal transfers excluded)</div>
                        </div>
                        <div style={{ display: 'flex', gap: 12, fontSize: '0.75rem' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <span style={{ width: 9, height: 9, borderRadius: 3, background: '#34d399' }} /> Income
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <span style={{ width: 9, height: 9, borderRadius: 3, background: '#fb7185' }} /> Spend
                            </span>
                        </div>
                    </div>

                    <div style={{ width: '100%', height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={cashflow} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                                <XAxis dataKey="label" stroke="var(--text-3)" fontSize={12} tickLine={false} axisLine={false} />
                                <YAxis
                                    stroke="var(--text-3)"
                                    fontSize={11}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v) => formatMoney(v, displayCurrency, { compact: true })}
                                />
                                <Tooltip
                                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                                    content={({ active, payload }) => {
                                        if (!active || !payload?.length) return null;
                                        const d = payload[0].payload;
                                        return (
                                            <div className="chart-tip">
                                                <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.month}</div>
                                                <div className="num text-emerald">Income: {fmt(d.incomePLN)}</div>
                                                <div className="num text-rose">Spend: {fmt(d.expensePLN)}</div>
                                                <div className="num" style={{ marginTop: 4, borderTop: '1px solid var(--border)', paddingTop: 4 }}>
                                                    Net: <strong>{fmt(d.netPLN, { sign: true })}</strong> ({d.savingsRate}%)
                                                </div>
                                            </div>
                                        );
                                    }}
                                />
                                <Bar dataKey="incomeDisp" fill="#34d399" radius={[6, 6, 0, 0]} maxBarSize={26} />
                                <Bar dataKey="expenseDisp" fill="#fb7185" radius={[6, 6, 0, 0]} maxBarSize={26} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </section>

            {/* NET WORTH TRAJECTORY + REGION & RECURRING */}
            <section className="grid-2">
                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <h2 className="card-title">Poland vs. Kazakhstan Spending</h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {regions.countries.map((r) => (
                            <div key={r.code} style={{ padding: 13, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                                    <strong>{r.label}</strong>
                                    <strong className="num">{fmt(r.amountPLN)} ({r.pct}%)</strong>
                                </div>
                                <div className="progress-track" style={{ height: 7 }}>
                                    <div className="progress-fill" style={{ width: `${r.pct}%`, background: r.color }} />
                                </div>
                            </div>
                        ))}
                    </div>

                    {nwPoints.length >= 2 && (
                        <div style={{ marginTop: 8 }}>
                            <div className="eyebrow" style={{ marginBottom: 8 }}>Net Worth History</div>
                            <div style={{ width: '100%', height: 150 }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={nwPoints} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                                        <XAxis dataKey="label" stroke="var(--text-3)" fontSize={11} tickLine={false} axisLine={false} />
                                        <YAxis hide domain={['auto', 'auto']} />
                                        <Tooltip
                                            content={({ active, payload }) =>
                                                active && payload?.length ? (
                                                    <div className="chart-tip">
                                                        <div className="muted">{payload[0].payload.day}</div>
                                                        <div className="num" style={{ fontWeight: 700 }}>{fmt(payload[0].payload.pln)}</div>
                                                    </div>
                                                ) : null
                                            }
                                        />
                                        <Area type="monotone" dataKey="valDisp" stroke="#34d399" fill="rgba(52, 211, 153, 0.18)" strokeWidth={2.5} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}
                </div>

                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="card-head" style={{ marginBottom: 0 }}>
                        <h2 className="card-title">Detected Recurring & Fixed Bills</h2>
                        {recurring.length > 0 && (
                            <span className="muted num" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                {fmt(recurringTotalPLN)} / mo
                            </span>
                        )}
                    </div>
                    {recurring.length === 0 ? (
                        <div className="muted" style={{ padding: '24px 0', fontSize: '0.82rem' }}>
                            Import 2+ months of statements (or log Housing / Subscriptions) and recurring bills will appear here automatically.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {recurring.map((r) => (
                                <div
                                    key={`${r.merchant}-${r.bank}`}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '10px 12px',
                                        borderRadius: 13,
                                        background: 'var(--surface-2)',
                                        border: '1px solid var(--border)',
                                        fontSize: '0.82rem',
                                    }}
                                >
                                    <div>
                                        <div style={{ fontWeight: 600 }}>{r.merchant}</div>
                                        <div className="muted" style={{ fontSize: '0.74rem' }}>
                                            {r.bank} · ~day {r.dayOfMonth} {r.monthsSeen >= 2 ? `· seen ${r.monthsSeen} mos` : ''}
                                        </div>
                                    </div>
                                    <strong className="num">{fmt(r.avgPLN)}</strong>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </section>
        </>
    );
}
