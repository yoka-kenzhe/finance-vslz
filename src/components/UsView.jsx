import React, { useMemo, useState } from 'react';
import {
    Plus,
    Edit3,
    Clock,
    Wallet,
    Sparkles,
    Trash2,
    Users,
    ArrowUpRight,
    Scale,
} from 'lucide-react';
import { formatMoney, fromPLN, toPLN, CURRENCIES } from '../currencyService';
import { DEFAULT_PROFILES, uid } from '../lib/schema';
import { evaluateCouple, HOURS_PER_WEEK } from '../lib/analytics';

const BLOCK_COLORS = ['#22d3ee', '#a78bfa', '#fb7185', '#fbbf24', '#34d399', '#60a5fa'];

/** Minimalist illustrated profile avatars (crisp geometric SVG matching dark-aurora aesthetic). */
function ProfileAvatar({ kind = 'man', accent = '#34d399', size = 60 }) {
    const gradId = `av-grad-${kind}`;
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
                    <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#0f172a" stopOpacity="0.9" />
                </linearGradient>
            </defs>
            <circle cx="32" cy="32" r="31" fill={`url(#${gradId})`} stroke={accent} strokeOpacity="0.55" strokeWidth="1.5" />
            {kind === 'woman' ? (
                <>
                    {/* Soft shoulder hair silhouette */}
                    <path
                        d="M19 34C19 21 24.5 14 32 14C39.5 14 45 21 45 34C45 39 43.5 43 41.5 45H22.5C20.5 43 19 39 19 34Z"
                        fill="#1e1b2e"
                        stroke={accent}
                        strokeOpacity="0.45"
                        strokeWidth="1.2"
                    />
                    {/* Shoulders */}
                    <path d="M14 58C16 48 22.5 44 32 44C41.5 44 48 48 50 58" fill={accent} fillOpacity="0.32" />
                    {/* Face */}
                    <circle cx="32" cy="29" r="9.5" fill="#f3d6c4" />
                    {/* Side-swept bangs */}
                    <path d="M22.5 27.5C24 21 28 19 33.5 19.5C38 20 41 22.5 41.5 27.5C38.5 24 34 23 28.5 24C26 24.5 24 25.8 22.5 27.5Z" fill="#1e1b2e" />
                    {/* Warm smile & eyes */}
                    <circle cx="28.8" cy="29.5" r="1.15" fill="#1e1b2e" />
                    <circle cx="35.2" cy="29.5" r="1.15" fill="#1e1b2e" />
                    <path d="M29.2 33.2C30.8 34.6 33.2 34.6 34.8 33.2" stroke="#9d5d4d" strokeWidth="1.3" strokeLinecap="round" />
                </>
            ) : (
                <>
                    {/* Shoulders */}
                    <path d="M13 58C15.5 47.5 22 43.5 32 43.5C42 43.5 48.5 47.5 51 58" fill={accent} fillOpacity="0.3" />
                    {/* Neck */}
                    <rect x="28.5" y="37" width="7" height="8" rx="3" fill="#e5c1aa" />
                    {/* Face */}
                    <circle cx="32" cy="28.5" r="10" fill="#f0ccb6" />
                    {/* Clean short hair */}
                    <path d="M22 27.5C22 20 26.2 16 32.5 16C38.2 16 42 19.8 42 27.2C39.8 23.2 36.2 21.8 31.8 21.8C27.5 21.8 24.2 23.5 22 27.5Z" fill="#161b28" />
                    {/* Eyes & smile */}
                    <circle cx="28.6" cy="29" r="1.2" fill="#161b28" />
                    <circle cx="35.4" cy="29" r="1.2" fill="#161b28" />
                    <path d="M29 33.2C30.8 34.6 33.2 34.6 35 33.2" stroke="#8f5946" strokeWidth="1.3" strokeLinecap="round" />
                </>
            )}
        </svg>
    );
}

