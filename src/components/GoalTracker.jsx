import { motion } from 'framer-motion';
import { Target, TrendingUp, Calendar, AlertTriangle } from 'lucide-react';

export default function GoalTracker({ savings, exchangeRate, exchangeRates, totalIncome, totalExpenses, debts = [] }) {
    const GOAL_USD = 100000;
    const ratePLN = exchangeRates?.PLN || exchangeRate || 3.7;
    const rateKZT = exchangeRates?.KZT || 450.0;
    
    const goalPLN = GOAL_USD * ratePLN;
    const goalKZT = GOAL_USD * rateKZT;
    
    const savingsUSD = savings / ratePLN;
    const savingsKZT = savingsUSD * rateKZT;
    const savingsPLN = savings;
    
    const progressPercent = Math.min((savingsUSD / GOAL_USD) * 100, 100);

    const netMonthlySavings = totalIncome - totalExpenses;

    // Calculate months to goal WITH debts factored in
    const calculateProjection = () => {
        if (netMonthlySavings <= 0) return { monthsToGoal: 0, debtsImpact: 0 };

        // Parse debts into month offsets from today
        const today = new Date();
        const debtsByMonth = {};
        let totalDebtAmount = 0;

        debts.forEach(debt => {
            if (debt.dueDate) {
                const dueDate = new Date(debt.dueDate);
                const monthsDiff = (dueDate.getFullYear() - today.getFullYear()) * 12
                    + (dueDate.getMonth() - today.getMonth());

                if (monthsDiff >= 0) { // Only future debts
                    if (!debtsByMonth[monthsDiff]) debtsByMonth[monthsDiff] = 0;
                    debtsByMonth[monthsDiff] += debt.amount;
                    totalDebtAmount += debt.amount;
                }
            }
        });

        // Simulate month by month
        let currentSavings = savings;
        let month = 0;
        const maxMonths = 240; // 20 years max

        while (currentSavings < goalPLN && month < maxMonths) {
            month++;
            currentSavings += netMonthlySavings;

            // Subtract any debts due this month
            if (debtsByMonth[month]) {
                currentSavings -= debtsByMonth[month];
            }
        }

        // Calculate how much debts delayed us
        const simpleMonths = Math.ceil((goalPLN - savings) / netMonthlySavings);
        const debtsImpact = month - simpleMonths;

        return {
            monthsToGoal: month >= maxMonths ? 0 : month,
            debtsImpact: debtsImpact > 0 ? debtsImpact : 0,
            totalDebtAmount
        };
    };

    const { monthsToGoal, debtsImpact, totalDebtAmount } = calculateProjection();

    const projectionDate = new Date();
    projectionDate.setMonth(projectionDate.getMonth() + monthsToGoal);

    const formatDate = (date) => {
        return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    };

    return (
        <motion.div
            className="goal-tracker"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
        >
            <div className="goal-header">
                <div>
                    <div className="goal-title">🎯 Our Big Goal</div>
                    <div className="goal-amount">$100,000 USD</div>
                    <div className="goal-amount-sub" style={{
                        fontSize: '1.05rem',
                        color: 'var(--text-muted)',
                        marginTop: '0.4rem',
                        fontWeight: 500,
                        display: 'flex',
                        gap: '0.75rem',
                        alignItems: 'center'
                    }}>
                        <span>≈ {Math.floor(goalPLN).toLocaleString()} PLN</span>
                        <span style={{ color: 'rgba(255, 255, 255, 0.15)' }}>|</span>
                        <span>≈ {Math.floor(goalKZT).toLocaleString()} KZT</span>
                    </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '0.2rem' }}>Current Rates</div>
                    <div style={{ color: 'var(--accent-gold)', fontSize: '0.95rem', fontWeight: 600 }}>
                        1 USD = {ratePLN.toFixed(2)} PLN
                    </div>
                    <div style={{ color: 'var(--accent-gold)', fontSize: '0.95rem', fontWeight: 600 }}>
                        1 USD = {rateKZT.toFixed(2)} KZT
                    </div>
                </div>
            </div>

            <div className="goal-progress-container">
                <div className="goal-progress-bar">
                    <motion.div
                        className="goal-progress-fill"
                        initial={{ width: 0 }}
                        animate={{ width: `${progressPercent}%` }}
                        transition={{ duration: 1.5, ease: "easeOut" }}
                    />
                </div>

                <div className="goal-stats">
                    <span>
                        <strong style={{ color: 'var(--accent-gold)' }}>
                            ${Math.floor(savingsUSD).toLocaleString()}
                        </strong>
                        {' '}/ ${GOAL_USD.toLocaleString()}
                    </span>
                    <span style={{ color: 'var(--accent-green)', fontWeight: 600 }}>
                        {progressPercent.toFixed(1)}% complete
                    </span>
                </div>
                
                <div className="goal-currency-details" style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '1rem',
                    marginTop: '1.25rem',
                    paddingTop: '1.25rem',
                    borderTop: '1px solid rgba(255, 255, 255, 0.06)'
                }}>
                    <div style={{
                        background: 'rgba(255, 255, 255, 0.02)',
                        border: '1px solid rgba(255, 255, 255, 0.04)',
                        borderRadius: '12px',
                        padding: '0.75rem 1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.25rem'
                    }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Polish Zloty (PLN)</span>
                        <div style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                            <span style={{ color: 'var(--text-main)' }}>{Math.floor(savingsPLN).toLocaleString()} PLN</span>
                            <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.9rem' }}> / {Math.floor(goalPLN).toLocaleString()} PLN</span>
                        </div>
                    </div>
                    <div style={{
                        background: 'rgba(255, 255, 255, 0.02)',
                        border: '1px solid rgba(255, 255, 255, 0.04)',
                        borderRadius: '12px',
                        padding: '0.75rem 1rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.25rem'
                    }}>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Kazakhstani Tenge (KZT)</span>
                        <div style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                            <span style={{ color: 'var(--text-main)' }}>{Math.floor(savingsKZT).toLocaleString()} KZT</span>
                            <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.9rem' }}> / {Math.floor(goalKZT).toLocaleString()} KZT</span>
                        </div>
                    </div>
                </div>
            </div>

            {monthsToGoal > 0 && (
                <motion.div
                    className="goal-projection"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.5 }}
                >
                    <div className="goal-projection-icon">
                        <Calendar size={20} color="#fff" />
                    </div>
                    <div>
                        <div className="goal-projection-text">
                            🚀 At current pace: {formatDate(projectionDate)}
                        </div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            {monthsToGoal} months remaining • Saving {Math.floor(netMonthlySavings).toLocaleString()} PLN/month
                        </div>
                    </div>
                </motion.div>
            )}

            {/* Debt impact warning */}
            {debtsImpact > 0 && (
                <motion.div
                    className="goal-projection"
                    style={{
                        background: 'rgba(239, 68, 68, 0.15)',
                        borderColor: 'rgba(239, 68, 68, 0.3)',
                        marginTop: '0.75rem'
                    }}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.7 }}
                >
                    <div className="goal-projection-icon" style={{ background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)' }}>
                        <AlertTriangle size={20} color="#fff" />
                    </div>
                    <div>
                        <div style={{ color: 'var(--accent-red)', fontWeight: 600, fontSize: '0.95rem' }}>
                            ⚠️ Planned debts add +{debtsImpact} months
                        </div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            {totalDebtAmount.toLocaleString()} PLN in future expenses factored in
                        </div>
                    </div>
                </motion.div>
            )}
        </motion.div>
    );
}
