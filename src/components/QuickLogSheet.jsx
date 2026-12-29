import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { INSTITUTIONS, OWNERS, normalizeTransaction, shortCategoryLabel, todayISO } from '../lib/schema';
import { formatMoney } from '../currencyService';

export default function QuickLogSheet({ open, presetCategoryId, onClose, data, rates, update }) {
    const dialogRef = useRef(null);
    const amountInputRef = useRef(null);

    const activeAccounts = (data.accounts || []).filter((a) => !a.archived);
    const [txType, setTxType] = useState('expense'); // expense | income | transfer
    const [amountStr, setAmountStr] = useState('');
    const [accountId, setAccountId] = useState(activeAccounts[0]?.id || '');
    const [categoryId, setCategoryId] = useState('groceries');
    const [owner, setOwner] = useState('Shared');
    const [date, setDate] = useState(todayISO());
    const [merchant, setMerchant] = useState('');

    useEffect(() => {
        const d = dialogRef.current;
        if (!d) return;
        if (open) {
            setTxType('expense');
            setAmountStr('');
            setMerchant('');
            setDate(todayISO());
            setOwner('Shared');
            const defaultAcc = activeAccounts.find((a) => a.type === 'everyday') || activeAccounts[0];
            if (defaultAcc) setAccountId(defaultAcc.id);
            setCategoryId(presetCategoryId || 'groceries');
            if (!d.open) d.showModal();
            setTimeout(() => amountInputRef.current?.focus(), 40);
        } else if (d.open) {
            d.close();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, presetCategoryId]);

    // Accessible close + Safari light-dismiss fallback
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

    const selectedAccount = activeAccounts.find((a) => a.id === accountId) || activeAccounts[0];
    const currency = selectedAccount?.currency || 'PLN';

    const visibleCategories = (data.categories || []).filter((c) =>
        txType === 'income' ? c.kind === 'income' : txType === 'transfer' ? c.kind === 'transfer' : c.kind === 'expense' && c.id !== 'uncategorized'
    );

    const handleTypeSwitch = (next) => {
        setTxType(next);
        if (next === 'income') setCategoryId('salary');
        else if (next === 'transfer') setCategoryId('transfer');
        else setCategoryId(presetCategoryId || 'groceries');
    };

    const bumpAmount = (delta) => {
        if (delta === 0) {
            setAmountStr('');
            return;
        }
        const curVal = parseFloat(amountStr) || 0;
        setAmountStr(String(curVal + delta));
    };

    const parsed = parseFloat(amountStr.replace(',', '.'));
    const valid = Number.isFinite(parsed) && parsed > 0 && Boolean(selectedAccount);

    const handleSave = (e) => {
        e.preventDefault();
        if (!valid) return;
        const signed = txType === 'income' ? Math.abs(parsed) : -Math.abs(parsed);
        const cat = data.categories.find((c) => c.id === categoryId);
        const tx = normalizeTransaction(
            {
                date,
                accountId: selectedAccount.id,
                amount: signed,
                currency,
                type: txType,
                categoryId: txType === 'transfer' ? 'transfer' : categoryId,
                merchant: merchant.trim() || cat?.label || 'Manual Entry',
                note: '',
                owner,
                needsReview: false,
                source: 'manual',
            },
            rates
        );

        update(
            (draft) => {
                draft.transactions.unshift(tx);
            },
            `Logged ${formatMoney(signed, currency, { sign: true })} (${cat?.emoji || ''} ${cat?.label || txType})`
        );
        onClose();
    };

    const bumps = currency === 'KZT' ? [2000, 5000, 10000, 25000] : [25, 50, 100, 250];

    return (
        <dialog ref={dialogRef} className="sheet" closedby="any" aria-labelledby="quick-log-title">
            <form className="sheet-inner" onSubmit={handleSave}>
                <div className="sheet-head">
                    <h1 id="quick-log-title">Quick Log</h1>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                        <X size={18} />
                    </button>
                </div>

                {/* Type Segmented Switch */}
                <div className="segmented" style={{ width: '100%' }}>
                    {[
                        { id: 'expense', label: 'Expense' },
                        { id: 'income', label: 'Income' },
                        { id: 'transfer', label: 'Transfer' },
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            style={{ flex: 1 }}
                            aria-pressed={txType === t.id}
                            onClick={() => handleTypeSwitch(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                {/* Giant Amount Input + Quick Bump Chips */}
                <div style={{ padding: 14, borderRadius: 16, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <input
                            ref={amountInputRef}
                            type="number"
                            step="0.01"
                            inputMode="decimal"
                            placeholder="0"
                            value={amountStr}
                            onChange={(e) => setAmountStr(e.target.value)}
                            style={{
                                width: '100%',
                                background: 'transparent',
                                border: 'none',
                                outline: 'none',
                                fontSize: '2rem',
                                fontWeight: 800,
                            }}
                            className="num"
                        />
                        <span className="pill" style={{ fontWeight: 800, fontSize: '0.82rem' }}>
                            {currency}
                        </span>
                    </div>
                    <div className="chip-row">
                        {bumps.map((b) => (
                            <button key={b} type="button" className="chip num" onClick={() => bumpAmount(b)}>
                                +{b.toLocaleString('en-US')}
                            </button>
                        ))}
                        <button type="button" className="chip" style={{ marginLeft: 'auto' }} onClick={() => bumpAmount(0)}>
                            Clear
                        </button>
                    </div>
                </div>

                {/* Visual Bank Account Pills */}
                <div className="field" style={{ marginBottom: 0 }}>
                    <span className="label">{txType === 'income' ? 'Received in' : 'Paid from'}</span>
                    <div className="chip-row">
                        {activeAccounts
                            .filter((a) => a.type !== 'property')
                            .map((a) => {
                                const inst = INSTITUTIONS[a.institution] || INSTITUTIONS.other;
                                return (
                                    <button
                                        key={a.id}
                                        type="button"
                                        className="chip"
                                        aria-pressed={accountId === a.id}
                                        onClick={() => setAccountId(a.id)}
                                    >
                                        <span className="bank-badge sm" style={{ background: inst.color }}>
                                            {inst.short}
                                        </span>
                                        {a.name} ({a.currency})
                                    </button>
                                );
                            })}
                    </div>
                </div>

                {/* Visual Emoji Category Grid */}
                {txType !== 'transfer' && (
                    <div className="field" style={{ marginBottom: 0 }}>
                        <span className="label">Category</span>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                            {visibleCategories.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    className="chip"
                                    style={{ justifyContent: 'flex-start', overflow: 'hidden' }}
                                    aria-pressed={categoryId === c.id}
                                    onClick={() => setCategoryId(c.id)}
                                >
                                    <span>{c.emoji}</span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {shortCategoryLabel(c.label)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Merchant, Date, Who */}
                <div className="field-row">
                    <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="ql-merchant">Merchant / Note</label>
                        <input
                            id="ql-merchant"
                            className="input"
                            placeholder="e.g. Biedronka, Kaspi QR…"
                            value={merchant}
                            onChange={(e) => setMerchant(e.target.value)}
                        />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="ql-date">Date</label>
                        <input
                            id="ql-date"
                            type="date"
                            className="input"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                        />
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Who</span>
                    <div className="segmented">
                        {OWNERS.map((o) => (
                            <button key={o} type="button" aria-pressed={owner === o} onClick={() => setOwner(o)}>
                                {o}
                            </button>
                        ))}
                    </div>
                </div>

                <button type="submit" className="btn btn-primary" disabled={!valid} style={{ padding: '12px 16px', fontSize: '0.9rem' }}>
                    Save {txType === 'income' ? 'Income' : txType === 'transfer' ? 'Transfer' : 'Expense'}
                </button>
            </form>
        </dialog>
    );
}
