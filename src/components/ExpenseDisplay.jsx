import { motion } from 'framer-motion';
import { CheckCircle2, Circle } from 'lucide-react';

const EXPENSE_ICONS = {
    'Rent': '🏠',
    'Food': '🍽️',
    'Ayazhan Personal': '👩',
    'Yernar Personal': '👨',
    'Error Budget': '⚠️'
};

export default function ExpenseDisplay({ expenses, onTogglePaid }) {
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const paidCount = expenses.filter(e => e.paid).length;

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">📊 Monthly Expenses (Fixed)</h2>
                <div style={{
                    color: paidCount === expenses.length ? 'var(--accent-green)' : 'var(--text-muted)',
                    fontSize: '0.9rem',
                    fontWeight: 600
                }}>
                    {paidCount}/{expenses.length} paid
                </div>
            </div>

            <motion.div
                className="glass-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Category</th>
                            <th>Amount</th>
                            <th style={{ textAlign: 'center' }}>Paid</th>
                        </tr>
                    </thead>
                    <tbody>
                        {expenses.map((expense, index) => (
                            <motion.tr
                                key={expense.id}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.08 }}
                                style={{
                                    opacity: expense.paid ? 0.6 : 1,
                                    textDecoration: expense.paid ? 'line-through' : 'none'
                                }}
                            >
                                <td>
                                    <span style={{ marginRight: '8px' }}>
                                        {EXPENSE_ICONS[expense.name] || '💰'}
                                    </span>
                                    {expense.name}
                                </td>
                                <td className="expense-amount">-{expense.amount.toLocaleString()} PLN</td>
                                <td style={{ textAlign: 'center' }}>
                                    <motion.div
                                        whileHover={{ scale: 1.2 }}
                                        whileTap={{ scale: 0.9 }}
                                        onClick={() => onTogglePaid(expense.id)}
                                        style={{ cursor: 'pointer', display: 'inline-block' }}
                                    >
                                        {expense.paid ? (
                                            <CheckCircle2 size={22} style={{ color: 'var(--accent-green)' }} />
                                        ) : (
                                            <Circle size={22} style={{ color: 'var(--text-muted)' }} />
                                        )}
                                    </motion.div>
                                </td>
                            </motion.tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr style={{ borderTop: '2px solid var(--glass-border)' }}>
                            <td style={{ fontWeight: 700 }}>Total Expenses</td>
                            <td className="expense-amount" style={{ fontSize: '1.2rem' }}>
                                -{totalExpenses.toLocaleString()} PLN
                            </td>
                            <td></td>
                        </tr>
                    </tfoot>
                </table>
            </motion.div>
        </div>
    );
}
