import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import CountUp from 'react-countup';
import { PiggyBank, TrendingUp, Plus, Minus, X, Coins, Check } from 'lucide-react';

export default function SavingsInvestments({ savings, exchangeRate, investments, onAddToSavings, onWithdraw, onUpdateInvestment }) {
    const [showAddModal, setShowAddModal] = useState(false);
    const [showWithdrawModal, setShowWithdrawModal] = useState(false);
    const [amount, setAmount] = useState('');
    const [editingId, setEditingId] = useState(null);
    const [editValue, setEditValue] = useState('');

    const savingsUSD = savings / exchangeRate;

    const handleAdd = (e) => {
        e.preventDefault();
        if (amount && parseFloat(amount) > 0) {
            onAddToSavings(parseFloat(amount));
            setAmount('');
            setShowAddModal(false);
        }
    };

    const handleWithdraw = (e) => {
        e.preventDefault();
        if (amount && parseFloat(amount) > 0) {
            onWithdraw(parseFloat(amount));
            setAmount('');
            setShowWithdrawModal(false);
        }
    };

    // Use investments from props, with fallback
    const investmentsList = investments || [
        { id: 'emergency', name: 'Emergency Fund', amount: 30000, icon: '🏦' },
        { id: 'stocks', name: 'Stock Portfolio', amount: 20000, icon: '📈' },
        { id: 'crypto', name: 'Crypto', amount: 5000, icon: '₿' },
        { id: 'realestate', name: 'Real Estate', amount: 0, icon: '🏠' }
    ];

    const totalInvestments = investmentsList.reduce((sum, inv) => sum + inv.amount, 0);
    const liquidCash = savings - totalInvestments;

    const startEditing = (inv) => {
        setEditingId(inv.id);
        setEditValue(inv.amount.toString());
    };

    const saveEdit = (invId) => {
        const newAmount = parseFloat(editValue) || 0;
        if (newAmount >= 0 && onUpdateInvestment) {
            onUpdateInvestment(invId, newAmount);
        }
        setEditingId(null);
        setEditValue('');
    };

    const handleKeyDown = (e, invId) => {
        if (e.key === 'Enter') {
            saveEdit(invId);
        } else if (e.key === 'Escape') {
            setEditingId(null);
            setEditValue('');
        }
    };

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">💎 Savings & Investments</h2>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-danger" onClick={() => setShowWithdrawModal(true)}>
                        <Minus size={18} />
                        Withdraw
                    </button>
                    <button className="btn btn-gold" onClick={() => setShowAddModal(true)}>
                        <Plus size={18} />
                        Add
                    </button>
                </div>
            </div>

            {/* Main Savings Display */}
            <motion.div
                className="savings-hero"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <div className="savings-hero-content">
                    <div className="savings-icon-container">
                        <PiggyBank size={48} />
                    </div>
                    <div className="savings-amounts">
                        <div className="savings-main-amount">
                            <CountUp
                                end={savings}
                                duration={1.5}
                                separator=","
                                suffix=" PLN"
                            />
                        </div>
                        <div className="savings-usd-amount">
                            ≈ ${Math.floor(savingsUSD).toLocaleString()} USD
                        </div>
                    </div>
                </div>

                <div className="savings-breakdown">
                    <div className="savings-breakdown-item">
                        <Coins size={20} style={{ color: 'var(--accent-green)' }} />
                        <div>
                            <div className="breakdown-value">{liquidCash.toLocaleString()} PLN</div>
                            <div className="breakdown-label">Liquid Cash</div>
                        </div>
                    </div>
                    <div className="savings-breakdown-item">
                        <TrendingUp size={20} style={{ color: 'var(--accent-purple)' }} />
                        <div>
                            <div className="breakdown-value">{totalInvestments.toLocaleString()} PLN</div>
                            <div className="breakdown-label">Invested</div>
                        </div>
                    </div>
                </div>
            </motion.div>

            {/* Investments Grid */}
            <div className="investments-grid">
                {investmentsList.map((inv, index) => (
                    <motion.div
                        key={inv.id}
                        className="investment-card glass-card"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                    >
                        <div className="investment-icon">{inv.icon}</div>
                        <div className="investment-name">{inv.name}</div>

                        {editingId === inv.id ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <input
                                    type="number"
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => handleKeyDown(e, inv.id)}
                                    onBlur={() => saveEdit(inv.id)}
                                    autoFocus
                                    style={{
                                        background: 'rgba(255,255,255,0.1)',
                                        border: '2px solid var(--accent-green)',
                                        borderRadius: '8px',
                                        padding: '0.5rem',
                                        color: 'var(--text-primary)',
                                        fontSize: '1.1rem',
                                        width: '120px',
                                        textAlign: 'center',
                                        outline: 'none'
                                    }}
                                />
                                <motion.button
                                    whileHover={{ scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                    onClick={() => saveEdit(inv.id)}
                                    style={{
                                        background: 'var(--accent-green)',
                                        border: 'none',
                                        borderRadius: '50%',
                                        width: '28px',
                                        height: '28px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <Check size={16} color="#000" />
                                </motion.button>
                            </div>
                        ) : (
                            <motion.div
                                className="investment-amount"
                                onClick={() => startEditing(inv)}
                                whileHover={{ scale: 1.05, color: 'var(--accent-gold)' }}
                                style={{ cursor: 'pointer' }}
                                title="Click to edit"
                            >
                                {inv.amount.toLocaleString()} PLN
                            </motion.div>
                        )}

                        <div className="investment-percent">
                            {savings > 0 ? ((inv.amount / savings) * 100).toFixed(1) : 0}% of total
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* Add to Savings Modal */}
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
                                <h3 className="modal-title">🐷 Add to Savings</h3>
                                <button className="modal-close" onClick={() => setShowAddModal(false)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleAdd}>
                                <div className="form-group">
                                    <label className="form-label">Amount to Add (PLN)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={amount}
                                        onChange={e => setAmount(e.target.value)}
                                        placeholder="e.g., 10000"
                                        autoFocus
                                        required
                                    />
                                </div>

                                <div style={{
                                    background: 'rgba(0, 217, 139, 0.1)',
                                    padding: '1rem',
                                    borderRadius: '10px',
                                    marginBottom: '1rem'
                                }}>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                        New total will be:
                                    </div>
                                    <div style={{ color: 'var(--accent-green)', fontSize: '1.3rem', fontWeight: 700 }}>
                                        {(savings + (parseFloat(amount) || 0)).toLocaleString()} PLN
                                    </div>
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-danger" onClick={() => setShowAddModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-gold">
                                        <PiggyBank size={18} />
                                        Add
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Withdraw from Savings Modal */}
            <AnimatePresence>
                {showWithdrawModal && (
                    <motion.div
                        className="modal-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowWithdrawModal(false)}
                    >
                        <motion.div
                            className="modal"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h3 className="modal-title">💸 Withdraw from Savings</h3>
                                <button className="modal-close" onClick={() => setShowWithdrawModal(false)}>
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleWithdraw}>
                                <div className="form-group">
                                    <label className="form-label">Amount to Withdraw (PLN)</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={amount}
                                        onChange={e => setAmount(e.target.value)}
                                        placeholder="e.g., 5000"
                                        max={savings}
                                        autoFocus
                                        required
                                    />
                                </div>

                                <div style={{
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    padding: '1rem',
                                    borderRadius: '10px',
                                    marginBottom: '1rem'
                                }}>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                        New total will be:
                                    </div>
                                    <div style={{ color: 'var(--accent-red)', fontSize: '1.3rem', fontWeight: 700 }}>
                                        {Math.max(0, savings - (parseFloat(amount) || 0)).toLocaleString()} PLN
                                    </div>
                                    {parseFloat(amount) > savings && (
                                        <div style={{ color: 'var(--accent-red)', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                                            ⚠️ Can't withdraw more than available
                                        </div>
                                    )}
                                </div>

                                <div className="modal-actions">
                                    <button type="button" className="btn" style={{ background: 'var(--glass-bg)' }} onClick={() => setShowWithdrawModal(false)}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-danger" style={{ background: 'var(--accent-red)', color: 'white', border: 'none' }}>
                                        <Minus size={18} />
                                        Withdraw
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
