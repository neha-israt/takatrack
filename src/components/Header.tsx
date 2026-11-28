import React from 'react';
import { Plus, LogOut } from 'lucide-react';

interface HeaderProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenAddModal: () => void;
  onSignOut?: () => void;
  userEmail?: string;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  onOpenAddModal,
  onSignOut,
  userEmail,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#faf8ff]/95 backdrop-blur-md border-b border-[#e2e8f0]">
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between gap-6 sm:gap-8 h-16">
          {/* Zone 1: Single text element brand wordmark */}
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('overview');
            }}
            className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-[#0f172a] whitespace-nowrap shrink-0 group"
          >
            <span className="w-8 h-8 rounded-lg bg-[#059669] text-white flex items-center justify-center font-black text-lg shadow-sm shadow-[#059669]/20 group-hover:bg-[#047857] transition-colors">
              ৳
            </span>
            <span className="flex items-baseline">
              <span>TakaTrack</span>
              <span className="text-[11px] font-semibold text-[#059669] ml-1.5 uppercase tracking-wider hidden sm:inline">Student</span>
            </span>
          </a>

          {/* Zone 2: 4 clean single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-semibold text-[#475569]">
            <button
              type="button"
              onClick={() => onSelectTab('overview')}
              className={`hover:text-[#0f172a] transition-colors whitespace-nowrap shrink-0 relative py-1 ${
                currentTab === 'overview'
                  ? 'text-[#059669] font-bold after:content-[""] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#059669] after:rounded-full'
                  : ''
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('wallets')}
              className={`hover:text-[#0f172a] transition-colors whitespace-nowrap shrink-0 relative py-1 ${
                currentTab === 'wallets'
                  ? 'text-[#059669] font-bold after:content-[""] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#059669] after:rounded-full'
                  : ''
              }`}
            >
              Wallets
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('budgets')}
              className={`hover:text-[#0f172a] transition-colors whitespace-nowrap shrink-0 relative py-1 ${
                currentTab === 'budgets'
                  ? 'text-[#059669] font-bold after:content-[""] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#059669] after:rounded-full'
                  : ''
              }`}
            >
              Budgets & Goals
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('ledger')}
              className={`hover:text-[#0f172a] transition-colors whitespace-nowrap shrink-0 relative py-1 ${
                currentTab === 'ledger'
                  ? 'text-[#059669] font-bold after:content-[""] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#059669] after:rounded-full'
                  : ''
              }`}
            >
              Ledger
            </button>
          </nav>

          {/* Zone 3: Actions (Log Transaction + Sign Out) */}
          <div className="flex items-center gap-3 shrink-0">
            {userEmail && (
              <span className="text-xs text-slate-500 font-medium hidden lg:inline max-w-[150px] truncate" title={userEmail}>
                {userEmail}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857] shadow-sm shadow-[#059669]/25 transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Log Transaction</span>
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 p-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
