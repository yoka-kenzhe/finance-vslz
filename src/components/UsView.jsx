import React, { useMemo, useState } from 'react';
import {
    Plus,
    Edit3,
    Clock,
    Scale,
    TrendingUp,
    TrendingDown,
    Briefcase,
    CalendarRange,
    Trash2,
    Users,
    ArrowUpRight,
    Copy,
    Minus,
    Sparkles,
} from 'lucide-react';
import { formatMoney, fromPLN, toPLN, CURRENCIES } from '../currencyService';
import { DEFAULT_PROFILES, DEFAULT_COMMON_PROFILE, makeDays, monthLabel, uid } from '../lib/schema';
import { evaluateCouple, evaluateCommonProfile, HOURS_PER_WEEK } from '../lib/analytics';

const BLOCK_COLORS = ['#6366f1', '#f97316', '#22d3ee', '#a78bfa', '#fb7185', '#34d399', '#fbbf24', '#60a5fa'];

const PERSONAL_BOOKMARKS = [
    { id: 'summary', label: 'Summary', color: '#fb7185', Icon: Scale },
    { id: 'income', label: 'Income', color: '#f97316', Icon: TrendingUp },
    { id: 'expenses', label: 'Expenses', color: '#fbbf24', Icon: TrendingDown },
    { id: 'week', label: 'Week Plan', color: '#a78bfa', Icon: Clock },
    { id: 'worth', label: 'Worth', color: '#34d399', Icon: Briefcase },
];

const COMMON_BOOKMARKS = [
    { id: 'summary', label: 'Summary', color: '#fb7185', Icon: Scale },
    { id: 'expenses', label: 'Shared', color: '#fbbf24', Icon: TrendingDown },
    { id: 'planned', label: 'Planned', color: '#22d3ee', Icon: CalendarRange },
    { id: 'income', label: 'Income', color: '#f97316', Icon: TrendingUp },
    { id: 'week', label: 'Family Wk', color: '#a78bfa', Icon: Clock },
];

