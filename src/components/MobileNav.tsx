import React from 'react';
import { LayoutDashboard, WalletCards, Plus, BarChart3, ReceiptText } from 'lucide-react';

interface MobileNavProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenAddModal: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenAddModal,
}) => {
  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#e2e8f0] px-2 py-1.5 shadow-lg">
      <div className="grid grid-cols-5 items-center max-w-md mx-auto">
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            currentTab === 'overview' ? 'text-[#059669]' : 'text-[#64748b]'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-0.5">Overview</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('wallets')}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            currentTab === 'wallets' ? 'text-[#059669]' : 'text-[#64748b]'
          }`}
        >
          <WalletCards className="w-5 h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-0.5">Wallets</span>
        </button>

        <button
          type="button"
          onClick={onOpenAddModal}
          aria-label="Add transaction"
          className="flex flex-col items-center justify-center -mt-5"
        >
          <div className="w-12 h-12 rounded-full bg-[#059669] text-white flex items-center justify-center shadow-md shadow-[#059669]/35 active:scale-95 transition-transform">
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </div>
          <span className="text-[10px] font-bold text-[#059669] mt-1">Add</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('budgets')}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            currentTab === 'budgets' ? 'text-[#059669]' : 'text-[#64748b]'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-0.5">Budgets</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('ledger')}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            currentTab === 'ledger' ? 'text-[#059669]' : 'text-[#64748b]'
          }`}
        >
          <ReceiptText className="w-5 h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-0.5">Ledger</span>
        </button>
      </div>
    </div>
  );
};
