import React from 'react';
import { Wallet } from '../types/finance';
import { formatTaka } from '../utils/formatters';
import { ArrowRightLeft, CreditCard, Banknote, Smartphone, ShieldCheck, Edit3 } from 'lucide-react';

interface WalletCardProps {
  wallet: Wallet;
  isActive: boolean;
  onSelect: (walletId: string) => void;
  onTransfer: (wallet: Wallet) => void;
  onEditBalance: (wallet: Wallet) => void;
  showBalance: boolean;
}

export const WalletCard: React.FC<WalletCardProps> = ({
  wallet,
  isActive,
  onSelect,
  onTransfer,
  onEditBalance,
  showBalance,
}) => {
  const getProviderIcon = () => {
    switch (wallet.id) {
      case 'bkash':
        return (
          <span className="w-8 h-8 rounded-full flex items-center justify-center font-black text-xs text-white" style={{ backgroundColor: wallet.brandColor }}>
            bK
          </span>
        );
      case 'nagad':
        return (
          <span className="w-8 h-8 rounded-full flex items-center justify-center font-black text-xs text-white" style={{ backgroundColor: wallet.brandColor }}>
            নগদ
          </span>
        );
      case 'rocket':
        return (
          <span className="w-8 h-8 rounded-full flex items-center justify-center font-black text-xs text-white" style={{ backgroundColor: wallet.brandColor }}>
            🚀
          </span>
        );
      case 'cash':
        return (
          <div className="w-8 h-8 rounded-full flex items-center justify-center bg-emerald-100 text-emerald-700">
            <Banknote className="w-4 h-4" />
          </div>
        );
      case 'bank':
        return (
          <div className="w-8 h-8 rounded-full flex items-center justify-center bg-blue-100 text-blue-700">
            <CreditCard className="w-4 h-4" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 text-slate-700">
            <Smartphone className="w-4 h-4" />
          </div>
        );
    }
  };

  return (
    <div
      onClick={() => onSelect(wallet.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onSelect(wallet.id);
        }
      }}
      className={`group relative text-left p-4 sm:p-5 rounded-2xl bg-white border transition-all cursor-pointer select-none ${
        isActive
          ? 'border-[#059669] ring-2 ring-[#059669]/20 shadow-md'
          : 'border-[#e2e8f0] hover:border-slate-300 shadow-sm hover:shadow-md'
      }`}
    >
      {/* Top row: Avatar & Provider Title & edit icon */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {getProviderIcon()}
          <div>
            <h4 className="text-sm font-bold text-[#0f172a] leading-tight flex items-center gap-1.5">
              {wallet.name}
              {wallet.id === 'bkash' && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#fce7f3] text-[#e2136e]">
                  MFS
                </span>
              )}
              {wallet.id === 'nagad' && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#fef3c7] text-[#a15500]">
                  Post
                </span>
              )}
            </h4>
            <span className="text-xs text-[#64748b] font-medium font-mono">
              {wallet.accountNumber}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEditBalance(wallet);
          }}
          title="Adjust Balance"
          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Center: Balance Display with Tabular Figures */}
      <div className="mt-4">
        <span className="text-xs font-semibold text-[#64748b] block mb-1">
          Available Balance
        </span>
        <div className="text-2xl font-black text-[#0f172a] tracking-tight tnum">
          {showBalance ? formatTaka(wallet.balance) : '৳ ••••••'}
        </div>
      </div>

      {/* Bottom Action strip */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-[#64748b]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
          <span>Active Student Wallet</span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTransfer(wallet);
          }}
          className="inline-flex items-center gap-1 font-bold text-[#059669] hover:text-[#047857] px-2 py-1 rounded-md hover:bg-emerald-50 transition-colors"
        >
          <ArrowRightLeft className="w-3 h-3" />
          <span>Transfer</span>
        </button>
      </div>
    </div>
  );
};
