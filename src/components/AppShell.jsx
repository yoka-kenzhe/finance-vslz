import React from 'react';
import {
    Home,
    CreditCard,
    Landmark,
    BarChart3,
    CalendarRange,
    Users,
    Plus,
    Upload,
    Settings,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import { CURRENCIES } from '../currencyService';
import { INSTITUTIONS, monthLabel } from '../lib/schema';

const NAV_ITEMS = [
    { id: 'home', label: 'Today', Icon: Home },
    { id: 'accounts', label: 'Accounts', Icon: Landmark },
    { id: 'us', label: 'Us', Icon: Users },
    { id: 'activity', label: 'Activity', Icon: CreditCard },
    { id: 'insights', label: 'Insights', Icon: BarChart3 },
    { id: 'plan', label: 'Plan 2027', Icon: CalendarRange },
];

export default function AppShell({
    activeView,
    onChangeView,
    selectedMonth,
    onShiftMonth,
    displayCurrency,
    onChangeCurrency,
    sync,
    cloudMode,
    inboxCount,
    accounts,
    onOpenQuickLog,
    onOpenImport,
    onOpenSettings,
    children,
}) {
    const coreInsts = ['pko', 'millennium', 'pekao', 'kaspi', 'freedom', 'ibkr'];

    const syncLabel =
        sync === 'syncing'
            ? 'Syncing…'
            : sync === 'saving'
            ? 'Saving…'
            : sync === 'offline'
            ? 'Offline (Local)'
            : sync === 'local'
            ? 'Local IndexedDB'
            : cloudMode === 'v3'
            ? 'Synced · Sheets v3'
            : 'Local + Sheets';

    return (
        <div className="app-layout">
            <div className="aurora" />

            {/* Desktop Left Sidebar */}
            <aside className="sidebar">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div className="sidebar-brand">
                        <div className="brand-mark">F</div>
                        <div style={{ minWidth: 0 }}>
                            <div className="brand-title">Family Finance</div>
                            <div className="brand-sub">
                                <span className={`sync-dot ${sync}`} />
                                <span>{syncLabel}</span>
                            </div>
                        </div>
                    </div>

                    <button type="button" className="nav-cta" onClick={() => onOpenQuickLog()}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <Plus size={16} strokeWidth={2.5} />
                            Quick Log
                        </span>
                        <kbd>N</kbd>
                    </button>

                    <nav aria-label="Main navigation" className="side-nav">
                        {NAV_ITEMS.map(({ id, label, Icon }) => (
                            <button
                                key={id}
                                type="button"
                                className="side-nav-item"
                                aria-current={activeView === id ? 'page' : undefined}
                                onClick={() => onChangeView(id)}
                            >
                                <span className="side-nav-left">
                                    <Icon size={18} />
                                    <span>{label}</span>
                                </span>
                                {id === 'activity' && inboxCount > 0 && (
                                    <span className="nav-badge">{inboxCount}</span>
                                )}
                                {id === 'accounts' && (
                                    <span className="faint" style={{ fontSize: '0.75rem' }}>
                                        {accounts.length}
                                    </span>
                                )}
                            </button>
                        ))}
                    </nav>
                </div>

                {/* Statement Freshness Widget */}
                <div className="sidebar-freshness">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                        <span style={{ fontWeight: 700 }}>Bank Statements</span>
                        <button
                            type="button"
                            onClick={() => onOpenImport()}
                            style={{ color: 'var(--emerald)', fontWeight: 700 }}
                        >
                            Drop files
                        </button>
                    </div>
                    <div className="freshness-chips">
                        {coreInsts.map((instId) => {
                            const meta = INSTITUTIONS[instId];
                            const acc = accounts.find((a) => a.institution === instId);
                            const days = acc?.daysSinceImport;
                            const isFresh = days !== null && days !== undefined && days <= 7;
                            const isStale = days !== null && days !== undefined && days > 7;
                            return (
                                <button
                                    key={instId}
                                    type="button"
                                    className={`fresh-chip ${isFresh ? 'fresh' : isStale ? 'stale' : ''}`}
                                    title={`${meta.name}: ${days === null || days === undefined ? 'Not imported yet' : days === 0 ? 'Imported today' : `${days}d ago`}`}
                                    onClick={() => onOpenImport(acc?.id || null)}
                                >
                                    {meta.short} {isFresh ? '✓' : isStale ? `${days}d` : '·'}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </aside>

            {/* Main Content Column */}
            <div className="main-col">
                <header className="topbar-wrap">
                    <div className="topbar-inner">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {activeView === 'us' || activeView === 'accounts' || activeView === 'plan' ? (
                                <span className="pill" style={{ fontSize: '0.8rem' }}>
                                    {activeView === 'us'
                                        ? 'Monthly & Weekly Baseline'
                                        : activeView === 'accounts'
                                        ? 'Live Balances & Capital'
                                        : '2027 Financial Roadmap'}
                                </span>
                            ) : (
                                <div className="month-nav" role="group" aria-label="Select month">
                                    <button
                                        type="button"
                                        className="month-nav-btn"
                                        aria-label="Previous month"
                                        onClick={() => onShiftMonth(-1)}
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <span className="month-nav-label num">{monthLabel(selectedMonth)}</span>
                                    <button
                                        type="button"
                                        className="month-nav-btn"
                                        aria-label="Next month"
                                        onClick={() => onShiftMonth(1)}
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="topbar-right">
                            <div className="segmented" role="group" aria-label="Display currency">
                                {CURRENCIES.map((cur) => (
                                    <button
                                        key={cur}
                                        type="button"
                                        aria-pressed={displayCurrency === cur}
                                        onClick={() => onChangeCurrency(cur)}
                                    >
                                        {cur}
                                    </button>
                                ))}
                            </div>

                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => onOpenImport()}
                                aria-label="Import bank statement"
                            >
                                <Upload size={14} />
                                <span className="hide-xs">Import</span>
                            </button>

                            <button
                                type="button"
                                className="icon-btn"
                                onClick={onOpenSettings}
                                aria-label="Settings"
                            >
                                <Settings size={18} />
                            </button>
                        </div>
                    </div>
                </header>

                <main className="workspace">{children}</main>
            </div>

            {/* Mobile Floating Bottom Dock */}
            <nav aria-label="Mobile navigation" className="mobile-dock">
                <button
                    type="button"
                    className="dock-btn"
                    aria-current={activeView === 'home' ? 'page' : undefined}
                    onClick={() => onChangeView('home')}
                >
                    <Home size={20} />
                    <span>Today</span>
                </button>
                <button
                    type="button"
                    className="dock-btn"
                    aria-current={activeView === 'accounts' ? 'page' : undefined}
                    onClick={() => onChangeView('accounts')}
                >
                    <Landmark size={20} />
                    <span>Accounts</span>
                </button>
                <button
                    type="button"
                    className="dock-fab"
                    aria-label="Quick log expense"
                    onClick={() => onOpenQuickLog()}
                >
                    <Plus size={24} strokeWidth={2.5} />
                </button>
                <button
                    type="button"
                    className="dock-btn"
                    aria-current={activeView === 'us' ? 'page' : undefined}
                    onClick={() => onChangeView('us')}
                >
                    <Users size={20} />
                    <span>Us</span>
                </button>
                <button
                    type="button"
                    className="dock-btn"
                    aria-current={activeView === 'plan' ? 'page' : undefined}
                    onClick={() => onChangeView('plan')}
                >
                    <CalendarRange size={20} />
                    <span>Plan</span>
                </button>
            </nav>
        </div>
    );
}
