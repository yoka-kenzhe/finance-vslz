import React, { useMemo, useState } from 'react';
import {
    Plus,
    Upload,
    RefreshCw,
    Edit3,
    GripVertical,
    ArrowUp,
    ArrowDown,
    FolderPlus,
    TrendingUp,
    Moon,
    Globe,
    Layers,
    ArrowRightLeft,
    AlertTriangle,
} from 'lucide-react';
import { formatMoney, fromPLN } from '../currencyService';
import { INSTITUTIONS, ACCOUNT_TYPES, GROUP_ROLES, DEFAULT_ACCOUNT_GROUPS } from '../lib/schema';
import { reorderAccount, moveGroupOrder, summarizeWorkingVsIdle } from '../lib/analytics';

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
    update,
}) {
    const [subTab, setSubTab] = useState('groups'); // 'groups' | 'efficiency' | 'country'
    const [liquidOnly, setLiquidOnly] = useState(false);

    // Drag-and-drop state
    const [draggedId, setDraggedId] = useState(null);
    const [overGroupId, setOverGroupId] = useState(null);
    const [overAccountId, setOverAccountId] = useState(null);
    const [overBucket, setOverBucket] = useState(null); // 'working' | 'idle'
    const [liveAnnouncement, setLiveAnnouncement] = useState('');

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    const groups = useMemo(
        () => (data.accountGroups && data.accountGroups.length > 0 ? data.accountGroups : DEFAULT_ACCOUNT_GROUPS),
        [data.accountGroups]
    );

    const visibleAccounts = useMemo(
        () => summary.accounts.filter((a) => !liquidOnly || a.liquid),
        [summary.accounts, liquidOnly]
    );

    const totalPLN = useMemo(() => visibleAccounts.reduce((s, a) => s + a.pln, 0), [visibleAccounts]);
    const efficiency = useMemo(() => summarizeWorkingVsIdle(visibleAccounts, groups), [visibleAccounts, groups]);
    const hasIbkrConfig = Boolean(data.settings?.ibkrToken && data.settings?.ibkrQueryId);

    const announce = (msg) => {
        setLiveAnnouncement('');
        setTimeout(() => setLiveAnnouncement(msg), 30);
    };

    // ---------- Drag & Reorder Handlers (My Groups) ----------
    const clearDrag = () => {
        setDraggedId(null);
        setOverGroupId(null);
        setOverAccountId(null);
        setOverBucket(null);
    };

    const handleDragStart = (e, accId) => {
        setDraggedId(accId);
        e.dataTransfer.effectAllowed = 'move';
        try {
            e.dataTransfer.setData('text/plain', accId);
        } catch {
            /* ignore */
        }
    };

    const handleDropOnAccount = (e, targetGroupId, targetAccId) => {
        e.preventDefault();
        e.stopPropagation();
        const sourceId = draggedId || e.dataTransfer.getData('text/plain');
        clearDrag();
        if (!sourceId || sourceId === targetAccId) return;
        const accName = visibleAccounts.find((a) => a.id === sourceId)?.name || 'Account';
        const grpName = groups.find((g) => g.id === targetGroupId)?.name || 'group';
        update((draft) => {
            reorderAccount(draft, sourceId, targetGroupId, targetAccId);
        }, `Moved ${accName} into ${grpName}`);
        announce(`Moved ${accName} into ${grpName}`);
    };

    const handleDropOnGroup = (e, targetGroupId) => {
        e.preventDefault();
        const sourceId = draggedId || e.dataTransfer.getData('text/plain');
        clearDrag();
        if (!sourceId) return;
        const accName = visibleAccounts.find((a) => a.id === sourceId)?.name || 'Account';
        const grpName = groups.find((g) => g.id === targetGroupId)?.name || 'group';
        update((draft) => {
            reorderAccount(draft, sourceId, targetGroupId, null);
        }, `Moved ${accName} into ${grpName}`);
        announce(`Moved ${accName} into ${grpName}`);
    };

    const moveAccountWithinGroup = (acc, groupAccounts, delta) => {
        const idx = groupAccounts.findIndex((a) => a.id === acc.id);
        const nextIdx = idx + delta;
        if (idx === -1 || nextIdx < 0 || nextIdx >= groupAccounts.length) return;
        const targetBefore = delta < 0 ? groupAccounts[nextIdx].id : groupAccounts[nextIdx + 1]?.id || null;
        update((draft) => {
            reorderAccount(draft, acc.id, acc.groupId, targetBefore);
        });
        announce(`Moved ${acc.name} ${delta < 0 ? 'earlier' : 'later'}`);
    };

    const quickMoveAccountToGroup = (acc, targetGroupId) => {
        if (!targetGroupId || targetGroupId === acc.groupId) return;
        const grpName = groups.find((g) => g.id === targetGroupId)?.name || 'group';
        update((draft) => {
            reorderAccount(draft, acc.id, targetGroupId, null);
        }, `Moved ${acc.name} → ${grpName}`);
        announce(`Moved ${acc.name} to ${grpName}`);
    };

    const handleMoveGroup = (groupId, delta) => {
        update((draft) => {
            moveGroupOrder(draft, groupId, delta);
        });
    };

    // ---------- Working vs. Idle Handlers ----------
    const setAccountWorkMode = (acc, targetMode) => {
        const targetGroup =
            groups.find((g) => g.role === targetMode) ||
            (targetMode === 'working' ? groups[0] : groups[groups.length - 1]);

        update(
            (draft) => {
                const target = draft.accounts.find((a) => a.id === acc.id);
                if (!target) return;
                target.yieldMode = targetMode;
                if (targetMode === 'idle') {
                    target.apy = 0;
                } else if (!Number(target.apy) || Number(target.apy) <= 0) {
                    target.apy = target.type === 'investments' ? 8 : 5;
                }
                if (targetGroup && target.groupId !== targetGroup.id) {
                    reorderAccount(draft, acc.id, targetGroup.id, null);
                }
            },
            targetMode === 'working'
                ? `${acc.name} marked as Working Money`
                : `${acc.name} marked as Lying Idle (0%)`
        );
        announce(`${acc.name} moved to ${targetMode === 'working' ? 'Working Money' : 'Lying Idle'}`);
    };

    const handleDropOnBucket = (e, targetMode) => {
        e.preventDefault();
        const sourceId = draggedId || e.dataTransfer.getData('text/plain');
        clearDrag();
        if (!sourceId) return;
        const acc = visibleAccounts.find((a) => a.id === sourceId);
        if (!acc) return;
        setAccountWorkMode(acc, targetMode);
    };

    const updateInlineApy = (accId, nextVal) => {
        const parsed = parseFloat(nextVal);
        const safeApy = Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 100) : 0;
        update((draft) => {
            const target = draft.accounts.find((a) => a.id === accId);
            if (!target) return;
            target.apy = safeApy;
            target.yieldMode = safeApy > 0 ? 'working' : 'idle';
        });
    };

    // ---------- Country Groups ----------
    const countryGroups = useMemo(
        () =>
            [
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
                        (a) => (a.country !== 'PL' && a.country !== 'KZ') || a.type === 'property' || a.type === 'cash'
                    ),
                },
            ].filter((g) => g.items.length > 0),
        [visibleAccounts]
    );

    const renderAccountCard = (acc, { draggable = false, groupList = [], groupIndex = 0, showGroupMove = false } = {}) => {
        const inst = INSTITUTIONS[acc.institution] || INSTITUTIONS.other;
        const isIbkr = acc.institution === 'ibkr';
        const stale = acc.daysSinceUpdate !== null && acc.daysSinceUpdate > 30;
        const apy = Math.max(Number(acc.apy) || 0, 0);
        const estYrPLN = (Math.max(acc.pln, 0) * apy) / 100;
        const isDragging = draggedId === acc.id;
        const isDropTarget = overAccountId === acc.id && draggedId && draggedId !== acc.id;

        return (
            <div
                key={acc.id}
                draggable={draggable}
                onDragStart={draggable ? (e) => handleDragStart(e, acc.id) : undefined}
                onDragEnd={draggable ? clearDrag : undefined}
                onDragOver={
                    draggable && subTab === 'groups'
                        ? (e) => {
                              e.preventDefault();
                              if (draggedId !== acc.id) setOverAccountId(acc.id);
                          }
                        : undefined
                }
                onDragLeave={draggable ? () => setOverAccountId((prev) => (prev === acc.id ? null : prev)) : undefined}
                onDrop={draggable && subTab === 'groups' ? (e) => handleDropOnAccount(e, acc.groupId, acc.id) : undefined}
                className={`card card-interactive acc-card ${isDragging ? 'is-dragging' : ''} ${isDropTarget ? 'is-drop-target' : ''}`}
                style={{ padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}
            >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                        {draggable && (
                            <span
                                className="drag-handle"
                                title="Drag to reorder or move between groups"
                                aria-label={`Drag ${acc.name}`}
                            >
                                <GripVertical size={16} />
                            </span>
                        )}
                        <span className="bank-badge lg" style={{ background: inst.color }}>
                            {inst.short}
                        </span>
                        <div style={{ minWidth: 0, flex: 1 }}>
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
                        style={{ width: 30, height: 30, borderRadius: 9, flexShrink: 0 }}
                        aria-label={`Edit ${acc.name}`}
                        onClick={() => onEdit({ kind: 'account', id: acc.id })}
                    >
                        <Edit3 size={13} />
                    </button>
                </div>

                <div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div className="num" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                            {formatMoney(acc.amount, acc.currency)}
                        </div>
                        {apy > 0 ? (
                            <span className="pill pill-emerald num" style={{ padding: '2px 8px', fontSize: '0.72rem' }}>
                                ~{apy}% · +{fmt(estYrPLN, { compact: true })}/yr
                            </span>
                        ) : (
                            <span className="pill pill-gold" style={{ padding: '2px 8px', fontSize: '0.72rem' }}>
                                0% idle
                            </span>
                        )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, fontSize: '0.74rem' }}>
                        <span className="muted num">
                            {acc.currency !== displayCurrency ? `≈ ${fmt(acc.pln, { compact: true })}` : ACCOUNT_TYPES[acc.type]?.label}
                        </span>
                        <span className={stale ? 'text-gold' : 'faint'}>
                            {acc.daysSinceUpdate === null ? 'No updates' : acc.daysSinceUpdate === 0 ? 'Updated today' : `${acc.daysSinceUpdate}d ago`}
                        </span>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: 6, paddingTop: 10, borderTop: '1px solid var(--border)', flexWrap: 'wrap', alignItems: 'center' }}>
                    {showGroupMove && groupList.length > 1 && (
                        <div style={{ display: 'inline-flex', gap: 3 }}>
                            <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 28, height: 28, borderRadius: 8 }}
                                disabled={groupIndex === 0}
                                aria-label={`Move ${acc.name} earlier`}
                                onClick={() => moveAccountWithinGroup(acc, groupList, -1)}
                            >
                                <ArrowUp size={13} />
                            </button>
                            <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 28, height: 28, borderRadius: 8 }}
                                disabled={groupIndex === groupList.length - 1}
                                aria-label={`Move ${acc.name} later`}
                                onClick={() => moveAccountWithinGroup(acc, groupList, 1)}
                            >
                                <ArrowDown size={13} />
                            </button>
                        </div>
                    )}
                    {showGroupMove && groups.length > 1 && (
                        <select
                            aria-label={`Move ${acc.name} to another group`}
                            className="select"
                            style={{ flex: '1 1 115px', padding: '5px 8px', fontSize: '0.74rem', borderRadius: 9 }}
                            value={acc.groupId || groups[0]?.id}
                            onChange={(e) => quickMoveAccountToGroup(acc, e.target.value)}
                        >
                            {groups.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.emoji} {g.name}
                                </option>
                            ))}
                        </select>
                    )}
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
                        Balance
                    </button>
                </div>
            </div>
        );
    };

    return (
        <>
            {/* Screen-reader live region for drag/reorder feedback */}
            <div role="status" aria-live="polite" className="sr-only">
                {liveAnnouncement}
            </div>

            {/* WEALTH & MULTI-CURRENCY EXPOSURE HERO */}
            <section className="hero-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
                    <div>
                        <div className="eyebrow">Total Family Wealth across {visibleAccounts.length} Accounts</div>
                        <div className="num" style={{ fontSize: 'clamp(1.9rem, 4vw, 2.5rem)', fontWeight: 800, marginTop: 4 }}>
                            {fmt(totalPLN)}
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                        <label className="toggle-label">
                            <input type="checkbox" checked={liquidOnly} onChange={(e) => setLiquidOnly(e.target.checked)} />
                            <span>Liquid only</span>
                        </label>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEdit({ kind: 'group', id: null })}>
                            <FolderPlus size={14} /> New Group
                        </button>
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
                    <div style={{ height: 9, borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 2, background: 'var(--surface-2)' }}>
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

            {/* CAPITAL RISK RADAR (Surfaces EM FX concentration, illiquid traps, and negative real-USD yield) */}
            {efficiency.riskAlerts && efficiency.riskAlerts.length > 0 && (
                <section className="card" style={{ padding: '14px 18px', borderColor: 'rgba(251, 191, 36, 0.35)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 700, color: 'var(--gold)' }}>
                        <AlertTriangle size={15} />
                        <span>Capital Risk Radar ({efficiency.riskAlerts.length})</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8 }}>
                        {efficiency.riskAlerts.map((alert) => (
                            <div
                                key={alert.id}
                                style={{
                                    padding: '10px 12px',
                                    borderRadius: 12,
                                    background: alert.severity === 'high' ? 'rgba(251, 113, 133, 0.09)' : 'rgba(251, 191, 36, 0.08)',
                                    border: `1px solid ${alert.severity === 'high' ? 'rgba(251, 113, 133, 0.32)' : 'rgba(251, 191, 36, 0.28)'}`,
                                    fontSize: '0.76rem',
                                }}
                            >
                                <div style={{ fontWeight: 700, color: alert.severity === 'high' ? 'var(--rose)' : 'var(--gold)' }}>
                                    {alert.title}
                                </div>
                                <div className="muted" style={{ marginTop: 2 }}>{alert.detail}</div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* SUB-TABS BAR */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div role="tablist" aria-label="Accounts view mode" className="subtabs">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={subTab === 'groups'}
                        className="subtab"
                        onClick={() => setSubTab('groups')}
                    >
                        <Layers size={15} />
                        <span>My Groups ({groups.length})</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={subTab === 'efficiency'}
                        className="subtab"
                        onClick={() => setSubTab('efficiency')}
                    >
                        <TrendingUp size={15} />
                        <span>Working vs. Idle</span>
                        <span className="pill pill-emerald num" style={{ padding: '1px 7px', fontSize: '0.7rem' }}>
                            {efficiency.workingPct}%
                        </span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={subTab === 'country'}
                        className="subtab"
                        onClick={() => setSubTab('country')}
                    >
                        <Globe size={15} />
                        <span>By Country</span>
                    </button>
                </div>

                {subTab === 'groups' && (
                    <span className="faint" style={{ fontSize: '0.76rem' }}>
                        Drag cards by the grip handle to reorder or drop into any group
                    </span>
                )}
            </div>

            {/* ================= SUB-TAB 1: CUSTOM DRAGGABLE GROUPS ================= */}
            {subTab === 'groups' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {groups.map((grp, gIdx) => {
                        const groupAccounts = visibleAccounts
                            .filter((a) => (a.groupId || groups[0]?.id) === grp.id)
                            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
                        const grpPLN = groupAccounts.reduce((s, a) => s + a.pln, 0);
                        const grpPct = totalPLN > 0 ? Math.round((grpPLN / totalPLN) * 100) : 0;
                        const grpYieldPLN = groupAccounts.reduce((s, a) => s + (Math.max(a.pln, 0) * Math.max(Number(a.apy) || 0, 0)) / 100, 0);
                        const roleMeta = GROUP_ROLES[grp.role] || GROUP_ROLES.reserve;
                        const isOver = overGroupId === grp.id && Boolean(draggedId);

                        return (
                            <section
                                key={grp.id}
                                className={`group-zone ${isOver ? 'is-over' : ''}`}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    if (draggedId) setOverGroupId(grp.id);
                                }}
                                onDragLeave={(e) => {
                                    if (!e.currentTarget.contains(e.relatedTarget)) {
                                        setOverGroupId((prev) => (prev === grp.id ? null : prev));
                                    }
                                }}
                                onDrop={(e) => handleDropOnGroup(e, grp.id)}
                            >
                                <div className="group-zone-head">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }}>
                                        <span
                                            style={{
                                                width: 34,
                                                height: 34,
                                                borderRadius: 11,
                                                background: `${grp.color || roleMeta.color}22`,
                                                border: `1px solid ${grp.color || roleMeta.color}55`,
                                                display: 'grid',
                                                placeItems: 'center',
                                                fontSize: '1rem',
                                                flexShrink: 0,
                                            }}
                                        >
                                            {grp.emoji || roleMeta.emoji}
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                                <h2 className="card-title">{grp.name}</h2>
                                                <span
                                                    className={`pill ${grp.role === 'working' ? 'pill-emerald' : grp.role === 'idle' ? 'pill-gold' : ''}`}
                                                    style={{ padding: '2px 8px', fontSize: '0.7rem' }}
                                                >
                                                    {roleMeta.short}
                                                </span>
                                                <span className="faint num" style={{ fontSize: '0.75rem' }}>
                                                    {groupAccounts.length} {groupAccounts.length === 1 ? 'account' : 'accounts'} · {grpPct}%
                                                </span>
                                            </div>
                                            {grp.description && (
                                                <div className="faint" style={{ fontSize: '0.74rem', marginTop: 1 }}>
                                                    {grp.description}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                        <div style={{ textAlign: 'right' }}>
                                            <div className="num" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                                                {fmt(grpPLN)}
                                            </div>
                                            {grpYieldPLN > 0 && (
                                                <div className="num text-emerald" style={{ fontSize: '0.72rem', fontWeight: 600 }}>
                                                    ~+{fmt(grpYieldPLN, { compact: true })}/yr
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ display: 'flex', gap: 4 }}>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                style={{ width: 28, height: 28, borderRadius: 8 }}
                                                disabled={gIdx === 0}
                                                aria-label={`Move group ${grp.name} up`}
                                                onClick={() => handleMoveGroup(grp.id, -1)}
                                            >
                                                <ArrowUp size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                style={{ width: 28, height: 28, borderRadius: 8 }}
                                                disabled={gIdx === groups.length - 1}
                                                aria-label={`Move group ${grp.name} down`}
                                                onClick={() => handleMoveGroup(grp.id, 1)}
                                            >
                                                <ArrowDown size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                style={{ width: 28, height: 28, borderRadius: 8 }}
                                                aria-label={`Edit group ${grp.name}`}
                                                onClick={() => onEdit({ kind: 'group', id: grp.id })}
                                            >
                                                <Edit3 size={13} />
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {groupAccounts.length === 0 ? (
                                    <div className="empty-drop-hint">
                                        Drop any account card here to move it into <strong>{grp.name}</strong>
                                    </div>
                                ) : (
                                    <div className="acc-grid">
                                        {groupAccounts.map((acc, idx) =>
                                            renderAccountCard(acc, {
                                                draggable: true,
                                                groupList: groupAccounts,
                                                groupIndex: idx,
                                                showGroupMove: true,
                                            })
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            )}

            {/* ================= SUB-TAB 2: WORKING VS. IDLE MONEY ================= */}
            {subTab === 'efficiency' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {/* Capital Efficiency Summary Card */}
                    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                            <div>
                                <h2 className="card-title">Capital Efficiency: Working Money vs. Lying Idle</h2>
                                <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                                    Drag accounts between buckets or tune estimated APY % right on each card
                                </div>
                            </div>
                            <span className="pill pill-emerald num">
                                {efficiency.workingPct}% Working · {efficiency.idlePct}% Idle
                            </span>
                        </div>

                        {/* Two-tone Split Bar */}
                        <div style={{ height: 14, borderRadius: 999, overflow: 'hidden', display: 'flex', gap: 3, background: 'var(--surface-2)' }}>
                            <div
                                style={{
                                    width: `${efficiency.workingPct}%`,
                                    background: 'linear-gradient(90deg, #10b981, #34d399)',
                                    transition: 'width 0.35s var(--ease)',
                                }}
                                title={`Working Money: ${fmt(efficiency.workingPLN)} (${efficiency.workingPct}%)`}
                            />
                            <div
                                style={{
                                    width: `${efficiency.idlePct}%`,
                                    background: 'linear-gradient(90deg, #f59e0b, #fbbf24)',
                                    transition: 'width 0.35s var(--ease)',
                                }}
                                title={`Lying Idle: ${fmt(efficiency.idlePLN)} (${efficiency.idlePct}%)`}
                            />
                        </div>

                        {/* 3 High-Signal KPI Tiles */}
                        <div className="grid-3">
                            <div style={{ padding: 14, borderRadius: 15, background: 'rgba(52, 211, 153, 0.08)', border: '1px solid rgba(52, 211, 153, 0.3)' }}>
                                <div className="eyebrow text-emerald">📈 Working Money</div>
                                <div className="num" style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: 4 }}>
                                    {fmt(efficiency.workingPLN)}
                                </div>
                                <div className="muted num" style={{ fontSize: '0.75rem', marginTop: 3 }}>
                                    Nominal ~{efficiency.weightedApy}% · <strong className={efficiency.weightedRealUsdApy >= 4 ? 'text-emerald' : 'text-gold'}>Real USD ~{efficiency.weightedRealUsdApy}%</strong>
                                </div>
                            </div>

                            <div style={{ padding: 14, borderRadius: 15, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <div className="eyebrow">💰 Real USD Passive Return</div>
                                <div className={`num ${efficiency.realAnnualReturnPLN >= 0 ? 'text-emerald' : 'text-rose'}`} style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: 4 }}>
                                    {fmt(efficiency.realAnnualReturnPLN, { sign: true })} <span className="faint" style={{ fontSize: '0.8rem', fontWeight: 600 }}>/ yr</span>
                                </div>
                                <div className="muted num" style={{ fontSize: '0.75rem', marginTop: 3 }}>
                                    Nominal +{fmt(efficiency.estAnnualReturnPLN)}/yr (before FX & 19% tax)
                                </div>
                            </div>

                            <div style={{ padding: 14, borderRadius: 15, background: 'rgba(251, 191, 36, 0.08)', border: '1px solid rgba(251, 191, 36, 0.3)' }}>
                                <div className="eyebrow text-gold">💤 Lying Idle (0%)</div>
                                <div className="num" style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: 4 }}>
                                    {fmt(efficiency.idlePLN)}
                                </div>
                                <div className="muted num" style={{ fontSize: '0.76rem', marginTop: 3 }}>
                                    Deploying 60% at 6% earns <strong className="text-gold">+{fmt(efficiency.idleOpportunity6PctPLN)}/yr</strong>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Side-by-Side Drag-and-Drop Buckets */}
                    <div className="grid-2" style={{ alignItems: 'start' }}>
                        {/* LEFT BUCKET: WORKING MONEY */}
                        <section
                            className={`group-zone ${overBucket === 'working' ? 'is-over' : ''}`}
                            onDragOver={(e) => {
                                e.preventDefault();
                                if (draggedId) setOverBucket('working');
                            }}
                            onDragLeave={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget)) setOverBucket(null);
                            }}
                            onDrop={(e) => handleDropOnBucket(e, 'working')}
                        >
                            <div className="group-zone-head">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                    <TrendingUp size={18} className="text-emerald" />
                                    <div>
                                        <h3 className="card-title">Money Working & Earning</h3>
                                        <div className="faint" style={{ fontSize: '0.74rem' }}>
                                            {efficiency.workingAccounts.length} accounts · {efficiency.workingPct}% of wealth
                                        </div>
                                    </div>
                                </div>
                                <strong className="num text-emerald">{fmt(efficiency.workingPLN)}</strong>
                            </div>

                            {efficiency.workingAccounts.length === 0 ? (
                                <div className="empty-drop-hint">Drag any account here to mark it as working capital</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {efficiency.workingAccounts.map((acc) => {
                                        const inst = INSTITUTIONS[acc.institution] || INSTITUTIONS.other;
                                        return (
                                            <div
                                                key={acc.id}
                                                draggable
                                                onDragStart={(e) => handleDragStart(e, acc.id)}
                                                onDragEnd={clearDrag}
                                                className={`card acc-card ${draggedId === acc.id ? 'is-dragging' : ''}`}
                                                style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                                                        <span className="drag-handle" title="Drag to Lying Idle">
                                                            <GripVertical size={15} />
                                                        </span>
                                                        <span className="bank-badge sm" style={{ background: inst.color }}>
                                                            {inst.short}
                                                        </span>
                                                        <div style={{ minWidth: 0 }}>
                                                            <div style={{ fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {acc.name}
                                                            </div>
                                                            <div className="faint num" style={{ fontSize: '0.74rem', display: 'flex', flexWrap: 'wrap', gap: '0 6px' }}>
                                                                <span style={{ whiteSpace: 'nowrap' }}>{formatMoney(acc.amount, acc.currency)}</span>
                                                                {acc.currency !== displayCurrency && (
                                                                    <span style={{ whiteSpace: 'nowrap' }}>≈ {fmt(acc.pln, { compact: true })}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                        <div className={`num ${acc.isValueDrag ? 'text-rose' : 'text-emerald'}`} style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                                            {fmt(acc.realAnnualPLN, { sign: true })}/yr
                                                        </div>
                                                        <div className="faint num" style={{ fontSize: '0.72rem' }}>
                                                            {acc.isValueDrag ? `⚠ ${acc.realUsdApy}% real USD` : `~${acc.realUsdApy}% real USD`}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-2)' }}>
                                                        <span>Est. APY %</span>
                                                        <input
                                                            type="number"
                                                            step="0.5"
                                                            min="0"
                                                            max="100"
                                                            aria-label={`Estimated APY percent for ${acc.name}`}
                                                            className="input num"
                                                            style={{ width: 72, padding: '4px 8px', fontSize: '0.78rem' }}
                                                            value={acc.apy}
                                                            onChange={(e) => updateInlineApy(acc.id, e.target.value)}
                                                        />
                                                    </label>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => setAccountWorkMode(acc, 'idle')}
                                                    >
                                                        <ArrowRightLeft size={12} /> Mark Idle
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        {/* RIGHT BUCKET: LYING IDLE */}
                        <section
                            className={`group-zone ${overBucket === 'idle' ? 'is-over' : ''}`}
                            onDragOver={(e) => {
                                e.preventDefault();
                                if (draggedId) setOverBucket('idle');
                            }}
                            onDragLeave={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget)) setOverBucket(null);
                            }}
                            onDrop={(e) => handleDropOnBucket(e, 'idle')}
                        >
                            <div className="group-zone-head">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                    <Moon size={18} className="text-gold" />
                                    <div>
                                        <h3 className="card-title">Money Just Lying There (0%)</h3>
                                        <div className="faint" style={{ fontSize: '0.74rem' }}>
                                            {efficiency.idleAccounts.length} accounts · {efficiency.idlePct}% of wealth
                                        </div>
                                    </div>
                                </div>
                                <strong className="num text-gold">{fmt(efficiency.idlePLN)}</strong>
                            </div>

                            {efficiency.idleAccounts.length === 0 ? (
                                <div className="empty-drop-hint">Zero idle money — every account is earning a return!</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {efficiency.idleAccounts.map((acc) => {
                                        const inst = INSTITUTIONS[acc.institution] || INSTITUTIONS.other;
                                        const potential6 = (Math.max(acc.pln, 0) * 0.06);
                                        return (
                                            <div
                                                key={acc.id}
                                                draggable
                                                onDragStart={(e) => handleDragStart(e, acc.id)}
                                                onDragEnd={clearDrag}
                                                className={`card acc-card ${draggedId === acc.id ? 'is-dragging' : ''}`}
                                                style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                                                        <span className="drag-handle" title="Drag to Working Money">
                                                            <GripVertical size={15} />
                                                        </span>
                                                        <span className="bank-badge sm" style={{ background: inst.color }}>
                                                            {inst.short}
                                                        </span>
                                                        <div style={{ minWidth: 0 }}>
                                                            <div style={{ fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {acc.name}
                                                            </div>
                                                            <div className="faint" style={{ fontSize: '0.74rem' }}>
                                                                {acc.note || ACCOUNT_TYPES[acc.type]?.label}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                        <div className="num" style={{ fontWeight: 800, fontSize: '0.94rem' }}>
                                                            {formatMoney(acc.amount, acc.currency)}
                                                        </div>
                                                        {acc.currency !== displayCurrency && (
                                                            <div className="faint num" style={{ fontSize: '0.72rem' }}>
                                                                ≈ {fmt(acc.pln, { compact: true })}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                                                    <span className="faint num" style={{ fontSize: '0.74rem' }}>
                                                        At 6% APY → <strong className="text-gold">+{fmt(potential6)}/yr</strong>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="btn btn-primary btn-sm"
                                                        onClick={() => setAccountWorkMode(acc, 'working')}
                                                    >
                                                        <TrendingUp size={12} /> Put to Work
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </div>
                </div>
            )}

            {/* ================= SUB-TAB 3: BY COUNTRY ================= */}
            {subTab === 'country' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    {countryGroups.map((group) => {
                        const groupPLN = group.items.reduce((s, a) => s + a.pln, 0);
                        return (
                            <section key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <h2 className="card-title">{group.title}</h2>
                                    <span className="muted num" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                                        {fmt(groupPLN)}
                                    </span>
                                </div>
                                <div className="acc-grid">
                                    {group.items.map((acc) => renderAccountCard(acc, { draggable: false }))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}
        </>
    );
}
