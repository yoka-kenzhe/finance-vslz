import { LayoutDashboard, Wallet, CreditCard, Clock, TrendingUp } from 'lucide-react';

const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'income', label: 'Income', icon: Wallet },
    { id: 'debts', label: 'Debts', icon: CreditCard },
    { id: 'history', label: 'Summary', icon: TrendingUp }
];

export default function Navigation({ activeTab, setActiveTab }) {
    return (
        <nav className="nav-tabs">
            {tabs.map(tab => {
                const Icon = tab.icon;
                return (
                    <button
                        key={tab.id}
                        className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                        onClick={() => setActiveTab(tab.id)}
                    >
                        <Icon size={18} />
                        {tab.label}
                    </button>
                );
            })}
        </nav>
    );
}
