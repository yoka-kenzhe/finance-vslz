// Local-first IndexedDB store + multi-tab Google Sheets v3 cloud sync (with legacy v2 fallback).
import { useCallback, useEffect, useRef, useState } from 'react';
import { openDB } from 'idb';
import { migrateToV3, seedDataV3 } from './lib/schema';

// Default Google Apps Script URL (can be overridden in Settings)
export const DEFAULT_GOOGLE_SCRIPT_URL =
    'https://script.google.com/macros/s/AKfycbxyaws3mkMoeKBa9U3opQ29RXfhOjNY7bSgdcoU_79CX6Ylo609WN_FDjhivqvKlD7xWA/exec';

const IDB_NAME = 'family_finance_hub';
const IDB_STORE = 'documents';
const IDB_KEY = 'main_v3';
const LEGACY_LS_KEY = 'finance_app_data';
const SCRIPT_URL_KEY = 'finance_hub_script_url';
const SAVE_DEBOUNCE_MS = 1000;

let dbPromise = null;
function getDB() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!dbPromise) {
        dbPromise = openDB(IDB_NAME, 1, {
            upgrade(db) {
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE);
                }
            },
        }).catch((err) => {
            console.warn('IndexedDB unavailable, falling back to localStorage:', err);
            return null;
        });
    }
    return dbPromise;
}

async function readLocalDoc() {
    try {
        const db = await getDB();
        if (db) {
            const doc = await db.get(IDB_STORE, IDB_KEY);
            if (doc) return migrateToV3(doc);
        }
    } catch (e) {
        console.warn('IDB read failed:', e);
    }
    try {
        const legacy = localStorage.getItem(LEGACY_LS_KEY);
        if (legacy) {
            const migrated = migrateToV3(JSON.parse(legacy));
            await writeLocalDoc(migrated);
            return migrated;
        }
    } catch (e) {
        console.warn('localStorage read failed:', e);
    }
    return null;
}

async function writeLocalDoc(doc) {
    try {
        const db = await getDB();
        if (db) {
            await db.put(IDB_STORE, doc, IDB_KEY);
            return;
        }
    } catch (e) {
        console.warn('IDB write failed:', e);
    }
    try {
        localStorage.setItem(LEGACY_LS_KEY, JSON.stringify(doc));
    } catch (e) {
        console.warn('localStorage write failed:', e);
    }
}

export function getConfiguredScriptUrl(doc) {
    const custom = doc?.settings?.googleScriptUrl?.trim() || localStorage.getItem(SCRIPT_URL_KEY)?.trim();
    if (custom === 'disabled') return null;
    return custom || DEFAULT_GOOGLE_SCRIPT_URL;
}

/**
 * Loads from Apps Script v3 (multi-tab: Meta, Transactions, Balances, Planned).
 * Automatically falls back to legacy v2 `action=load` if Apps Script hasn't been upgraded yet.
 */
async function loadCloud(scriptUrl) {
    if (!scriptUrl) return { doc: null, mode: 'local' };

    // Try v3 multi-tab endpoint first
    try {
        const resV3 = await fetch(`${scriptUrl}?action=load_v3`);
        if (resV3.ok) {
            const json = await resV3.json();
            if (json && !json.error && json.version === 3) {
                return { doc: migrateToV3(json), mode: 'v3' };
            }
        }
    } catch {
        // fall through to v2
    }

    // Legacy v2 single-cell fallback
    const res = await fetch(`${scriptUrl}?action=load`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json?.error) throw new Error(json.error);
    return { doc: migrateToV3(json), mode: 'v2_legacy' };
}

/**
 * Saves to Apps Script v3 (multi-tab). If the deployed script is still v1/v2,
 * gracefully degrades by saving compact metadata + balances + planned to A1
 * while keeping unlimited transactions safely in IndexedDB.
 */
async function saveCloud(scriptUrl, doc) {
    if (!scriptUrl) return 'local';

    const bodyV3 = new URLSearchParams({
        action: 'save_v3',
        data: JSON.stringify(doc),
    });
    const resV3 = await fetch(scriptUrl, { method: 'POST', body: bodyV3 });
    if (resV3.ok) {
        const json = await resV3.json().catch(() => ({}));
        if (json?.success && json?.version === 3) return 'v3';
    }

    // Graceful legacy fallback: trim transactions if total exceeds Google Sheets' 48k cell safety limit
    let payload = JSON.stringify(doc);
    if (payload.length > 46000) {
        const compactDoc = {
            ...doc,
            transactions: doc.transactions.slice(0, 60),
            _transactionsTruncatedInLegacySheet: true,
        };
        payload = JSON.stringify(compactDoc);
    }
    const bodyLegacy = new URLSearchParams({ action: 'save', data: payload });
    const resLegacy = await fetch(scriptUrl, { method: 'POST', body: bodyLegacy });
    if (!resLegacy.ok) throw new Error(`HTTP ${resLegacy.status}`);
    const jsonLegacy = await resLegacy.json().catch(() => ({}));
    if (jsonLegacy?.error) throw new Error(jsonLegacy.error);
    return 'v2_legacy';
}

/** Optional 1-click IBKR Flex Web Service pull via Apps Script v3 proxy. */
export async function fetchIbkrFlexViaProxy(scriptUrl, token, queryId) {
    if (!scriptUrl) throw new Error('Google Apps Script URL is required as CORS proxy for live IBKR sync.');
    const body = new URLSearchParams({ action: 'sync_ibkr', token, queryId });
    const res = await fetch(scriptUrl, { method: 'POST', body });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json?.error) throw new Error(json.error);
    return json; // { xml: string }
}

