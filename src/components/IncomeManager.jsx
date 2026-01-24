import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Trash2, PiggyBank, X } from 'lucide-react';

export default function IncomeManager({ incomes, onAddIncome, onDeleteIncome, onAddToSavings }) {
    const [showModal, setShowModal] = useState(false);
    const [showSavingsModal, setShowSavingsModal] = useState(false);
    const [newIncome, setNewIncome] = useState({ name: '', amount: '', date: '' });
    const [savingsAmount, setSavingsAmount] = useState('');

    const totalIncome = incomes.reduce((sum, i) => sum + i.amount, 0);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (newIncome.name && newIncome.amount) {
            onAddIncome(newIncome);
            setNewIncome({ name: '', amount: '', date: '' });
            setShowModal(false);
        }
    };

    const handleAddToSavings = (e) => {
        e.preventDefault();
        if (savingsAmount && parseFloat(savingsAmount) > 0) {
            onAddToSavings(parseFloat(savingsAmount));
            setSavingsAmount('');
            setShowSavingsModal(false);
        }
    };

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">💰 Income Management</h2>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button className="btn btn-gold" onClick={() => setShowSavingsModal(true)}>
                        <PiggyBank size={18} />
                        Add to Savings
                    </button>
                    <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                        <Plus size={18} />
                        Add Income
                    </button>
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
                            <th>Name</th>
                            <th>Amount</th>
                            <th>Date</th>
                            <th style={{ width: '100px' }}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {incomes.map((income, index) => (
                            <motion.tr
                                key={income.id}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: index * 0.1 }}
                            >
                                <td>{income.name}</td>
                                <td className="amount">{income.amount.toLocaleString()} PLN</td>
                                <td style={{ color: 'var(--text-muted)' }}>{income.date}</td>
                                <td>
                                    <button
                                        className="btn btn-danger"
                                        onClick={() => onDeleteIncome(income.id)}
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </motion.tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr style={{ borderTop: '2px solid var(--glass-border)' }}>
                            <td style={{ fontWeight: 700 }}>Total</td>
                            <td className="amount" style={{ fontSize: '1.2rem' }}>
                                {totalIncome.toLocaleString()} PLN
                            </td>
                            <td colSpan={2}></td>
                        </tr>
                    </tfoot>
                </table>
            </motion.div>

            {/* Add Income Modal */}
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
                                <h3 className="modal-title">Add New Income</h3>
                                <button className="modal-close" onClick={() => setShowModal(false)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Name</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        value={newIncome.name}
                                        onChange={e => setNewIncome({ ...newIncome, name: e.target.value })}
                                        placeholder="e.g., Yernar Bonus"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Amount (PLN)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={newIncome.amount}
                                        onChange={e => setNewIncome({ ...newIncome, amount: e.target.value })}
                                        placeholder="e.g., 5000"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Date</label>
                                    <input
                                        type="date"
                                        className="form-input"
                                        value={newIncome.date}
                                        onChange={e => setNewIncome({ ...newIncome, date: e.target.value })}
                                    />
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-danger" onClick={() => setShowModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-success">
                                        Add Income
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Add to Savings Modal */}
            <AnimatePresence>
                {showSavingsModal && (
                    <motion.div
                        className="modal-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowSavingsModal(false)}
                    >
                        <motion.div
                            className="modal"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">🐷 Add to Savings</h3>
                                <button className="modal-close" onClick={() => setShowSavingsModal(false)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleAddToSavings}>
                                <div className="form-group">
                                    <label className="form-label">Amount to Add (PLN)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={savingsAmount}
                                        onChange={e => setSavingsAmount(e.target.value)}
                                        placeholder="e.g., 10000"
                                        required
                                    />
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-danger" onClick={() => setShowSavingsModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-gold">
                                        <PiggyBank size={18} />
                                        Add to Savings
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
