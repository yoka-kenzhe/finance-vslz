import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import CountUp from 'react-countup';
import confetti from 'canvas-confetti';
import { Sparkles, TrendingUp, CheckCircle2, Circle } from 'lucide-react';

export default function IncomeCelebration({ incomes, totalIncome, totalExpenses, salaryAdded, onToggleSalaryAdded }) {
    const hasRun = useRef(false);
    const netSavings = totalIncome - totalExpenses;

    useEffect(() => {
        if (!hasRun.current) {
            hasRun.current = true;
            // Celebration confetti on mount
            const duration = 2000;
            const end = Date.now() + duration;

            const frame = () => {
                confetti({
                    particleCount: 3,
                    angle: 60,
                    spread: 55,
                    origin: { x: 0, y: 0.6 },
                    colors: ['#00d98b', '#ffd700', '#7c3aed']
                });
                confetti({
                    particleCount: 3,
                    angle: 120,
                    spread: 55,
                    origin: { x: 1, y: 0.6 },
                    colors: ['#00d98b', '#ffd700', '#7c3aed']
                });

                if (Date.now() < end) {
                    requestAnimationFrame(frame);
                }
            };
            frame();
        }
    }, []);

    const getContributionPercent = (amount) => {
        return ((amount / totalIncome) * 100).toFixed(0);
    };

    return (
        <motion.div
            className="income-celebration"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6 }}
        >
            <div className="celebration-header">
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                >
                    <div className="celebration-title">
                        <Sparkles size={20} style={{ display: 'inline', marginRight: '8px', color: 'var(--accent-gold)' }} />
                        This Month's Combined Income
                        <Sparkles size={20} style={{ display: 'inline', marginLeft: '8px', color: 'var(--accent-gold)' }} />
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
                >
                    <div className="celebration-amount">
                        <CountUp
                            end={totalIncome}
                            duration={2}
                            separator=","
                            suffix=" PLN"
                        />
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.8 }}
                    className="celebration-subtitle"
                >
                    <TrendingUp size={16} style={{ display: 'inline', marginRight: '6px', color: 'var(--accent-green)' }} />
                    Net savings this month: <strong style={{ color: 'var(--accent-green)' }}>
                        {netSavings.toLocaleString()} PLN
                    </strong>
                </motion.div>

                {/* Salary Added Checkbox */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1 }}
                    onClick={onToggleSalaryAdded}
                    className="salary-checkbox"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.75rem',
                        marginTop: '1.25rem',
                        padding: '0.75rem 1.5rem',
                        borderRadius: '12px',
                        background: salaryAdded
                            ? 'rgba(0, 217, 139, 0.15)'
                            : 'rgba(255, 255, 255, 0.05)',
                        border: salaryAdded
                            ? '2px solid var(--accent-green)'
                            : '2px solid rgba(255, 255, 255, 0.1)',
                        cursor: 'pointer',
                        transition: 'all 0.3s ease',
                        userSelect: 'none'
                    }}
                >
                    {salaryAdded ? (
                        <CheckCircle2 size={24} style={{ color: 'var(--accent-green)' }} />
                    ) : (
                        <Circle size={24} style={{ color: 'var(--text-muted)' }} />
                    )}
                    <span style={{
                        color: salaryAdded ? 'var(--accent-green)' : 'var(--text-muted)',
                        fontWeight: 600,
                        fontSize: '0.95rem'
                    }}>
                        {salaryAdded ? '✅ Salary added to savings this month' : '💰 Mark salary as added to savings'}
                    </span>
                </motion.div>
            </div>

            <div className="income-cards">
                {incomes.map((income, index) => (
                    <motion.div
                        key={income.id}
                        className="income-card"
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 + index * 0.2 }}
                        whileHover={{ scale: 1.05 }}
                    >
                        <div className="income-card-name">{income.name}</div>
                        <div className="income-card-amount">
                            <CountUp
                                end={income.amount}
                                duration={1.5}
                                delay={0.5 + index * 0.2}
                                separator=","
                            /> PLN
                        </div>
                        <div className="income-card-contribution">
                            {getContributionPercent(income.amount)}% of total income
                        </div>
                    </motion.div>
                ))}
            </div>
        </motion.div>
    );
}
