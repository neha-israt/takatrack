import React, { useState } from 'react';
import { Transaction, Wallet, SavingsPocket } from '../types/finance';
import { CATEGORIES, formatTaka } from '../utils/formatters';
import {
  Coffee,
  GraduationCap,
  Compass,
  Utensils,
  BookOpen,
  HeartHandshake,
  Wifi,
  Film,
  ArrowRightLeft,
  Target,
  MoreHorizontal,
  Search,
  Trash2,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';

interface RecentTransactionsProps {
  transactions: Transaction[];
  wallets: Wallet[];
  savingsPockets?: SavingsPocket[];
  onDeleteTransaction: (id: string) => void;
  onOpenAddModal: () => void;
  user?: User | null;
}

export const RecentTransactions: React.FC<RecentTransactionsProps> = ({
  transactions,
  wallets,
  savingsPockets,
  onDeleteTransaction,
  onOpenAddModal,
  user,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income' | 'transfer' | 'savings'>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');

  const getCategoryIcon = (categoryId: string) => {
    switch (categoryId) {
      case 'canteen':
        return <Coffee className="w-5 h-5 text-amber-600" />;
      case 'tuition_income':
        return <GraduationCap className="w-5 h-5 text-emerald-600" />;
      case 'transit':
        return <Compass className="w-5 h-5 text-blue-600" />;
      case 'mess':
        return <Utensils className="w-5 h-5 text-red-600" />;
      case 'academics':
        return <BookOpen className="w-5 h-5 text-purple-600" />;
      case 'allowance':
        return <HeartHandshake className="w-5 h-5 text-teal-600" />;
      case 'utilities':
        return <Wifi className="w-5 h-5 text-orange-600" />;
      case 'entertainment':
        return <Film className="w-5 h-5 text-pink-600" />;
      case 'transfer':
        return <ArrowRightLeft className="w-5 h-5 text-slate-600" />;
      case 'savings':
        return <Target className="w-5 h-5 text-emerald-600" />;
      default:
        return <MoreHorizontal className="w-5 h-5 text-slate-600" />;
    }
  };

  const getWallet = (walletId: string) => wallets.find((w) => w.id === walletId);

  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch =
      tx.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tx.note && tx.note.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType =
      filterType === 'all'
        ? true
        : filterType === 'savings'
        ? tx.category === 'savings'
        : tx.type === filterType && tx.category !== 'savings';
    const matchesWallet = walletFilter === 'all' || tx.walletId === walletFilter;
    return matchesSearch && matchesType && matchesWallet;
  });

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e2e8f0] shadow-sm">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-xl font-bold text-[#0f172a] tracking-tight">
            Recent Activity & Ledger
          </h3>
          <p className="text-xs text-[#64748b] mt-0.5">
            Micro-expenses, MFS cash-ins, savings movements, and tuition records
          </p>
        </div>

        {/* Search Input */}
        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search activity..."
            className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/20 transition-all"
          />
        </div>
      </div>

      {/* Segmented Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              filterType === 'all'
                ? 'bg-white text-[#0f172a] shadow-sm'
                : 'text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            All Activity
          </button>
          <button
            type="button"
            onClick={() => setFilterType('expense')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              filterType === 'expense'
                ? 'bg-white text-[#dc2626] shadow-sm'
                : 'text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            Expenses
          </button>
          <button
            type="button"
            onClick={() => setFilterType('income')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              filterType === 'income'
                ? 'bg-white text-[#059669] shadow-sm'
                : 'text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            Income
          </button>
          <button
            type="button"
            onClick={() => setFilterType('transfer')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              filterType === 'transfer'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            Transfers
          </button>
          <button
            type="button"
            onClick={() => setFilterType('savings')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              filterType === 'savings'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-[#64748b] hover:text-[#0f172a]'
            }`}
          >
            Savings
          </button>
        </div>

        {/* Source Wallet Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium hidden sm:inline">Source:</span>
          <select
            value={walletFilter}
            onChange={(e) => setWalletFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none focus:border-[#059669]"
          >
            <option value="all">All Wallets</option>
            <option value="bkash">bKash</option>
            <option value="nagad">Nagad</option>
            <option value="rocket">Rocket</option>
            <option value="cash">Cash in Hand</option>
            <option value="bank">DBBL Bank</option>
          </select>
        </div>
      </div>

      {/* Transactions List */}
      {filteredTransactions.length === 0 ? (
        <div className="text-center py-12">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
            <Search className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">No transactions match your search</h4>
          <p className="text-xs text-slate-500 mt-1">Try selecting another filter or log a new entry.</p>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="mt-4 px-4 py-2 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857]"
          >
            + Log Transaction
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredTransactions.map((tx) => {
            const category = CATEGORIES[tx.category] || CATEGORIES.other;
            const wallet = getWallet(tx.walletId);
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const isSavings = tx.category === 'savings';
            const goalTitle = savingsPockets?.find((p) => p.id === tx.savingsPocketId)?.title || 'Savings Goal';
            const isWithdrawal = tx.savingsAction === 'withdrawal';
            const displayTitle = isSavings
              ? isWithdrawal
                ? `Savings Withdrawal (${goalTitle})`
                : `Savings Deposit (${goalTitle})`
              : tx.title;

            return (
              <div
                key={tx.id}
                className="group flex items-center justify-between py-3.5 sm:py-4 px-2 sm:px-3 -mx-2 sm:-mx-3 rounded-2xl hover:bg-[#faf8ff] transition-colors"
              >
                {/* Left: Avatar & Title Stack */}
                <div className="flex items-center gap-3.5 min-w-0 pr-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: category.bgColor }}
                  >
                    {getCategoryIcon(tx.category)}
                  </div>

                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-[#0f172a] truncate leading-snug">
                      {displayTitle}
                    </h4>
                    {/* Unboxed Metadata with Typographic Separators */}
                    <div className="flex items-center gap-1.5 text-xs text-[#64748b] mt-0.5 truncate">
                      <span className="font-medium text-[#059669]">{category.name}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{tx.date}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-mono">{wallet?.name || tx.walletId}</span>
                      {tx.note && (
                        <>
                          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
                          <span className="truncate hidden sm:inline text-slate-500">{tx.note}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Amount & Delete affordance */}
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span
                      className={`text-sm sm:text-base font-black tnum block ${
                        isIncome
                          ? 'text-[#059669]'
                          : isSavings
                          ? isWithdrawal ? 'text-[#059669]' : 'text-slate-800'
                          : isTransfer
                          ? 'text-slate-700'
                          : 'text-[#0f172a]'
                      }`}
                    >
                      {isIncome
                        ? `+${formatTaka(tx.amount)}`
                        : isSavings
                        ? isWithdrawal ? `+${formatTaka(tx.amount)}` : `-${formatTaka(tx.amount)}`
                        : isTransfer
                        ? `⇄ ${formatTaka(tx.amount)}`
                        : `-${formatTaka(tx.amount)}`}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {tx.time}
                    </span>
                  </div>

                  {!user && (
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      title="Delete entry"
                      className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
