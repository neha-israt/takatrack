import React, { useState } from 'react';
import { Transaction, Wallet, SavingsPocket } from '../types/finance';
import { CATEGORIES, formatTaka } from '../utils/formatters';
import {
  Download,
  Search,
  Trash2,
} from 'lucide-react';
import { User } from '@supabase/supabase-js';

interface LedgerViewProps {
  transactions: Transaction[];
  wallets: Wallet[];
  savingsPockets?: SavingsPocket[];
  onDeleteTransaction: (id: string) => void;
  onOpenAddModal: () => void;
  user?: User | null;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  transactions,
  wallets,
  savingsPockets,
  onDeleteTransaction,
  onOpenAddModal,
  user,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWallet, setSelectedWallet] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');

  const filtered = transactions.filter((tx) => {
    const matchesSearch =
      tx.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (tx.note && tx.note.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesWallet = selectedWallet === 'all' || tx.walletId === selectedWallet;
    const matchesCategory = selectedCategory === 'all' || tx.category === selectedCategory;
    const matchesType =
      selectedType === 'all'
        ? true
        : selectedType === 'savings'
        ? tx.category === 'savings'
        : tx.type === selectedType && tx.category !== 'savings';
    return matchesSearch && matchesWallet && matchesCategory && matchesType;
  });

  const getWallet = (id: string) => wallets.find((w) => w.id === id);

  const downloadCSV = () => {
    const headers = ['Date', 'Time', 'Title', 'Type', 'Category', 'Wallet', 'Amount (BDT)', 'Note'];
    const rows = filtered.map((tx) => [
      tx.date,
      tx.time,
      `"${tx.title.replace(/"/g, '""')}"`,
      tx.type,
      CATEGORIES[tx.category]?.name || tx.category,
      getWallet(tx.walletId)?.name || tx.walletId,
      tx.amount,
      `"${(tx.note || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `takatrack_statement_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalFilteredExpense = filtered
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalFilteredIncome = filtered
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2e8f0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#059669] uppercase tracking-wider mb-1">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              <span>Complete Financial Audit Trail</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0f172a] tracking-tight">
              Master Student Ledger & Exports
            </h2>
            <p className="text-xs text-[#64748b] mt-1">
              Search, filter by MFS provider, analyze dates, and download CSV statements
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={downloadCSV}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-sm transition-all"
            >
              <span>+ Log Entry</span>
            </button>
          </div>
        </div>

        {/* Quick Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
          <div className="bg-[#faf8ff] p-4 rounded-2xl border border-slate-100">
            <span className="text-xs font-semibold text-[#64748b] block mb-0.5">
              Filtered Records
            </span>
            <div className="text-2xl font-black text-slate-900 tnum">
              {filtered.length} Entries
            </div>
          </div>

          <div className="bg-[#faf8ff] p-4 rounded-2xl border border-slate-100">
            <span className="text-xs font-semibold text-[#64748b] block mb-0.5">
              Total Inflow in View
            </span>
            <div className="text-2xl font-black text-[#059669] tnum">
              {formatTaka(totalFilteredIncome)}
            </div>
          </div>

          <div className="bg-[#faf8ff] p-4 rounded-2xl border border-slate-100">
            <span className="text-xs font-semibold text-[#64748b] block mb-0.5">
              Total Outflow in View
            </span>
            <div className="text-2xl font-black text-[#dc2626] tnum">
              {formatTaka(totalFilteredExpense)}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-3xl p-6 border border-[#e2e8f0] shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-6">
          <div className="relative sm:col-span-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by note or name..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            />
          </div>

          <div>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            >
              <option value="all">All Transaction Types</option>
              <option value="expense">Expense Only</option>
              <option value="income">Income Only</option>
              <option value="transfer">Wallet Transfer</option>
              <option value="savings">Savings Movement</option>
            </select>
          </div>

          <div>
            <select
              value={selectedWallet}
              onChange={(e) => setSelectedWallet(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            >
              <option value="all">All MFS & Cash Wallets</option>
              <option value="bkash">bKash Personal</option>
              <option value="nagad">Nagad Islamic</option>
              <option value="rocket">DBBL Rocket</option>
              <option value="cash">Cash in Hand</option>
              <option value="bank">DBBL Bank Account</option>
            </select>
          </div>

          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
            >
              <option value="all">All Expense Categories</option>
              {Object.values(CATEGORIES).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[#64748b] font-bold uppercase tracking-wider">
                <th className="pb-3 pl-2">Date & Time</th>
                <th className="pb-3">Title & Details</th>
                <th className="pb-3">Category</th>
                <th className="pb-3">Wallet / MFS</th>
                <th className="pb-3 text-right">Amount</th>
                {!user && <th className="pb-3 text-right pr-2">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={user ? 5 : 6} className="py-8 text-center text-slate-500">
                    No transactions match your ledger criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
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
                    <tr key={tx.id} className="hover:bg-[#faf8ff] transition-colors">
                      <td className="py-3.5 pl-2 whitespace-nowrap text-slate-500 font-mono">
                        <div>{tx.date}</div>
                        <div className="text-[10px] text-slate-400">{tx.time}</div>
                      </td>

                      <td className="py-3.5 max-w-xs">
                        <span className="font-bold text-slate-900 block truncate">
                          {displayTitle}
                        </span>
                        {tx.note && (
                          <span className="text-[11px] text-slate-400 block truncate">
                            {tx.note}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 whitespace-nowrap">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            backgroundColor: category.bgColor,
                            color: category.color,
                          }}
                        >
                          {category.name}
                        </span>
                      </td>

                      <td className="py-3.5 whitespace-nowrap font-medium text-slate-700">
                        {wallet?.name || tx.walletId}
                      </td>

                      <td className="py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`font-black tnum ${
                            isIncome
                              ? 'text-[#059669]'
                              : isSavings
                              ? isWithdrawal ? 'text-[#059669]' : 'text-slate-800'
                              : isTransfer
                              ? 'text-slate-700'
                              : 'text-slate-900'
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
                      </td>

                      {!user && (
                        <td className="py-3.5 text-right pr-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
