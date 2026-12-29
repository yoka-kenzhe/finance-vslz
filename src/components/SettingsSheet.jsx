import React, { useEffect, useRef, useState } from 'react';
import { X, Download, Upload, RefreshCw, Sparkles } from 'lucide-react';
import { CURRENCIES } from '../currencyService';
import { DEFAULT_GOOGLE_SCRIPT_URL } from '../db';
import { normalizeTransaction } from '../lib/schema';

export default function SettingsSheet({
    open,
    onClose,
    data,
    rates,
    cloudMode,
    update,
    replaceAll,
    forceCloudSync,
}) {
    const dialogRef = useRef(null);
    const restoreRef = useRef(null);

    const [goalTitle, setGoalTitle] = useState('');
    const [goalUSD, setGoalUSD] = useState(120000);
    const [deadline, setDeadline] = useState('2027-12-31');
    const [currency, setCurrency] = useState('PLN');
    const [expectedIncomePLN, setExpectedIncomePLN] = useState(34500);
    const [googleScriptUrl, setGoogleScriptUrl] = useState('');
    const [ibkrQueryId, setIbkrQueryId] = useState('');
    const [ibkrToken, setIbkrToken] = useState('');

    useEffect(() => {
        const d = dialogRef.current;
        if (!d) return;
        if (open) {
            setGoalTitle(data.goal?.title || '2027 Family Wealth Goal');
            setGoalUSD(data.goal?.amountUSD || 120000);
            setDeadline(data.goal?.deadline || '2027-12-31');
            setCurrency(data.settings?.currency || 'PLN');
            setExpectedIncomePLN(data.settings?.expectedIncomePLN || 34500);
            setGoogleScriptUrl(data.settings?.googleScriptUrl || '');
            setIbkrQueryId(data.settings?.ibkrQueryId || '');
            setIbkrToken(data.settings?.ibkrToken || '');
            if (!d.open) d.showModal();
        } else if (d.open) {
            d.close();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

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

    const handleSave = (e) => {
        e.preventDefault();
        update(
            (draft) => {
                draft.goal.title = goalTitle.trim() || '2027 Family Wealth Goal';
                draft.goal.amountUSD = Number(goalUSD) || 120000;
                draft.goal.deadline = deadline || '2027-12-31';
                draft.settings.currency = currency;
                draft.settings.expectedIncomePLN = Number(expectedIncomePLN) || 34500;
                draft.settings.googleScriptUrl = googleScriptUrl.trim();
                draft.settings.ibkrQueryId = ibkrQueryId.trim();
                draft.settings.ibkrToken = ibkrToken.trim();
            },
            'Settings saved'
        );
        onClose();
    };

    const exportJsonBackup = () => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `family-finance-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleRestoreFile = async (file) => {
        if (!file) return;
        try {
            const text = await file.text();
            const json = JSON.parse(text);
            replaceAll(json, 'Backup restored successfully');
            onClose();
        } catch {
            alert('Invalid JSON backup file.');
        }
    };

    /** Populate realistic sample transactions for the current month so users can explore Insights & Inbox right away. */
    const loadSampleTransactions = () => {
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const accFor = (inst) => data.accounts.find((a) => !a.archived && a.institution === inst)?.id || data.accounts[0]?.id;
        const samples = [
            { date: `${ym}-02`, accountId: accFor('pko'), amount: 21500, currency: 'PLN', type: 'income', categoryId: 'salary', merchant: 'Salary · Yernar', owner: 'Yernar' },
            { date: `${ym}-02`, accountId: accFor('millennium'), amount: 12800, currency: 'PLN', type: 'income', categoryId: 'salary', merchant: 'Salary · Aya', owner: 'Aya' },
            { date: `${ym}-03`, accountId: accFor('ibkr'), amount: 185, currency: 'USD', type: 'income', categoryId: 'dividends', merchant: 'IBKR Dividend (VWRA)', owner: 'Shared' },
            { date: `${ym}-05`, accountId: accFor('pko'), amount: -4600, currency: 'PLN', type: 'expense', categoryId: 'housing', merchant: 'Apartment Rent', owner: 'Shared' },
            { date: `${ym}-06`, accountId: accFor('millennium'), amount: -412, currency: 'PLN', type: 'expense', categoryId: 'groceries', merchant: 'Lidl Polska', owner: 'Shared' },
            { date: `${ym}-08`, accountId: accFor('pko'), amount: -12000, currency: 'PLN', type: 'transfer', categoryId: 'transfer', merchant: 'Wire to Shared IBKR', owner: 'Shared' },
            { date: `${ym}-09`, accountId: accFor('millennium'), amount: -640, currency: 'PLN', type: 'expense', categoryId: 'aya', merchant: 'Zara Home Warsaw', owner: 'Aya' },
            { date: `${ym}-10`, accountId: accFor('kaspi'), amount: -18500, currency: 'KZT', type: 'expense', categoryId: 'dining', merchant: 'Coffee Boom (Kaspi QR)', owner: 'Aya' },
            { date: `${ym}-11`, accountId: accFor('freedom'), amount: -145, currency: 'USD', type: 'expense', categoryId: 'yernar', merchant: 'Keychron Keyboard', owner: 'Yernar' },
            { date: `${ym}-12`, accountId: accFor('pekao'), amount: -195, currency: 'PLN', type: 'expense', categoryId: 'subscriptions', merchant: 'iCloud + Spotify + Gym', owner: 'Shared' },
            { date: `${ym}-13`, accountId: accFor('millennium'), amount: -248, currency: 'PLN', type: 'expense', categoryId: 'groceries', merchant: 'Biedronka #4421', owner: 'Shared' },
            { date: `${ym}-14`, accountId: accFor('kaspi'), amount: -38500, currency: 'KZT', type: 'expense', categoryId: 'uncategorized', merchant: 'MAGNUM CASH & CARRY ASTANA', owner: 'Shared', needsReview: true },
            { date: `${ym}-14`, accountId: accFor('pko'), amount: -285, currency: 'PLN', type: 'expense', categoryId: 'uncategorized', merchant: 'ORLEN WARSAW #118', owner: 'Yernar', needsReview: true },
        ];

        update((draft) => {
            const existing = new Set(draft.transactions.map((t) => t.fingerprint));
            for (const s of samples) {
                const norm = normalizeTransaction({ ...s, source: 'sample' }, rates);
                if (!existing.has(norm.fingerprint)) {
                    draft.transactions.push(norm);
                    existing.add(norm.fingerprint);
                }
            }
        }, 'Loaded sample family transactions (Undo available)');
        onClose();
    };

    const hasSampleData = (data.transactions || []).some((t) => t.source === 'sample');

    const clearSampleTransactions = () => {
        update((draft) => {
            draft.transactions = draft.transactions.filter((t) => t.source !== 'sample');
        }, 'Cleared sample transactions');
        onClose();
    };

    return (
        <dialog ref={dialogRef} className="sheet" closedby="any" aria-labelledby="settings-title" style={{ maxWidth: 'min(540px, calc(100vw - 20px))' }}>
            <form className="sheet-inner" onSubmit={handleSave}>
                <div className="sheet-head">
                    <h1 id="settings-title">Settings & Sync</h1>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                        <X size={18} />
                    </button>
                </div>

                {/* Goal & Planning Baseline */}
                <div className="field">
                    <label htmlFor="st-title">2027 Goal Name</label>
                    <input id="st-title" className="input" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} />
                </div>

                <div className="field-row">
                    <div className="field">
                        <label htmlFor="st-goal">Goal Target (USD)</label>
                        <input id="st-goal" type="number" className="input num" value={goalUSD} onChange={(e) => setGoalUSD(e.target.value)} />
                    </div>
                    <div className="field">
                        <label htmlFor="st-deadline">Deadline</label>
                        <input id="st-deadline" type="date" className="input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
                    </div>
                </div>

                <div className="field-row">
                    <div className="field">
                        <label htmlFor="st-income">Expected Monthly Income (PLN)</label>
                        <input id="st-income" type="number" className="input num" value={expectedIncomePLN} onChange={(e) => setExpectedIncomePLN(e.target.value)} />
                    </div>
                    <div className="field">
                        <span className="label">Default Currency</span>
                        <div className="segmented" style={{ width: '100%' }}>
                            {CURRENCIES.map((c) => (
                                <button key={c} type="button" style={{ flex: 1 }} aria-pressed={currency === c} onClick={() => setCurrency(c)}>
                                    {c}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Cloud Sync (Google Sheets v3) */}
                <div style={{ padding: 14, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Google Sheets Cloud Sync</strong>
                        <span className={`pill ${cloudMode === 'v3' ? 'pill-emerald' : 'pill-gold'}`}>
                            {cloudMode === 'v3' ? 'v3 Multi-Tab ✓' : cloudMode === 'v2_legacy' ? 'Legacy A1 Mode' : 'Local Only'}
                        </span>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                        <label htmlFor="st-gas">Apps Script Web App URL (leave blank for default, or type &ldquo;disabled&rdquo;)</label>
                        <input
                            id="st-gas"
                            className="input"
                            placeholder={DEFAULT_GOOGLE_SCRIPT_URL}
                            value={googleScriptUrl}
                            onChange={(e) => setGoogleScriptUrl(e.target.value)}
                        />
                    </div>
                    {cloudMode === 'v2_legacy' && (
                        <div className="muted" style={{ fontSize: '0.74rem' }}>
                            Tip: Paste the v3 script from <code>GOOGLE_SHEETS_SETUP.md</code> into your Sheet to sync unlimited transactions across phones without the 50k cell limit.
                        </div>
                    )}
                    <button type="button" className="btn btn-secondary btn-sm" onClick={forceCloudSync}>
                        <RefreshCw size={13} /> Sync Now
                    </button>
                </div>

                {/* Optional IBKR Flex Web Service */}
                <div style={{ padding: 14, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <strong style={{ fontSize: '0.84rem' }}>Optional: IBKR Flex Web Service (Read-Only)</strong>
                    <div className="field-row">
                        <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="st-ibkr-q">Flex Query ID</label>
                            <input id="st-ibkr-q" className="input num" placeholder="e.g. 987654" value={ibkrQueryId} onChange={(e) => setIbkrQueryId(e.target.value)} />
                        </div>
                        <div className="field" style={{ marginBottom: 0 }}>
                            <label htmlFor="st-ibkr-t">Flex Token</label>
                            <input id="st-ibkr-t" type="password" className="input" placeholder="Stored locally" value={ibkrToken} onChange={(e) => setIbkrToken(e.target.value)} />
                        </div>
                    </div>
                </div>

                {/* Backup & Sample Data */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={exportJsonBackup}>
                        <Download size={13} /> Export JSON Backup
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => restoreRef.current?.click()}>
                        <Upload size={13} /> Restore Backup
                    </button>
                    <input
                        ref={restoreRef}
                        type="file"
                        accept=".json"
                        hidden
                        onChange={(e) => handleRestoreFile(e.target.files?.[0])}
                    />
                    <button type="button" className="btn btn-secondary btn-sm" onClick={loadSampleTransactions}>
                        <Sparkles size={13} /> Load Sample Data
                    </button>
                    {hasSampleData && (
                        <button type="button" className="btn btn-danger btn-sm" onClick={clearSampleTransactions}>
                            Clear Sample Data
                        </button>
                    )}
                </div>

                <div className="sheet-actions">
                    <button type="submit" className="btn btn-primary">
                        Save Settings
                    </button>
                </div>
            </form>
        </dialog>
    );
}