export default function UsView({ data, rates, displayCurrency, onEdit, update }) {
    const rawProfiles = data.profiles?.length ? data.profiles : DEFAULT_PROFILES;
    const couple = useMemo(() => evaluateCouple(rawProfiles, rates), [rawProfiles, rates]);

    const [selectedId, setSelectedId] = useState(couple.profiles[0]?.id || 'yernar');
    const [compareMode, setCompareMode] = useState(false);
    const [subTab, setSubTab] = useState('money'); // 'money' | 'time'

    // Add custom time block inline state
    const [addingBlockFor, setAddingBlockFor] = useState(null);
    const [newBlockEmoji, setNewBlockEmoji] = useState('📖');
    const [newBlockLabel, setNewBlockLabel] = useState('');
    const [newBlockHours, setNewBlockHours] = useState('5');

    // Buy-Back-Time calculator state
    const [tradeCost, setTradeCost] = useState('600');
    const [tradeCurrency, setTradeCurrency] = useState('PLN');
    const [tradeHours, setTradeHours] = useState('8');

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const activeProfile = couple.profiles.find((p) => p.id === selectedId) || couple.profiles[0];
    const shownProfiles = compareMode ? couple.profiles : activeProfile ? [activeProfile] : [];

    const handleSliderChange = (profileId, blockId, hours) => {
        const val = Math.max(0, Math.min(84, Number(hours) || 0));
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === profileId);
            const b = p?.timeBlocks?.find((x) => x.id === blockId);
            if (b) b.hoursPerWeek = val;
        });
    };

    const handleAddTimeBlock = (e, profileId) => {
        e.preventDefault();
        const label = newBlockLabel.trim();
        const hrs = parseFloat(newBlockHours);
        if (!label || !Number.isFinite(hrs) || hrs <= 0) return;
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === profileId);
            if (!p) return;
            const color = BLOCK_COLORS[(p.timeBlocks?.length || 0) % BLOCK_COLORS.length];
            p.timeBlocks.push({
                id: `tb_${uid()}`,
                label,
                emoji: newBlockEmoji.trim() || '⏱️',
                hoursPerWeek: Math.min(hrs, 60),
                color,
            });
        }, `Added "${label}" (${hrs}h/wk)`);
        setNewBlockLabel('');
        setNewBlockHours('5');
        setAddingBlockFor(null);
    };

    const handleDeleteTimeBlock = (profileId, blockId, label) => {
        update((draft) => {
            const p = (draft.profiles || []).find((x) => x.id === profileId);
            if (!p) return;
            p.timeBlocks = p.timeBlocks.filter((b) => b.id !== blockId);
        }, `Removed "${label}"`);
    };

    const syncIncomeToPlanner = () => {
        update(
            (draft) => {
                draft.settings.expectedIncomePLN = couple.combinedIncomePLN;
            },
            `Synced ${fmt(couple.combinedIncomePLN)}/mo to Plan 2027`
        );
    };

    // Buy-back-time calculation
    const tradeCostPLN = toPLN(parseFloat(tradeCost) || 0, tradeCurrency, rates);
    const tradeHrsNum = Math.max(parseFloat(tradeHours) || 0, 0);
    const tradeRatePLN = tradeHrsNum > 0 ? tradeCostPLN / tradeHrsNum : 0;
    const refHourlyPLN = compareMode ? couple.combinedHourlyPLN : activeProfile?.blendedHourlyPLN || couple.combinedHourlyPLN;
    const isWorthOutsourcing = tradeHrsNum > 0 && refHourlyPLN > 0 && tradeRatePLN < refHourlyPLN;

    const renderMoneyPanel = (prof) => (
        <div key={prof.id} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Personal Financial Summary Strip */}
            <div className="card" style={{ padding: 18, borderColor: `${prof.accent}44`, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <ProfileAvatar kind={prof.avatar} accent={prof.accent} size={38} />
                        <div>
                            <h2 className="card-title">{`${prof.name}'s Monthly Cashflow`}</h2>
                            <div className="faint num" style={{ fontSize: '0.75rem' }}>
                                Worth ~{fmt(prof.blendedHourlyPLN)}/hr · {prof.totalWorkHoursPerWeek}h/wk work
                            </div>
                        </div>
                    </div>
                    <span className="pill pill-emerald num">
                        Net {fmt(prof.netContributionPLN)}/mo
                    </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                    <div style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                        <div className="faint" style={{ fontSize: '0.72rem' }}>Monthly Income</div>
                        <div className="num text-emerald" style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: 2 }}>
                            {fmt(prof.totalIncomePLN)}
                        </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                        <div className="faint" style={{ fontSize: '0.72rem' }}>Personal Recurring</div>
                        <div className="num" style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: 2 }}>
                            {fmt(prof.totalRecurringPLN)}
                        </div>
                    </div>
                    <div style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                        <div className="faint" style={{ fontSize: '0.72rem' }}>To Family & Invest</div>
                        <div className="num text-emerald" style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: 2 }}>
                            {fmt(prof.netContributionPLN)}
                        </div>
                    </div>
                </div>
            </div>

            {/* Income Streams Card */}
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="card-head" style={{ marginBottom: 0 }}>
                    <div>
                        <h3 className="card-title">Income Streams</h3>
                        <div className="faint" style={{ fontSize: '0.74rem' }}>Fixed salary + hourly side gigs (e.g. mentorship)</div>
                    </div>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onEdit({ kind: 'incomeStream', id: null, profileId: prof.id })}
                    >
                        <Plus size={14} /> Add Income
                    </button>
                </div>

                {prof.streams.length === 0 ? (
                    <div className="muted" style={{ fontSize: '0.82rem', padding: '12px 0' }}>
                        No income streams yet. Add a salary or hourly gig.
                    </div>
                ) : (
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
                                        {s.kind === 'hourly' ? (
                                            <span>
                                                {formatMoney(s.amount, s.currency)}/hr · {s.hoursPerMonth}h/mo
                                            </span>
                                        ) : (
                                            <span>
                                                {formatMoney(s.amount, s.currency)}/mo · {s.hoursPerWeek}h/wk
                                            </span>
                                        )}
                                        {s.note && (
                                            <>
                                                <span>·</span>
                                                <span>{s.note}</span>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <div className="tx-end">
                                    <div className="tx-amount num text-emerald">{fmt(s.monthlyPLN)}/mo</div>
                                    <div className="tx-converted num">≈ {fmt(s.hourlyRatePLN)}/hr</div>
                                </div>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Personal Recurring Expenses Card */}
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="card-head" style={{ marginBottom: 0 }}>
                    <div>
                        <h3 className="card-title">{`${prof.name}'s Personal Recurring Expenses`}</h3>
                        <div className="faint" style={{ fontSize: '0.74rem' }}>
                            Auto-normalized to monthly · shows work-hours cost at {fmt(prof.blendedHourlyPLN)}/hr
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
                    <div className="muted" style={{ fontSize: '0.82rem', padding: '12px 0' }}>
                        No personal recurring expenses yet — tap Add Expense to track gym, care, hobbies, or subscriptions.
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
                                        {r.frequency !== 'monthly' && (
                                            <span>({formatMoney(r.amount, r.currency)}/{r.frequency === 'weekly' ? 'wk' : 'yr'})</span>
                                        )}
                                        {r.workHoursCost > 0 && (
                                            <span className="pill" style={{ padding: '1px 7px', fontSize: '0.68rem' }}>
                                                ⏱ {r.workHoursCost}h work
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="tx-end" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <div>
                                        <div className="tx-amount num">{fmt(r.monthlyPLN)}/mo</div>
                                        {r.currency !== displayCurrency && r.frequency === 'monthly' && (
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
        </div>
    );

    const renderTimePanel = (prof) => {
        const statusPill =
            prof.timeStatus === 'burnout'
                ? { cls: 'pill-rose', text: 'Overcommitted — negative free time!' }
                : prof.timeStatus === 'tight'
                ? { cls: 'pill-gold', text: 'Tight week (< 10h free)' }
                : { cls: 'pill-emerald', text: 'Healthy free margin' };

        const workSegment = {
            id: 'seg_work',
            label: 'Work & Side Gigs',
            emoji: '💼',
            hours: prof.totalWorkHoursPerWeek,
            color: prof.accent,
        };
        const segments = [
            workSegment,
            ...prof.blocks.map((b) => ({
                id: b.id,
                label: b.label,
                emoji: b.emoji,
                hours: b.hoursPerWeek,
                color: b.color || '#60a5fa',
            })),
        ];
        if (prof.freeHoursPerWeek > 0) {
            segments.push({
                id: 'seg_free',
                label: 'Free Time',
                emoji: '🌿',
                hours: prof.freeHoursPerWeek,
                color: 'rgba(52, 211, 153, 0.35)',
            });
        }
        const barDenom = Math.max(HOURS_PER_WEEK, prof.allocatedHoursPerWeek);

        return (
            <div key={prof.id} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Effective Hourly Worth Card */}
                <div className="card" style={{ padding: 18, borderColor: `${prof.accent}44`, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <ProfileAvatar kind={prof.avatar} accent={prof.accent} size={38} />
                            <div>
                                <h2 className="card-title">{`${prof.name}'s Time & Hourly Worth`}</h2>
                                <div className="faint num" style={{ fontSize: '0.75rem' }}>
                                    {prof.totalWorkHoursPerWeek}h/wk ({prof.totalWorkHoursPerMonth}h/mo) across {prof.streams.length} stream{prof.streams.length === 1 ? '' : 's'}
                                </div>
                            </div>
                        </div>
                        <span className={`pill ${statusPill.cls}`}>{statusPill.text}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                        <div style={{ padding: 13, borderRadius: 14, background: 'rgba(52, 211, 153, 0.09)', border: '1px solid rgba(52, 211, 153, 0.3)' }}>
                            <div className="eyebrow text-emerald">Blended Worth</div>
                            <div className="num" style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 3 }}>
                                {fmt(prof.blendedHourlyPLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/ hr</span>
                            </div>
                            <div className="faint num" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                                Base job: {fmt(prof.baseHourlyPLN)}/hr
                                {prof.sideIncomePLN > 0 ? ` · Side +${fmt(prof.sideIncomePLN, { compact: true })}/mo` : ''}
                            </div>
                        </div>

                        <div style={{ padding: 13, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                            <div className="eyebrow">After Personal Burn</div>
                            <div className="num" style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 3 }}>
                                {fmt(prof.netHourlyPLN)} <span className="faint" style={{ fontSize: '0.78rem' }}>/ hr</span>
                            </div>
                            <div className="faint" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                                True net hourly value kept
                            </div>
                        </div>

                        <div
                            style={{
                                padding: 13,
                                borderRadius: 14,
                                background: prof.freeHoursPerWeek < 0 ? 'rgba(251, 113, 133, 0.1)' : 'var(--surface-2)',
                                border: `1px solid ${prof.freeHoursPerWeek < 0 ? 'rgba(251, 113, 133, 0.4)' : 'var(--border)'}`,
                            }}
                        >
                            <div className="eyebrow">Free Time Left</div>
                            <div
                                className={`num ${
                                    prof.timeStatus === 'burnout' ? 'text-rose' : prof.timeStatus === 'tight' ? 'text-gold' : 'text-emerald'
                                }`}
                                style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 3 }}
                            >
                                {prof.freeHoursPerWeek}h <span className="faint" style={{ fontSize: '0.78rem' }}>/ wk</span>
                            </div>
                            <div className="faint num" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                                ≈ {prof.freeHoursPerDay} hrs / day unscheduled
                            </div>
                        </div>
                    </div>
                </div>

                {/* 168-Hour Weekly Budget Bar & Sliders */}
                <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                            <h3 className="card-title">168-Hour Weekly Budget</h3>
                            <div className="faint num" style={{ fontSize: '0.74rem' }}>
                                {prof.allocatedHoursPerWeek}h allocated of {HOURS_PER_WEEK}h total week
                            </div>
                        </div>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setAddingBlockFor(addingBlockFor === prof.id ? null : prof.id)}
                        >
                            <Plus size={14} /> Add Time Block
                        </button>
                    </div>

                    {/* Segmented 168h Bar */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ height: 14, borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 2, background: 'var(--surface-2)' }}>
                            {segments
                                .filter((s) => s.hours > 0)
                                .map((s) => (
                                    <div
                                        key={s.id}
                                        title={`${s.label}: ${s.hours}h/wk (${Math.round((s.hours / HOURS_PER_WEEK) * 100)}%)`}
                                        style={{
                                            width: `${(s.hours / barDenom) * 100}%`,
                                            background: s.color,
                                            transition: 'width 0.25s var(--ease)',
                                        }}
                                    />
                                ))}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: '0.74rem' }}>
                            {segments
                                .filter((s) => s.hours > 0)
                                .map((s) => (
                                    <span key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} />
                                        <span className="muted">{s.label}</span>
                                        <strong className="num">{Math.round(s.hours * 10) / 10}h</strong>
                                    </span>
                                ))}
                        </div>
                    </div>

                    {/* Work Row (synced from Income Streams) */}
                    <div
                        style={{
                            padding: '11px 14px',
                            borderRadius: 14,
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            fontSize: '0.82rem',
                        }}
                    >
                        <div>
                            <strong>💼 Work & Side Gigs</strong>
                            <div className="faint" style={{ fontSize: '0.73rem' }}>
                                Synced from {prof.streams.map((s) => s.label).join(' + ') || 'Income Streams'}
                            </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <strong className="num" style={{ color: prof.accent }}>{prof.totalWorkHoursPerWeek}h / wk</strong>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setSubTab('money')}
                            >
                                Edit Work
                            </button>
                        </div>
                    </div>

                    {/* Editable Self-Care / Life Sliders */}
                    <div className="grid-2" style={{ gap: 10 }}>
                        {prof.blocks.map((b) => (
                            <div
                                key={b.id}
                                style={{
                                    padding: 12,
                                    borderRadius: 14,
                                    background: 'var(--surface-2)',
                                    border: '1px solid var(--border)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: '0.82rem' }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                                        <span>{b.emoji}</span>
                                        <span>{b.label}</span>
                                    </span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <strong className="num">{b.hoursPerWeek}h/wk</strong>
                                        <span className="faint num" style={{ fontSize: '0.72rem' }}>
                                            ({(b.hoursPerWeek / 7).toFixed(1)}h/d)
                                        </span>
                                        <button
                                            type="button"
                                            className="icon-btn"
                                            style={{ width: 24, height: 24, borderRadius: 7, color: 'var(--text-3)' }}
                                            aria-label={`Delete ${b.label}`}
                                            onClick={() => handleDeleteTimeBlock(prof.id, b.id, b.label)}
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>
                                <input
                                    type="range"
                                    min="0"
                                    max={b.label.toLowerCase().includes('sleep') ? 77 : 40}
                                    step="0.5"
                                    aria-label={`${b.label} hours per week for ${prof.name}`}
                                    value={b.hoursPerWeek}
                                    onChange={(e) => handleSliderChange(prof.id, b.id, e.target.value)}
                                />
                            </div>
                        ))}
                    </div>

                    {/* Inline Add Custom Time Block Form */}
                    {addingBlockFor === prof.id && (
                        <form
                            onSubmit={(e) => handleAddTimeBlock(e, prof.id)}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '54px 1fr 90px auto',
                                gap: 8,
                                paddingTop: 10,
                                borderTop: '1px solid var(--border)',
                            }}
                        >
                            <input
                                className="input"
                                style={{ textAlign: 'center' }}
                                maxLength={4}
                                value={newBlockEmoji}
                                onChange={(e) => setNewBlockEmoji(e.target.value)}
                                aria-label="Emoji"
                            />
                            <input
                                className="input"
                                autoFocus
                                placeholder="e.g. Commute, Reading, Chores…"
                                value={newBlockLabel}
                                onChange={(e) => setNewBlockLabel(e.target.value)}
                                required
                            />
                            <input
                                type="number"
                                step="0.5"
                                min="0.5"
                                max="60"
                                className="input num"
                                placeholder="hrs/wk"
                                value={newBlockHours}
                                onChange={(e) => setNewBlockHours(e.target.value)}
                                required
                            />
                            <button type="submit" className="btn btn-primary btn-sm">
                                Add
                            </button>
                        </form>
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            {/* CENTERED PROFILE HERO (MAN & WOMAN AVATARS) */}
            <section className="hero-card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                        <div className="eyebrow">Personal Evaluations · Money, Worth & Time</div>
                        <div className="muted num" style={{ fontSize: '0.82rem', marginTop: 3 }}>
                            Combined Income <strong style={{ color: 'var(--text)' }}>{fmt(couple.combinedIncomePLN)}/mo</strong> · Combined Worth{' '}
                            <strong className="text-emerald">{fmt(couple.combinedHourlyPLN)}/hr</strong> ·{' '}
                            <strong>{couple.totalFreeHoursWk}h/wk</strong> free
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
                            <Users size={14} /> Compare Both
                        </button>
                    </div>
                </div>

                {/* Centered Side-by-Side Profile Cards */}
                <div className="profile-hero-grid">
                    {couple.profiles.map((prof) => {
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
                                <ProfileAvatar kind={prof.avatar} accent={prof.accent} size={62} />
                                <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: 8 }}>{prof.name}</div>
                                <div className="faint" style={{ fontSize: '0.74rem', marginTop: 1 }}>
                                    {prof.streams.map((s) => s.label).join(' · ') || 'Tap to set work'}
                                </div>

                                <div className="profile-mini-stats">
                                    <div>
                                        <span className="faint">Recurring</span>
                                        <strong className="num">{fmt(prof.totalRecurringPLN, { compact: true })}</strong>
                                    </div>
                                    <div>
                                        <span className="faint">Worth / hr</span>
                                        <strong className="num text-emerald">{fmt(prof.blendedHourlyPLN)}</strong>
                                    </div>
                                    <div>
                                        <span className="faint">Free / wk</span>
                                        <strong
                                            className={`num ${
                                                prof.timeStatus === 'burnout'
                                                    ? 'text-rose'
                                                    : prof.timeStatus === 'tight'
                                                    ? 'text-gold'
                                                    : ''
                                            }`}
                                        >
                                            {prof.freeHoursPerWeek}h
                                        </strong>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* SUB-TABS: MONEY & RECURRING vs TIME & WORTH */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div role="tablist" aria-label="Personal evaluation mode" className="subtabs">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={subTab === 'money'}
                        className="subtab"
                        onClick={() => setSubTab('money')}
                    >
                        <Wallet size={15} />
                        <span>Money & Recurring</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={subTab === 'time'}
                        className="subtab"
                        onClick={() => setSubTab('time')}
                    >
                        <Clock size={15} />
                        <span>Time & Worth (168h)</span>
                    </button>
                </div>

                {!compareMode && activeProfile && (
                    <span className="muted" style={{ fontSize: '0.78rem' }}>
                        Viewing <strong style={{ color: 'var(--text)' }}>{activeProfile.name}</strong> · click the other avatar above to switch
                    </span>
                )}
            </div>

            {/* ACTIVE SUB-TAB CONTENT */}
            <div className={compareMode ? 'grid-2' : ''} style={{ alignItems: 'start', display: compareMode ? 'grid' : 'flex', flexDirection: 'column', gap: 18 }}>
                {shownProfiles.map((prof) => (subTab === 'money' ? renderMoneyPanel(prof) : renderTimePanel(prof)))}
            </div>

            {/* BUY-BACK-TIME TRADE-OFF CALCULATOR (on Time & Worth sub-tab) */}
            {subTab === 'time' && (
                <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                            <Scale size={18} className="text-emerald" />
                            <div>
                                <h3 className="card-title">Buy-Back-Time Calculator</h3>
                                <div className="faint" style={{ fontSize: '0.75rem' }}>
                                    Should you pay for cleaning, delivery, or help vs. doing it yourself?
                                </div>
                            </div>
                        </div>
                        <span className={`pill ${isWorthOutsourcing ? 'pill-emerald' : 'pill-gold'}`}>
                            <Sparkles size={12} />
                            {tradeHrsNum <= 0
                                ? 'Enter hours saved'
                                : isWorthOutsourcing
                                ? `Worth outsourcing (${fmt(tradeRatePLN)}/hr vs ${fmt(refHourlyPLN)}/hr worth)`
                                : `DIY saves money (${fmt(tradeRatePLN)}/hr vs ${fmt(refHourlyPLN)}/hr worth)`}
                        </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
                        <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="bbt-cost">Service Cost / mo</label>
                            <input
                                id="bbt-cost"
                                type="number"
                                className="input num"
                                value={tradeCost}
                                onChange={(e) => setTradeCost(e.target.value)}
                            />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="bbt-cur">Currency</label>
                            <select
                                id="bbt-cur"
                                className="select"
                                value={tradeCurrency}
                                onChange={(e) => setTradeCurrency(e.target.value)}
                            >
                                {CURRENCIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="bbt-hrs">Hours Saved / mo</label>
                            <input
                                id="bbt-hrs"
                                type="number"
                                step="0.5"
                                className="input num"
                                value={tradeHours}
                                onChange={(e) => setTradeHours(e.target.value)}
                            />
                        </div>
                        <div style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                            <div className="faint" style={{ fontSize: '0.72rem' }}>Effective Cost / hr</div>
                            <div className="num" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                                {fmt(tradeRatePLN)} / hr
                            </div>
                        </div>
                    </div>
                </section>
            )}
        </>
    );
}
