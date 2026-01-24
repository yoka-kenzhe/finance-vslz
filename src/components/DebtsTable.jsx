import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Trash2, X, AlertTriangle } from 'lucide-react';

export default function DebtsTable({ debts, onAddDebt, onDeleteDebt }) {
    const [showModal, setShowModal] = useState(false);
    const [newDebt, setNewDebt] = useState({ name: '', amount: '', dueDate: '' });

    const handleSubmit = (e) => {
        e.preventDefault();
        if (newDebt.name && newDebt.dueDate) {
            onAddDebt(newDebt);
            setNewDebt({ name: '', amount: '', dueDate: '' });
            setShowModal(false);
        }
    };

    const totalDebt = debts.reduce((sum, d) => sum + (d.amount || 0), 0);

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">📋 Future Debts & Planned Expenses</h2>
                <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                    <Plus size={18} />
                    Add Debt
                </button>
            </div>

            <motion.div
                className="glass-card debt-card"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                {debts.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-state-icon">✨</div>
                        <p>No upcoming debts! Keep it up!</p>
                    </div>
                ) : (
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Description</th>
                                <th>Amount</th>
                                <th>Due Date</th>
                                <th style={{ width: '100px' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {debts.map((debt, index) => (
                                <motion.tr
                                    key={debt.id}
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: index * 0.1 }}
                                >
                                    <td>
                                        <AlertTriangle size={16} style={{ color: 'var(--accent-red)', marginRight: '8px' }} />
                                        {debt.name}
                                    </td>
                                    <td className="expense-amount">
                                        {debt.amount ? `-${debt.amount.toLocaleString()} PLN` : '-'}
                                    </td>
                                    <td style={{ color: 'var(--text-muted)' }}>{debt.dueDate}</td>
                                    <td>
                                        <button
                                            className="btn btn-danger"
                                            onClick={() => onDeleteDebt(debt.id)}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </td>
                                </motion.tr>
                            ))}
                        </tbody>
                        {totalDebt > 0 && (
                            <tfoot>
                                <tr style={{ borderTop: '2px solid var(--glass-border)' }}>
                                    <td style={{ fontWeight: 700 }}>Total Planned</td>
                                    <td className="expense-amount" style={{ fontSize: '1.2rem' }}>
                                        -{totalDebt.toLocaleString()} PLN
                                    </td>
                                    <td colSpan={2}></td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                )}
            </motion.div>

            {/* Add Debt Modal */}
            <AnimatePresence>
                {showModal && (
                    <motion.div
                        className="modal-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowModal(false)}
                    >
                        <motion.div
                            className="modal"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">Add Future Debt</h3>
                                <button className="modal-close" onClick={() => setShowModal(false)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Description</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        value={newDebt.name}
                                        onChange={e => setNewDebt({ ...newDebt, name: e.target.value })}
                                        placeholder="e.g., Car Payment"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Amount (PLN) - Optional</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={newDebt.amount}
                                        onChange={e => setNewDebt({ ...newDebt, amount: e.target.value })}
                                        placeholder="e.g., 15000"
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Due Date</label>
                                    <input
                                        type="date"
                                        className="form-input"
                                        value={newDebt.dueDate}
                                        onChange={e => setNewDebt({ ...newDebt, dueDate: e.target.value })}
                                        required
                                    />
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-danger" onClick={() => setShowModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        Add Debt
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
