import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { parseStatementFile, applyColumnMapping } from '../lib/importers';
import { prepareImportBatch } from '../lib/categorizer';
import { INSTITUTIONS, uid } from '../lib/schema';
import { CURRENCIES, formatMoney } from '../currencyService';

export default function ImportSheet({ open, presetAccountId, onClose, data, rates, update, onSyncIbkr, ibkrSyncing, onOpenTriage }) {
    const dialogRef = useRef(null);
    const fileInputRef = useRef(null);

    const activeAccounts = (data.accounts || []).filter((a) => !a.archived && a.type !== 'property');
    const [dragActive, setDragActive] = useState(false);
    const [parsing, setParsing] = useState(false);
    const [error, setError] = useState('');
    const [fileName, setFileName] = useState('');

    // Parsed result state
    const [parsed, setParsed] = useState(null);
    const [targetAccountId, setTargetAccountId] = useState('');
    const [updateBalance, setUpdateBalance] = useState(true);

    // Column-mapper fallback state
    const [mapDate, setMapDate] = useState('');
    const [mapAmount, setMapAmount] = useState('');
    const [mapMerchant, setMapMerchant] = useState('');
    const [mapCurrency, setMapCurrency] = useState('');

    useEffect(() => {
        const d = dialogRef.current;
        if (!d) return;
        if (open) {
            setError('');
            setParsed(null);
            setFileName('');
            setTargetAccountId(presetAccountId || activeAccounts[0]?.id || '');
            setUpdateBalance(true);
            if (!d.open) d.showModal();
        } else if (d.open) {
            d.close();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, presetAccountId]);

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

    const handleFile = async (file) => {
        if (!file) return;
        setParsing(true);
        setError('');
        setFileName(file.name);
        try {
            const targetAcc = activeAccounts.find((a) => a.id === targetAccountId);
            const res = await parseStatementFile(file, { defaultCurrency: targetAcc?.currency || 'PLN' });
            setParsed(res);

            // Auto-select matching account if user didn't pre-pick one
            if (res.institution && res.institution !== 'other') {
                const matchedAcc = activeAccounts.find((a) => a.institution === res.institution);
                if (matchedAcc) setTargetAccountId(matchedAcc.id);
            }

            if (res.needsMapping && res.headers?.length) {
                setMapDate(res.headers[0] || '');
                setMapAmount(res.headers[1] || '');
                setMapMerchant(res.headers[2] || res.headers[0] || '');
                setMapCurrency('');
            }
        } catch (e) {
            setError(e.message || 'Could not parse file. Try CSV, XLSX, PDF, or IBKR XML.');
            setParsed(null);
        } finally {
            setParsing(false);
        }
    };

    const resolvedRawRows = (() => {
        if (!parsed) return [];
        if (parsed.needsMapping) {
            const targetAcc = activeAccounts.find((a) => a.id === targetAccountId);
            return applyColumnMapping(parsed.rawObjects || [], {
                dateCol: mapDate,
                amountCol: mapAmount,
                merchantCol: mapMerchant,
                currencyCol: mapCurrency,
                defaultCurrency: targetAcc?.currency || 'PLN',
            });
        }
        return parsed.transactions || [];
    })();

    const previewBatch =
        parsed && targetAccountId
            ? prepareImportBatch({
                  rawRows: resolvedRawRows,
                  accountId: targetAccountId,
                  source: parsed.institution || 'csv',
                  existingTransactions: data.transactions || [],
                  rules: data.rules || [],
                  rates,
              })
            : null;

    const commitImport = () => {
        if (!previewBatch || !targetAccountId) return;
        const acc = activeAccounts.find((a) => a.id === targetAccountId);
        const nowISO = new Date().toISOString();

        update(
            (draft) => {
                for (const tx of previewBatch.transactions) {
                    draft.transactions.push(tx);
                }
                const target = draft.accounts.find((a) => a.id === targetAccountId);
                if (target) target.lastImportedAt = nowISO;

                if (updateBalance && parsed?.endingBalance && Number.isFinite(parsed.endingBalance.amount)) {
                    draft.balances.push({
                        id: uid(),
                        accountId: targetAccountId,
                        amount: parsed.endingBalance.amount,
                        at: nowISO,
                        note: `Statement import (${fileName})`,
                    });
                }
            },
            `Imported ${previewBatch.transactions.length} tx into ${acc?.name || 'account'}${
                previewBatch.skippedDuplicates > 0 ? ` (${previewBatch.skippedDuplicates} duplicates skipped)` : ''
            }`
        );
        const hasNeedsReview = previewBatch.needsReviewCount > 0;
        onClose();
        if (hasNeedsReview && onOpenTriage) {
            setTimeout(() => onOpenTriage(), 120);
        }
    };

    const ibkrAcc = activeAccounts.find((a) => a.institution === 'ibkr');
    const hasIbkrConfig = Boolean(data.settings?.ibkrToken && data.settings?.ibkrQueryId);

    return (
        <dialog ref={dialogRef} className="sheet" closedby="any" aria-labelledby="import-sheet-title" style={{ maxWidth: 'min(580px, calc(100vw - 20px))' }}>
            <div className="sheet-inner">
                <div className="sheet-head">
                    <h1 id="import-sheet-title">Import Bank Statement</h1>
                    <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                        <X size={18} />
                    </button>
                </div>

                {/* Dropzone */}
                <div
                    className={`dropzone ${dragActive ? 'active' : ''}`}
                    onDragOver={(e) => {
                        e.preventDefault();
                        setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setDragActive(false);
                        handleFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls,.pdf,.xml,.txt"
                        hidden
                        onChange={(e) => handleFile(e.target.files?.[0])}
                    />
                    <Upload size={24} style={{ color: 'var(--emerald)', margin: '0 auto 8px' }} />
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        {parsing ? 'Parsing locally in your browser…' : fileName || 'Drop statement file or click to browse'}
                    </div>
                    <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                        Supports PKO BP (.csv), Millennium (.csv), Pekao (.csv), Kaspi (.pdf / .csv / .xlsx), Freedom (.xlsx / .pdf), IBKR (.xml / .csv).
                        <br />
                        Files never leave your device.
                    </div>
                </div>

                {hasIbkrConfig && ibkrAcc && !parsed && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: '0.8rem' }}>
                            <strong>IBKR Flex Web Service</strong>
                            <div className="muted" style={{ fontSize: '0.74rem' }}>1-click pull of positions, NAV & dividends</div>
                        </div>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={ibkrSyncing}
                            onClick={() => {
                                onClose();
                                onSyncIbkr(ibkrAcc.id);
                            }}
                        >
                            <RefreshCw size={13} /> {ibkrSyncing ? 'Syncing…' : 'Sync IBKR Now'}
                        </button>
                    </div>
                )}

                {error && (
                    <div style={{ padding: 12, borderRadius: 12, background: 'rgba(251, 113, 133, 0.14)', border: '1px solid rgba(251, 113, 133, 0.35)', color: 'var(--rose)', fontSize: '0.8rem', display: 'flex', gap: 8, alignItems: 'center' }}>
                        <AlertTriangle size={16} />
                        <span>{error}</span>
                    </div>
                )}

                {parsed && (
                    <>
                        {/* Target Account & Detected Bank */}
                        <div className="field-row">
                            <div className="field" style={{ marginBottom: 0 }}>
                                <label htmlFor="imp-account">Import into account</label>
                                <select
                                    id="imp-account"
                                    className="select"
                                    value={targetAccountId}
                                    onChange={(e) => setTargetAccountId(e.target.value)}
                                >
                                    {activeAccounts.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name} ({a.currency})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="field" style={{ marginBottom: 0 }}>
                                <span className="label">Detected format</span>
                                <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span
                                        className="bank-badge sm"
                                        style={{ background: (INSTITUTIONS[parsed.institution] || INSTITUTIONS.other).color }}
                                    >
                                        {(INSTITUTIONS[parsed.institution] || INSTITUTIONS.other).short}
                                    </span>
                                    <span>{(INSTITUTIONS[parsed.institution] || INSTITUTIONS.other).name}</span>
                                </div>
                            </div>
                        </div>

                        {/* Interactive Column-Mapper Fallback */}
                        {parsed.needsMapping && (
                            <div style={{ padding: 14, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>Map CSV Columns</div>
                                <div className="field-row">
                                    <div className="field" style={{ marginBottom: 0 }}>
                                        <label>Date column</label>
                                        <select className="select" value={mapDate} onChange={(e) => setMapDate(e.target.value)}>
                                            {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                    <div className="field" style={{ marginBottom: 0 }}>
                                        <label>Amount column</label>
                                        <select className="select" value={mapAmount} onChange={(e) => setMapAmount(e.target.value)}>
                                            {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div className="field-row">
                                    <div className="field" style={{ marginBottom: 0 }}>
                                        <label>Description / Merchant</label>
                                        <select className="select" value={mapMerchant} onChange={(e) => setMapMerchant(e.target.value)}>
                                            {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                    <div className="field" style={{ marginBottom: 0 }}>
                                        <label>Currency (optional)</label>
                                        <select className="select" value={mapCurrency} onChange={(e) => setMapCurrency(e.target.value)}>
                                            <option value="">Use account currency ({CURRENCIES.join('/')})</option>
                                            {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Preview Summary */}
                        {previewBatch && (
                            <div style={{ padding: 14, borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                                    <span className="pill pill-emerald">
                                        <CheckCircle2 size={13} /> {previewBatch.transactions.length} new transactions
                                    </span>
                                    {previewBatch.skippedDuplicates > 0 && (
                                        <span className="pill">{previewBatch.skippedDuplicates} duplicates skipped</span>
                                    )}
                                    {previewBatch.needsReviewCount > 0 && (
                                        <span className="pill pill-gold">{previewBatch.needsReviewCount} to review in Inbox</span>
                                    )}
                                </div>

                                {parsed.endingBalance && (
                                    <label className="toggle-label">
                                        <input type="checkbox" checked={updateBalance} onChange={(e) => setUpdateBalance(e.target.checked)} />
                                        <span>
                                            Also update account balance to{' '}
                                            <strong className="num">
                                                {formatMoney(parsed.endingBalance.amount, parsed.endingBalance.currency)}
                                            </strong>
                                        </span>
                                    </label>
                                )}

                                {previewBatch.transactions.length > 0 && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                                        {previewBatch.transactions.slice(0, 5).map((t) => (
                                            <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.78rem' }}>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    <span className="faint num">{t.date}</span> · {t.merchant}
                                                </span>
                                                <strong className={`num ${t.amount >= 0 ? 'text-emerald' : ''}`}>
                                                    {formatMoney(t.amount, t.currency, { sign: true })}
                                                </strong>
                                            </div>
                                        ))}
                                        {previewBatch.transactions.length > 5 && (
                                            <div className="faint" style={{ fontSize: '0.74rem' }}>
                                                + {previewBatch.transactions.length - 5} more rows…
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="sheet-actions">
                            <button type="button" className="btn btn-secondary" onClick={() => setParsed(null)}>
                                Choose another file
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={!previewBatch || (previewBatch.transactions.length === 0 && !parsed.endingBalance)}
                                onClick={commitImport}
                            >
                                Import {previewBatch?.transactions.length || 0} Transactions
                            </button>
                        </div>
                    </>
                )}
            </div>
        </dialog>
    );
}
