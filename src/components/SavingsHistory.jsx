import { motion } from 'framer-motion';
import { ArrowUpCircle, ArrowDownCircle, Clock } from 'lucide-react';

export default function SavingsHistory({ history }) {
    // Filter only savings-related history
    const savingsHistory = history
        .filter(h => h.type === 'savings_add' || h.type === 'savings_withdraw')
        .sort((a, b) => new Date(b.date) - new Date(a.date)) // Most recent first
        .slice(0, 10); // Show last 10 transactions

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (savingsHistory.length === 0) {
        return (
            <div className="section">
                <div className="section-header">
                    <h2 className="section-title">📜 Savings History</h2>
                </div>
                <div className="glass-card" style={{ textAlign: 'center', padding: '2rem' }}>
                    <Clock size={32} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
                    <p style={{ color: 'var(--text-muted)' }}>No transactions yet</p>
                </div>
            </div>
        );
    }

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">📜 Savings History</h2>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    Last {savingsHistory.length} transactions
                </span>
            </div>

            <motion.div
                className="glass-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <div className="history-list">
                    {savingsHistory.map((item, index) => {
                        const isDeposit = item.type === 'savings_add';
                        return (
                            <motion.div
                                key={item.id}
                                className="history-item"
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.05 }}
                            >
                                <div className="history-icon">
                                    {isDeposit ? (
                                        <ArrowUpCircle size={24} style={{ color: 'var(--accent-green)' }} />
                                    ) : (
                                        <ArrowDownCircle size={24} style={{ color: 'var(--accent-red)' }} />
                                    )}
                                </div>
                                <div className="history-details">
                                    <div className="history-type">
                                        {isDeposit ? 'Deposit' : 'Withdrawal'}
                                    </div>
                                    <div className="history-date">
                                        {formatDate(item.date)}
                                    </div>
                                </div>
                                <div className={`history-amount ${isDeposit ? 'positive' : 'negative'}`}>
                                    {isDeposit ? '+' : '-'}{item.amount.toLocaleString()} PLN
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </motion.div>
        </div>
    );
}
