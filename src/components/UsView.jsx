import React, { useMemo, useState } from 'react';
import {
    Plus,
    Edit3,
    Clock,
    Wallet,
    Trash2,
    Minus,
    ChevronRight,
    ChevronDown,
    Rocket,
    AlertTriangle,
    Sparkles,
} from 'lucide-react';
import { formatMoney, fromPLN, toPLN, CURRENCIES } from '../currencyService';
import { DEFAULT_PROFILES, DEFAULT_COMMON_PROFILE, makeDays, uid } from '../lib/schema';
import { evaluateCouple, evaluateCommonProfile, HOURS_PER_WEEK } from '../lib/analytics';

const BLOCK_COLORS = ['#6366f1', '#f97316', '#34d399', '#22d3ee', '#a78bfa', '#fb7185', '#fbbf24', '#60a5fa'];
const DAY_KEYS_BY_JS_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Minimalist illustrated profile avatars (man / woman / family home SVG). */
function ProfileAvatar({ kind = 'man', accent = '#34d399', size = 32 }) {
    const gradId = `av-grad-${kind}-${size}`;
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
            style={{ flexShrink: 0, borderRadius: '50%' }}
        >
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor={accent} stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#0f172a" stopOpacity="0.92" />
                </linearGradient>
            </defs>
            <circle cx="32" cy="32" r="31" fill={`url(#${gradId})`} stroke={accent} strokeOpacity="0.6" strokeWidth="1.5" />
            {kind === 'family' ? (
                <>
                    <path d="M15 32L32 18L49 32" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M20 30V46C20 47.7 21.3 49 23 49H41C42.7 49 44 47.7 44 46V30" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="2" strokeLinejoin="round" />
                    <path d="M32 42.5C32 42.5 26 38.6 26 34.8C26 32.8 27.5 31.4 29.3 31.4C30.5 31.4 31.5 32.1 32 33C32.5 32.1 33.5 31.4 34.7 31.4C36.5 31.4 38 32.8 38 34.8C38 38.6 32 42.5 32 42.5Z" fill="#fb7185" />
                </>
            ) : kind === 'woman' ? (
                <>
                    <path d="M19 34C19 21 24.5 14 32 14C39.5 14 45 21 45 34C45 39 43.5 43 41.5 45H22.5C20.5 43 19 39 19 34Z" fill="#1e1b2e" stroke={accent} strokeOpacity="0.45" strokeWidth="1.2" />
                    <path d="M14 58C16 48 22.5 44 32 44C41.5 44 48 48 50 58" fill={accent} fillOpacity="0.32" />
                    <circle cx="32" cy="29" r="9.5" fill="#f3d6c4" />
                    <path d="M22.5 27.5C24 21 28 19 33.5 19.5C38 20 41 22.5 41.5 27.5C38.5 24 34 23 28.5 24C26 24.5 24 25.8 22.5 27.5Z" fill="#1e1b2e" />
                    <circle cx="28.8" cy="29.5" r="1.15" fill="#1e1b2e" />
                    <circle cx="35.2" cy="29.5" r="1.15" fill="#1e1b2e" />
                    <path d="M29.2 33.2C30.8 34.6 33.2 34.6 34.8 33.2" stroke="#9d5d4d" strokeWidth="1.3" strokeLinecap="round" />
                </>
            ) : (
                <>
                    <path d="M13 58C15.5 47.5 22 43.5 32 43.5C42 43.5 48.5 47.5 51 58" fill={accent} fillOpacity="0.3" />
                    <rect x="28.5" y="37" width="7" height="8" rx="3" fill="#e5c1aa" />
                    <circle cx="32" cy="28.5" r="10" fill="#f0ccb6" />
                    <path d="M22 27.5C22 20 26.2 16 32.5 16C38.2 16 42 19.8 42 27.2C39.8 23.2 36.2 21.8 31.8 21.8C27.5 21.8 24.2 23.5 22 27.5Z" fill="#161b28" />
                    <circle cx="28.6" cy="29" r="1.2" fill="#161b28" />
                    <circle cx="35.4" cy="29" r="1.2" fill="#161b28" />
                    <path d="M29 33.2C30.8 34.6 33.2 34.6 35 33.2" stroke="#8f5946" strokeWidth="1.3" strokeLinecap="round" />
                </>
            )}
        </svg>
    );
}

/**
 * 7-Day Colored-Block Week Planner (Zero sliders, defaults to today's weekday,
 * touch-safe 36px steppers, safe per-block Mon-Fri/All copy, Builder vs Work distinction).
 */
