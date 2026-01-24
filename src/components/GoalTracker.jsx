import { motion } from 'framer-motion';
import { Target, TrendingUp, Calendar, AlertTriangle } from 'lucide-react';

export default function GoalTracker({ savings, exchangeRate, totalIncome, totalExpenses, debts = [] }) {
    const GOAL_USD = 100000;
    const goalPLN = GOAL_USD * exchangeRate;
    const savingsUSD = savings / exchangeRate;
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
                </div>
                <div style={{ textAlign: 'right' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Current Rate</div>
                    <div style={{ color: 'var(--accent-gold)', fontSize: '1.2rem', fontWeight: 600 }}>
                        1 USD = {exchangeRate.toFixed(2)} PLN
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