/** Minimalist illustrated profile avatars (man / woman / family home SVG). */
function ProfileAvatar({ kind = 'man', accent = '#34d399', size = 56 }) {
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
                    {/* Minimalist modern home + warm glowing heart */}
                    <path
                        d="M15 32L32 18L49 32"
                        stroke={accent}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M20 30V46C20 47.7 21.3 49 23 49H41C42.7 49 44 47.7 44 46V30"
                        fill={accent}
                        fillOpacity="0.2"
                        stroke={accent}
                        strokeWidth="2"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M32 42.5C32 42.5 26 38.6 26 34.8C26 32.8 27.5 31.4 29.3 31.4C30.5 31.4 31.5 32.1 32 33C32.5 32.1 33.5 31.4 34.7 31.4C36.5 31.4 38 32.8 38 34.8C38 38.6 32 42.5 32 42.5Z"
                        fill="#fb7185"
                    />
                </>
            ) : kind === 'woman' ? (
                <>
                    <path
                        d="M19 34C19 21 24.5 14 32 14C39.5 14 45 21 45 34C45 39 43.5 43 41.5 45H22.5C20.5 43 19 39 19 34Z"
                        fill="#1e1b2e"
                        stroke={accent}
                        strokeOpacity="0.45"
                        strokeWidth="1.2"
                    />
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

/** Shared 7-Day Colored Block Week Planner (used by both Personal and Family notebooks). */
function ColoredWeekPlanner({
    prof,
    isCommon = false,
    update,
}) {
    const [activeDayKey, setActiveDayKey] = useState('mon');
    const [addingBlock, setAddingBlock] = useState(false);
    const [newEmoji, setNewEmoji] = useState(isCommon ? '🎉' : '📖');
    const [newLabel, setNewLabel] = useState('');
    const [newColor, setNewColor] = useState('#34d399');
    const [newHours, setNewHours] = useState('1.5');

    const selectedDay = prof.dayBreakdown.find((d) => d.key === activeDayKey) || prof.dayBreakdown[0];

    const getTargetProfile = (draft) =>
        isCommon ? draft.commonProfile : (draft.profiles || []).find((x) => x.id === prof.id);

    const setDayBlockHours = (blockId, dayKey, nextHours) => {
        const clamped = Math.max(0, Math.min(24, Math.round((Number(nextHours) || 0) * 2) / 2));
        update((draft) => {
            const p = getTargetProfile(draft);
            const b = p?.timeBlocks?.find((x) => x.id === blockId);
            if (!b) return;
            if (!b.days) b.days = makeDays(0, 0, 0, 0, 0, 0, 0);
            b.days[dayKey] = clamped;
        });
    };

    const copyDayToKeys = (sourceDayKey, targetKeys, labelText) => {
        update((draft) => {
            const p = getTargetProfile(draft);
            if (!p) return;
            for (const b of p.timeBlocks || []) {
                if (!b.days) continue;
                const val = Number(b.days[sourceDayKey]) || 0;
                for (const tk of targetKeys) b.days[tk] = val;
            }
        }, `Copied ${selectedDay.short} → ${labelText}`);
    };

    const addCustomBlock = (e) => {
        e.preventDefault();
        const label = newLabel.trim();
        const hrs = Math.max(0, Math.min(24, parseFloat(newHours) || 0));
        if (!label) return;
        update((draft) => {
            const p = getTargetProfile(draft);
            if (!p) return;
            const days = makeDays(0, 0, 0, 0, 0, 0, 0);
            days[activeDayKey] = hrs;
            p.timeBlocks.push({
                id: `tb_${uid()}`,
                label,
                emoji: newEmoji.trim() || '⏱️',
                color: newColor,
                days,
            });
        }, `Added "${label}" block`);
        setNewLabel('');
        setNewHours('1.5');
        setAddingBlock(false);
    };

    const deleteBlock = (blockId, label) => {
        update((draft) => {
            const p = getTargetProfile(draft);
            if (p) p.timeBlocks = p.timeBlocks.filter((b) => b.id !== blockId);
        }, `Removed "${label}"`);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Colored Block Legend */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', fontSize: '0.74rem' }}>
                {prof.blocks.map((b) => (
                    <span key={b.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: b.color }} />
                        <span className="muted">{b.label}</span>
                        <strong className="num">{b.hoursPerWeek}h</strong>
                    </span>
                ))}
                {!isCommon && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: 'rgba(52, 211, 153, 0.28)', border: '1px dashed var(--emerald)' }} />
                        <span className="muted">Free</span>
                        <strong className="num text-emerald">{prof.freeHoursPerWeek}h</strong>
                    </span>
                )}
            </div>

            {/* 7-Day Visual Colored-Block Columns */}
            <div className="week-columns" role="tablist" aria-label={`Weekday planner for ${prof.name}`}>
                {prof.dayBreakdown.map((day) => {
                    const isSel = day.key === selectedDay.key;
                    const maxCap = isCommon ? Math.max(12, day.allocated) : Math.max(24, day.allocated);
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
                            <div className="day-stack" style={isCommon ? { justifyContent: 'flex-end' } : undefined} aria-hidden="true">
                                {!isCommon && day.free > 0 && (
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
                                            style={{
                                                height: `${(b.hours / maxCap) * 100}%`,
                                                background: b.color,
                                            }}
                                            title={`${b.label}: ${b.hours}h`}
                                        />
                                    ))}
                            </div>
                            <span className={`day-col-free num ${day.over ? 'text-rose' : 'text-emerald'}`}>
                                {isCommon ? `${day.allocated}h` : `${day.free}h`}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Selected Day 24h Breakdown */}
            <div className="day-detail-card">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                        <div style={{ fontSize: '0.94rem', fontWeight: 800 }}>
                            {selectedDay.label} <span className="faint num" style={{ fontWeight: 600 }}>· {isCommon ? 'shared blocks' : '24h breakdown'}</span>
                        </div>
                        <div className="muted num" style={{ fontSize: '0.76rem' }}>
                            {selectedDay.allocated}h planned
                            {!isCommon && (
                                <>
                                    {' · '}
                                    <strong className={selectedDay.over ? 'text-rose' : 'text-emerald'}>
                                        {selectedDay.over ? `Over by ${Math.abs(selectedDay.free)}h!` : `${selectedDay.free}h free`}
                                    </strong>
                                </>
                            )}
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {['mon', 'tue', 'wed', 'thu', 'fri'].includes(selectedDay.key) ? (
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => copyDayToKeys(selectedDay.key, ['mon', 'tue', 'wed', 'thu', 'fri'], 'Mon–Fri')}
                            >
                                <Copy size={12} /> Apply to Mon–Fri
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => copyDayToKeys(selectedDay.key, ['sat', 'sun'], 'Sat–Sun')}
                            >
                                <Copy size={12} /> Apply to Weekend
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setAddingBlock((v) => !v)}
                        >
                            <Plus size={12} /> Activity
                        </button>
                    </div>
                </div>

                {/* Horizontal colored proportion bar */}
                <div style={{ height: 12, borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 2, background: 'var(--surface)' }}>
                    {selectedDay.blocks
                        .filter((b) => b.hours > 0)
                        .map((b) => (
                            <div
                                key={b.id}
                                style={{
                                    width: `${(b.hours / (isCommon ? Math.max(selectedDay.allocated, 1) : Math.max(24, selectedDay.allocated))) * 100}%`,
                                    background: b.color,
                                    transition: 'width 0.2s var(--ease)',
                                }}
                                title={`${b.label}: ${b.hours}h`}
                            />
                        ))}
                    {!isCommon && selectedDay.free > 0 && (
                        <div
                            style={{ width: `${(selectedDay.free / 24) * 100}%`, background: 'rgba(52, 211, 153, 0.22)' }}
                            title={`Free: ${selectedDay.free}h`}
                        />
                    )}
                </div>

                {/* Numeric hour steppers per block */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {selectedDay.blocks.map((b) => {
                        const fullBlock = prof.blocks.find((x) => x.id === b.id);
                        const pctOfDay = Math.round((b.hours / 24) * 100);
                        return (
                            <div key={b.id} className="day-block-row">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
                                    <span style={{ width: 12, height: 28, borderRadius: 5, background: b.color, flexShrink: 0 }} />
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '0.84rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {b.emoji} {b.label}
                                        </div>
                                        <div className="faint num" style={{ fontSize: '0.72rem' }}>
                                            {pctOfDay}% of {selectedDay.short} · {fullBlock?.hoursPerWeek || 0}h/wk
                                        </div>
                                    </div>
                                </div>

                                <div className="hour-stepper">
                                    <button
                                        type="button"
                                        className="step-btn"
                                        aria-label={`Decrease ${b.label} on ${selectedDay.label}`}
                                        onClick={() => setDayBlockHours(b.id, selectedDay.key, b.hours - 0.5)}
                                    >
                                        <Minus size={13} />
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
                                    <span className="faint" style={{ fontSize: '0.72rem', paddingRight: 4 }}>h</span>
                                    <button
                                        type="button"
                                        className="step-btn"
                                        aria-label={`Increase ${b.label} on ${selectedDay.label}`}
                                        onClick={() => setDayBlockHours(b.id, selectedDay.key, b.hours + 0.5)}
                                    >
                                        <Plus size={13} />
                                    </button>
                                    {!b.isWork && (
                                        <button
                                            type="button"
                                            className="step-btn"
                                            style={{ color: 'var(--text-3)' }}
                                            aria-label={`Remove ${b.label}`}
                                            onClick={() => deleteBlock(b.id, b.label)}
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {addingBlock && (
                    <form onSubmit={addCustomBlock} style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '52px 1fr 78px auto', gap: 7 }}>
                            <input className="input" style={{ textAlign: 'center', padding: '8px 6px' }} maxLength={4} value={newEmoji} onChange={(e) => setNewEmoji(e.target.value)} aria-label="Emoji" />
                            <input className="input" autoFocus placeholder="e.g. Date Night, Cleaning, Reading…" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} required />
                            <input type="number" step="0.5" min="0" max="24" className="input num" value={newHours} onChange={(e) => setNewHours(e.target.value)} aria-label="Hours" />
                            <button type="submit" className="btn btn-primary btn-sm">Add</button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <span className="faint" style={{ fontSize: '0.73rem' }}>Block color:</span>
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
                    </form>
                )}
            </div>
        </div>
    );
}

/**
 * Common / Family Timeflow Notebook: Apartments, Food, Shared Bills, Future Planned Expenses & Family Week.
 */
function CommonNotebook({ common, couple, summary, rates, displayCurrency, onEdit, update, onSyncIncome }) {
    const [page, setPage] = useState('summary'); // summary | expenses | planned | income | week
    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const liquidCashPLN = summary?.liquidNetWorthPLN || 0;
    const totalAssetsPLN = summary?.totalNetWorthPLN || 0;

    return (
        <div className="tf-notebook">
            <div className="tf-page">
                <div className="tf-page-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <ProfileAvatar kind="family" accent={common.accent} size={48} />
                        <div>
                            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.15 }}>
                                Family · Common
                            </h2>
                            <div className="faint" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                                {COMMON_BOOKMARKS.find((t) => t.id === page)?.label}
                            </div>
                        </div>
                    </div>
                    <span className={`pill num ${common.monthlyInvestableCashflowPLN >= 0 ? 'pill-emerald' : 'pill-rose'}`}>
                        {fmt(common.monthlyInvestableCashflowPLN, { compact: true, sign: true })} / mo free
                    </span>
                </div>

                {/* PAGE 1: HOUSEHOLD TIMEFLOW SUMMARY */}
                {page === 'summary' && (
                    <div className="tf-ledger">
                        <div className="tf-row">
                            <span>Liquid Cash (All Banks)</span>
                            <strong className="num">{fmt(liquidCashPLN)}</strong>
                        </div>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('income')}>
                            <span>Total Household Income</span>
                            <strong className="num text-emerald">{fmt(common.totalHouseholdIncomePLN)} / mo</strong>
                        </button>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('expenses')}>
                            <span>Shared Recurring (Apt, Food…)</span>
                            <strong className="num text-rose">−{fmt(common.sharedRecurringPLN)} / mo</strong>
                        </button>
                        <div className="tf-row">
                            <span>Personal Recurring (Yernar + Aya)</span>
                            <strong className="num text-rose">−{fmt(common.personalRecurringTotalPLN)} / mo</strong>
                        </div>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('planned')}>
                            <span>Future Planned Reserve (÷12)</span>
                            <strong className="num text-gold">−{fmt(common.plannedMonthlyReservePLN)} / mo</strong>
                        </button>
                        <div className="tf-row" style={{ background: 'rgba(52, 211, 153, 0.07)', borderRadius: 10, paddingInline: 10 }}>
                            <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>Free Cashflow to Invest</span>
                            <strong className={`num ${common.monthlyInvestableCashflowPLN >= 0 ? 'text-emerald' : 'text-rose'}`} style={{ fontSize: '1.02rem' }}>
                                {fmt(common.monthlyInvestableCashflowPLN, { sign: true })} / mo
                            </strong>
                        </div>
                        <div className="tf-row">
                            <span>Family Assets (Net Worth)</span>
                            <strong className="num">{fmt(totalAssetsPLN)}</strong>
                        </div>
                        <div className="tf-row">
                            <span>Combined Hourly Rate</span>
                            <strong className="num text-emerald">{fmt(common.combinedHourlyPLN)} / hr</strong>
                        </div>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('week')}>
                            <span>Shared Family Time</span>
                            <strong className="num">{common.sharedWeekHours} hr / wk</strong>
                        </button>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 14 }}>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => onEdit({ kind: 'personalRecurring', id: null, profileId: 'family' })}
                            >
                                <Plus size={14} /> Add Shared Bill
                            </button>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => onEdit({ kind: 'planned', id: null })}
                            >
                                <CalendarRange size={14} /> Add Future Expense
                            </button>
                        </div>
                    </div>
                )}

                {/* PAGE 2: SHARED RECURRING EXPENSES (APARTMENT, FOOD, UTILITIES...) */}
                {page === 'expenses' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>Shared Monthly Living Costs</div>
                                <div className="num text-rose" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                                    −{fmt(common.sharedRecurringPLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/ mo</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => onEdit({ kind: 'personalRecurring', id: null, profileId: 'family' })}
                            >
                                <Plus size={14} /> Add Shared Bill
                            </button>
                        </div>

                        {common.recurring.length === 0 ? (
                            <div className="muted" style={{ padding: '20px 0', textAlign: 'center', fontSize: '0.82rem' }}>
                                No shared recurring bills yet. Add Apartment, Food, Utilities, Car, etc.
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                                                        ⏱ {r.workHoursCost}h combined work
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="tx-end" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <div>
                                                <div className="tx-amount num">{fmt(r.monthlyPLN)}/mo</div>
                                                {r.currency !== displayCurrency && (
                                                    <div className="tx-converted num">{formatMoney(r.amount, r.currency)}</div>
                                                )}
                                            </div>
                                            <Edit3 size={13} className="faint" />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* PAGE 3: FUTURE PLANNED EXPENSES (SYNCED WITH PLAN 2027) */}
                {page === 'planned' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <div>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>
                                    Upcoming Planned ({common.openPlanned.length} items · synced with Plan 2027)
                                </div>
                                <div className="num" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                                    {fmt(common.plannedTotalPLN)}{' '}
                                    <span className="text-gold" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                        (save {fmt(common.plannedMonthlyReservePLN)}/mo)
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => onEdit({ kind: 'planned', id: null })}
                            >
                                <Plus size={14} /> Add Planned
                            </button>
                        </div>

                        {common.openPlanned.length === 0 ? (
                            <div className="muted" style={{ padding: '20px 0', textAlign: 'center', fontSize: '0.82rem' }}>
                                No future trips, birthdays, or big purchases planned yet.
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {common.openPlanned.map((p) => {
                                    const pct = p.amountPLN > 0 ? Math.min(Math.round(((p.savedPLN || 0) / p.amountPLN) * 100), 100) : 0;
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
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                                    <span style={{ fontSize: '1.05rem' }}>{p.emoji || '📌'}</span>
                                                    <div style={{ minWidth: 0 }}>
                                                        <div style={{ fontWeight: 700, fontSize: '0.86rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {p.label}
                                                        </div>
                                                        <div className="faint" style={{ fontSize: '0.73rem' }}>
                                                            {monthLabel(p.month)} · Saved {fmt(p.savedPLN || 0)} ({pct}%)
                                                        </div>
                                                    </div>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                                    <strong className="num" style={{ fontSize: '0.9rem' }}>
                                                        {p.amount ? formatMoney(p.amount, p.currency || 'PLN') : 'TBD'}
                                                    </strong>
                                                    <Edit3 size={13} className="faint" />
                                                </div>
                                            </div>
                                            <div className="progress-track" style={{ height: 6 }}>
                                                <div className="progress-fill" style={{ width: `${pct}%`, background: '#22d3ee' }} />
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* PAGE 4: SHARED & COMBINED HOUSEHOLD INCOME */}
                {page === 'income' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>Total Household Income</div>
                                <div className="num text-emerald" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                                    {fmt(common.totalHouseholdIncomePLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/ mo</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => onEdit({ kind: 'incomeStream', id: null, profileId: 'family' })}
                            >
                                <Plus size={14} /> Add Shared Income
                            </button>
                        </div>

                        {/* Individual roll-up */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {couple.profiles.map((p) => (
                                <div
                                    key={p.id}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '10px 12px',
                                        borderRadius: 12,
                                        background: 'var(--surface)',
                                        border: '1px solid var(--border)',
                                        fontSize: '0.84rem',
                                    }}
                                >
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <ProfileAvatar kind={p.avatar} accent={p.accent} size={26} />
                                        <strong>{p.name}</strong>
                                        <span className="faint">({p.streams.map((s) => s.label).join(', ')})</span>
                                    </span>
                                    <strong className="num text-emerald">{fmt(p.totalIncomePLN)}</strong>
                                </div>
                            ))}
                        </div>

                        {/* Shared passive / rental / dividend income streams */}
                        <div className="eyebrow" style={{ marginTop: 4 }}>Shared / Passive Streams</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                                        <div className="tx-sub">{s.note || 'Shared family income'}</div>
                                    </div>
                                    <div className="tx-end">
                                        <div className="tx-amount num text-emerald">{fmt(s.monthlyPLN)}/mo</div>
                                    </div>
                                </button>
                            ))}
                        </div>

                        {onSyncIncome && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={onSyncIncome}>
                                <ArrowUpRight size={14} /> Sync Total Household Income to Plan 2027
                            </button>
                        )}
                    </div>
                )}

                {/* PAGE 5: SHARED FAMILY WEEK PLANNER */}
                {page === 'week' && <ColoredWeekPlanner prof={common} isCommon update={update} />}
            </div>

            {/* Right-Edge Bookmark Tabs */}
            <div className="tf-bookmarks" role="tablist" aria-label="Family notebook sections">
                {COMMON_BOOKMARKS.map(({ id, label, color, Icon }) => {
                    const active = page === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            title={label}
                            aria-label={label}
                            className={`tf-bookmark ${active ? 'is-active' : ''}`}
                            style={{ '--bm-color': color }}
                            onClick={() => setPage(id)}
                        >
                            <Icon size={18} strokeWidth={2.2} />
                            <span className="tf-bm-text">{label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/**
 * Individual Timeflow-inspired Profile Notebook (Yernar / Ayazhan).
 */
function ProfileNotebook({
    prof,
    summary,
    rates,
    displayCurrency,
    onEdit,
    update,
    onSyncIncome,
    compact = false,
}) {
    const [page, setPage] = useState('summary'); // summary | income | expenses | week | worth
    const [tradeCost, setTradeCost] = useState('600');
    const [tradeCurrency, setTradeCurrency] = useState('PLN');
    const [tradeHours, setTradeHours] = useState('8');

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);
    const liquidCashPLN = summary?.liquidNetWorthPLN || 0;
    const totalAssetsPLN = summary?.totalNetWorthPLN || 0;

    const tradeCostPLN = toPLN(parseFloat(tradeCost) || 0, tradeCurrency, rates);
    const tradeHrsNum = Math.max(parseFloat(tradeHours) || 0, 0);
    const tradeRatePLN = tradeHrsNum > 0 ? tradeCostPLN / tradeHrsNum : 0;
    const isWorthOutsourcing = tradeHrsNum > 0 && prof.blendedHourlyPLN > 0 && tradeRatePLN < prof.blendedHourlyPLN;

    const moodColor =
        prof.timeStatus === 'burnout' ? 'var(--rose)' : prof.timeStatus === 'tight' ? 'var(--gold)' : 'var(--emerald)';

    return (
        <div className="tf-notebook">
            <div className="tf-page">
                <div className="tf-page-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <ProfileAvatar kind={prof.avatar} accent={prof.accent} size={compact ? 42 : 48} />
                        <div>
                            <h2 style={{ fontSize: compact ? '1.1rem' : '1.25rem', fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.15 }}>
                                {prof.name}
                            </h2>
                            <div className="faint" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                                {PERSONAL_BOOKMARKS.find((t) => t.id === page)?.label}
                            </div>
                        </div>
                    </div>
                    <span
                        className={`pill num ${
                            prof.timeStatus === 'burnout' ? 'pill-rose' : prof.timeStatus === 'tight' ? 'pill-gold' : 'pill-emerald'
                        }`}
                    >
                        {prof.freeHoursPerWeek}h free / wk
                    </span>
                </div>

                {page === 'summary' && (
                    <div className="tf-ledger">
                        <div className="tf-row">
                            <span>Liquid Cash (Family)</span>
                            <strong className="num">{fmt(liquidCashPLN)}</strong>
                        </div>
                        <div className="tf-row">
                            <span>Personal Cashflow</span>
                            <strong className={`num ${prof.netContributionPLN >= 0 ? 'text-emerald' : 'text-rose'}`}>
                                {fmt(prof.netContributionPLN, { sign: true })} / mo
                            </strong>
                        </div>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('income')}>
                            <span>Income</span>
                            <strong className="num text-emerald">{fmt(prof.totalIncomePLN)}</strong>
                        </button>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('expenses')}>
                            <span>Personal Expenses</span>
                            <strong className="num text-rose">−{fmt(prof.totalRecurringPLN)}</strong>
                        </button>
                        <div className="tf-row">
                            <span>Family Assets</span>
                            <strong className="num">{fmt(totalAssetsPLN)}</strong>
                        </div>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('week')}>
                            <span>Free Time</span>
                            <strong className="num" style={{ color: moodColor }}>
                                {prof.freeHoursPerWeek} hr / wk ({prof.freeHoursPerDay}h/d)
                            </strong>
                        </button>
                        <button type="button" className="tf-row tf-row-btn" onClick={() => setPage('worth')}>
                            <span>Hourly Rate</span>
                            <strong className="num text-emerald">{fmt(prof.blendedHourlyPLN)} / hr</strong>
                        </button>
                        <div className="tf-row">
                            <span style={{ color: moodColor, fontWeight: 600 }}>Balance / Mood</span>
                            <strong style={{ color: moodColor }}>{prof.moodLabel}</strong>
                        </div>
                        <div className="tf-row">
                            <span>Work Stress</span>
                            <strong>{prof.stressLabel}</strong>
                        </div>
                        <div className="tf-row">
                            <span>Weekly Work Load</span>
                            <strong className="num">{prof.workBlockHoursWk || prof.totalWorkHoursPerWeek} hr / wk</strong>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 14 }}>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => onEdit({ kind: 'personalRecurring', id: null, profileId: prof.id })}
                            >
                                <Plus size={14} /> Add Recurring Expense
                            </button>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => setPage('week')}
                            >
                                <Clock size={14} /> Open Week Plan
                            </button>
                        </div>
                    </div>
                )}

                {page === 'income' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>Monthly Total</div>
                                <div className="num text-emerald" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                                    {fmt(prof.totalIncomePLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/ mo</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => onEdit({ kind: 'incomeStream', id: null, profileId: prof.id })}
                            >
                                <Plus size={14} /> Add Income
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {prof.streams.map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    className="tx-row"
                                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                                    onClick={() => onEdit({ kind: 'incomeStream', id: s.id, profileId: prof.id })}
                                >
                                    <span className="tx-icon">{s.kind === 'hourly' ? '⚡' : '💼'}</span>
                                    <div className="tx-main">
                                        <div className="tx-title">{s.label}</div>
                                        <div className="tx-sub">
                                            {s.kind === 'hourly'
                                                ? `${formatMoney(s.amount, s.currency)}/hr · ${s.hoursPerMonth}h/mo`
                                                : `${formatMoney(s.amount, s.currency)}/mo · ${s.hoursPerWeek}h/wk`}
                                            {s.note && ` · ${s.note}`}
                                        </div>
                                    </div>
                                    <div className="tx-end">
                                        <div className="tx-amount num text-emerald">{fmt(s.monthlyPLN)}</div>
                                        <div className="tx-converted num">≈ {fmt(s.hourlyRatePLN)}/hr</div>
                                    </div>
                                </button>
                            ))}
                        </div>

                        {onSyncIncome && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={onSyncIncome}>
                                <ArrowUpRight size={14} /> Sync Combined Family Income to Plan 2027
                            </button>
                        )}
                    </div>
                )}

                {page === 'expenses' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>Monthly Personal Burn</div>
                                <div className="num text-rose" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                                    −{fmt(prof.totalRecurringPLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/ mo</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => onEdit({ kind: 'personalRecurring', id: null, profileId: prof.id })}
                            >
                                <Plus size={14} /> Add Expense
                            </button>
                        </div>

                        {prof.recurring.length === 0 ? (
                            <div className="muted" style={{ padding: '20px 0', textAlign: 'center', fontSize: '0.82rem' }}>
                                No personal recurring expenses yet.
                            </div>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {prof.recurring.map((r) => (
                                    <button
                                        key={r.id}
                                        type="button"
                                        className="tx-row"
                                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                                        onClick={() => onEdit({ kind: 'personalRecurring', id: r.id, profileId: prof.id })}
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
                                            <div>
                                                <div className="tx-amount num">{fmt(r.monthlyPLN)}/mo</div>
                                                {r.currency !== displayCurrency && (
                                                    <div className="tx-converted num">{formatMoney(r.amount, r.currency)}</div>
                                                )}
                                            </div>
                                            <Edit3 size={13} className="faint" />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {page === 'week' && <ColoredWeekPlanner prof={prof} update={update} />}

                {page === 'worth' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                            <div style={{ padding: 13, borderRadius: 14, background: 'rgba(52, 211, 153, 0.09)', border: '1px solid rgba(52, 211, 153, 0.3)' }}>
                                <div className="eyebrow text-emerald">Blended Worth</div>
                                <div className="num" style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 3 }}>
                                    {fmt(prof.blendedHourlyPLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/hr</span>
                                </div>
                                <div className="faint num" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                                    Base: {fmt(prof.baseHourlyPLN)}/hr
                                </div>
                            </div>
                            <div style={{ padding: 13, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <div className="eyebrow">After Personal Burn</div>
                                <div className="num" style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 3 }}>
                                    {fmt(prof.netHourlyPLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/hr</span>
                                </div>
                                <div className="faint" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                                    Net value kept / hr
                                </div>
                            </div>
                            <div style={{ padding: 13, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <div className="eyebrow">168h Week Used</div>
                                <div className="num" style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 3 }}>
                                    {Math.round((prof.allocatedHoursPerWeek / HOURS_PER_WEEK) * 100)}%
                                </div>
                                <div className="faint num" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                                    {prof.freeHoursPerWeek}h/wk unscheduled
                                </div>
                            </div>
                        </div>

                        <div style={{ padding: 14, borderRadius: 16, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <strong style={{ fontSize: '0.86rem' }}>⚡ Buy-Back-Time Trade-Off</strong>
                                <span className={`pill ${isWorthOutsourcing ? 'pill-emerald' : 'pill-gold'}`}>
                                    <Sparkles size={12} />
                                    {tradeHrsNum <= 0
                                        ? 'Enter hours saved'
                                        : isWorthOutsourcing
                                        ? `Worth outsourcing (${fmt(tradeRatePLN)}/hr)`
                                        : `DIY saves money (${fmt(tradeRatePLN)}/hr)`}
                                </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.8fr 1fr', gap: 8 }}>
                                <div className="field" style={{ marginBottom: 0 }}>
                                    <label>Cost / mo</label>
                                    <input type="number" className="input num" value={tradeCost} onChange={(e) => setTradeCost(e.target.value)} />
                                </div>
                                <div className="field" style={{ marginBottom: 0 }}>
                                    <label>Cur</label>
                                    <select className="select" value={tradeCurrency} onChange={(e) => setTradeCurrency(e.target.value)}>
                                        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <div className="field" style={{ marginBottom: 0 }}>
                                    <label>Hrs saved / mo</label>
                                    <input type="number" step="0.5" className="input num" value={tradeHours} onChange={(e) => setTradeHours(e.target.value)} />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="tf-bookmarks" role="tablist" aria-label={`${prof.name} notebook sections`}>
                {PERSONAL_BOOKMARKS.map(({ id, label, color, Icon }) => {
                    const active = page === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            title={label}
                            aria-label={label}
                            className={`tf-bookmark ${active ? 'is-active' : ''}`}
                            style={{ '--bm-color': color }}
                            onClick={() => setPage(id)}
                        >
                            <Icon size={18} strokeWidth={2.2} />
                            <span className="tf-bm-text">{label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default function UsView({ data, summary, rates, displayCurrency, onEdit, update }) {
    const rawProfiles = data.profiles?.length ? data.profiles : DEFAULT_PROFILES;
    const rawCommon = data.commonProfile || DEFAULT_COMMON_PROFILE;

    const couple = useMemo(() => evaluateCouple(rawProfiles, rates), [rawProfiles, rates]);
    const common = useMemo(
        () => evaluateCommonProfile(rawCommon, couple, data.planned, rates),
        [rawCommon, couple, data.planned, rates]
    );

    const [selectedId, setSelectedId] = useState('family'); // 'yernar' | 'family' | 'ayazhan'
    const [compareMode, setCompareMode] = useState(false);

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);
    const yernarProf = couple.profiles[0];
    const ayazhanProf = couple.profiles[1];
    const activePersonal = couple.profiles.find((p) => p.id === selectedId) || yernarProf;

    const syncIncomeToPlanner = () => {
        update(
            (draft) => {
                draft.settings.expectedIncomePLN = common.totalHouseholdIncomePLN;
            },
            `Synced ${fmt(common.totalHouseholdIncomePLN)}/mo to Plan 2027`
        );
    };

    const renderPersonalCard = (prof) => {
        if (!prof) return null;
        const isSelected = !compareMode && selectedId === prof.id;
        return (
            <button
                key={prof.id}
                type="button"
                className={`profile-card ${isSelected || compareMode ? 'is-selected' : ''}`}
                style={{
                    borderColor: isSelected ? prof.accent : compareMode ? `${prof.accent}66` : undefined,
                    boxShadow: isSelected ? `0 0 0 1px ${prof.accent}55, 0 14px 36px -16px ${prof.accent}55` : undefined,
                }}
                onClick={() => {
                    setCompareMode(false);
                    setSelectedId(prof.id);
                }}
            >
                <ProfileAvatar kind={prof.avatar} accent={prof.accent} size={56} />
                <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: 7 }}>{prof.name}</div>
                <div className="faint" style={{ fontSize: '0.72rem', marginTop: 1 }}>
                    {prof.streams.map((s) => s.label).join(' · ') || 'Personal'}
                </div>

                <div className="profile-mini-stats">
                    <div>
                        <span className="faint">Personal</span>
                        <strong className="num">{fmt(prof.totalRecurringPLN, { compact: true })}</strong>
                    </div>
                    <div>
                        <span className="faint">Hourly</span>
                        <strong className="num text-emerald">{fmt(prof.blendedHourlyPLN)}</strong>
                    </div>
                    <div>
                        <span className="faint">Free/wk</span>
                        <strong className={`num ${prof.timeStatus === 'burnout' ? 'text-rose' : prof.timeStatus === 'tight' ? 'text-gold' : ''}`}>
                            {prof.freeHoursPerWeek}h
                        </strong>
                    </div>
                </div>
            </button>
        );
    };

    const isFamilySelected = !compareMode && selectedId === 'family';

    return (
        <>
            {/* CENTERED 3-PROFILE AVATAR SWITCHER: YERNAR · FAMILY (COMMON) · AYAZHAN */}
            <section className="hero-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                        <div className="eyebrow">Timeflow Profiles · Yernar · Family · Ayazhan</div>
                        <div className="muted num" style={{ fontSize: '0.82rem', marginTop: 3 }}>
                            Household Income <strong style={{ color: 'var(--text)' }}>{fmt(common.totalHouseholdIncomePLN)}/mo</strong> · Free to Invest{' '}
                            <strong className={common.monthlyInvestableCashflowPLN >= 0 ? 'text-emerald' : 'text-rose'}>
                                {fmt(common.monthlyInvestableCashflowPLN, { sign: true })}/mo
                            </strong>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={syncIncomeToPlanner}>
                            <ArrowUpRight size={14} /> Sync to Plan 2027
                        </button>
                        <button
                            type="button"
                            className="chip"
                            aria-pressed={compareMode}
                            onClick={() => setCompareMode((v) => !v)}
                        >
                            <Users size={14} /> Compare Us
                        </button>
                    </div>
                </div>

                <div className="profile-hero-grid-3">
                    {renderPersonalCard(yernarProf)}

                    {/* Center Card: Family (Common) */}
                    <button
                        type="button"
                        className={`profile-card ${isFamilySelected ? 'is-selected' : ''}`}
                        style={{
                            borderColor: isFamilySelected ? common.accent : undefined,
                            boxShadow: isFamilySelected ? `0 0 0 1px ${common.accent}55, 0 14px 36px -16px ${common.accent}55` : undefined,
                        }}
                        onClick={() => {
                            setCompareMode(false);
                            setSelectedId('family');
                        }}
                    >
                        <ProfileAvatar kind="family" accent={common.accent} size={56} />
                        <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: 7 }}>Family · Common</div>
                        <div className="faint" style={{ fontSize: '0.72rem', marginTop: 1 }}>
                            Apt · Food · Future Plans
                        </div>

                        <div className="profile-mini-stats">
                            <div>
                                <span className="faint">Shared</span>
                                <strong className="num">{fmt(common.sharedRecurringPLN, { compact: true })}</strong>
                            </div>
                            <div>
                                <span className="faint">Planned</span>
                                <strong className="num text-gold">{fmt(common.plannedTotalPLN, { compact: true })}</strong>
                            </div>
                            <div>
                                <span className="faint">Free/mo</span>
                                <strong className={`num ${common.monthlyInvestableCashflowPLN >= 0 ? 'text-emerald' : 'text-rose'}`}>
                                    {fmt(common.monthlyInvestableCashflowPLN, { compact: true })}
                                </strong>
                            </div>
                        </div>
                    </button>

                    {renderPersonalCard(ayazhanProf)}
                </div>
            </section>

            {/* ACTIVE TIMEFLOW NOTEBOOK(S) */}
            {compareMode ? (
                <div className="grid-2" style={{ alignItems: 'start', gap: 18 }}>
                    {couple.profiles.map((prof) => (
                        <ProfileNotebook
                            key={prof.id}
                            prof={prof}
                            summary={summary}
                            rates={rates}
                            displayCurrency={displayCurrency}
                            onEdit={onEdit}
                            update={update}
                            onSyncIncome={syncIncomeToPlanner}
                            compact
                        />
                    ))}
                </div>
            ) : selectedId === 'family' ? (
                <div style={{ maxWidth: 840, width: '100%', margin: '0 auto' }}>
                    <CommonNotebook
                        common={common}
                        couple={couple}
                        summary={summary}
                        rates={rates}
                        displayCurrency={displayCurrency}
                        onEdit={onEdit}
                        update={update}
                        onSyncIncome={syncIncomeToPlanner}
                    />
                </div>
            ) : (
                activePersonal && (
                    <div style={{ maxWidth: 840, width: '100%', margin: '0 auto' }}>
                        <ProfileNotebook
                            key={activePersonal.id}
                            prof={activePersonal}
                            summary={summary}
                            rates={rates}
                            displayCurrency={displayCurrency}
                            onEdit={onEdit}
                            update={update}
                            onSyncIncome={syncIncomeToPlanner}
                        />
                    </div>
                )
            )}
        </>
    );
}
