// Database layer with Google Sheets sync + localStorage fallback
// Configure GOOGLE_SCRIPT_URL to enable cloud sync

// ============================================
// CONFIGURATION - Set your Google Apps Script URL here
// ============================================
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxyaws3mkMoeKBa9U3opQ29RXfhOjNY7bSgdcoU_79CX6Ylo609WN_FDjhivqvKlD7xWA/exec'; // Replace with your deployed Apps Script URL
// Example: const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycb.../exec';

const STORAGE_KEY = 'finance_app_data';

const DEFAULT_DATA = {
    savings: 92000,
    incomes: [
        { id: 1, name: 'Yernar', amount: 29800, date: '2026-01-01' },
        { id: 2, name: 'Ayazhan', amount: 18300, date: '2026-01-01' }
    ],
    expenses: [
        { id: 1, name: 'Rent', amount: 4600 },
        { id: 2, name: 'Food', amount: 2500 },
        { id: 3, name: 'Ayazhan Personal', amount: 3000 },
        { id: 4, name: 'Yernar Personal', amount: 2000 },
        { id: 5, name: 'Error Budget', amount: 3160 }
    ],
    investments: [
        { id: 'emergency', name: 'Emergency Fund', amount: 30000, icon: '🏦' },
        { id: 'stocks', name: 'Stock Portfolio', amount: 20000, icon: '📈' },
        { id: 'crypto', name: 'Crypto', amount: 5000, icon: '₿' },
        { id: 'realestate', name: 'Real Estate', amount: 0, icon: '🏠' }
    ],
    debts: [],
    history: [],
    salaryAddedToSavings: { month: null, year: null, added: false }
};

// ============================================
// LOAD DATA - Tries Google Sheets first, falls back to localStorage
// ============================================
export async function loadDataAsync() {
    // Try Google Sheets if configured
    if (GOOGLE_SCRIPT_URL) {
        try {
            const response = await fetch(`${GOOGLE_SCRIPT_URL}?action=load`);
            if (response.ok) {
                const data = await response.json();
                // Cache locally
                localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
                console.log('✅ Loaded from Google Sheets');
                return data;
            }
        } catch (e) {
            console.warn('⚠️ Google Sheets unavailable, using local cache:', e.message);
        }
    }

    // Fallback to localStorage
    return loadData();
}

// Synchronous load from localStorage only
export function loadData() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            return JSON.parse(stored);
        }
    } catch (e) {
        console.error('Failed to load data:', e);
    }
    // First time - seed localStorage with defaults ONLY (don't sync to Google Sheets!)
    // This prevents new browsers from overwriting cloud data before loadDataAsync runs
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_DATA));
    } catch (e) {
        console.error('Failed to seed localStorage:', e);
    }
    return DEFAULT_DATA;
}

// ============================================
// SAVE DATA - Saves to localStorage + Google Sheets (async)
// ============================================
export function saveData(data) {
    // Always save to localStorage first (instant)
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
        console.error('Failed to save locally:', e);
        return false;
    }

    // Sync to Google Sheets in background (if configured)
    if (GOOGLE_SCRIPT_URL) {
        syncToGoogleSheets(data);
    }

    return true;
}

// Background sync to Google Sheets
async function syncToGoogleSheets(data) {
    try {
        const response = await fetch(`${GOOGLE_SCRIPT_URL}?action=save&data=${encodeURIComponent(JSON.stringify(data))}`);
        if (response.ok) {
            console.log('✅ Synced to Google Sheets');
        } else {
            console.warn('⚠️ Google Sheets sync failed');
        }
    } catch (e) {
        console.warn('⚠️ Could not sync to Google Sheets:', e.message);
    }
}

// ============================================
// INCOME OPERATIONS
// ============================================
export function addIncome(data, income) {
    const newIncome = {
        id: Date.now(),
        name: income.name,
        amount: parseFloat(income.amount),
        date: income.date || new Date().toISOString().split('T')[0]
    };
    const newData = {
        ...data,
        incomes: [...data.incomes, newIncome]
    };
    saveData(newData);
    return newData;
}

export function deleteIncome(data, incomeId) {
    const newData = {
        ...data,
        incomes: data.incomes.filter(i => i.id !== incomeId)
    };
    saveData(newData);
    return newData;
}

// ============================================
// SAVINGS OPERATIONS
// ============================================
export function addToSavings(data, amount) {
    const newData = {
        ...data,
        savings: data.savings + parseFloat(amount),
        history: [
            ...data.history,
            {
                id: Date.now(),
                type: 'savings_add',
                amount: parseFloat(amount),
                date: new Date().toISOString()
            }
        ]
    };
    saveData(newData);
    return newData;
}

