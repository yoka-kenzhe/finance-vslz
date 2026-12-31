import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import { useStore, fetchIbkrFlexViaProxy, getConfiguredScriptUrl } from './db';
import { getRates } from './currencyService';
import { monthKey, uid } from './lib/schema';
import { summarizeMonth, shiftMonth } from './lib/analytics';
import { parseIbkrFlexXml } from './lib/importers';
import { prepareImportBatch } from './lib/categorizer';

import AppShell from './components/AppShell';
import TodayView from './components/TodayView';
import ActivityView from './components/ActivityView';
import AccountsView from './components/AccountsView';
import InsightsView from './components/InsightsView';
import PlanView from './components/PlanView';
import UsView from './components/UsView';
import QuickLogSheet from './components/QuickLogSheet';
import ImportSheet from './components/ImportSheet';
import EditSheet from './components/EditSheet';
import SettingsSheet from './components/SettingsSheet';
import WeeklyTriageModal from './components/WeeklyTriageModal';

export default function App() {
    const { data, sync, cloudMode, update, replaceAll, forceCloudSync, toast, setToast, undo } = useStore();
    const [rates, setRates] = useState(null);
    const [activeView, setActiveView] = useState('home'); // home | activity | accounts | insights | plan
    const [selectedMonth, setSelectedMonth] = useState(() => monthKey());

    const [quickLog, setQuickLog] = useState({ open: false, categoryId: null });
    const [importModal, setImportModal] = useState({ open: false, accountId: null });
    const [editTarget, setEditTarget] = useState(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [triageOpen, setTriageOpen] = useState(false);
    const [ibkrSyncing, setIbkrSyncing] = useState(false);

    useEffect(() => {
        getRates().then(setRates);
    }, []);

    // Auto-dismiss toast after 4.5s
    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 4500);
        return () => clearTimeout(t);
    }, [toast, setToast]);

    // Global keyboard shortcut: 'N' opens Quick Log
    useEffect(() => {
        const onKey = (e) => {
            if (
                e.key.toLowerCase() === 'n' &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
            ) {
                e.preventDefault();
                setQuickLog({ open: true, categoryId: null });
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const openQuickLog = useCallback((categoryId = null) => {
        setQuickLog({ open: true, categoryId });
    }, []);

    const closeQuickLog = useCallback(() => {
        setQuickLog({ open: false, categoryId: null });
    }, []);

    const openImport = useCallback((accountId = null) => {
        setImportModal({ open: true, accountId });
    }, []);

    const closeImport = useCallback(() => {
        setImportModal({ open: false, accountId: null });
    }, []);

    const closeEdit = useCallback(() => setEditTarget(null), []);

    const handleChangeView = useCallback((nextView) => {
        setActiveView(nextView);
        window.scrollTo({ top: 0, behavior: 'instant' });
    }, []);

    const handleCurrencyChange = useCallback(
        (cur) => {
            update((draft) => {
                draft.settings.currency = cur;
            });
        },
        [update]
    );

    const handleSyncIbkr = useCallback(
        async (accountId) => {
            if (!data || !rates) return;
            const token = data.settings?.ibkrToken;
            const queryId = data.settings?.ibkrQueryId;
            const scriptUrl = getConfiguredScriptUrl(data);
            if (!token || !queryId) {
                setSettingsOpen(true);
                return;
            }
            setIbkrSyncing(true);
            try {
                const res = await fetchIbkrFlexViaProxy(scriptUrl, token, queryId);
                const parsed = parseIbkrFlexXml(res.xml);
                const batch = prepareImportBatch({
                    rawRows: parsed.transactions,
                    accountId,
                    source: 'ibkr',
                    existingTransactions: data.transactions || [],
                    rules: data.rules || [],
                    rates,
                });
                const nowISO = new Date().toISOString();
                update(
                    (draft) => {
                        for (const tx of batch.transactions) draft.transactions.push(tx);
                        const acc = draft.accounts.find((a) => a.id === accountId);
                        if (acc) acc.lastImportedAt = nowISO;
                        if (parsed.endingBalance) {
                            draft.balances.push({
                                id: uid(),
                                accountId,
                                amount: parsed.endingBalance.amount,
                                at: nowISO,
                                note: 'IBKR Flex Web Service Sync',
                            });
                        }
                    },
                    `IBKR synced: ${batch.transactions.length} new tx`
                );
            } catch (e) {
                setToast({ id: Date.now(), message: `IBKR Sync error: ${e.message}`, noUndo: true });
            } finally {
                setIbkrSyncing(false);
            }
        },
        [data, rates, update, setToast]
    );

    const displayCurrency = data?.settings?.currency || 'PLN';

    const summary = useMemo(() => {
        if (!data || !rates) return null;
        return summarizeMonth(data, rates, selectedMonth);
    }, [data, rates, selectedMonth]);

    if (!data || !rates || !summary) {
        return (
            <div className="loader">
                <div className="loader-ring" />
                <div style={{ fontWeight: 600 }}>Loading Family Finance Hub…</div>
            </div>
        );
    }

    return (
        <>
            <AppShell
                activeView={activeView}
                onChangeView={handleChangeView}
                selectedMonth={selectedMonth}
                onShiftMonth={(delta) => setSelectedMonth((m) => shiftMonth(m, delta))}
                displayCurrency={displayCurrency}
                onChangeCurrency={handleCurrencyChange}
                sync={sync}
                cloudMode={cloudMode}
                inboxCount={summary.inboxCount}
                accounts={summary.accounts}
                onOpenQuickLog={openQuickLog}
                onOpenImport={openImport}
                onOpenSettings={() => setSettingsOpen(true)}
            >
                <AnimatePresence mode="wait">
                    {activeView === 'home' && (
                        <motion.div
                            key="home"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                        >
                            <TodayView
                                data={data}
                                summary={summary}
                                rates={rates}
                                displayCurrency={displayCurrency}
                                onChangeView={handleChangeView}
                                onOpenQuickLog={openQuickLog}
                                onOpenImport={openImport}
                                onOpenTriage={() => setTriageOpen(true)}
                                onEdit={setEditTarget}
                                update={update}
                            />
                        </motion.div>
                    )}

                    {activeView === 'us' && (
                        <motion.div
                            key="us"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                        >
                            <UsView
                                data={data}
                                summary={summary}
                                rates={rates}
                                displayCurrency={displayCurrency}
                                onChangeView={handleChangeView}
                                onEdit={setEditTarget}
                                update={update}
                            />
                        </motion.div>
                    )}

                    {activeView === 'activity' && (
                        <motion.div
                            key="activity"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                        >
                            <ActivityView
                                data={data}
                                summary={summary}
                                rates={rates}
                                displayCurrency={displayCurrency}
                                onOpenImport={openImport}
                                onOpenTriage={() => setTriageOpen(true)}
                                onEdit={setEditTarget}
                                update={update}
                            />
                        </motion.div>
                    )}

                    {activeView === 'accounts' && (
                        <motion.div
                            key="accounts"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                        >
                            <AccountsView
                                data={data}
                                summary={summary}
                                rates={rates}
                                displayCurrency={displayCurrency}
                                onEdit={setEditTarget}
                                onOpenImport={openImport}
                                onSyncIbkr={handleSyncIbkr}
                                ibkrSyncing={ibkrSyncing}
                                update={update}
                            />
                        </motion.div>
                    )}

                    {activeView === 'insights' && (
                        <motion.div
                            key="insights"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                        >
                            <InsightsView
                                data={data}
                                summary={summary}
                                rates={rates}
                                displayCurrency={displayCurrency}
                            />
                        </motion.div>
                    )}

                    {activeView === 'plan' && (
                        <motion.div
                            key="plan"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
                        >
                            <PlanView
                                data={data}
                                rates={rates}
                                displayCurrency={displayCurrency}
                                onEdit={setEditTarget}
                                update={update}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>
            </AppShell>

            <QuickLogSheet
                open={quickLog.open}
                presetCategoryId={quickLog.categoryId}
                onClose={closeQuickLog}
                data={data}
                rates={rates}
                update={update}
            />

            <ImportSheet
                open={importModal.open}
                presetAccountId={importModal.accountId}
                onClose={closeImport}
                data={data}
                rates={rates}
                update={update}
                onSyncIbkr={handleSyncIbkr}
                ibkrSyncing={ibkrSyncing}
                onOpenTriage={() => setTriageOpen(true)}
            />

            <WeeklyTriageModal
                open={triageOpen}
                onClose={() => setTriageOpen(false)}
                data={data}
                rates={rates}
                displayCurrency={displayCurrency}
                update={update}
                undo={undo}
            />

            <EditSheet
                target={editTarget}
                onClose={closeEdit}
                data={data}
                rates={rates}
                update={update}
            />

            <SettingsSheet
                open={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                data={data}
                rates={rates}
                cloudMode={cloudMode}
                update={update}
                replaceAll={replaceAll}
                forceCloudSync={forceCloudSync}
            />

            {/* Undo Toast */}
            <AnimatePresence>
                {toast && (
                    <motion.div
                        className="toast"
                        initial={{ opacity: 0, y: 18, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 12, scale: 0.96 }}
                    >
                        <span>{toast.message}</span>
                        {!toast.noUndo && (
                            <button type="button" onClick={undo}>
                                Undo
                            </button>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
