import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Sparkles, CheckCircle2, SkipForward, Undo2, Trash2, Plus, SlidersHorizontal } from 'lucide-react';
import { formatMoney, fromPLN } from '../currencyService';
import { INSTITUTIONS, OWNERS, shortCategoryLabel, uid } from '../lib/schema';
import { buildMerchantPattern, findSimilarPending, learnMerchantRule, suggestCategoryFromHistory } from '../lib/categorizer';

const HOTKEY_CAT_IDS = [
    'groceries',
    'dining',
    'transport',
    'aya',
    'yernar',
    'housing',
    'health',
    'subscriptions',
    'buffer',
];

export default function WeeklyTriageModal({
    open,
    onClose,
    data,
    rates,
    displayCurrency,
    update,
    undo,
}) {
    const dialogRef = useRef(null);
    const [tab, setTab] = useState('deck'); // 'deck' | 'rules'
    const [skippedIds, setSkippedIds] = useState([]);
    const [selectedOwner, setSelectedOwner] = useState('Shared');
    const [rememberRule, setRememberRule] = useState(true);
    const [applyToSimilar, setApplyToSimilar] = useState(true);
    const [sessionStats, setSessionStats] = useState({ categorized: 0, rulesLearned: 0, totalPLN: 0 });

    // New manual rule form state
    const [ruleKeyword, setRuleKeyword] = useState('');
    const [ruleCatId, setRuleCatId] = useState('groceries');

    const accMap = useMemo(() => new Map((data.accounts || []).map((a) => [a.id, a])), [data.accounts]);
    const catMap = useMemo(() => new Map((data.categories || []).map((c) => [c.id, c])), [data.categories]);

    const fmt = (pln, opts) => formatMoney(fromPLN(pln, displayCurrency, rates), displayCurrency, opts);

    // Queue of transactions awaiting weekly categorization (excluding skipped ones for this pass)
    const allPending = useMemo(
        () =>
            (data.transactions || [])
                .filter((t) => t.needsReview)
                .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
        [data.transactions]
    );

    const queue = useMemo(
        () => allPending.filter((t) => !skippedIds.includes(t.id)),
        [allPending, skippedIds]
    );

    const currentTx = queue[0] || null;

    const similarItems = useMemo(
        () => (currentTx ? findSimilarPending(currentTx, queue) : []),
        [currentTx, queue]
    );

    const suggestedCatId = useMemo(
        () => (currentTx ? suggestCategoryFromHistory(currentTx, data.transactions) : null),
        [currentTx, data.transactions]
    );

    // Ordered quick categories with keyboard numbers 1-9
    const hotkeyCategories = useMemo(() => {
        const ordered = [];
        for (const id of HOTKEY_CAT_IDS) {
            const c = catMap.get(id);
            if (c) ordered.push(c);
        }
        // Append any custom user expense categories
        for (const c of data.categories || []) {
            if (c.kind === 'expense' && c.id !== 'uncategorized' && !HOTKEY_CAT_IDS.includes(c.id)) {
                ordered.push(c);
            }
        }
        return ordered;
    }, [data.categories, catMap]);

    const transferCat = catMap.get('transfer') || { id: 'transfer', emoji: '🔁', label: 'Internal Transfer', kind: 'transfer' };
    const incomeCat = catMap.get('salary') || { id: 'salary', emoji: '💰', label: 'Salary', kind: 'income' };

    useEffect(() => {
        const d = dialogRef.current;
        if (!d) return;
        if (open) {
            setTab('deck');
            setSkippedIds([]);
            setSessionStats({ categorized: 0, rulesLearned: 0, totalPLN: 0 });
            setRememberRule(true);
            setApplyToSimilar(true);
            if (!d.open) d.showModal();
        } else if (d.open) {
            d.close();
        }
    }, [open]);

    // Reset owner selector to current tx owner when moving to a new card
    useEffect(() => {
        if (currentTx) {
            setSelectedOwner(currentTx.owner || 'Shared');
        }
    }, [currentTx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Native dialog cancel + Safari click-outside light dismiss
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

    const applyChoice = useCallback(
        (cat) => {
            if (!currentTx || !cat) return;
            const nextType = cat.kind === 'transfer' ? 'transfer' : cat.kind === 'income' ? 'income' : 'expense';
            const nextOwner =
                cat.owner && cat.owner !== 'Shared' ? cat.owner : selectedOwner || 'Shared';
            const batchIds = new Set([currentTx.id, ...(applyToSimilar ? similarItems.map((s) => s.id) : [])]);
            const batchTotalPLN = [currentTx, ...(applyToSimilar ? similarItems : [])].reduce(
                (s, t) => s + Math.abs(Number(t.amountPLN) || 0),
                0
            );

            let learned = false;
            update((draft) => {
                for (const t of draft.transactions) {
                    if (batchIds.has(t.id)) {
                        t.categoryId = cat.id;
                        t.type = nextType;
                        t.owner = nextOwner;
                        t.needsReview = false;
                    }
                }
                if (rememberRule) {
                    const rule = learnMerchantRule(draft, currentTx.merchant, {
                        categoryId: cat.id,
                        type: nextType,
                        owner: nextOwner,
                    });
                    if (rule) learned = true;
                }
            }, `${cat.emoji} ${shortCategoryLabel(cat.label)} (${batchIds.size} tx)`);

            setSessionStats((prev) => ({
                categorized: prev.categorized + batchIds.size,
                rulesLearned: prev.rulesLearned + (learned ? 1 : 0),
                totalPLN: prev.totalPLN + batchTotalPLN,
            }));
        },
        [currentTx, selectedOwner, applyToSimilar, similarItems, rememberRule, update]
    );

    const handleSkip = useCallback(() => {
        if (!currentTx) return;
        setSkippedIds((prev) => [...prev, currentTx.id]);
    }, [currentTx]);

    // Keyboard speed-triage: 1-9 = category, T = Transfer, I = Income, S = Skip, Z = Undo
    useEffect(() => {
        if (!open || tab !== 'deck') return;
        const onKey = (e) => {
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            const k = e.key.toLowerCase();
            if (k >= '1' && k <= '9') {
                const idx = Number(k) - 1;
                if (hotkeyCategories[idx] && currentTx) {
                    e.preventDefault();
                    applyChoice(hotkeyCategories[idx]);
                }
            } else if (k === 't' && currentTx) {
                e.preventDefault();
                applyChoice(transferCat);
            } else if (k === 'i' && currentTx) {
                e.preventDefault();
                applyChoice(incomeCat);
            } else if (k === 's' && currentTx) {
                e.preventDefault();
                handleSkip();
            } else if (k === 'z') {
                e.preventDefault();
                undo();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, tab, hotkeyCategories, currentTx, applyChoice, transferCat, incomeCat, handleSkip, undo]);

    const addManualRule = (e) => {
        e.preventDefault();
        const kw = ruleKeyword.trim();
        if (!kw) return;
        const cat = catMap.get(ruleCatId);
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        update((draft) => {
            draft.rules.unshift({
                id: `u_${uid()}`,
                pattern: escaped,
                categoryId: ruleCatId,
                type: cat?.kind || 'expense',
            });
        }, `Rule added: "${kw}" → ${cat?.label}`);
        setRuleKeyword('');
    };

    const deleteRule = (id) => {
        update((draft) => {
            draft.rules = draft.rules.filter((r) => r.id !== id);
        }, 'Removed rule');
    };

    const userRules = (data.rules || []).filter((r) => String(r.id).startsWith('u_'));
    const builtinCount = (data.rules || []).length - userRules.length;
    const totalInSession = sessionStats.categorized + queue.length;
    const progressPct = totalInSession > 0 ? Math.round((sessionStats.categorized / totalInSession) * 100) : 100;

    const curAcc = currentTx ? accMap.get(currentTx.accountId) : null;
    const curInst = INSTITUTIONS[curAcc?.institution || 'other'] || INSTITUTIONS.other;
    const learnedPatternPreview = currentTx ? buildMerchantPattern(currentTx.merchant).replace(/\\/g, '') : '';

    return (
        <dialog
            ref={dialogRef}
            className="sheet"
            closedby="any"
            aria-labelledby="triage-modal-title"
            style={{ maxWidth: 'min(580px, calc(100vw - 20px))' }}
        >
            <div className="sheet-inner">
                {/* Header */}
                <div className="sheet-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <h1 id="triage-modal-title">Weekly Categorize</h1>
                        {allPending.length > 0 && (
                            <span className="pill pill-gold num">{queue.length} left</span>
                        )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="segmented">
                            <button type="button" aria-pressed={tab === 'deck'} onClick={() => setTab('deck')}>
                                Focus Deck
                            </button>
                            <button type="button" aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>
                                <SlidersHorizontal size={12} style={{ display: 'inline', marginRight: 4 }} />
                                Rules ({userRules.length})
                            </button>
                        </div>
                        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* ================= TAB 1: FOCUS DECK ================= */}
                {tab === 'deck' && (
                    <>
                        {/* Session Progress Bar */}
                        {totalInSession > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                                    <span className="muted">
                                        {sessionStats.categorized} categorized · {queue.length} remaining
                                    </span>
                                    <span className="num text-emerald" style={{ fontWeight: 700 }}>
                                        {progressPct}%
                                    </span>
                                </div>
                                <div className="progress-track" style={{ height: 6 }}>
                                    <div
                                        className="progress-fill"
                                        style={{ width: `${progressPct}%`, background: 'var(--emerald)' }}
                                    />
                                </div>
                            </div>
                        )}

                        {!currentTx ? (
                            /* INBOX ZERO CELEBRATION */
                            <div
                                style={{
                                    padding: '28px 18px',
                                    borderRadius: 20,
                                    background: 'rgba(52, 211, 153, 0.08)',
                                    border: '1px solid rgba(52, 211, 153, 0.35)',
                                    textAlign: 'center',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: 10,
                                }}
                            >
                                <CheckCircle2 size={38} style={{ color: 'var(--emerald)' }} />
                                <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>Inbox Zero — All Caught Up!</div>
                                <div className="muted" style={{ fontSize: '0.84rem', maxWidth: 380 }}>
                                    {sessionStats.categorized > 0
                                        ? `You categorized ${sessionStats.categorized} transaction${sessionStats.categorized > 1 ? 's' : ''} (${fmt(sessionStats.totalPLN)}) and taught the app ${sessionStats.rulesLearned} new merchant rule${sessionStats.rulesLearned === 1 ? '' : 's'}. Next Sunday will be even faster!`
                                        : 'Every imported transaction is categorized. Drop new bank statements whenever you do your weekly check-in.'}
                                </div>
                                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                                    {skippedIds.length > 0 && (
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSkippedIds([])}>
                                            Review {skippedIds.length} Skipped
                                        </button>
                                    )}
                                    <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
                                        Done
                                    </button>
                                </div>
                            </div>
                        ) : (
                            /* ACTIVE TRANSACTION FOCUS CARD */
                            <>
                                <div
                                    style={{
                                        padding: 18,
                                        borderRadius: 20,
                                        background: 'linear-gradient(160deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%)',
                                        border: '1px solid var(--border-strong)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 12,
                                    }}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <span className="bank-badge sm" style={{ background: curInst.color }}>
                                                {curInst.short}
                                            </span>
                                            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{curAcc?.name || curInst.name}</span>
                                            <span className="faint num" style={{ fontSize: '0.78rem' }}>· {currentTx.date}</span>
                                        </div>
                                        <div className="segmented">
                                            {OWNERS.map((o) => (
                                                <button
                                                    key={o}
                                                    type="button"
                                                    aria-pressed={selectedOwner === o}
                                                    onClick={() => setSelectedOwner(o)}
                                                >
                                                    {o === 'Shared' ? 'Both' : o}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
                                        <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                                            <div style={{ fontSize: '1.15rem', fontWeight: 800, letterSpacing: '-0.02em', wordBreak: 'break-word' }}>
                                                {currentTx.merchant}
                                            </div>
                                            {currentTx.note && currentTx.note !== currentTx.merchant && (
                                                <div className="muted" style={{ fontSize: '0.76rem', marginTop: 3 }}>
                                                    {currentTx.note}
                                                </div>
                                            )}
                                        </div>
                                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                            <div className={`num ${currentTx.amount >= 0 ? 'text-emerald' : ''}`} style={{ fontSize: '1.45rem', fontWeight: 800 }}>
                                                {formatMoney(currentTx.amount, currentTx.currency, { sign: true })}
                                            </div>
                                            {currentTx.currency !== displayCurrency && (
                                                <div className="muted num" style={{ fontSize: '0.76rem' }}>
                                                    ≈ {fmt(currentTx.amountPLN, { sign: true })}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Smart batch + rule toggles */}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                                        {learnedPatternPreview && (
                                            <label className="toggle-label">
                                                <input
                                                    type="checkbox"
                                                    checked={rememberRule}
                                                    onChange={(e) => setRememberRule(e.target.checked)}
                                                />
                                                <span>
                                                    Auto-categorize <strong>&ldquo;{learnedPatternPreview}&rdquo;</strong> in future
                                                </span>
                                            </label>
                                        )}
                                        {similarItems.length > 0 && (
                                            <label className="toggle-label" style={{ color: 'var(--emerald)' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={applyToSimilar}
                                                    onChange={(e) => setApplyToSimilar(e.target.checked)}
                                                />
                                                <span>
                                                    <Sparkles size={12} style={{ display: 'inline', marginRight: 3 }} />
                                                    Apply to +{similarItems.length} similar this week
                                                </span>
                                            </label>
                                        )}
                                    </div>
                                </div>

                                {/* 1-Tap / Hotkey Category Grid */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                                        <span className="muted" style={{ fontWeight: 600 }}>Pick category (or press 1–9 on keyboard)</span>
                                        {suggestedCatId && catMap.get(suggestedCatId) && (
                                            <span className="text-emerald" style={{ fontWeight: 600 }}>
                                                Suggested: {catMap.get(suggestedCatId).emoji} {shortCategoryLabel(catMap.get(suggestedCatId).label)}
                                            </span>
                                        )}
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
                                        {hotkeyCategories.map((cat, idx) => {
                                            const isSuggested = suggestedCatId === cat.id;
                                            return (
                                                <button
                                                    key={cat.id}
                                                    type="button"
                                                    className="chip"
                                                    onClick={() => applyChoice(cat)}
                                                    style={{
                                                        justifyContent: 'space-between',
                                                        padding: '10px 10px',
                                                        borderColor: isSuggested ? 'var(--emerald)' : undefined,
                                                        background: isSuggested ? 'rgba(52, 211, 153, 0.14)' : undefined,
                                                    }}
                                                >
                                                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
                                                        <span>{cat.emoji}</span>
                                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {shortCategoryLabel(cat.label)}
                                                        </span>
                                                    </span>
                                                    {idx < 9 && (
                                                        <kbd
                                                            style={{
                                                                fontSize: '0.68rem',
                                                                padding: '1px 5px',
                                                                borderRadius: 5,
                                                                background: 'rgba(255,255,255,0.08)',
                                                                color: 'var(--text-3)',
                                                                fontFamily: 'ui-monospace, monospace',
                                                            }}
                                                        >
                                                            {idx + 1}
                                                        </kbd>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Secondary Actions: Transfer (T), Income (I), Skip (S), Undo (Z) */}
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', paddingTop: 4 }}>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyChoice(transferCat)}>
                                            🔁 Internal Transfer <span className="faint">(T)</span>
                                        </button>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyChoice(incomeCat)}>
                                            💰 Income <span className="faint">(I)</span>
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={undo} title="Undo last (Z)">
                                            <Undo2 size={13} /> Undo
                                        </button>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={handleSkip} title="Skip for now (S)">
                                            <SkipForward size={13} /> Skip
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </>
                )}

                {/* ================= TAB 2: SIMPLE RULES MANAGER ================= */}
                {tab === 'rules' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                            Rules run automatically every time you import a CSV/PDF statement. You have{' '}
                            <strong>{userRules.length} custom</strong> rules + <strong>{builtinCount} built-in</strong> Polish/Kazakh rules (Biedronka, Lidl, Żabka, Bolt, Magnum, Kaspi QR, IBKR, etc.).
                        </div>

                        <form onSubmit={addManualRule} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
                            <input
                                className="input"
                                placeholder="Merchant keyword (e.g. Starbucks)"
                                value={ruleKeyword}
                                onChange={(e) => setRuleKeyword(e.target.value)}
                            />
                            <select className="select" value={ruleCatId} onChange={(e) => setRuleCatId(e.target.value)}>
                                {(data.categories || []).map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.emoji} {c.label}
                                    </option>
                                ))}
                            </select>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={!ruleKeyword.trim()}>
                                <Plus size={14} /> Add
                            </button>
                        </form>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                            {userRules.length === 0 ? (
                                <div className="muted" style={{ padding: '18px 0', textAlign: 'center', fontSize: '0.8rem' }}>
                                    No custom rules yet — categorize transactions in the Focus Deck with &ldquo;Auto-categorize in future&rdquo; checked and they&apos;ll appear here automatically.
                                </div>
                            ) : (
                                userRules.map((r) => {
                                    const cat = catMap.get(r.categoryId);
                                    return (
                                        <div
                                            key={r.id}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '9px 12px',
                                                borderRadius: 12,
                                                background: 'var(--surface-2)',
                                                border: '1px solid var(--border)',
                                                fontSize: '0.8rem',
                                            }}
                                        >
                                            <span>
                                                Contains <strong>&ldquo;{r.pattern.replace(/\\/g, '')}&rdquo;</strong> →{' '}
                                                <span className="text-emerald">
                                                    {cat?.emoji} {cat?.label || r.categoryId}
                                                </span>
                                            </span>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                style={{ width: 28, height: 28, color: 'var(--rose)' }}
                                                aria-label="Delete rule"
                                                onClick={() => deleteRule(r.id)}
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                )}
            </div>
        </dialog>
    );
}