/**
 * Main React hook managing local-first IndexedDB state, cloud sync status, and undo toasts.
 */
export function useStore() {
    const [data, setData] = useState(null);
    const [sync, setSync] = useState('syncing'); // syncing | synced | saving | offline | local
    const [cloudMode, setCloudMode] = useState('unknown'); // v3 | v2_legacy | local | unknown
    const [toast, setToast] = useState(null);

    const cloudReady = useRef(false);
    const saveTimer = useRef(null);
    const undoRef = useRef(null);
    const dataRef = useRef(null);
    dataRef.current = data;

    useEffect(() => {
        let cancelled = false;

        async function bootstrap() {
            const localDoc = await readLocalDoc();
            if (!cancelled && localDoc) {
                setData(localDoc);
                dataRef.current = localDoc;
            }

            const scriptUrl = getConfiguredScriptUrl(localDoc);
            if (!scriptUrl) {
                if (!cancelled) {
                    const finalDoc = localDoc || seedDataV3();
                    setData(finalDoc);
                    await writeLocalDoc(finalDoc);
                    setSync('local');
                    setCloudMode('local');
                    cloudReady.current = true;
                }
                return;
            }

            try {
                const { doc: cloudDoc, mode } = await loadCloud(scriptUrl);
                if (cancelled) return;
                setCloudMode(mode);

                // Merge strategy: if local IndexedDB is newer (e.g. has local transactions while cloud is v2_legacy),
                // keep the richer local transactions while respecting newer cloud timestamp when cloud is v3.
                let chosen = cloudDoc;
                if (localDoc) {
                    const localNewer = (localDoc.updatedAt || '') > (cloudDoc?.updatedAt || '');
                    const localHasMoreTx = (localDoc.transactions?.length || 0) > (cloudDoc?.transactions?.length || 0);
                    if (mode === 'v2_legacy' && (localNewer || localHasMoreTx)) {
                        chosen = localDoc;
                    } else if (localNewer && mode === 'v3') {
                        chosen = localDoc;
                    }
                }
                if (!chosen) chosen = seedDataV3();

                setData(chosen);
                dataRef.current = chosen;
                await writeLocalDoc(chosen);
                setSync('synced');
            } catch (e) {
                console.warn('Cloud load failed, using local IndexedDB:', e.message);
                if (cancelled) return;
                const fallback = localDoc || seedDataV3();
                setData(fallback);
                dataRef.current = fallback;
                await writeLocalDoc(fallback);
                setSync('offline');
            } finally {
                cloudReady.current = true;
            }
        }

        bootstrap();
        return () => {
            cancelled = true;
        };
    }, []);

    const persist = useCallback((next) => {
        writeLocalDoc(next);
        const scriptUrl = getConfiguredScriptUrl(next);
        if (!scriptUrl) {
            setSync('local');
            return;
        }
        if (!cloudReady.current) return;
        clearTimeout(saveTimer.current);
        setSync('saving');
        saveTimer.current = setTimeout(() => {
            saveCloud(scriptUrl, next)
                .then((mode) => {
                    setCloudMode(mode);
                    setSync('synced');
                })
                .catch((e) => {
                    console.warn('Cloud save failed:', e.message);
                    setSync('offline');
                });
        }, SAVE_DEBOUNCE_MS);
    }, []);

    const update = useCallback(
        (mutator, message) => {
            const prev = dataRef.current;
            if (!prev) return;
            const next = structuredClone(prev);
            mutator(next);
            next.updatedAt = new Date().toISOString();
            dataRef.current = next;
            setData(next);
            persist(next);
            if (message) {
                undoRef.current = prev;
                setToast({ id: Date.now(), message });
            }
        },
        [persist]
    );

    const replaceAll = useCallback(
        (importedDoc, message = 'Backup restored') => {
            const prev = dataRef.current;
            const next = migrateToV3(importedDoc);
            next.updatedAt = new Date().toISOString();
            dataRef.current = next;
            setData(next);
            persist(next);
            undoRef.current = prev;
            setToast({ id: Date.now(), message });
        },
        [persist]
    );

    const undo = useCallback(() => {
        const prev = undoRef.current;
        if (!prev) return;
        undoRef.current = null;
        dataRef.current = prev;
        setData(prev);
        persist(prev);
        setToast({ id: Date.now(), message: 'Undone', noUndo: true });
    }, [persist]);

    const forceCloudSync = useCallback(async () => {
        const cur = dataRef.current;
        const scriptUrl = getConfiguredScriptUrl(cur);
        if (!cur || !scriptUrl) return;
        setSync('saving');
        try {
            const mode = await saveCloud(scriptUrl, cur);
            setCloudMode(mode);
            setSync('synced');
            setToast({ id: Date.now(), message: mode === 'v3' ? 'Synced to Sheets (v3 multi-tab)' : 'Synced to Sheets (legacy mode)', noUndo: true });
        } catch (e) {
            setSync('offline');
            setToast({ id: Date.now(), message: `Sync failed: ${e.message}`, noUndo: true });
        }
    }, []);

    return { data, sync, cloudMode, update, replaceAll, forceCloudSync, toast, setToast, undo };
}
