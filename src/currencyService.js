// Currency conversion service with real-time rates
const CACHE_KEY = 'exchange_rate_cache';
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
const FALLBACK_RATE = 3.7; // PLN per USD fallback

export async function getExchangeRate() {
    // Check cache first
    try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
            const { rate, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp < CACHE_DURATION) {
                return rate;
            }
        }
    } catch (e) {
        console.error('Cache read error:', e);
    }

    // Fetch fresh rate
    try {
        // Using exchangerate-api.com free tier
        const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
        if (response.ok) {
            const data = await response.json();
            const rate = data.rates.PLN;

            // Cache the rate
            localStorage.setItem(CACHE_KEY, JSON.stringify({
                rate,
                timestamp: Date.now()
            }));

            return rate;
        }
    } catch (e) {
        console.error('Failed to fetch exchange rate:', e);
    }

    // Fallback rate
    return FALLBACK_RATE;
}

export async function getExchangeRates() {
    try {
        const cached = localStorage.getItem('exchange_rates_v2_cache');
        if (cached) {
            const { rates, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp < CACHE_DURATION) {
                return rates;
            }
        }
    } catch (e) {
        console.error('Cache read error:', e);
    }

    try {
        const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
        if (response.ok) {
            const data = await response.json();
            const rates = {
                PLN: data.rates.PLN,
                KZT: data.rates.KZT
            };

            localStorage.setItem('exchange_rates_v2_cache', JSON.stringify({
                rates,
                timestamp: Date.now()
            }));

            return rates;
        }
    } catch (e) {
        console.error('Failed to fetch exchange rates:', e);
    }

    return { PLN: FALLBACK_RATE, KZT: 450.0 };
}


export function plnToUsd(plnAmount, rate) {
    return plnAmount / rate;
}

export function usdToPln(usdAmount, rate) {
    return usdAmount * rate;
}

export function formatPLN(amount) {
    return new Intl.NumberFormat('pl-PL', {
        style: 'currency',
        currency: 'PLN',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(amount);
}

export function formatUSD(amount) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(amount);
}
