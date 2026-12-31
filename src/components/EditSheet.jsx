import React, { useEffect, useRef, useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import { CURRENCIES, toPLN } from '../currencyService';
import {
    ACCOUNT_TYPES,
    DEFAULT_ACCOUNT_GROUPS,
    GROUP_ROLES,
    INSTITUTIONS,
    OWNERS,
    TYPE_ORDER,
    inferCountry,
    inferDefaultApy,
    monthKey,
    uid,
} from '../lib/schema';
import { latestEntry } from '../lib/analytics';

const TITLES = {
    account: ['New Account', 'Edit Account'],
    group: ['New Account Group', 'Edit Group'],
    incomeStream: ['New Income Stream', 'Edit Income Stream'],
    personalRecurring: ['New Personal Expense', 'Edit Personal Expense'],
    category: ['New Budget Envelope', 'Edit Envelope'],
    planned: ['New Planned Cost', 'Edit Planned Cost'],
    transaction: ['New Transaction', 'Edit Transaction'],
};

const GROUP_COLORS = ['#34d399', '#fbbf24', '#60a5fa', '#a78bfa', '#fb7185', '#22d3ee'];

const toNum = (s) => {
    const n = parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
};

function initialForm(target, data) {
    if (!target) return {};
    const { kind, id } = target;
    if (kind === 'account') {
        const a = data.accounts.find((x) => x.id === id);
        const entry = a ? latestEntry(data, a.id) : null;
        const groups = data.accountGroups?.length ? data.accountGroups : DEFAULT_ACCOUNT_GROUPS;
        return {
            name: a?.name ?? '',
            institution: a?.institution ?? 'pko',
            type: a?.type ?? 'everyday',
            currency: a?.currency ?? 'PLN',
            groupId: a?.groupId ?? groups[0]?.id ?? 'grp_idle',
            apy: a && Number.isFinite(Number(a.apy)) ? String(a.apy) : String(inferDefaultApy(a || { type: 'everyday' })),
            owner: a?.owner ?? 'Shared',
            note: a?.note ?? '',
            balance: entry ? String(entry.amount) : '',
        };
    }
    if (kind === 'group') {
        const g = (data.accountGroups || []).find((x) => x.id === id);
        return {
            emoji: g?.emoji ?? '📁',
            name: g?.name ?? '',
            role: g?.role ?? 'working',
            color: g?.color ?? '#34d399',
            description: g?.description ?? '',
        };
    }
    if (kind === 'incomeStream') {
        const prof =
            target.profileId === 'family'
                ? data.commonProfile
                : (data.profiles || []).find((p) => p.id === target.profileId);
        const s = (prof?.incomeStreams || []).find((x) => x.id === id);
        return {
            label: s?.label ?? '',
            streamKind: s?.kind ?? 'salary',
            amount: s ? String(s.amount) : '',
            currency: s?.currency ?? 'PLN',
            taxPct: s?.taxPct ? String(s.taxPct) : '0',
            hoursPerWeek: s?.hoursPerWeek !== undefined ? String(s.hoursPerWeek) : target.profileId === 'family' ? '0' : '40',
            hoursPerMonth: s?.hoursPerMonth ? String(s.hoursPerMonth) : '4',
            note: s?.note ?? '',
        };
    }
    if (kind === 'personalRecurring') {
        const prof =
            target.profileId === 'family'
                ? data.commonProfile
                : (data.profiles || []).find((p) => p.id === target.profileId);
        const r = (prof?.recurringExpenses || []).find((x) => x.id === id);
        return {
            emoji: r?.emoji ?? (target.profileId === 'family' ? '🏠' : '✨'),
            label: r?.label ?? '',
            amount: r ? String(r.amount) : '',
            currency: r?.currency ?? 'PLN',
            frequency: r?.frequency ?? 'monthly',
        };
    }
    if (kind === 'category') {
        const c = data.categories.find((x) => x.id === id);
        return {
            label: c?.label ?? '',
            emoji: c?.emoji ?? '💸',
            color: c?.color ?? '#34d399',
            monthlyBudgetPLN: c?.monthlyBudgetPLN ? String(c.monthlyBudgetPLN) : '',
            owner: c?.owner ?? 'Shared',
        };
    }
    if (kind === 'planned') {
        const p = data.planned.find((x) => x.id === id);
        return {
            emoji: p?.emoji ?? '📌',
            label: p?.label ?? '',
            month: p?.month ?? monthKey(),
            amount: p?.amount ? String(p.amount) : '',
            currency: p?.currency ?? 'PLN',
            savedPLN: p?.savedPLN ? String(p.savedPLN) : '0',
            done: Boolean(p?.done),
        };
    }
    if (kind === 'transaction') {
        const t = data.transactions.find((x) => x.id === id);
        return {
            date: t?.date ?? '',
            merchant: t?.merchant ?? '',
            note: t?.note ?? '',
            amount: t ? String(Math.abs(t.amount)) : '',
            currency: t?.currency ?? 'PLN',
            type: t?.type ?? 'expense',
            categoryId: t?.categoryId ?? 'uncategorized',
            accountId: t?.accountId ?? data.accounts[0]?.id ?? '',
            owner: t?.owner ?? 'Shared',
        };
    }
    return {};
}

export default function EditSheet({ target, onClose, data, rates, update }) {
    const dialogRef = useRef(null);
    const [form, setForm] = useState({});
    const open = Boolean(target);
    const isNew = open && !target.id;

    useEffect(() => {
        const d = dialogRef.current;
        if (!d) return;
        if (open) {
            setForm(initialForm(target, data));
            if (!d.open) d.showModal();
        } else if (d.open) {
            d.close();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);

    useEffect(() => {
        const d = dialogRef.current;
        if (!d) return;
        const onCancel = (e) => {
            e.preventDefault();
            onClose();
        };
        let pressedOut = false;
        const outside = (e) => {
            const r = d.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        const onDown = (e) => { pressedOut = outside(e); };
        const onUp = (e) => { if (pressedOut && outside(e)) onClose(); };
        d.addEventListener('cancel', onCancel);
        d.addEventListener('pointerdown', onDown);
        d.addEventListener('pointerup', onUp);
        return () => {
            d.removeEventListener('cancel', onCancel);
            d.removeEventListener('pointerdown', onDown);
            d.removeEventListener('pointerup', onUp);
        };
    }, [onClose]);

    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

    const handleSave = (e) => {
        e.preventDefault();
        const { kind, id } = target;

        if (kind === 'account') {
            const name = form.name.trim();
            const balance = toNum(form.balance);
            const apy = Math.max(toNum(form.apy) ?? 0, 0);
            update(
                (draft) => {
                    const at = new Date().toISOString();
                    let acc = draft.accounts.find((a) => a.id === id);
                    if (!acc) {
                        acc = { id: uid(), archived: false, lastImportedAt: null, order: draft.accounts.length };
                        draft.accounts.push(acc);
                    }
                    const prev = latestEntry(draft, acc.id);
                    const curChanged = acc.currency && acc.currency !== form.currency;
                    Object.assign(acc, {
                        name,
                        institution: form.institution,
                        country: inferCountry(form.institution, form.currency),
                        type: form.type,
                        currency: form.currency,
                        groupId: form.groupId,
                        apy,
                        yieldMode: apy > 0 ? 'working' : undefined,
                        owner: form.owner || 'Shared',
                        note: form.note.trim(),
                    });
                    if (balance !== null && (!prev || prev.amount !== balance || curChanged)) {
                        draft.balances.push({ id: uid(), accountId: acc.id, amount: balance, at });
                    }
                },
                isNew ? `Added ${name}` : `Updated ${name}`
            );
        } else if (kind === 'group') {
            const name = form.name.trim();
            update(
                (draft) => {
                    if (!Array.isArray(draft.accountGroups)) {
                        draft.accountGroups = DEFAULT_ACCOUNT_GROUPS.map((g) => ({ ...g }));
                    }
                    let g = draft.accountGroups.find((x) => x.id === id);
                    if (!g) {
                        g = { id: `grp_${uid()}` };
                        draft.accountGroups.push(g);
                    }
                    Object.assign(g, {
                        emoji: form.emoji.trim() || '📁',
                        name,
                        role: form.role || 'reserve',
                        color: form.color || '#34d399',
                        description: form.description.trim(),
                    });
                },
                isNew ? `Created group "${name}"` : `Saved group "${name}"`
            );
        } else if (kind === 'incomeStream') {
            const label = form.label.trim();
            const isHourly = form.streamKind === 'hourly';
            update(
                (draft) => {
                    const prof =
                        target.profileId === 'family'
                            ? draft.commonProfile
                            : (draft.profiles || []).find((p) => p.id === target.profileId);
                    if (!prof) return;
                    let s = prof.incomeStreams.find((x) => x.id === id);
                    if (!s) {
                        s = { id: `inc_${uid()}` };
                        prof.incomeStreams.push(s);
                    }
                    Object.assign(s, {
                        label,
                        kind: isHourly ? 'hourly' : 'salary',
                        amount: Math.max(toNum(form.amount) || 0, 0),
                        currency: form.currency || 'PLN',
                        taxPct: Math.min(Math.max(toNum(form.taxPct) || 0, 0), 60),
                        hoursPerWeek: isHourly ? undefined : Math.max(toNum(form.hoursPerWeek) || 0, 0),
                        hoursPerMonth: isHourly ? Math.max(toNum(form.hoursPerMonth) || 0, 0) : undefined,
                        note: form.note.trim(),
                    });
                },
                isNew ? `Added "${label}"` : `Saved "${label}"`
            );
        } else if (kind === 'personalRecurring') {
            const label = form.label.trim();
            update(
                (draft) => {
                    const prof =
                        target.profileId === 'family'
                            ? draft.commonProfile
                            : (draft.profiles || []).find((p) => p.id === target.profileId);
                    if (!prof) return;
                    let r = prof.recurringExpenses.find((x) => x.id === id);
                    if (!r) {
                        r = { id: `rec_${uid()}` };
                        prof.recurringExpenses.push(r);
                    }
                    Object.assign(r, {
                        emoji: form.emoji.trim() || '💸',
                        label,
                        amount: Math.max(toNum(form.amount) || 0, 0),
                        currency: form.currency || 'PLN',
                        frequency: form.frequency || 'monthly',
                    });
                },
                isNew ? `Added "${label}"` : `Saved "${label}"`
            );
        } else if (kind === 'category') {
            const label = form.label.trim();
            update(
                (draft) => {
                    let c = draft.categories.find((x) => x.id === id);
                    if (!c) {
                        c = { id: `cat_${uid()}`, kind: 'expense' };
                        draft.categories.push(c);
                    }
                    Object.assign(c, {
                        label,
                        emoji: form.emoji.trim() || '💸',
                        color: form.color || '#34d399',
                        monthlyBudgetPLN: toNum(form.monthlyBudgetPLN) || null,
                        owner: form.owner || 'Shared',
                    });
                },
                isNew ? `Added ${label}` : `Saved ${label}`
            );
        } else if (kind === 'planned') {
            const label = form.label.trim();
            update(
                (draft) => {
                    let p = draft.planned.find((x) => x.id === id);
                    if (!p) {
                        p = { id: uid() };
                        draft.planned.push(p);
                    }
                    Object.assign(p, {
                        emoji: form.emoji.trim() || '📌',
                        label,
                        month: form.month,
                        amount: toNum(form.amount) || null,
                        currency: form.currency || 'PLN',
                        savedPLN: toNum(form.savedPLN) || 0,
                        done: Boolean(form.done),
                    });
                },
                isNew ? `Added ${label}` : `Saved ${label}`
            );
        } else if (kind === 'transaction') {
            const rawAmt = Math.abs(toNum(form.amount) || 0);
            const signed = form.type === 'income' ? rawAmt : -rawAmt;
            const amountPLN = Math.round(toPLN(signed, form.currency, rates) * 100) / 100;
            update(
                (draft) => {
                    const t = draft.transactions.find((x) => x.id === id);
                    if (!t) return;
                    Object.assign(t, {
                        date: form.date,
                        merchant: form.merchant.trim() || 'Transaction',
                        note: form.note.trim(),
                        amount: signed,
                        currency: form.currency,
                        amountPLN,
                        type: form.type,
                        categoryId: form.type === 'transfer' ? 'transfer' : form.categoryId,
                        accountId: form.accountId,
                        owner: form.owner,
                        needsReview: false,
                    });
                },
                'Saved transaction'
            );
        }
        onClose();
    };

    const handleRemove = () => {
        const { kind, id } = target;
        if (kind === 'account') {
            const name = data.accounts.find((a) => a.id === id)?.name;
            update((draft) => {
                const a = draft.accounts.find((x) => x.id === id);
                if (a) a.archived = true;
            }, `Archived ${name}`);
        } else if (kind === 'group') {
            const remaining = (data.accountGroups || []).filter((g) => g.id !== id);
            if (remaining.length === 0) return; // keep at least 1 group
            const fallbackId = remaining[0].id;
            const name = (data.accountGroups || []).find((g) => g.id === id)?.name;
            update((draft) => {
                draft.accountGroups = draft.accountGroups.filter((g) => g.id !== id);
                for (const acc of draft.accounts) {
                    if (acc.groupId === id) acc.groupId = fallbackId;
                }
            }, `Deleted group "${name}"`);
        } else if (kind === 'incomeStream') {
            update((draft) => {
                const prof =
                    target.profileId === 'family'
                        ? draft.commonProfile
                        : (draft.profiles || []).find((p) => p.id === target.profileId);
                if (prof) prof.incomeStreams = prof.incomeStreams.filter((x) => x.id !== id);
            }, 'Deleted income stream');
        } else if (kind === 'personalRecurring') {
            update((draft) => {
                const prof =
                    target.profileId === 'family'
                        ? draft.commonProfile
                        : (draft.profiles || []).find((p) => p.id === target.profileId);
                if (prof) prof.recurringExpenses = prof.recurringExpenses.filter((x) => x.id !== id);
            }, 'Deleted recurring expense');
        } else if (kind === 'category') {
            const label = data.categories.find((c) => c.id === id)?.label;
            update((draft) => {
                const c = draft.categories.find((x) => x.id === id);
                if (c) c.monthlyBudgetPLN = null;
            }, `Removed budget on ${label}`);
        } else if (kind === 'planned') {
            const label = data.planned.find((p) => p.id === id)?.label;
            update((draft) => {
                draft.planned = draft.planned.filter((p) => p.id !== id);
            }, `Deleted ${label}`);
        } else if (kind === 'transaction') {
            update((draft) => {
                draft.transactions = draft.transactions.filter((t) => t.id !== id);
            }, 'Deleted transaction');
        }
        onClose();
    };

    const kind = target?.kind;
    const valid =
        kind === 'account'
            ? Boolean(form.name?.trim())
            : kind === 'group'
            ? Boolean(form.name?.trim())
            : kind === 'incomeStream'
            ? Boolean(form.label?.trim() && toNum(form.amount) > 0)
            : kind === 'personalRecurring'
            ? Boolean(form.label?.trim() && toNum(form.amount) > 0)
            : kind === 'category'
            ? Boolean(form.label?.trim())
            : kind === 'planned'
            ? Boolean(form.label?.trim() && form.month)
            : kind === 'transaction'
            ? Boolean(form.merchant?.trim() && toNum(form.amount) > 0)
            : false;

    const groupsList = data.accountGroups?.length ? data.accountGroups : DEFAULT_ACCOUNT_GROUPS;

    const modalTitle =
        kind === 'personalRecurring' && target?.profileId === 'family'
            ? isNew
                ? 'New Shared Bill'
                : 'Edit Shared Bill'
            : kind === 'incomeStream' && target?.profileId === 'family'
            ? isNew
                ? 'New Shared Income'
                : 'Edit Shared Income'
            : TITLES[kind]?.[isNew ? 0 : 1];

    return (
        <dialog ref={dialogRef} className="sheet" closedby="any" aria-labelledby="edit-sheet-title">
            {open && (
                <form className="sheet-inner" onSubmit={handleSave}>
                    <div className="sheet-head">
                        <h1 id="edit-sheet-title">{modalTitle}</h1>
                        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                            <X size={18} />
                        </button>
                    </div>

                    {kind === 'account' && (
                        <>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-acc-name">Account Name</label>
                                    <input id="ed-acc-name" className="input" autoFocus={isNew} value={form.name ?? ''} onChange={set('name')} placeholder="e.g. PKO BP" />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-acc-inst">Institution</label>
                                    <select id="ed-acc-inst" className="select" value={form.institution ?? 'pko'} onChange={set('institution')}>
                                        {Object.values(INSTITUTIONS).map((i) => (
                                            <option key={i.id} value={i.id}>{i.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="field">
                                <span className="label">Type</span>
                                <div className="chip-row">
                                    {TYPE_ORDER.map((t) => (
                                        <button key={t} type="button" className="chip" aria-pressed={form.type === t} onClick={() => set('type')(t)}>
                                            {ACCOUNT_TYPES[t].label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-acc-bal">Current Balance</label>
                                    <input id="ed-acc-bal" className="input num" inputMode="decimal" value={form.balance ?? ''} onChange={set('balance')} placeholder="0" />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-acc-cur">Currency</label>
                                    <select id="ed-acc-cur" className="select" value={form.currency ?? 'PLN'} onChange={set('currency')}>
                                        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-acc-group">Account Group</label>
                                    <select id="ed-acc-group" className="select" value={form.groupId ?? groupsList[0]?.id} onChange={set('groupId')}>
                                        {groupsList.map((g) => (
                                            <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-acc-apy">Est. Annual Yield (APY %)</label>
                                    <input id="ed-acc-apy" className="input num" inputMode="decimal" value={form.apy ?? ''} onChange={set('apy')} placeholder="0 (idle) or e.g. 8" />
                                </div>
                            </div>

                            <div className="field">
                                <label htmlFor="ed-acc-note">Note (optional)</label>
                                <input id="ed-acc-note" className="input" value={form.note ?? ''} onChange={set('note')} placeholder="e.g. Main salary + rent" />
                            </div>
                        </>
                    )}

                    {kind === 'group' && (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', gap: 10 }}>
                                <div className="field">
                                    <label htmlFor="ed-grp-emoji">Emoji</label>
                                    <input id="ed-grp-emoji" className="input" style={{ textAlign: 'center' }} maxLength={4} value={form.emoji ?? ''} onChange={set('emoji')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-grp-name">Group Name</label>
                                    <input id="ed-grp-name" className="input" autoFocus={isNew} value={form.name ?? ''} onChange={set('name')} placeholder="e.g. Dividend Engine, Cash Buffer…" />
                                </div>
                            </div>

                            <div className="field">
                                <span className="label">Capital Role</span>
                                <div className="chip-row">
                                    {Object.values(GROUP_ROLES).map((r) => (
                                        <button
                                            key={r.id}
                                            type="button"
                                            className="chip"
                                            aria-pressed={form.role === r.id}
                                            onClick={() => set('role')(r.id)}
                                        >
                                            {r.emoji} {r.short}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="field">
                                <span className="label">Accent Color</span>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    {GROUP_COLORS.map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            aria-label={`Color ${c}`}
                                            onClick={() => set('color')(c)}
                                            style={{
                                                width: 28,
                                                height: 28,
                                                borderRadius: 99,
                                                background: c,
                                                border: form.color === c ? '3px solid #ffffff' : '2px solid transparent',
                                            }}
                                        />
                                    ))}
                                </div>
                            </div>

                            <div className="field">
                                <label htmlFor="ed-grp-desc">Description (optional)</label>
                                <input id="ed-grp-desc" className="input" value={form.description ?? ''} onChange={set('description')} placeholder="e.g. Long-term ETFs & interest deposits" />
                            </div>
                        </>
                    )}

                    {kind === 'incomeStream' && (
                        <>
                            <div className="field">
                                <span className="label">Income Type</span>
                                <div className="segmented" style={{ width: '100%' }}>
                                    <button type="button" style={{ flex: 1 }} aria-pressed={form.streamKind !== 'hourly'} onClick={() => set('streamKind')('salary')}>
                                        💼 Monthly Salary
                                    </button>
                                    <button type="button" style={{ flex: 1 }} aria-pressed={form.streamKind === 'hourly'} onClick={() => set('streamKind')('hourly')}>
                                        ⚡ Hourly / Side Gig
                                    </button>
                                </div>
                            </div>
                            <div className="field">
                                <label htmlFor="ed-inc-label">Name</label>
                                <input id="ed-inc-label" className="input" autoFocus={isNew} value={form.label ?? ''} onChange={set('label')} placeholder="e.g. Netflix, Mentorship, Consulting" />
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-inc-amt">{form.streamKind === 'hourly' ? 'Rate per hour' : 'Monthly pay'}</label>
                                    <input id="ed-inc-amt" className="input num" inputMode="decimal" value={form.amount ?? ''} onChange={set('amount')} placeholder="0" />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-inc-cur">Currency</label>
                                    <select id="ed-inc-cur" className="select" value={form.currency ?? 'PLN'} onChange={set('currency')}>
                                        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="field-row">
                                {form.streamKind === 'hourly' ? (
                                    <div className="field">
                                        <label htmlFor="ed-inc-hmo">Avg hours / month</label>
                                        <input id="ed-inc-hmo" className="input num" inputMode="decimal" value={form.hoursPerMonth ?? ''} onChange={set('hoursPerMonth')} placeholder="e.g. 4" />
                                    </div>
                                ) : (
                                    <div className="field">
                                        <label htmlFor="ed-inc-hwk">Hours / week</label>
                                        <input id="ed-inc-hwk" className="input num" inputMode="decimal" value={form.hoursPerWeek ?? ''} onChange={set('hoursPerWeek')} placeholder="e.g. 50" />
                                    </div>
                                )}
                                <div className="field">
                                    <label htmlFor="ed-inc-tax">Tax % (0 = already Net)</label>
                                    <input id="ed-inc-tax" className="input num" inputMode="decimal" value={form.taxPct ?? '0'} onChange={set('taxPct')} placeholder="0 or e.g. 12 / 32" />
                                </div>
                            </div>
                            <div className="field">
                                <label htmlFor="ed-inc-note">Note (optional)</label>
                                <input id="ed-inc-note" className="input" value={form.note ?? ''} onChange={set('note')} placeholder="e.g. UoP Net, B2B Ryczałt 12%" />
                            </div>
                        </>
                    )}

                    {kind === 'personalRecurring' && (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', gap: 10 }}>
                                <div className="field">
                                    <label htmlFor="ed-pr-emoji">Emoji</label>
                                    <input id="ed-pr-emoji" className="input" style={{ textAlign: 'center' }} maxLength={4} value={form.emoji ?? ''} onChange={set('emoji')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-pr-label">{target?.profileId === 'family' ? 'Shared Bill Name' : 'Expense Name'}</label>
                                    <input
                                        id="ed-pr-label"
                                        className="input"
                                        autoFocus={isNew}
                                        value={form.label ?? ''}
                                        onChange={set('label')}
                                        placeholder={target?.profileId === 'family' ? 'e.g. Apartment Rent, Groceries, Utilities…' : 'e.g. Gym, Barber, Pilates, Therapy…'}
                                    />
                                </div>
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-pr-amt">Amount</label>
                                    <input id="ed-pr-amt" className="input num" inputMode="decimal" value={form.amount ?? ''} onChange={set('amount')} placeholder="0" />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-pr-cur">Currency</label>
                                    <select id="ed-pr-cur" className="select" value={form.currency ?? 'PLN'} onChange={set('currency')}>
                                        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="field">
                                <span className="label">Frequency</span>
                                <div className="segmented" style={{ width: '100%' }}>
                                    {[
                                        { id: 'monthly', label: 'Monthly' },
                                        { id: 'weekly', label: 'Weekly' },
                                        { id: 'annual', label: 'Annual' },
                                    ].map((f) => (
                                        <button key={f.id} type="button" style={{ flex: 1 }} aria-pressed={form.frequency === f.id} onClick={() => set('frequency')(f.id)}>
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}

                    {kind === 'category' && (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', gap: 10 }}>
                                <div className="field">
                                    <label htmlFor="ed-cat-emoji">Emoji</label>
                                    <input id="ed-cat-emoji" className="input" style={{ textAlign: 'center' }} maxLength={4} value={form.emoji ?? ''} onChange={set('emoji')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-cat-label">Envelope Name</label>
                                    <input id="ed-cat-label" className="input" autoFocus={isNew} value={form.label ?? ''} onChange={set('label')} placeholder="e.g. Groceries" />
                                </div>
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-cat-amt">Monthly Budget (PLN)</label>
                                    <input id="ed-cat-amt" className="input num" inputMode="decimal" value={form.monthlyBudgetPLN ?? ''} onChange={set('monthlyBudgetPLN')} placeholder="e.g. 2500" />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-cat-owner">Owner</label>
                                    <select id="ed-cat-owner" className="select" value={form.owner ?? 'Shared'} onChange={set('owner')}>
                                        {OWNERS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                            </div>
                        </>
                    )}

                    {kind === 'planned' && (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: '68px 1fr', gap: 10 }}>
                                <div className="field">
                                    <label htmlFor="ed-pl-emoji">Emoji</label>
                                    <input id="ed-pl-emoji" className="input" style={{ textAlign: 'center' }} maxLength={4} value={form.emoji ?? ''} onChange={set('emoji')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-pl-label">Event / Big Buy</label>
                                    <input id="ed-pl-label" className="input" value={form.label ?? ''} onChange={set('label')} />
                                </div>
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-pl-month">Target Month</label>
                                    <input id="ed-pl-month" type="month" className="input" value={form.month ?? ''} onChange={set('month')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-pl-cur">Currency</label>
                                    <select id="ed-pl-cur" className="select" value={form.currency ?? 'PLN'} onChange={set('currency')}>
                                        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-pl-amt">Estimated Cost</label>
                                    <input id="ed-pl-amt" className="input num" inputMode="decimal" value={form.amount ?? ''} onChange={set('amount')} placeholder="TBD" />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-pl-saved">Sinking Fund Saved (PLN)</label>
                                    <input id="ed-pl-saved" className="input num" inputMode="decimal" value={form.savedPLN ?? ''} onChange={set('savedPLN')} />
                                </div>
                            </div>
                            <label className="toggle-label">
                                <input type="checkbox" checked={Boolean(form.done)} onChange={(e) => set('done')(e.target.checked)} />
                                <span>Marked as paid / completed</span>
                            </label>
                        </>
                    )}

                    {kind === 'transaction' && (
                        <>
                            <div className="field">
                                <label htmlFor="ed-tx-merch">Merchant / Description</label>
                                <input id="ed-tx-merch" className="input" value={form.merchant ?? ''} onChange={set('merchant')} />
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-tx-date">Date</label>
                                    <input id="ed-tx-date" type="date" className="input" value={form.date ?? ''} onChange={set('date')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-tx-type">Type</label>
                                    <select id="ed-tx-type" className="select" value={form.type ?? 'expense'} onChange={set('type')}>
                                        <option value="expense">Expense</option>
                                        <option value="income">Income</option>
                                        <option value="transfer">Internal Transfer</option>
                                    </select>
                                </div>
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-tx-amt">Amount</label>
                                    <input id="ed-tx-amt" className="input num" inputMode="decimal" value={form.amount ?? ''} onChange={set('amount')} />
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-tx-cur">Currency</label>
                                    <select id="ed-tx-cur" className="select" value={form.currency ?? 'PLN'} onChange={set('currency')}>
                                        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="field-row">
                                <div className="field">
                                    <label htmlFor="ed-tx-cat">Category</label>
                                    <select id="ed-tx-cat" className="select" value={form.categoryId ?? 'uncategorized'} onChange={set('categoryId')}>
                                        {data.categories.map((c) => (
                                            <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="field">
                                    <label htmlFor="ed-tx-owner">Who</label>
                                    <select id="ed-tx-owner" className="select" value={form.owner ?? 'Shared'} onChange={set('owner')}>
                                        {OWNERS.map((o) => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="field">
                                <label htmlFor="ed-tx-note">Note</label>
                                <input id="ed-tx-note" className="input" value={form.note ?? ''} onChange={set('note')} />
                            </div>
                        </>
                    )}

                    <div className="sheet-actions">
                        {!isNew && (
                            <button type="button" className="btn btn-danger" onClick={handleRemove} aria-label="Delete">
                                <Trash2 size={16} />
                            </button>
                        )}
                        <button type="submit" className="btn btn-primary" disabled={!valid}>
                            {isNew ? 'Add' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            )}
        </dialog>
    );
}
