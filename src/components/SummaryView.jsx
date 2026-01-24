import { useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';

const EXPENSES_DATA = [
    { name: 'Rent', amount: 4600 },
    { name: 'Food', amount: 2500 },
    { name: 'Ayazhan Personal', amount: 3000 },
    { name: 'Yernar Personal', amount: 2000 },
    { name: 'Error Budget', amount: 3160 }
];

const COLORS = ['#7c3aed', '#3b82f6', '#ec4899', '#f59e0b', '#10b981'];

export default function SummaryView({ savings, incomes, exchangeRate }) {
    const [view, setView] = useState('monthly');

    const totalIncome = incomes.reduce((sum, i) => sum + i.amount, 0);
    const totalExpenses = EXPENSES_DATA.reduce((sum, e) => sum + e.amount, 0);
    const netSavings = totalIncome - totalExpenses;

    const yearlyMultiplier = view === 'yearly' ? 12 : 1;

    const barData = [
        { name: 'Income', value: totalIncome * yearlyMultiplier, fill: '#00d98b' },
        { name: 'Expenses', value: totalExpenses * yearlyMultiplier, fill: '#ef4444' },
        { name: 'Net', value: netSavings * yearlyMultiplier, fill: '#ffd700' }
    ];

    const pieData = EXPENSES_DATA.map((exp, idx) => ({
        name: exp.name,
        value: exp.amount,
        color: COLORS[idx % COLORS.length]
    }));

    const CustomTooltip = ({ active, payload }) => {
        if (active && payload && payload.length) {
            return (
                <div style={{
                    background: 'rgba(15, 15, 18, 0.95)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    padding: '0.75rem',
                    borderRadius: '8px'
                }}>
                    <p style={{ fontWeight: 600 }}>{payload[0].name}</p>
                    <p style={{ color: payload[0].payload.fill || '#00d98b' }}>
                        {payload[0].value.toLocaleString()} PLN
                    </p>
                </div>
            );
        }
        return null;
    };

    return (
        <div className="section">
            <div className="section-header">
                <h2 className="section-title">📈 Financial Summary</h2>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                        className={`btn ${view === 'monthly' ? 'btn-primary' : ''}`}
                        style={view !== 'monthly' ? { background: 'var(--glass-bg)', color: 'var(--text-muted)' } : {}}
                        onClick={() => setView('monthly')}
                    >
                        Monthly
                    </button>
                    <button
                        className={`btn ${view === 'yearly' ? 'btn-primary' : ''}`}
                        style={view !== 'yearly' ? { background: 'var(--glass-bg)', color: 'var(--text-muted)' } : {}}
                        onClick={() => setView('yearly')}
                    >
                        Yearly
                    </button>
                </div>
            </div>

            <div className="summary-grid">
                <motion.div
                    className="summary-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                >
                    <TrendingUp size={24} style={{ color: 'var(--accent-green)', marginBottom: '0.5rem' }} />
                    <div className="summary-card-value income">
                        {(totalIncome * yearlyMultiplier).toLocaleString()} PLN
                    </div>
                    <div className="summary-card-label">Total {view === 'yearly' ? 'Yearly' : 'Monthly'} Income</div>
                </motion.div>

                <motion.div
                    className="summary-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                >
                    <TrendingDown size={24} style={{ color: 'var(--accent-red)', marginBottom: '0.5rem' }} />
                    <div className="summary-card-value expense">
                        {(totalExpenses * yearlyMultiplier).toLocaleString()} PLN
                    </div>
                    <div className="summary-card-label">Total {view === 'yearly' ? 'Yearly' : 'Monthly'} Expenses</div>
                </motion.div>

                <motion.div
                    className="summary-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                >
                    <Wallet size={24} style={{ color: 'var(--accent-gold)', marginBottom: '0.5rem' }} />
                    <div className="summary-card-value savings">
                        {savings.toLocaleString()} PLN
                    </div>
                    <div className="summary-card-label">Current Savings (${Math.floor(savings / exchangeRate).toLocaleString()} USD)</div>
                </motion.div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
                <motion.div
                    className="glass-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                >
                    <h3 style={{ marginBottom: '1rem', fontSize: '1rem', color: 'var(--text-muted)' }}>
                        Income vs Expenses ({view === 'yearly' ? 'Yearly' : 'Monthly'})
                    </h3>
                    <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={barData}>
                            <XAxis dataKey="name" stroke="var(--text-muted)" />
                            <YAxis stroke="var(--text-muted)" />
                            <Tooltip content={<CustomTooltip />} />
                            <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                                {barData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.fill} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </motion.div>

                <motion.div
                    className="glass-card"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                >
                    <h3 style={{ marginBottom: '1rem', fontSize: '1rem', color: 'var(--text-muted)' }}>
                        Expense Breakdown
                    </h3>
                    <ResponsiveContainer width="100%" height={250}>
                        <PieChart>
                            <Pie
                                data={pieData}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={90}
                                paddingAngle={3}
                                dataKey="value"
                            >
                                {pieData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                            <Tooltip content={<CustomTooltip />} />
                        </PieChart>
                    </ResponsiveContainer>
                    <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                        justifyContent: 'center',
                        marginTop: '0.5rem'
                    }}>
                        {pieData.map((item, idx) => (
                            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem' }}>
                                <div style={{ width: 10, height: 10, borderRadius: '50%', background: item.color }} />
                                <span style={{ color: 'var(--text-muted)' }}>{item.name}</span>
                            </div>
                        ))}
                    </div>
                </motion.div>
            </div>
        </div>
    );
}