export function withdrawFromSavings(data, amount) {
    const withdrawAmount = Math.min(parseFloat(amount), data.savings);
    const newData = {
        ...data,
        savings: data.savings - withdrawAmount,
        history: [
            ...data.history,
            {
                id: Date.now(),
                type: 'savings_withdraw',
                amount: withdrawAmount,
                date: new Date().toISOString()
            }
        ]
    };
    saveData(newData);
    return newData;
}

// ============================================
// DEBT OPERATIONS
// ============================================
export function addDebt(data, debt) {
    const newDebt = {
        id: Date.now(),
        name: debt.name,
        amount: parseFloat(debt.amount) || 0,
        dueDate: debt.dueDate
    };
    const newData = {
        ...data,
        debts: [...data.debts, newDebt]
    };
    saveData(newData);
    return newData;
}

export function deleteDebt(data, debtId) {
    const newData = {
        ...data,
        debts: data.debts.filter(d => d.id !== debtId)
    };
    saveData(newData);
    return newData;
}

// ============================================
// EXPENSE TRACKING
// ============================================
export function addExpense(data, expense) {
    const newExpense = {
        id: Date.now(),
        name: expense.name,
        amount: parseFloat(expense.amount),
        paid: false
    };
    const newData = {
        ...data,
        expenses: [...data.expenses, newExpense]
    };
    saveData(newData);
    return newData;
}

export function updateExpense(data, expenseId, updates) {
    const newData = {
        ...data,
        expenses: data.expenses.map(e =>
            e.id === expenseId ? { ...e, ...updates, amount: updates.amount !== undefined ? parseFloat(updates.amount) : e.amount } : e
        )
    };
    saveData(newData);
    return newData;
}

export function deleteExpense(data, expenseId) {
    const newData = {
        ...data,
        expenses: data.expenses.filter(e => e.id !== expenseId)
    };
    saveData(newData);
    return newData;
}

export function toggleExpensePaid(data, expenseId) {
    const newData = {
        ...data,
        expenses: data.expenses.map(e =>
            e.id === expenseId ? { ...e, paid: !e.paid } : e
        )
    };
    saveData(newData);
    return newData;
}

// ============================================
// INVESTMENT MANAGEMENT
// ============================================
export function updateInvestment(data, investmentId, newAmount) {
    // Ensure investments array exists
    const investments = data.investments || [
        { id: 'emergency', name: 'Emergency Fund', amount: 30000, icon: '🏦' },
        { id: 'stocks', name: 'Stock Portfolio', amount: 20000, icon: '📈' },
        { id: 'crypto', name: 'Crypto', amount: 5000, icon: '₿' },
        { id: 'realestate', name: 'Real Estate', amount: 0, icon: '🏠' }
    ];

    const newData = {
        ...data,
        investments: investments.map(inv =>
            inv.id === investmentId ? { ...inv, amount: newAmount } : inv
        )
    };
    saveData(newData);
    return newData;
}

export function getTotalInvestments(data) {
    if (!data.investments) return 55000; // Default fallback
    return data.investments.reduce((sum, inv) => sum + inv.amount, 0);
}

// ============================================
// CALCULATIONS
// ============================================
export function getTotalIncome(data) {
    return data.incomes.reduce((sum, i) => sum + i.amount, 0);
}

export function getIncomesForMonth(data, year, month) {
    return data.incomes.filter(i => {
        const d = new Date(i.date);
        return d.getFullYear() === year && d.getMonth() === month;
    });
}

export function getTotalIncomeForMonth(data, year, month) {
    return getIncomesForMonth(data, year, month).reduce((sum, i) => sum + i.amount, 0);
}

export function getTotalExpenses(data) {
    return data.expenses.reduce((sum, e) => sum + e.amount, 0);
}

export function getNetSavings(data) {
    return getTotalIncome(data) - getTotalExpenses(data);
}

// ============================================
// SALARY TRACKING
// ============================================
export function setSalaryAddedToSavings(data, added) {
    const now = new Date();
    const newData = {
        ...data,
        salaryAddedToSavings: {
            month: now.getMonth(),
            year: now.getFullYear(),
            added: added
        }
    };
    saveData(newData);
    return newData;
}

export function isSalaryAddedThisMonth(data) {
    if (!data.salaryAddedToSavings) return false;
    return data.salaryAddedToSavings.added || false;
}

// ============================================
// UTILITY - Check if Google Sheets is configured
// ============================================
export function isGoogleSheetsEnabled() {
    return GOOGLE_SCRIPT_URL !== null;
}