function PersonalWeekPlanner({ prof, update }) {
    const [activeDayKey, setActiveDayKey] = useState(() => DAY_KEYS_BY_JS_DAY[new Date().getDay()] || 'mon');
    const [editingBlocks, setEditingBlocks] = useState(false);
    const [addingBlock, setAddingBlock] = useState(false);
    const [newEmoji, setNewEmoji] = useState('🚀');
    const [newLabel, setNewLabel] = useState('');
    const [newKind, setNewKind] = useState('builder'); // 'builder' | 'life'
    const [newColor, setNewColor] = useState('#34d399');
    const [newHours, setNewHours] = useState('2');

    const selectedDay = prof.dayBreakdown.find((d) => d.key === activeDayKey) || prof.dayBreakdown[0];

    const setDayBlockHours = (blockId, dayKey, nextHours) => {
        const clamped = Math.max(0, Math.min(24, Math.round((Number(nextHours) || 0) * 2) / 2));
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === prof.id);
            const b = p?.timeBlocks?.find((x) => x.id === blockId);
            if (!b) return;
            if (!b.days) b.days = makeDays(0, 0, 0, 0, 0, 0, 0);
            b.days[dayKey] = clamped;
        });
    };

    const applySingleBlockToKeys = (blockId, blockLabel, value, targetKeys, scopeLabel) => {
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === prof.id);
            const b = p?.timeBlocks?.find((x) => x.id === blockId);
            if (!b) return;
            if (!b.days) b.days = makeDays(0, 0, 0, 0, 0, 0, 0);
            for (const tk of targetKeys) b.days[tk] = value;
        }, `Set ${blockLabel} = ${value}h for ${scopeLabel}`);
    };

    const addCustomBlock = (e) => {
        e.preventDefault();
        const label = newLabel.trim();
        const hrs = Math.max(0, Math.min(24, parseFloat(newHours) || 0));
        if (!label) return;
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === prof.id);
            if (!p) return;
            const days = makeDays(0, 0, 0, 0, 0, 0, 0);
            days[activeDayKey] = hrs;
            p.timeBlocks.push({
                id: `tb_${uid()}`,
                label,
                emoji: newEmoji.trim() || '⏱️',
                color: newColor,
                hourKind: newKind,
                days,
            });
        }, `Added "${label}" block`);
        setNewLabel('');
        setNewHours('2');
        setAddingBlock(false);
    };

    const deleteBlock = (blockId, label) => {
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === prof.id);
            if (p) p.timeBlocks = p.timeBlocks.filter((b) => b.id !== blockId);
        }, `Removed "${label}"`);
    };

    return (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Top Capacity & Builder Leverage Strip */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <span className="pill num">💼 Work {prof.totalWorkHoursPerWeek}h/wk</span>
                    <span className="pill pill-emerald num">
                        🚀 Builder {prof.builderHoursPerWeek}h/wk ({prof.builderHours5Yr.toLocaleString()}h / 5yr)
                    </span>
                    <span
                        className={`pill num ${
                            prof.timeStatus === 'burnout' ? 'pill-rose' : prof.timeStatus === 'tight' ? 'pill-gold' : 'pill-emerald'
                        }`}
                    >
                        🌿 Free {prof.freeHoursPerWeek}h/wk ({prof.freeHoursPerDay}h/d)
                    </span>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        aria-pressed={editingBlocks}
                        onClick={() => setEditingBlocks((v) => !v)}
                    >
                        {editingBlocks ? 'Done Editing' : 'Manage Blocks'}
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setAddingBlock((v) => !v)}
                    >
                        <Plus size={14} /> Add Block
                    </button>
                </div>
            </div>

            {/* Colored Legend */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', fontSize: '0.75rem' }}>
                {prof.blocks.map((b) => (
                    <span key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: b.color }} />
                        <span className="muted">{b.label}</span>
                        <strong className="num">{b.hoursPerWeek}h</strong>
                    </span>
                ))}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: 'rgba(52, 211, 153, 0.25)', border: '1px dashed var(--emerald)' }} />
                    <span className="muted">Free</span>
                    <strong className="num text-emerald">{prof.freeHoursPerWeek}h</strong>
                </span>
            </div>

            {/* 7-Column Stacked Colored-Block Week Grid */}
            <div className="week-columns" role="tablist" aria-label={`Weekday planner for ${prof.name}`}>
                {prof.dayBreakdown.map((day) => {
                    const isSel = day.key === selectedDay.key;
                    const maxCap = Math.max(24, day.allocated);
                    return (
                        <button
                            key={day.key}
                            type="button"
                            role="tab"
                            aria-selected={isSel}
                            className={`day-col ${isSel ? 'is-active' : ''} ${day.over ? 'is-over' : ''}`}
                            onClick={() => setActiveDayKey(day.key)}
                        >
                            <span className="day-col-label">{day.short}</span>
                            <div className="day-stack" aria-hidden="true">
                                {day.free > 0 && (
                                    <div
                                        className="day-seg-free"
                                        style={{ height: `${(day.free / maxCap) * 100}%` }}
                                        title={`Free: ${day.free}h`}
                                    />
                                )}
                                {[...day.blocks]
                                    .reverse()
                                    .filter((b) => b.hours > 0)
                                    .map((b) => (
                                        <div
                                            key={b.id}
                                            className="day-seg"
                                            style={{ height: `${(b.hours / maxCap) * 100}%`, background: b.color }}
                                            title={`${b.label}: ${b.hours}h`}
                                        />
                                    ))}
                            </div>
                            <span className={`day-col-free num ${day.over ? 'text-rose' : 'text-emerald'}`}>
                                {day.free}h
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Selected Weekday 24-Hour Breakdown */}
            <div className="day-detail-card">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                        <div style={{ fontSize: '0.96rem', fontWeight: 800 }}>
                            {selectedDay.label} <span className="faint num" style={{ fontWeight: 600 }}>· 24h breakdown</span>
                        </div>
                        <div className="muted num" style={{ fontSize: '0.77rem' }}>
                            {selectedDay.allocated}h planned ·{' '}
                            <strong className={selectedDay.over ? 'text-rose' : 'text-emerald'}>
                                {selectedDay.over ? `Over by ${Math.abs(selectedDay.free)}h!` : `${selectedDay.free}h free`}
                            </strong>
                            {' · '}Editing Work live-updates Hourly Worth
                        </div>
                    </div>
                </div>

                {/* Horizontal 24h Colored Bar */}
                <div style={{ height: 12, borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 2, background: 'var(--surface)' }}>
                    {selectedDay.blocks
                        .filter((b) => b.hours > 0)
                        .map((b) => (
                            <div
                                key={b.id}
                                style={{
                                    width: `${(b.hours / Math.max(24, selectedDay.allocated)) * 100}%`,
                                    background: b.color,
                                    transition: 'width 0.2s var(--ease)',
                                }}
                                title={`${b.label}: ${b.hours}h`}
                            />
                        ))}
                    {selectedDay.free > 0 && (
                        <div style={{ width: `${(selectedDay.free / 24) * 100}%`, background: 'rgba(52, 211, 153, 0.22)' }} />
                    )}
                </div>

                {/* Touch-Safe Numeric Steppers (36px targets; per-block quick-apply; safe delete only in Manage mode) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selectedDay.blocks.map((b) => {
                        const fullBlock = prof.blocks.find((x) => x.id === b.id);
                        const pctOfDay = Math.round((b.hours / 24) * 100);
                        return (
                            <div key={b.id} className="day-block-row" style={{ flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 180px' }}>
                                    <span style={{ width: 12, height: 30, borderRadius: 5, background: b.color, flexShrink: 0 }} />
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                            <span>{b.emoji} {b.label}</span>
                                            {b.hourKind === 'builder' && (
                                                <span className="pill pill-emerald" style={{ padding: '1px 6px', fontSize: '0.68rem' }}>
                                                    Asymmetric
                                                </span>
                                            )}
                                        </div>
                                        <div className="faint num" style={{ fontSize: '0.73rem' }}>
                                            {pctOfDay}% of {selectedDay.short} · {fullBlock?.hoursPerWeek || 0}h/wk
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    {editingBlocks && (
                                        <div style={{ display: 'inline-flex', gap: 4 }}>
                                            <button
                                                type="button"
                                                className="chip"
                                                style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                                                onClick={() =>
                                                    applySingleBlockToKeys(b.id, b.label, b.hours, ['mon', 'tue', 'wed', 'thu', 'fri'], 'Mon–Fri')
                                                }
                                            >
                                                → Mon–Fri
                                            </button>
                                            <button
                                                type="button"
                                                className="chip"
                                                style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                                                onClick={() =>
                                                    applySingleBlockToKeys(b.id, b.label, b.hours, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], 'All 7d')
                                                }
                                            >
                                                → All 7d
                                            </button>
                                            {!b.isWork && (
                                                <button
                                                    type="button"
                                                    className="btn btn-danger btn-sm"
                                                    style={{ padding: '4px 8px' }}
                                                    aria-label={`Delete ${b.label}`}
                                                    onClick={() => deleteBlock(b.id, b.label)}
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    <div className="hour-stepper">
                                        <button
                                            type="button"
                                            className="step-btn"
                                            aria-label={`Decrease ${b.label} on ${selectedDay.label}`}
                                            onClick={() => setDayBlockHours(b.id, selectedDay.key, b.hours - 0.5)}
                                        >
                                            <Minus size={15} />
                                        </button>
                                        <input
                                            type="number"
                                            step="0.5"
                                            min="0"
                                            max="24"
                                            aria-label={`${b.label} hours on ${selectedDay.label}`}
                                            className="step-input num"
                                            value={b.hours}
                                            onChange={(e) => setDayBlockHours(b.id, selectedDay.key, e.target.value)}
                                        />
                                        <span className="faint" style={{ fontSize: '0.74rem', paddingRight: 4 }}>h</span>
                                        <button
                                            type="button"
                                            className="step-btn"
                                            aria-label={`Increase ${b.label} on ${selectedDay.label}`}
                                            onClick={() => setDayBlockHours(b.id, selectedDay.key, b.hours + 0.5)}
                                        >
                                            <Plus size={15} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Inline Add Custom Colored Block */}
                {addingBlock && (
                    <form onSubmit={addCustomBlock} style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '54px 1fr 82px auto', gap: 8 }}>
                            <input className="input" style={{ textAlign: 'center', padding: '8px 6px' }} maxLength={4} value={newEmoji} onChange={(e) => setNewEmoji(e.target.value)} aria-label="Emoji" />
                            <input className="input" autoFocus placeholder="e.g. AI Product, Startup, Commute, Reading…" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} required />
                            <input type="number" step="0.5" min="0" max="24" className="input num" value={newHours} onChange={(e) => setNewHours(e.target.value)} aria-label="Hours" />
                            <button type="submit" className="btn btn-primary btn-sm">Add</button>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                            <div className="segmented">
                                <button type="button" aria-pressed={newKind === 'builder'} onClick={() => setNewKind('builder')}>
                                    🚀 Asymmetric Builder
                                </button>
                                <button type="button" aria-pressed={newKind === 'life'} onClick={() => setNewKind('life')}>
                                    🌿 Life / Recovery
                                </button>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {BLOCK_COLORS.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        aria-label={`Color ${c}`}
                                        onClick={() => setNewColor(c)}
                                        style={{
                                            width: 22,
                                            height: 22,
                                            borderRadius: 6,
                                            background: c,
                                            border: newColor === c ? '2.5px solid #ffffff' : '2px solid transparent',
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}

export default function UsView({ data, summary, rates, displayCurrency, onChangeView, onEdit, update }) {
    const rawProfiles = data.profiles?.length ? data.profiles : DEFAULT_PROFILES;
    const rawCommon = data.commonProfile || DEFAULT_COMMON_PROFILE;

    const couple = useMemo(() => evaluateCouple(rawProfiles, rates), [rawProfiles, rates]);
    const common = useMemo(
        () =>
            evaluateCommonProfile(rawCommon, couple, data.planned, rates, {
                currentNetWorthUSD: summary?.totalNetWorthUSD || 0,
            }),
        [rawCommon, couple, data.planned, rates, summary?.totalNetWorthUSD]
    );

    // Zero-clutter 5-view state: 'family' (1 page) | 'yernar' (Money | Week) | 'ayazhan' (Money | Week)
    const [selectedId, setSelectedId] = useState('family');
    const [personalTab, setPersonalTab] = useState('money'); // 'money' | 'week'
    const [showOutsourceCalc, setShowOutsourceCalc] = useState(false);

    // Collapsible Buy-Back-Time inputs
    const [tradeCost, setTradeCost] = useState('600');
    const [tradeCurrency, setTradeCurrency] = useState('PLN');
    const [tradeHours, setTradeHours] = useState('8');

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);
    const fmtUSD = (usd, opts) => formatMoney(fromPLN(toPLN(usd, 'USD', rates), displayCurrency, rates), displayCurrency, opts);

    const yernarProf = couple.profiles[0];
    const ayazhanProf = couple.profiles[1];
    const activePersonal = couple.profiles.find((p) => p.id === selectedId) || yernarProf;

    // True bank cash runway (strictly everyday + savings + cash — NEVER IBKR equities!)
    const trueCashPLN = summary?.trueCashPLN || 0;
    const monthlyBurnPLN = Math.max(common.totalAllExpensesPLN, 1);
    const runwayMonths = Math.round((trueCashPLN / monthlyBurnPLN) * 10) / 10;

    // Buy-back-time calculation (on active personal profile)
    const tradeCostPLN = toPLN(parseFloat(tradeCost) || 0, tradeCurrency, rates);
    const tradeHrsNum = Math.max(parseFloat(tradeHours) || 0, 0);
    const tradeRatePLN = tradeHrsNum > 0 ? tradeCostPLN / tradeHrsNum : 0;
    const isWorthOutsourcing =
        tradeHrsNum > 0 && activePersonal?.netHourlyPLN > 0 && tradeRatePLN < activePersonal.netHourlyPLN;

    return (
        <>
            {/* COMPACT 1-ROW PROFILE SWITCHER (<68px tall on desktop & mobile!) */}
            <div className="us-switcher" role="tablist" aria-label="Choose profile">
                {yernarProf && (
                    <button
                        type="button"
                        role="tab"
                        aria-selected={selectedId === yernarProf.id}
                        className={`us-switch-btn ${selectedId === yernarProf.id ? 'is-active' : ''}`}
                        style={{ '--prof-accent': yernarProf.accent }}
                        onClick={() => setSelectedId(yernarProf.id)}
                    >
                        <ProfileAvatar kind={yernarProf.avatar} accent={yernarProf.accent} size={34} />
                        <div className="us-switch-meta">
                            <strong>{yernarProf.name}</strong>
                            <span className="num">{yernarProf.freeHoursPerWeek}h free · {fmt(yernarProf.blendedHourlyPLN)}/h</span>
                        </div>
                    </button>
                )}

                <button
                    type="button"
                    role="tab"
                    aria-selected={selectedId === 'family'}
                    className={`us-switch-btn ${selectedId === 'family' ? 'is-active' : ''}`}
                    style={{ '--prof-accent': common.accent }}
                    onClick={() => setSelectedId('family')}
                >
                    <ProfileAvatar kind="family" accent={common.accent} size={34} />
                    <div className="us-switch-meta">
                        <strong>Household</strong>
                        <span className="num text-emerald">{fmt(common.monthlyInvestableCashflowPLN, { compact: true, sign: true })}/mo</span>
                    </div>
                </button>

                {ayazhanProf && (
                    <button
                        type="button"
                        role="tab"
                        aria-selected={selectedId === ayazhanProf.id}
                        className={`us-switch-btn ${selectedId === ayazhanProf.id ? 'is-active' : ''}`}
                        style={{ '--prof-accent': ayazhanProf.accent }}
                        onClick={() => setSelectedId(ayazhanProf.id)}
                    >
                        <ProfileAvatar kind={ayazhanProf.avatar} accent={ayazhanProf.accent} size={34} />
                        <div className="us-switch-meta">
                            <strong>{ayazhanProf.name}</strong>
                            <span className="num">{ayazhanProf.freeHoursPerWeek}h free · {fmt(ayazhanProf.blendedHourlyPLN)}/h</span>
                        </div>
                    </button>
                )}
            </div>

            {/* ===================== VIEW A: HOUSEHOLD (1 CLEAN PAGE, 0 SUB-TABS) ===================== */}
            {selectedId === 'family' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {/* Timeflow Household Cashflow Waterfall */}
                    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div className="card-head" style={{ marginBottom: 0 }}>
                            <div>
                                <h2 className="card-title">Household Monthly Cashflow</h2>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>
                                    Auto-synced with Plan 2027 · after-tax income minus shared, personal & sinking reserves
                                </div>
                            </div>
                            <span className="pill num">Combined {fmt(common.combinedHourlyPLN)}/hr</span>
                        </div>

                        <div className="tf-ledger">
                            <div className="tf-row">
                                <span>Total Net Household Income</span>
                                <strong className="num text-emerald">{fmt(common.totalHouseholdIncomePLN)} / mo</strong>
                            </div>
                            <div className="tf-row">
                                <span>Shared Living & Fixed Bills</span>
                                <strong className="num text-rose">−{fmt(common.sharedRecurringPLN)} / mo</strong>
                            </div>
                            <div className="tf-row">
                                <span>Personal Recurring (Yernar + Ayazhan)</span>
                                <strong className="num text-rose">−{fmt(common.personalRecurringTotalPLN)} / mo</strong>
                            </div>
                            <button
                                type="button"
                                className="tf-row tf-row-btn"
                                onClick={() => onChangeView && onChangeView('plan')}
                            >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span>Future Planned Reserve (Plan 2027)</span>
                                    {common.tbdCount > 0 && (
                                        <span className="pill pill-gold" style={{ padding: '1px 7px', fontSize: '0.68rem' }}>
                                            +{common.tbdCount} TBD unpriced
                                        </span>
                                    )}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <strong className="num text-gold">−{fmt(common.plannedMonthlyReservePLN)} / mo</strong>
                                    <ChevronRight size={15} className="faint" />
                                </span>
                            </button>

                            <div className="tf-row" style={{ background: 'rgba(52, 211, 153, 0.08)', borderRadius: 12, paddingInline: 12, marginTop: 4 }}>
                                <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>Free Cashflow to Invest</span>
                                <strong className={`num ${common.monthlyInvestableCashflowPLN >= 0 ? 'text-emerald' : 'text-rose'}`} style={{ fontSize: '1.08rem' }}>
                                    {fmt(common.monthlyInvestableCashflowPLN, { sign: true })} / mo
                                </strong>
                            </div>

                            <button
                                type="button"
                                className="tf-row tf-row-btn"
                                style={{ borderBottom: 'none' }}
                                onClick={() => onChangeView && onChangeView('accounts')}
                            >
                                <span>True Bank Cash Runway (excludes IBKR stocks)</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <strong className="num">
                                        {fmt(trueCashPLN)} · <span className={runwayMonths >= 4 ? 'text-emerald' : 'text-gold'}>{runwayMonths} mo</span>
                                    </strong>
                                    <ChevronRight size={15} className="faint" />
                                </span>
                            </button>
                        </div>
                    </section>

                    {/* Compact "Us at a Glance" 2-Col Strip (replaces bulky Compare Us dual notebooks) */}
                    <section className="grid-2" style={{ gap: 12 }}>
                        {couple.profiles.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                className="card card-interactive"
                                style={{ padding: 15, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}
                                onClick={() => setSelectedId(p.id)}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                        <ProfileAvatar kind={p.avatar} accent={p.accent} size={34} />
                                        <div>
                                            <strong style={{ fontSize: '0.92rem' }}>{p.name}</strong>
                                            <div className="faint" style={{ fontSize: '0.73rem' }}>
                                                {p.streams.map((s) => s.label).join(' · ')}
                                            </div>
                                        </div>
                                    </span>
                                    <ChevronRight size={16} className="faint" />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, fontSize: '0.74rem' }}>
                                    <div>
                                        <div className="faint">Income</div>
                                        <strong className="num text-emerald">{fmt(p.totalIncomePLN, { compact: true })}</strong>
                                    </div>
                                    <div>
                                        <div className="faint">Personal</div>
                                        <strong className="num">{fmt(p.totalRecurringPLN, { compact: true })}</strong>
                                    </div>
                                    <div>
                                        <div className="faint">Builder</div>
                                        <strong className="num text-emerald">{p.builderHoursPerWeek}h/w</strong>
                                    </div>
                                    <div>
                                        <div className="faint">Free</div>
                                        <strong className="num">{p.freeHoursPerWeek}h/w</strong>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </section>

                    {/* Road to $13M by 35 — Passive vs Equity Gap Card */}
                    <section className="card" style={{ padding: 18, borderColor: 'rgba(167, 139, 250, 0.35)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Rocket size={17} style={{ color: 'var(--violet)' }} />
                                <h3 className="card-title">5-Year Wealth Horizon: Passive vs. $13M Target</h3>
                            </div>
                            <span className="pill num" style={{ borderColor: 'rgba(167, 139, 250, 0.45)', color: 'var(--violet)' }}>
                                🚀 {couple.combinedBuilderHoursWk}h/wk = {couple.combinedBuilderHours5Yr.toLocaleString()} builder hrs (5yr)
                            </span>
                        </div>

                        <div className="grid-3" style={{ gap: 10 }}>
                            <div style={{ padding: 12, borderRadius: 13, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>5-Yr Passive (@ 10% CAGR)</div>
                                <div className="num" style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: 2 }}>
                                    {fmtUSD(common.proj5YrPassiveUSD, { compact: true })}
                                </div>
                            </div>
                            <div style={{ padding: 12, borderRadius: 13, background: 'rgba(167, 139, 250, 0.1)', border: '1px solid rgba(167, 139, 250, 0.3)' }}>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>Equity / Alpha Gap to $13M</div>
                                <div className="num" style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--violet)', marginTop: 2 }}>
                                    {fmtUSD(common.equityGap5YrUSD, { compact: true })}
                                </div>
                            </div>
                            <div style={{ padding: 12, borderRadius: 13, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <div className="faint" style={{ fontSize: '0.72rem' }}>Required Leverage Engine</div>
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, marginTop: 3 }}>
                                    Owned AI/SaaS equity or Staff+/Startup upside
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Direct 1-Tap Shared Bills & Shared Passive Income */}
                    <section className="grid-12">
                        <div className="card col-7" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div className="card-head" style={{ marginBottom: 0 }}>
                                <div>
                                    <h3 className="card-title">Shared Fixed & Living Bills</h3>
                                    <div className="faint" style={{ fontSize: '0.74rem' }}>Tap any row to edit · 1-tap management</div>
                                </div>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => onEdit({ kind: 'personalRecurring', id: null, profileId: 'family' })}
                                >
                                    <Plus size={14} /> Add Bill
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                                {common.recurring.map((r) => (
                                    <button
                                        key={r.id}
                                        type="button"
                                        className="tx-row"
                                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                                        onClick={() => onEdit({ kind: 'personalRecurring', id: r.id, profileId: 'family' })}
                                    >
                                        <span className="tx-icon">{r.emoji || '🏠'}</span>
                                        <div className="tx-main">
                                            <div className="tx-title">{r.label}</div>
                                            <div className="tx-sub">
                                                <span style={{ textTransform: 'capitalize' }}>{r.frequency}</span>
                                                {r.workHoursCost > 0 && (
                                                    <span className="pill" style={{ padding: '1px 7px', fontSize: '0.68rem' }}>
                                                        ⏱ {r.workHoursCost}h family work
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="tx-end" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <strong className="num">{fmt(r.monthlyPLN)}/mo</strong>
                                            <Edit3 size={13} className="faint" />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="card col-5" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div className="card-head" style={{ marginBottom: 0 }}>
                                <div>
                                    <h3 className="card-title">Shared / Passive Income</h3>
                                    <div className="faint" style={{ fontSize: '0.74rem' }}>Rent, dividends, rebates</div>
                                </div>
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => onEdit({ kind: 'incomeStream', id: null, profileId: 'family' })}
                                >
                                    <Plus size={14} /> Add
                                </button>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                                {common.streams.map((s) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        className="tx-row"
                                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                                        onClick={() => onEdit({ kind: 'incomeStream', id: s.id, profileId: 'family' })}
                                    >
                                        <span className="tx-icon">🏢</span>
                                        <div className="tx-main">
                                            <div className="tx-title">{s.label}</div>
                                            <div className="tx-sub">{s.note || 'Shared stream'}</div>
                                        </div>
                                        <div className="tx-end">
                                            <strong className="num text-emerald">{fmt(s.monthlyPLN)}/mo</strong>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </section>
                </div>
            )}

            {/* ===================== VIEW B & C: PERSONAL PROFILE (2 CLEAN TABS: MONEY | WEEK) ===================== */}
            {selectedId !== 'family' && activePersonal && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    {/* Standard Horizontal Sub-Tabs (matches Accounts — zero micro-text!) */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div role="tablist" aria-label={`${activePersonal.name} sections`} className="subtabs">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={personalTab === 'money'}
                                className="subtab"
                                onClick={() => setPersonalTab('money')}
                            >
                                <Wallet size={15} />
                                <span>Money</span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={personalTab === 'week'}
                                className="subtab"
                                onClick={() => setPersonalTab('week')}
                            >
                                <Clock size={15} />
                                <span>Week Plan (168h)</span>
                            </button>
                        </div>

                        <span className="faint num" style={{ fontSize: '0.78rem' }}>
                            {activePersonal.name} · {activePersonal.totalWorkHoursPerWeek}h work · {activePersonal.builderHoursPerWeek}h builder ·{' '}
                            <strong className="text-emerald">{activePersonal.freeHoursPerWeek}h free</strong>
                        </span>
                    </div>

                    {/* TAB 1: MONEY (Clean unified view: 3-metric strip + Income + Personal Recurring + Collapsible Buy-Back-Time) */}
                    {personalTab === 'money' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {/* 3-Metric Strip */}
                            <section className="grid-3">
                                <div className="card" style={{ padding: 16 }}>
                                    <div className="eyebrow">Net Monthly Income</div>
                                    <div className="num text-emerald" style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: 4 }}>
                                        {fmt(activePersonal.totalIncomePLN)}
                                    </div>
                                    <div className="faint num" style={{ fontSize: '0.74rem', marginTop: 2 }}>
                                        {activePersonal.streams.length} active stream{activePersonal.streams.length === 1 ? '' : 's'}
                                    </div>
                                </div>

                                <div className="card" style={{ padding: 16 }}>
                                    <div className="eyebrow">Personal Recurring</div>
                                    <div className="num" style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: 4 }}>
                                        {fmt(activePersonal.totalRecurringPLN)}
                                    </div>
                                    <div className="faint num" style={{ fontSize: '0.74rem', marginTop: 2 }}>
                                        Net to family: <strong className="text-emerald">{fmt(activePersonal.netContributionPLN)}</strong>
                                    </div>
                                </div>

                                <div className="card" style={{ padding: 16 }}>
                                    <div className="eyebrow">Effective Hourly Worth</div>
                                    <div className="num text-emerald" style={{ fontSize: '1.5rem', fontWeight: 800, marginTop: 4 }}>
                                        {fmt(activePersonal.blendedHourlyPLN)} <span className="faint" style={{ fontSize: '0.82rem' }}>/hr</span>
                                    </div>
                                    <div className="faint num" style={{ fontSize: '0.74rem', marginTop: 2 }}>
                                        Net after personal burn: {fmt(activePersonal.netHourlyPLN)}/hr
                                    </div>
                                </div>
                            </section>

                            {/* Income Streams & Personal Recurring Side-by-Side */}
                            <section className="grid-2" style={{ alignItems: 'start' }}>
                                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                    <div className="card-head" style={{ marginBottom: 0 }}>
                                        <h3 className="card-title">Income Streams</h3>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => onEdit({ kind: 'incomeStream', id: null, profileId: activePersonal.id })}
                                        >
                                            <Plus size={14} /> Add
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        {activePersonal.streams.map((s) => (
                                            <button
                                                key={s.id}
                                                type="button"
                                                className="tx-row"
                                                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                                                onClick={() => onEdit({ kind: 'incomeStream', id: s.id, profileId: activePersonal.id })}
                                            >
                                                <span className="tx-icon">{s.kind === 'hourly' ? '⚡' : '💼'}</span>
                                                <div className="tx-main">
                                                    <div className="tx-title" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                        <span>{s.label}</span>
                                                        {s.kind === 'hourly' && (
                                                            <span className="pill pill-gold" style={{ padding: '1px 6px', fontSize: '0.67rem' }}>
                                                                Linear cap
                                                            </span>
                                                        )}
                                                        {s.taxPct > 0 && (
                                                            <span className="pill" style={{ padding: '1px 6px', fontSize: '0.67rem' }}>
                                                                −{s.taxPct}% tax
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="tx-sub">
                                                        {s.kind === 'hourly'
                                                            ? `${formatMoney(s.amount, s.currency)}/hr · ${s.hoursPerMonth}h/mo`
                                                            : `${formatMoney(s.amount, s.currency)}/mo · ${s.hoursPerWeek}h/wk`}
                                                    </div>
                                                </div>
                                                <div className="tx-end">
                                                    <div className="tx-amount num text-emerald">{fmt(s.monthlyPLN)}</div>
                                                    <div className="tx-converted num">≈ {fmt(s.hourlyRatePLN)}/hr</div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                    <div className="card-head" style={{ marginBottom: 0 }}>
                                        <h3 className="card-title">{`${activePersonal.name}'s Personal Recurring`}</h3>
                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            onClick={() => onEdit({ kind: 'personalRecurring', id: null, profileId: activePersonal.id })}
                                        >
                                            <Plus size={14} /> Add Expense
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                        {activePersonal.recurring.map((r) => (
                                            <button
                                                key={r.id}
                                                type="button"
                                                className="tx-row"
                                                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                                                onClick={() => onEdit({ kind: 'personalRecurring', id: r.id, profileId: activePersonal.id })}
                                            >
                                                <span className="tx-icon">{r.emoji || '💸'}</span>
                                                <div className="tx-main">
                                                    <div className="tx-title">{r.label}</div>
                                                    <div className="tx-sub">
                                                        <span style={{ textTransform: 'capitalize' }}>{r.frequency}</span>
                                                        {r.workHoursCost > 0 && (
                                                            <span className="pill" style={{ padding: '1px 7px', fontSize: '0.68rem' }}>
                                                                ⏱ {r.workHoursCost}h work
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="tx-end" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    <strong className="num">{fmt(r.monthlyPLN)}/mo</strong>
                                                    <Edit3 size={13} className="faint" />
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </section>

                            {/* On-Demand Collapsible Buy-Back-Time Helper (Zero Clutter by Default!) */}
                            <section className="card" style={{ padding: '14px 18px' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowOutsourceCalc((v) => !v)}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        fontSize: '0.84rem',
                                        fontWeight: 700,
                                    }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                        <Sparkles size={15} className="text-emerald" />
                                        Should I outsource this? (Buy-Back-Time Check)
                                    </span>
                                    <ChevronDown
                                        size={16}
                                        className="faint"
                                        style={{ transform: showOutsourceCalc ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s' }}
                                    />
                                </button>

                                {showOutsourceCalc && (
                                    <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, alignItems: 'end' }}>
                                            <div className="field" style={{ marginBottom: 0 }}>
                                                <label>Service Cost / mo</label>
                                                <input type="number" className="input num" value={tradeCost} onChange={(e) => setTradeCost(e.target.value)} />
                                            </div>
                                            <div className="field" style={{ marginBottom: 0 }}>
                                                <label>Currency</label>
                                                <select className="select" value={tradeCurrency} onChange={(e) => setTradeCurrency(e.target.value)}>
                                                    {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                                </select>
                                            </div>
                                            <div className="field" style={{ marginBottom: 0 }}>
                                                <label>Hours Saved / mo</label>
                                                <input type="number" step="0.5" className="input num" value={tradeHours} onChange={(e) => setTradeHours(e.target.value)} />
                                            </div>
                                            <span className={`pill ${isWorthOutsourcing ? 'pill-emerald' : 'pill-gold'}`} style={{ justifyContent: 'center', padding: '10px 12px' }}>
                                                {tradeHrsNum <= 0
                                                    ? 'Enter hours'
                                                    : isWorthOutsourcing
                                                    ? `✓ Worth it (${fmt(tradeRatePLN)}/h vs ${fmt(activePersonal.netHourlyPLN)}/h net)`
                                                    : `DIY cheaper (${fmt(tradeRatePLN)}/h vs ${fmt(activePersonal.netHourlyPLN)}/h net)`}
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </section>
                        </div>
                    )}

                    {/* TAB 2: WEEK PLAN (7-Day Colored Blocks) */}
                    {personalTab === 'week' && <PersonalWeekPlanner prof={activePersonal} update={update} />}
                </div>
            )}
        </>
    );
}
