import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Navigation from './components/Navigation';
import GoalTracker from './components/GoalTracker';
import IncomeCelebration from './components/IncomeCelebration';
import IncomeManager from './components/IncomeManager';
import ExpenseDisplay from './components/ExpenseDisplay';
import DebtsTable from './components/DebtsTable';
import SummaryView from './components/SummaryView';
import SavingsInvestments from './components/SavingsInvestments';
import SavingsHistory from './components/SavingsHistory';
import {
    loadData,
    loadDataAsync,
    saveData,
    addIncome,
    deleteIncome,
    addToSavings,
    withdrawFromSavings,
    addDebt,
    deleteDebt,
    getTotalIncome,
    getTotalExpenses,
    getIncomesForMonth,
    getTotalIncomeForMonth,
    isGoogleSheetsEnabled,
    setSalaryAddedToSavings,
    isSalaryAddedThisMonth,
    toggleExpensePaid,
    updateInvestment,
    addExpense,
    updateExpense,
    deleteExpense
} from './db';
import { getExchangeRate, getExchangeRates } from './currencyService';

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [data, setData] = useState(null);
    const [exchangeRate, setExchangeRate] = useState(3.7);
    const [exchangeRates, setExchangeRates] = useState({ PLN: 3.7, KZT: 450.0 });
    const [loading, setLoading] = useState(true);
    const [syncStatus, setSyncStatus] = useState(null); // 'synced', 'local', 'syncing'

    // Load data and exchange rate on mount
    useEffect(() => {
        const init = async () => {
            // Load from localStorage first for instant display
            const localData = loadData();
            setData(localData);
            setSyncStatus('local');

            // Then try to load from Google Sheets (if configured)
            if (isGoogleSheetsEnabled()) {
                setSyncStatus('syncing');
                try {
                    const cloudData = await loadDataAsync();
                    setData(cloudData);
                    setSyncStatus('synced');
                } catch (e) {
                    console.warn('Using local data');
                    setSyncStatus('local');
                }
            }

            const rates = await getExchangeRates();
            if (rates) {
                setExchangeRates(rates);
                setExchangeRate(rates.PLN);
            } else {
                const rate = await getExchangeRate();
                setExchangeRate(rate);
            }
            setLoading(false);
        };
        init();
    }, []);

    // Handler functions
    const handleAddIncome = (income) => {
        const newData = addIncome(data, income);
        setData(newData);
    };

    const handleDeleteIncome = (incomeId) => {
        const newData = deleteIncome(data, incomeId);
        setData(newData);
    };

    const handleAddToSavings = (amount) => {
        const newData = addToSavings(data, amount);
        setData(newData);
    };

    const handleWithdrawFromSavings = (amount) => {
        const newData = withdrawFromSavings(data, amount);
        setData(newData);
    };

    const handleAddDebt = (debt) => {
        const newData = addDebt(data, debt);
        setData(newData);
    };

    const handleDeleteDebt = (debtId) => {
        const newData = deleteDebt(data, debtId);
        setData(newData);
    };

    const handleAddExpense = (expense) => {
        const newData = addExpense(data, expense);
        setData(newData);
    };

    const handleUpdateExpense = (expenseId, updates) => {
        const newData = updateExpense(data, expenseId, updates);
        setData(newData);
    };

    const handleDeleteExpense = (expenseId) => {
        const newData = deleteExpense(data, expenseId);
        setData(newData);
    };

    if (loading || !data) {
        return (
            <div className="app-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    style={{ textAlign: 'center' }}
                >
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>💰</div>
                    <div style={{ color: 'var(--text-muted)' }}>Loading your finances...</div>
                </motion.div>
            </div>
        );
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const monthlyIncomes = getIncomesForMonth(data, currentYear, currentMonth);
    const totalIncome = getTotalIncomeForMonth(data, currentYear, currentMonth);
    const totalExpenses = getTotalExpenses(data);

    const renderContent = () => {
        switch (activeTab) {
            case 'dashboard':
                return (
                    <motion.div
                        key="dashboard"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ duration: 0.3 }}
                    >
                        <IncomeCelebration
                            incomes={monthlyIncomes}
                            totalIncome={totalIncome}
                            totalExpenses={totalExpenses}
                            salaryAdded={isSalaryAddedThisMonth(data)}
                            onToggleSalaryAdded={() => {
                                const newData = setSalaryAddedToSavings(data, !isSalaryAddedThisMonth(data));
                                setData(newData);
                            }}
                        />
                        <SavingsInvestments
                            savings={data.savings}
                            exchangeRate={exchangeRate}
                            investments={data.investments}
                            onAddToSavings={handleAddToSavings}
                            onWithdraw={handleWithdrawFromSavings}
                            onUpdateInvestment={(invId, newAmount) => {
                                const newData = updateInvestment(data, invId, newAmount);
                                setData(newData);
                            }}
                        />
                        <SavingsHistory history={data.history} />
                        <ExpenseDisplay
                            expenses={data.expenses}
                            onTogglePaid={(expenseId) => {
                                const newData = toggleExpensePaid(data, expenseId);
                                setData(newData);
                            }}
                            onAddExpense={handleAddExpense}
                            onUpdateExpense={handleUpdateExpense}
                            onDeleteExpense={handleDeleteExpense}
                        />
                        <DebtsTable
                            debts={data.debts}
                            onAddDebt={handleAddDebt}
                            onDeleteDebt={handleDeleteDebt}
                        />
                    </motion.div>
                );

            case 'income':
                return (
                    <motion.div
                        key="income"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ duration: 0.3 }}
                    >
                        <IncomeManager
                            incomes={data.incomes}
                            onAddIncome={handleAddIncome}
                            onDeleteIncome={handleDeleteIncome}
                            onAddToSavings={handleAddToSavings}
                        />
                    </motion.div>
                );

            case 'debts':
                return (
                    <motion.div
                        key="debts"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ duration: 0.3 }}
                    >
                        <DebtsTable
                            debts={data.debts}
                            onAddDebt={handleAddDebt}
                            onDeleteDebt={handleDeleteDebt}
                        />
                    </motion.div>
                );

            case 'history':
                return (
                    <motion.div
                        key="history"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        transition={{ duration: 0.3 }}
                    >
                        <SummaryView
                            savings={data.savings}
                            incomes={data.incomes}
                            exchangeRate={exchangeRate}
                        />
                    </motion.div>
                );

            default:
                return null;
        }
    };

    return (
        <>
            <div className="app-bg"></div>

            <div className="app-container">
                <motion.header
                    style={{ textAlign: 'center', marginBottom: '2rem' }}
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                >
                    <h1 style={{
                        fontSize: '2.5rem',
                        fontWeight: 800,
                        background: 'linear-gradient(135deg, #ffd700 0%, #00d98b 100%)',
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        color: 'transparent'
                    }}>
                        💎 Family Finance Tracker
                    </h1>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        Yernar & Ayazhan • {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                    </p>
                </motion.header>

                <GoalTracker
                    savings={data.savings}
                    exchangeRate={exchangeRate}
                    exchangeRates={exchangeRates}
                    totalIncome={totalIncome}
                    totalExpenses={totalExpenses}
                    debts={data.debts}
                />

                <Navigation activeTab={activeTab} setActiveTab={setActiveTab} />

                <AnimatePresence mode="wait">
                    {renderContent()}
                </AnimatePresence>
            </div>
        </>
    );
}

export default App;
