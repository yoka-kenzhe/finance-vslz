import React, { useMemo, useState } from 'react';
import { Plus, Edit3 } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { CURRENCIES, formatMoney, fromPLN } from '../currencyService';
import { buildYearForecast } from '../lib/analytics';
import { uid } from '../lib/schema';

export default function PlanView({ data, rates, displayCurrency, onEdit, update }) {
    const [year] = useState(2027);
    const [selectedMonthKey, setSelectedMonthKey] = useState('2027-04');
    const [spendAdjustPct, setSpendAdjustPct] = useState(0);
    const [ibkrMonthlyPLN, setIbkrMonthlyPLN] = useState(data.settings?.ibkrMonthlyTargetPLN ?? 14000);
    const [ibkrReturnPct, setIbkrReturnPct] = useState(data.settings?.ibkrExpectedReturnPct ?? 8);
    const [extraShockPLN, setExtraShockPLN] = useState(0);

    // Quick inline add planned cost form
    const [newLabel, setNewLabel] = useState('');
    const [newMonth, setNewMonth] = useState('2027-06');
    const [newAmount, setNewAmount] = useState('');
    const [newCurrency, setNewCurrency] = useState('PLN');
    const [newEmoji, setNewEmoji] = useState('✈️');

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const forecast = useMemo(
        () =>
            buildYearForecast(data, rates, {
                year,
                spendAdjustPct,
                ibkrMonthlyPLN,
                ibkrReturnPct,
                extraShockPLN,
                extraShockMonth: 7,
            }),
        [data, rates, year, spendAdjustPct, ibkrMonthlyPLN, ibkrReturnPct, extraShockPLN]
    );

    const chartData = useMemo(
        () =>
            forecast.months.map((m) => ({
                ...m,
                nwDisp: Math.round(fromPLN(m.projectedNetWorthPLN, displayCurrency, rates)),
            })),
        [forecast.months, displayCurrency, rates]
    );

    const selectedMonth = forecast.months.find((m) => m.key === selectedMonthKey) || forecast.months[0];

    const addPlannedInline = (e) => {
        e.preventDefault();
        const label = newLabel.trim();
        const amt = parseFloat(newAmount);
        if (!label) return;
        update(
            (draft) => {
                draft.planned.push({
                    id: uid(),
                    emoji: newEmoji || '📌',
                    label,
                    month: newMonth,
                    amount: Number.isFinite(amt) && amt > 0 ? amt : null,
                    currency: newCurrency,
                    savedPLN: 0,
                    done: false,
                });
            },
            `Added "${label}" to ${newMonth}`
        );
        setSelectedMonthKey(newMonth);
        setNewLabel('');
        setNewAmount('');
    };

    const allPlanned = [...(data.planned || [])].sort((a, b) => (a.month || '').localeCompare(b.month || ''));

    return (
        <>
            {/* 12-MONTH 2027 ROADMAP STRIP */}
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                        <h2 className="card-title">{year} Month-by-Month Roadmap</h2>
                        <div className="muted" style={{ fontSize: '0.76rem', marginTop: 2 }}>
                            Click any month to inspect income, living budget, planned events & investable surplus
                        </div>
                    </div>
                    <span className="pill pill-emerald num">
                        {year} Cash Surplus: {fmt(forecast.totalCashSurplusPLN, { compact: true, sign: true })}
                    </span>
                </div>

                <div className="plan-month-grid">
                    {forecast.months.map((m) => {
                        const isSel = m.key === selectedMonth.key;
                        const isNegative = m.cashSurplusPLN < 0;
                        const isTight = !isNegative && m.cashSurplusPLN < forecast.baseIncomePLN * 0.25;
                        return (
                            <button
                                key={m.key}
                                type="button"
                                onClick={() => setSelectedMonthKey(m.key)}
                                style={{
                                    padding: 11,
                                    borderRadius: 15,
                                    textAlign: 'left',
                                    background: isSel ? 'rgba(52, 211, 153, 0.14)' : 'var(--surface-2)',
                                    border: `1px solid ${isSel ? 'var(--emerald)' : 'var(--border)'}`,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 6,
                                    transition: 'border-color 0.15s',
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                                    <strong>{m.name}</strong>
                                    <span style={{ fontSize: '0.82rem' }}>
                                        {m.events.slice(0, 2).map((e) => e.emoji || '📌').join('') || '·'}
                                    </span>
                                </div>
                                <div
                                    className={`num ${isNegative ? 'text-rose' : isTight ? 'text-gold' : 'text-emerald'}`}
                                    style={{ fontSize: '0.84rem', fontWeight: 800 }}
                                >
                                    {fmt(m.cashSurplusPLN, { compact: true, sign: true })}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* SELECTED MONTH DETAIL PANEL */}
                <div
                    style={{
                        padding: 16,
                        borderRadius: 16,
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                    }}
                >
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
                        <div>
                            <div className="eyebrow text-emerald">{selectedMonth.name} {year} Cashflow Breakdown</div>
                            <div className="muted num" style={{ fontSize: '0.82rem', marginTop: 4 }}>
                                Income {fmt(selectedMonth.incomePLN)} − Living {fmt(selectedMonth.livingSpendPLN)} − Planned {fmt(selectedMonth.plannedPLN)}
                                {selectedMonth.shockPLN > 0 ? ` − Shock ${fmt(selectedMonth.shockPLN)}` : ''}
                            </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div className="faint" style={{ fontSize: '0.72rem' }}>Available to Invest</div>
                            <div className={`num ${selectedMonth.cashSurplusPLN >= 0 ? 'text-emerald' : 'text-rose'}`} style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                                {fmt(selectedMonth.cashSurplusPLN, { sign: true })}
                            </div>
                        </div>
                    </div>

                    {selectedMonth.events.length > 0 ? (
                        <div className="chip-row" style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                            {selectedMonth.events.map((ev) => (
                                <button
                                    key={ev.id}
                                    type="button"
                                    className="chip"
                                    onClick={() => onEdit({ kind: 'planned', id: ev.id })}
                                >
                                    {ev.emoji || '📌'} {ev.label} · {ev.amount ? formatMoney(ev.amount, ev.currency || 'PLN') : 'TBD'}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="faint" style={{ fontSize: '0.78rem' }}>
                            No big planned expenses in {selectedMonth.name} — great month for extra IBKR contributions.
                        </div>
                    )}
                </div>
            </section>

            {/* WHAT-IF SIMULATOR + ADD PLANNED COST */}
            <section className="grid-12">
                <div className="card col-7" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                        <div style={{ minWidth: 0 }}>
                            <h2 className="card-title">{year} Net Worth Forecast & What-If</h2>
                            <div className="muted" style={{ fontSize: '0.76rem' }}>
                                Cash surplus + planned events + IBKR compounding
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', textAlign: 'right', flexShrink: 0 }}>
                            <div className="num text-emerald" style={{ fontSize: '1.35rem', fontWeight: 800, lineHeight: 1.1 }}>
                                {fmt(forecast.endNetWorthPLN, { compact: true })}
                            </div>
                            <div className="muted num" style={{ fontSize: '0.74rem', marginTop: 2 }}>
                                {fmt(forecast.netWorthGainPLN, { compact: true, sign: true })} gain
                            </div>
                        </div>
                    </div>

                    <div style={{ width: '100%', height: 220 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                                <XAxis dataKey="name" stroke="var(--text-3)" fontSize={12} tickLine={false} axisLine={false} />
                                <YAxis
                                    stroke="var(--text-3)"
                                    fontSize={11}
                                    tickLine={false}
                                    axisLine={false}
                                    domain={['auto', 'auto']}
                                    tickFormatter={(v) => formatMoney(v, displayCurrency, { compact: true })}
                                />
                                <Tooltip
                                    content={({ active, payload }) => {
                                        if (!active || !payload?.length) return null;
                                        const d = payload[0].payload;
                                        return (
                                            <div className="chart-tip">
                                                <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.name} {year}</div>
                                                <div className="num text-emerald">Projected NW: {fmt(d.projectedNetWorthPLN)}</div>
                                                <div className="num muted">Cash Surplus: {fmt(d.cashSurplusPLN, { sign: true })}</div>
                                                <div className="num muted">IBKR Est. Gain: {fmt(d.investGainPLN, { sign: true })}</div>
                                            </div>
                                        );
                                    }}
                                />
                                <Area type="monotone" dataKey="nwDisp" stroke="#34d399" fill="rgba(52, 211, 153, 0.16)" strokeWidth={2.5} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>

                    {/* Interactive What-If Sliders */}
                    <div className="grid-2" style={{ gap: 10 }}>
                        <label style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.78rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Monthly Spend Pace</span>
                                <strong className="num">{spendAdjustPct > 0 ? `+${spendAdjustPct}%` : `${spendAdjustPct}%`}</strong>
                            </div>
                            <input type="range" min="-25" max="25" step="5" value={spendAdjustPct} onChange={(e) => setSpendAdjustPct(Number(e.target.value))} />
                        </label>

                        <label style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.78rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Monthly IBKR Contribution</span>
                                <strong className="num">{fmt(ibkrMonthlyPLN, { compact: true })}</strong>
                            </div>
                            <input type="range" min="0" max="25000" step="1000" value={ibkrMonthlyPLN} onChange={(e) => setIbkrMonthlyPLN(Number(e.target.value))} />
                        </label>

                        <label style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.78rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Expected IBKR Return / yr</span>
                                <strong className="num">{ibkrReturnPct}%</strong>
                            </div>
                            <input type="range" min="0" max="15" step="1" value={ibkrReturnPct} onChange={(e) => setIbkrReturnPct(Number(e.target.value))} />
                        </label>

                        <label style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.78rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>Extra Shock / Big Buy</span>
                                <strong className="num">{fmt(extraShockPLN, { compact: true })}</strong>
                            </div>
                            <input type="range" min="0" max="60000" step="5000" value={extraShockPLN} onChange={(e) => setExtraShockPLN(Number(e.target.value))} />
                        </label>
                    </div>
                </div>

                {/* INLINE ADD PLANNED COST + SINKING FUNDS LIST */}
                <div className="card col-5" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="card-head" style={{ marginBottom: 0 }}>
                        <h2 className="card-title">Plan Future Spendings</h2>
                        <span className="pill num">Save {fmt(forecast.sinkingPerMonthPLN)} / mo</span>
                    </div>

                    <form onSubmit={addPlannedInline} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '56px 1fr', gap: 8 }}>
                            <input
                                className="input"
                                style={{ textAlign: 'center' }}
                                maxLength={4}
                                value={newEmoji}
                                onChange={(e) => setNewEmoji(e.target.value)}
                                aria-label="Emoji"
                            />
                            <input
                                className="input"
                                placeholder="e.g. Italy trip, Car insurance, Laptop…"
                                value={newLabel}
                                onChange={(e) => setNewLabel(e.target.value)}
                                required
                            />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.8fr', gap: 8 }}>
                            <input
                                type="month"
                                className="input"
                                value={newMonth}
                                onChange={(e) => setNewMonth(e.target.value)}
                                required
                            />
                            <input
                                type="number"
                                className="input num"
                                placeholder="Cost"
                                value={newAmount}
                                onChange={(e) => setNewAmount(e.target.value)}
                            />
                            <select className="select" value={newCurrency} onChange={(e) => setNewCurrency(e.target.value)}>
                                {CURRENCIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={!newLabel.trim()}>
                            <Plus size={15} /> Add to {year} Plan
                        </button>
                    </form>

                    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 310, overflowY: 'auto' }}>
                        {allPlanned.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => onEdit({ kind: 'planned', id: p.id })}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    padding: '10px 12px',
                                    borderRadius: 13,
                                    background: 'var(--surface-2)',
                                    border: '1px solid var(--border)',
                                    opacity: p.done ? 0.55 : 1,
                                    textAlign: 'left',
                                }}
                            >
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: '0.84rem', fontWeight: 600, textDecoration: p.done ? 'line-through' : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {p.emoji || '📌'} {p.label}
                                    </div>
                                    <div className="faint" style={{ fontSize: '0.73rem' }}>
                                        {p.month} {p.done ? '· Paid ✓' : p.savedPLN ? `· Saved ${fmt(p.savedPLN)}` : ''}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                    <strong className="num" style={{ fontSize: '0.84rem' }}>
                                        {p.amount ? formatMoney(p.amount, p.currency || 'PLN') : 'TBD'}
                                    </strong>
                                    <Edit3 size={13} className="faint" />
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            </section>
        </>
    );
}
