// 100% local in-browser bank statement parsers for:
// PKO BP (CSV), Bank Millennium (CSV), Bank Pekao (CSV),
// Kaspi Bank (PDF / CSV / XLSX), Freedom Bank (XLSX / CSV / PDF), IBKR (Flex XML / Activity CSV),
// plus a generic column-mapping fallback for any custom CSV/XLSX.
import Papa from 'papaparse';
import * as XLSX from 'xlsx';

/** Parse localized numbers like "-1 234,56 PLN", "+9 800,00 ₸", "(450.00)". */
export function parseAmount(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    if (raw === null || raw === undefined) return NaN;
    let s = String(raw).trim();
    if (!s) return NaN;
    const isParenNeg = s.startsWith('(') && s.endsWith(')');
    s = s
        .replace(/[()]/g, '')
        .replace(/[\u00A0\u202F\s]/g, '')
        .replace(/[A-Za-zzł€$₸₽]+/g, '')
        .replace(/−/g, '-');

    // Handle European comma decimal vs US dot decimal
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
        s = s.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > lastComma) {
        s = s.replace(/,/g, '');
    }
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return NaN;
    return isParenNeg ? -Math.abs(n) : n;
}

/** Normalize dates from YYYY-MM-DD, DD.MM.YYYY, DD.MM.YY, DD/MM/YYYY, YYYYMMDD, Excel serials. */
export function parseDate(raw) {
    if (!raw) return null;
    if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
        // Excel serial date
        const epoch = new Date(Date.UTC(1899, 11, 30));
        epoch.setUTCDate(epoch.getUTCDate() + Math.floor(raw));
        return epoch.toISOString().slice(0, 10);
    }
    const s = String(raw).trim();
    // YYYY-MM-DD
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    // YYYYMMDD (IBKR Flex)
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // DD.MM.YYYY or DD-MM-YYYY or DD/MM/YYYY
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    // DD.MM.YY (Kaspi Gold PDF)
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2})\b/);
    if (m) {
        const yr = Number(m[3]) >= 70 ? `19${m[3]}` : `20${m[3]}`;
        return `${yr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    }
    return null;
}

export function normalizeCurrency(raw, fallback = 'PLN') {
    const s = String(raw || '').toUpperCase().trim();
    if (s.includes('PLN') || s.includes('ZŁ') || s.includes('ZL')) return 'PLN';
    if (s.includes('USD') || s.includes('$')) return 'USD';
    if (s.includes('KZT') || s.includes('₸') || s.includes('ТГ') || s.includes('ТЕНГЕ')) return 'KZT';
    if (s.includes('EUR') || s.includes('€')) return 'EUR';
    return fallback;
}

/** Decode ArrayBuffer trying UTF-8 first, then Windows-1250 (Polish banks), then Windows-1251 (KZ Cyrillic). */
export function decodeTextBuffer(buffer) {
    const bytes = new Uint8Array(buffer);
    // Strip UTF-8 BOM if present
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
        return new TextDecoder('utf-8').decode(bytes.slice(3));
    }
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        // Check if likely Polish (PKO/Pekao/Millennium) or Cyrillic (Kaspi/Freedom)
        const win1250 = new TextDecoder('windows-1250').decode(bytes);
        if (/data operacji|kwota|saldo|odbiorca|tytułem|księgowania|rachunku/i.test(win1250)) {
            return win1250;
        }
        try {
            return new TextDecoder('windows-1251').decode(bytes);
        } catch {
            return win1250;
        }
    }
}

function findHeaderRow(rows) {
    const keywords = [
        'data operacji',
        'data transakcji',
        'data księgowania',
        'data ksiegowania',
        'kwota',
        'obciążenia',
        'obciazenia',
        'дата',
        'сумма',
        'date',
        'amount',
        'description',
    ];
    for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const joined = (rows[i] || []).map((c) => String(c || '').toLowerCase()).join(' | ');
        const hits = keywords.filter((k) => joined.includes(k)).length;
        if (hits >= 2) return i;
    }
    return 0;
}

function rowsToObjects(rows, headerIdx) {
    const headers = (rows[headerIdx] || []).map((h, idx) => String(h || `col_${idx}`).trim());
    const out = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.every((c) => !String(c ?? '').trim())) continue;
        const obj = {};
        headers.forEach((h, idx) => {
            obj[h] = row[idx];
        });
        obj.__cells = row;
        out.push(obj);
    }
    return { headers, objects: out };
}

function pickField(obj, patterns) {
    const keys = Object.keys(obj);
    for (const pat of patterns) {
        const k = keys.find((key) => pat.test(key.toLowerCase()));
        if (k !== undefined && obj[k] !== undefined && String(obj[k]).trim() !== '') {
            return obj[k];
        }
    }
    return '';
}

function extractMerchantFromPKO(obj) {
    const extraCols = (obj.__cells || []).slice(6).map((c) => String(c || '').trim()).filter(Boolean);
    const joined = extraCols.join(' · ');
    const locationMatch = joined.match(/Lokalizacja:\s*Adres:\s*([^·]+)/i);
    const recipientMatch = joined.match(/Nazwa odbiorcy:\s*([^·]+)/i);
    const senderMatch = joined.match(/Nazwa nadawcy:\s*([^·]+)/i);
    const titleMatch = joined.match(/Tytuł:\s*([^·]+)/i);

    const best =
        recipientMatch?.[1]?.trim() ||
        senderMatch?.[1]?.trim() ||
        locationMatch?.[1]?.trim() ||
        titleMatch?.[1]?.trim() ||
        pickField(obj, [/opis/, /odbiorca/, /nadawca/, /tytuł/, /tytul/]) ||
        pickField(obj, [/typ transakcji/]);

    return {
        merchant: String(best || 'PKO Transaction').replace(/\s+/g, ' ').trim(),
        note: joined.slice(0, 140),
    };
}

/** Detect which institution a tabular CSV/XLSX belongs to, and parse it. */
export function parseTabularRows(rawRows, { filename = '', defaultCurrency = 'PLN' } = {}) {
    if (!rawRows || rawRows.length < 2) {
        return { institution: 'other', transactions: [], endingBalance: null, needsMapping: false };
    }

    // Special check: IBKR Activity Statement multi-section CSV
    const firstCells = rawRows.slice(0, 10).map((r) => String(r?.[0] || '').toLowerCase());
    if (firstCells.includes('statement') && rawRows.some((r) => String(r?.[0] || '') === 'Deposits & Withdrawals' || String(r?.[0] || '') === 'Dividends')) {
        return parseIbkrActivityCsv(rawRows);
    }

    const headerIdx = findHeaderRow(rawRows);
    const { headers, objects } = rowsToObjects(rawRows, headerIdx);
    const hJoined = headers.map((h) => h.toLowerCase()).join(' | ');
    const fnLower = filename.toLowerCase();

    // 1. PKO BP (iPKO CSV)
    if (
        (hJoined.includes('data operacji') && hJoined.includes('typ transakcji') && hJoined.includes('kwota')) ||
        fnLower.includes('pko') ||
        fnLower.includes('ipko')
    ) {
        let endingBalance = null;
        const transactions = [];
        for (const obj of objects) {
            const date = parseDate(pickField(obj, [/data operacji/, /data waluty/, /date/]));
            const amount = parseAmount(pickField(obj, [/^kwota$/, /kwota/]));
            if (!date || !Number.isFinite(amount) || amount === 0) continue;
            const currency = normalizeCurrency(pickField(obj, [/waluta/]), 'PLN');
            const bal = parseAmount(pickField(obj, [/saldo/]));
            if (endingBalance === null && Number.isFinite(bal)) endingBalance = { amount: bal, currency };
            const { merchant, note } = extractMerchantFromPKO(obj);
            transactions.push({ date, amount, currency, merchant, note, source: 'pko' });
        }
        if (transactions.length > 0) {
            return { institution: 'pko', transactions, endingBalance, needsMapping: false };
        }
    }

    // 2. Bank Millennium (Millenet CSV)
    if (
        (hJoined.includes('obciążenia') || hJoined.includes('obciazenia')) &&
        (hJoined.includes('uznania') || hJoined.includes('odbiorca'))
    ) {
        let endingBalance = null;
        const transactions = [];
        for (const obj of objects) {
            const date = parseDate(pickField(obj, [/data transakcji/, /data rozliczenia/, /data/]));
            const debit = parseAmount(pickField(obj, [/obciążenia/, /obciazenia/]));
            const credit = parseAmount(pickField(obj, [/uznania/]));
            let amount = NaN;
            if (Number.isFinite(debit) && debit !== 0) amount = -Math.abs(debit);
            else if (Number.isFinite(credit) && credit !== 0) amount = Math.abs(credit);
            if (!date || !Number.isFinite(amount) || amount === 0) continue;

            const currency = normalizeCurrency(pickField(obj, [/waluta/]), 'PLN');
            const bal = parseAmount(pickField(obj, [/saldo/]));
            if (endingBalance === null && Number.isFinite(bal)) endingBalance = { amount: bal, currency };

            const recipient = String(pickField(obj, [/odbiorca/, /zleceniodawca/]) || '').trim();
            const desc = String(pickField(obj, [/opis/, /rodzaj/]) || '').trim();
            const merchant = recipient || desc || 'Millennium Transaction';
            transactions.push({ date, amount, currency, merchant, note: desc !== merchant ? desc : '', source: 'millennium' });
        }
        if (transactions.length > 0) {
            return { institution: 'millennium', transactions, endingBalance, needsMapping: false };
        }
    }

    // 3. Bank Pekao (Pekao24 CSV)
    if (
        hJoined.includes('data księgowania') ||
        hJoined.includes('data ksiegowania') ||
        hJoined.includes('kwota operacji') ||
        fnLower.includes('pekao')
    ) {
        const transactions = [];
        for (const obj of objects) {
            const date = parseDate(pickField(obj, [/data księgowania/, /data ksiegowania/, /data waluty/, /data/]));
            const amount = parseAmount(pickField(obj, [/kwota operacji/, /kwota/]));
            if (!date || !Number.isFinite(amount) || amount === 0) continue;
            const currency = normalizeCurrency(pickField(obj, [/waluta/]), 'PLN');
            const party = String(pickField(obj, [/nadawca/, /odbiorca/]) || '').trim();
            const title = String(pickField(obj, [/tytułem/, /tytulem/, /opis/]) || '').trim();
            const merchant = party || title || 'Pekao Transaction';
            transactions.push({ date, amount, currency, merchant, note: title !== merchant ? title : '', source: 'pekao' });
        }
        if (transactions.length > 0) {
            return { institution: 'pekao', transactions, endingBalance: null, needsMapping: false };
        }
    }

    // 4. Kaspi / Freedom Russian/KZ CSV or XLSX
    if (
        hJoined.includes('дата') ||
        hJoined.includes('сумма') ||
        fnLower.includes('kaspi') ||
        fnLower.includes('freedom')
    ) {
        const inst = fnLower.includes('freedom') ? 'freedom' : fnLower.includes('kaspi') ? 'kaspi' : (hJoined.includes('дебет') ? 'freedom' : 'kaspi');
        const fallbackCur = inst === 'kaspi' ? 'KZT' : defaultCurrency;
        const transactions = [];
        for (const obj of objects) {
            const date = parseDate(pickField(obj, [/дата/, /date/]));
            let amount = parseAmount(pickField(obj, [/сумма/, /amount/]));
            if (!Number.isFinite(amount)) {
                const deb = parseAmount(pickField(obj, [/дебет/, /расход/, /debit/]));
                const cred = parseAmount(pickField(obj, [/кредит/, /приход/, /credit/]));
                if (Number.isFinite(deb) && deb !== 0) amount = -Math.abs(deb);
                else if (Number.isFinite(cred) && cred !== 0) amount = Math.abs(cred);
            }
            if (!date || !Number.isFinite(amount) || amount === 0) continue;
            const rawSum = String(pickField(obj, [/сумма/, /валюта/, /currency/]) || '');
            const currency = normalizeCurrency(pickField(obj, [/валюта/, /currency/]) || rawSum, fallbackCur);
            const details = String(pickField(obj, [/детали/, /назначение/, /описание/, /контрагент/, /merchant/, /description/]) || '').trim();
            const op = String(pickField(obj, [/операция/, /тип/, /type/]) || '').trim();
            const merchant = details || op || `${inst === 'kaspi' ? 'Kaspi' : 'Freedom'} Transaction`;
            transactions.push({ date, amount, currency, merchant, note: op !== merchant ? op : '', source: inst });
        }
        if (transactions.length > 0) {
            return { institution: inst, transactions, endingBalance: null, needsMapping: false };
        }
    }

    // 5. Generic English/standard CSV auto-parse if unambiguous columns exist
    const dateCol = headers.find((h) => /date|data|дата/i.test(h));
    const amtCol = headers.find((h) => /amount|kwota|сумма|value/i.test(h));
    const descCol = headers.find((h) => /merchant|desc|opis|title|payee|name|детали|memo/i.test(h));
    if (dateCol && amtCol && descCol) {
        const curCol = headers.find((h) => /curr|waluta|валюта/i.test(h));
        const transactions = [];
        for (const obj of objects) {
            const date = parseDate(obj[dateCol]);
            const amount = parseAmount(obj[amtCol]);
            if (!date || !Number.isFinite(amount) || amount === 0) continue;
            const currency = normalizeCurrency(curCol ? obj[curCol] : '', defaultCurrency);
            const merchant = String(obj[descCol] || 'Transaction').trim();
            transactions.push({ date, amount, currency, merchant, note: '', source: 'csv' });
        }
        if (transactions.length > 0) {
            return { institution: 'other', transactions, endingBalance: null, needsMapping: false };
        }
    }

    // 6. Interactive column-mapper fallback
    return {
        institution: 'other',
        transactions: [],
        endingBalance: null,
        needsMapping: true,
        headers,
        sampleRows: rawRows.slice(headerIdx + 1, headerIdx + 6),
        rawObjects: objects,
    };
}

/** Apply manual column mapping chosen by user in the fallback UI. */
export function applyColumnMapping(rawObjects, { dateCol, amountCol, merchantCol, currencyCol, defaultCurrency = 'PLN' }) {
    const transactions = [];
    for (const obj of rawObjects) {
        const date = parseDate(obj[dateCol]);
        const amount = parseAmount(obj[amountCol]);
        if (!date || !Number.isFinite(amount) || amount === 0) continue;
        const currency = normalizeCurrency(currencyCol ? obj[currencyCol] : '', defaultCurrency);
        const merchant = String(obj[merchantCol] || 'Imported transaction').trim();
        transactions.push({ date, amount, currency, merchant, note: '', source: 'csv' });
    }
    return transactions;
}

/** Parse IBKR Activity Statement multi-section CSV. */
export function parseIbkrActivityCsv(rows) {
    const transactions = [];
    let endingBalance = null;
    for (const r of rows) {
        const section = String(r[0] || '').trim();
        const kind = String(r[1] || '').trim();
        if (kind !== 'Data') continue;

        if (section === 'Net Asset Value' && String(r[2] || '').trim() === 'Total') {
            const nav = parseAmount(r[6] || r[5] || r[4]);
            if (Number.isFinite(nav) && nav > 0) endingBalance = { amount: nav, currency: 'USD' };
        }
        if (section === 'Deposits & Withdrawals') {
            const currency = normalizeCurrency(r[2], 'USD');
            const date = parseDate(r[3]);
            const desc = String(r[4] || 'IBKR Transfer').trim();
            const amount = parseAmount(r[5]);
            if (date && Number.isFinite(amount) && amount !== 0) {
                transactions.push({
                    date,
                    amount,
                    currency,
                    merchant: desc,
                    note: 'IBKR deposit/withdrawal',
                    type: 'transfer',
                    categoryId: 'transfer',
                    source: 'ibkr',
                });
            }
        }
        if (section === 'Dividends') {
            const currency = normalizeCurrency(r[2], 'USD');
            const date = parseDate(r[3]);
            const desc = String(r[4] || 'IBKR Dividend').trim();
            const amount = parseAmount(r[5]);
            if (date && Number.isFinite(amount) && amount !== 0) {
                transactions.push({
                    date,
                    amount,
                    currency,
                    merchant: desc,
                    note: 'IBKR dividend',
                    type: 'income',
                    categoryId: 'dividends',
                    source: 'ibkr',
                });
            }
        }
    }
    return { institution: 'ibkr', transactions, endingBalance, needsMapping: false };
}

/** Parse IBKR Flex Query XML (works for both uploaded .xml files and live Flex Web Service response). */
export function parseIbkrFlexXml(xmlText) {
    if (typeof DOMParser === 'undefined') {
        throw new Error('XML parser unavailable in this environment.');
    }
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const errNode = doc.querySelector('parsererror');
    if (errNode) throw new Error('Invalid IBKR Flex XML format.');

    const transactions = [];
    let endingBalance = null;

    // 1. Portfolio NAV from EquitySummaryInBase or OpenPositions + Cash
    const eqNodes = [...doc.querySelectorAll('EquitySummaryByReportDateInBase')];
    if (eqNodes.length > 0) {
        const latest = eqNodes[eqNodes.length - 1];
        const total = parseAmount(latest.getAttribute('total'));
        const currency = normalizeCurrency(latest.getAttribute('currency'), 'USD');
        if (Number.isFinite(total)) endingBalance = { amount: total, currency };
    }
    if (!endingBalance) {
        const posNodes = [...doc.querySelectorAll('OpenPosition')];
        const cashNodes = [...doc.querySelectorAll('CashReportCurrency')];
        let sum = 0;
        for (const p of posNodes) {
            const val = parseAmount(p.getAttribute('positionValue') || p.getAttribute('markPrice') * parseAmount(p.getAttribute('position')));
            if (Number.isFinite(val)) sum += val;
        }
        const baseCash = cashNodes.find((c) => c.getAttribute('currency') === 'BASE_SUMMARY');
        if (baseCash) {
            const cVal = parseAmount(baseCash.getAttribute('endingCash'));
            if (Number.isFinite(cVal)) sum += cVal;
        }
        if (sum > 0) endingBalance = { amount: Math.round(sum * 100) / 100, currency: 'USD' };
    }

    // 2. Cash Transactions (Deposits, Withdrawals, Dividends, Interest, Fees)
    for (const ct of doc.querySelectorAll('CashTransaction')) {
        const date = parseDate(ct.getAttribute('dateTime') || ct.getAttribute('reportDate') || ct.getAttribute('settleDate'));
        const amount = parseAmount(ct.getAttribute('amount'));
        if (!date || !Number.isFinite(amount) || amount === 0) continue;
        const currency = normalizeCurrency(ct.getAttribute('currency'), 'USD');
        const typeAttr = (ct.getAttribute('type') || '').toLowerCase();
        const desc = ct.getAttribute('description') || ct.getAttribute('symbol') || 'IBKR Cash Event';

        const isTransfer = typeAttr.includes('deposit') || typeAttr.includes('withdraw');
        const isDiv = typeAttr.includes('dividend') || typeAttr.includes('interest');
        transactions.push({
            date,
            amount,
            currency,
            merchant: desc,
            note: ct.getAttribute('type') || 'IBKR',
            type: isTransfer ? 'transfer' : isDiv && amount > 0 ? 'income' : amount >= 0 ? 'income' : 'expense',
            categoryId: isTransfer ? 'transfer' : isDiv ? 'dividends' : 'uncategorized',
            source: 'ibkr',
        });
    }

    return { institution: 'ibkr', transactions, endingBalance, needsMapping: false };
}

/**
 * Parse text extracted from Kaspi Gold or Freedom Bank PDF statements.
 * Works across Russian, Kazakh, and English statement layouts.
 */
export function parseStatementPdfText(fullText, { filename = '' } = {}) {
    const fn = filename.toLowerCase();
    const isKaspi = /kaspi|каспи/i.test(fullText) || fn.includes('kaspi');
    const isFreedom = /freedom|фридом/i.test(fullText) || fn.includes('freedom');
    const institution = isKaspi ? 'kaspi' : isFreedom ? 'freedom' : 'other';
    const defaultCur = isKaspi ? 'KZT' : 'KZT';

    const transactions = [];
    let endingBalance = null;

    // Try extracting ending balance ("Доступно на ... : 2 840 000,00 ₸" or "Остаток на конец")
    const balMatch = fullText.match(/(?:Доступно на[^:]*:|Остаток на конец[^:]*:|Ending balance[^:]*:)\s*([+-]?[\d\s\u00A0\u202F]+[.,]\d{2})\s*(₸|KZT|USD|\$|EUR|€|PLN)?/i);
    if (balMatch) {
        const bAmt = parseAmount(balMatch[1]);
        if (Number.isFinite(bAmt)) {
            endingBalance = { amount: bAmt, currency: normalizeCurrency(balMatch[2], defaultCur) };
        }
    }

    // Normalize whitespace by line
    const lines = fullText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    // Pattern A: Kaspi Gold classic row:
    // "14.01.27 - 9 800,00 ₸ Покупка Coffee Boom" or "14.01.2027 + 250 000,00 ₸ Пополнение ..."
    const kaspiLineRe = /^(\d{2}\.\d{2}\.\d{2,4})\s+([+-−]\s*[\d\s\u00A0\u202F]+[.,]\d{2})\s*(₸|KZT|USD|\$|EUR|€|PLN)?\s+(.+)$/i;

    // Pattern B: Freedom / generic PDF row:
    // "14.01.2027 ... details ... -145.00 USD"
    const genericPdfRe = /^(\d{2}[./-]\d{2}[./-]\d{2,4})\s+(.+?)\s+([+-−]?[\d\s\u00A0\u202F]+[.,]\d{2})\s*(₸|KZT|USD|\$|EUR|€|PLN)?$/;

    for (const line of lines) {
        let m = line.match(kaspiLineRe);
        if (m) {
            const date = parseDate(m[1]);
            const amount = parseAmount(m[2]);
            const currency = normalizeCurrency(m[3], defaultCur);
            const rest = m[4].trim();
            // Strip leading operation word ("Покупка ", "Перевод ", "Пополнение ", "Снятие ") to keep merchant crisp
            const opMatch = rest.match(/^(Покупка|Перевод|Пополнение|Снятие|Платеж|Платёж|Разное|Purchase|Transfer|Replenishment)\s+(.*)$/i);
            const merchant = opMatch ? (opMatch[2].trim() || opMatch[1]) : rest;
            const note = opMatch ? opMatch[1] : '';
            if (date && Number.isFinite(amount) && amount !== 0) {
                transactions.push({ date, amount, currency, merchant, note, source: institution });
            }
            continue;
        }

        m = line.match(genericPdfRe);
        if (m) {
            const date = parseDate(m[1]);
            const merchant = m[2].trim();
            const amount = parseAmount(m[3]);
            const currency = normalizeCurrency(m[4], defaultCur);
            if (date && Number.isFinite(amount) && amount !== 0 && !/итого|total|остаток|balance/i.test(merchant)) {
                transactions.push({ date, amount, currency, merchant, note: '', source: institution });
            }
        }
    }

    return { institution, transactions, endingBalance, needsMapping: false };
}

/** Extract line-grouped text from a PDF ArrayBuffer locally in the browser using pdfjs-dist. */
export async function extractPdfText(arrayBuffer) {
    const pdfjsLib = await import('pdfjs-dist');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const allLines = [];

    for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        // Group text items by vertical Y position (within 3pt tolerance) to reconstruct table rows accurately
        const rows = new Map();
        for (const item of content.items) {
            const text = String(item.str || '').trim();
            if (!text) continue;
            const y = Math.round(item.transform[5] / 3) * 3;
            const x = item.transform[4];
            if (!rows.has(y)) rows.set(y, []);
            rows.get(y).push({ x, text });
        }
        const sortedY = [...rows.keys()].sort((a, b) => b - a);
        for (const y of sortedY) {
            const line = rows
                .get(y)
                .sort((a, b) => a.x - b.x)
                .map((i) => i.text)
                .join(' ');
            allLines.push(line);
        }
    }
    return allLines.join('\n');
}

/**
 * Main entry point: takes a browser File object (.csv, .xlsx, .xls, .xml, .pdf)
 * and parses it 100% locally in memory.
 */
export async function parseStatementFile(file, { defaultCurrency = 'PLN' } = {}) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const buffer = await file.arrayBuffer();

    if (ext === 'xml') {
        const text = decodeTextBuffer(buffer);
        return parseIbkrFlexXml(text);
    }

    if (ext === 'pdf') {
        const text = await extractPdfText(buffer);
        return parseStatementPdfText(text, { filename: file.name });
    }

    if (ext === 'xlsx' || ext === 'xls') {
        const wb = XLSX.read(buffer, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
        return parseTabularRows(rows, { filename: file.name, defaultCurrency });
    }

    // Default: CSV / TXT
    const text = decodeTextBuffer(buffer);
    const parsed = Papa.parse(text, {
        skipEmptyLines: true,
        delimitersToGuess: [';', ',', '\t', '|'],
    });
    return parseTabularRows(parsed.data || [], { filename: file.name, defaultCurrency });
}
