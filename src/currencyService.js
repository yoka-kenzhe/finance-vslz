// Multi-currency FX service supporting PLN (primary), USD, KZT, and EUR.
// All rates are stored internally as "units of currency per 1 USD".

const CACHE_KEY = 'fx_rates_v4';
const CACHE_DURATION = 12 * 60 * 60 * 1000; // 12 hours

export const CURRENCIES = ['PLN', 'USD', 'KZT', 'EUR'];
export const SYMBOL = { PLN: 'zł', USD: '$', KZT: '₸', EUR: '€' };
export const FALLBACK_RATES = { USD: 1, PLN: 3.92, KZT: 495, EUR: 0.92 };

export async function getRates() {
    try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        if (cached && Date.now() - cached.timestamp < CACHE_DURATION && cached.rates?.EUR) {
            return { ...FALLBACK_RATES, ...cached.rates, fetchedAt: cached.timestamp };
        }
    } catch {
        /* ignore corrupt cache */
    }

    try {
        const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
        if (response.ok) {
            const json = await response.json();
            const rates = {
                USD: 1,
                PLN: json.rates?.PLN || FALLBACK_RATES.PLN,
                KZT: json.rates?.KZT || FALLBACK_RATES.KZT,
                EUR: json.rates?.EUR || FALLBACK_RATES.EUR,
            };
            const timestamp = Date.now();
            localStorage.setItem(CACHE_KEY, JSON.stringify({ rates, timestamp }));
            return { ...rates, fetchedAt: timestamp };
        }
    } catch (e) {
        console.warn('FX fetch failed, using fallback rates', e);
    }
    return { ...FALLBACK_RATES, fetchedAt: null };
}

export function rateFor(currency, rates) {
    const r = rates?.[currency] ?? FALLBACK_RATES[currency];
    return Number.isFinite(r) && r > 0 ? r : 1;
}

export function toUSD(amount, currency, rates = FALLBACK_RATES) {
    if (!amount) return 0;
    if (currency === 'USD') return amount;
    return amount / rateFor(currency, rates);
}

export function fromUSD(usd, currency, rates = FALLBACK_RATES) {
    if (!usd) return 0;
    if (currency === 'USD') return usd;
    return usd * rateFor(currency, rates);
}

export function convert(amount, from, to, rates = FALLBACK_RATES) {
    if (!amount) return 0;
    if (from === to) return amount;
    return fromUSD(toUSD(amount, from, rates), to, rates);
}

export function toPLN(amount, currency, rates = FALLBACK_RATES) {
    return convert(amount, currency || 'PLN', 'PLN', rates);
}

export function fromPLN(amountPLN, currency, rates = FALLBACK_RATES) {
    return convert(amountPLN, 'PLN', currency || 'PLN', rates);
}

/**
 * Formats an amount in a given currency with crisp tabular spacing.
 */
export function formatMoney(amount, currency = 'PLN', { compact = false, sign = false, decimals = 0 } = {}) {
    const value = Number.isFinite(amount) ? amount : 0;
    const abs = Math.abs(value);
    let num;
    if (compact && abs >= 1_000_000) {
        num = `${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
    } else if (compact && abs >= 10_000) {
        num = `${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
    } else if (decimals > 0) {
        num = abs.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/,/g, '\u202F');
    } else {
        num = Math.round(abs).toLocaleString('en-US').replace(/,/g, '\u202F');
    }

    const prefix = value < 0 ? '−' : sign && value > 0 ? '+' : '';
    if (currency === 'USD' || currency === 'EUR') return `${prefix}${SYMBOL[currency]}${num}`;
    return `${prefix}${num} ${SYMBOL[currency] || currency}`;
}
