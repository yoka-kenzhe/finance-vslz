import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Circle, Edit2, Trash2, Plus, X } from 'lucide-react';

const EXPENSE_ICONS = {
    'Rent': '🏠',
    'Food': '🍽️',
    'Ayazhan Personal': '👩',
    'Yernar Personal': '👨',
    'Error Budget': '⚠️'
};

export default function ExpenseDisplay({ expenses, onTogglePaid, onAddExpense, onUpdateExpense, onDeleteExpense }) {
    const [showAddModal, setShowAddModal] = useState(false);
    const [editModalExpense, setEditModalExpense] = useState(null);
    const [newExpense, setNewExpense] = useState({ name: '', amount: '' });
    const [editExpenseData, setEditExpenseData] = useState({ name: '', amount: '' });
    const [isEditMode, setIsEditMode] = useState(false);

    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const paidCount = expenses.filter(e => e.paid).length;

    const handleAddSubmit = (e) => {
        e.preventDefault();
        if (newExpense.name && newExpense.amount) {
            onAddExpense(newExpense);
            setNewExpense({ name: '', amount: '' });
            setShowAddModal(false);
        }
    };

    const handleEditSubmit = (e) => {
        e.preventDefault();
        if (editExpenseData.name && editExpenseData.amount) {
            onUpdateExpense(editModalExpense.id, {
                name: editExpenseData.name,
                amount: editExpenseData.amount
            });
            setEditModalExpense(null);
        }
    };

    const openEditModal = (expense) => {
        setEditModalExpense(expense);
        setEditExpenseData({ name: expense.name, amount: expense.amount });
    };

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">📊 Monthly Expenses (Fixed)</h2>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <div style={{
                        color: paidCount === expenses.length ? 'var(--accent-green)' : 'var(--text-muted)',
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        marginRight: '0.5rem'
                    }}>
                        {paidCount}/{expenses.length} paid
                    </div>
                    <button 
                        className="btn" 
                        style={{ padding: '0.5rem', background: isEditMode ? 'var(--glass-border)' : 'transparent', border: '1px solid var(--glass-border)' }}
                        onClick={() => setIsEditMode(!isEditMode)}
                        title="Toggle Edit Mode"
                    >
                        <Edit2 size={16} />
                    </button>
                    {isEditMode && (
                        <button className="btn btn-primary" style={{ padding: '0.5rem' }} onClick={() => setShowAddModal(true)}>
                            <Plus size={16} />
                        </button>
                    )}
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
                            <th style={{ textAlign: 'center' }}>{isEditMode ? 'Actions' : 'Paid'}</th>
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
                                    opacity: (!isEditMode && expense.paid) ? 0.6 : 1,
                                    textDecoration: (!isEditMode && expense.paid) ? 'line-through' : 'none'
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
                                    {isEditMode ? (
                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                            <button className="btn" style={{ padding: '0.35rem', color: 'var(--text-main)', border: '1px solid var(--glass-border)' }} onClick={() => openEditModal(expense)}>
                                                <Edit2 size={14} />
                                            </button>
                                            <button className="btn btn-danger" style={{ padding: '0.35rem' }} onClick={() => onDeleteExpense(expense.id)}>
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ) : (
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
                                    )}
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

            {/* Add Expense Modal */}
            <AnimatePresence>
                {showAddModal && (
                    <motion.div
                        className="modal-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowAddModal(false)}
                    >
                        <motion.div
                            className="modal"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">Add New Expense</h3>
                                <button className="modal-close" onClick={() => setShowAddModal(false)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleAddSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Name</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        value={newExpense.name}
                                        onChange={e => setNewExpense({ ...newExpense, name: e.target.value })}
                                        placeholder="e.g., Netflix"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Amount (PLN)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={newExpense.amount}
                                        onChange={e => setNewExpense({ ...newExpense, amount: e.target.value })}
                                        placeholder="e.g., 60"
                                        required
                                    />
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-danger" onClick={() => setShowAddModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        Add Expense
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Edit Expense Modal */}
            <AnimatePresence>
                {editModalExpense && (
                    <motion.div
                        className="modal-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setEditModalExpense(null)}
                    >
                        <motion.div
                            className="modal"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">Edit Expense</h3>
                                <button className="modal-close" onClick={() => setEditModalExpense(null)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleEditSubmit}>
                                <div className="form-group">
                                    <label className="form-label">Name</label>
                                    <input
                                        type="text"
                                        className="form-input"
                                        value={editExpenseData.name}
                                        onChange={e => setEditExpenseData({ ...editExpenseData, name: e.target.value })}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Amount (PLN)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={editExpenseData.amount}
                                        onChange={e => setEditExpenseData({ ...editExpenseData, amount: e.target.value })}
                                        required
                                    />
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-danger" onClick={() => setEditModalExpense(null)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        Save Changes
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
