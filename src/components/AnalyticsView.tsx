import React, { useState } from 'react';
import { Transaction, Wallet, SavingsPocket, AllowanceConfig, ReconstructedAllowanceRecord, WalletId } from '../types/finance';
import { CATEGORIES, formatTaka } from '../utils/formatters';
import { AllowanceMetrics, formatReadableDate } from '../utils/allowanceUtils';
import {
  GraduationCap,
  Laptop,
  ShieldAlert,
  Plus,
  PieChart,
  Settings2,
  HandCoins,
  Calendar,
  Trash2,
} from 'lucide-react';

interface AnalyticsViewProps {
  transactions: Transaction[];
  wallets: Wallet[];
  savingsPockets: SavingsPocket[];
  onUpdatePocketSavings: (pocketId: string, amountDelta: number) => void;
  onAddSavingsPocket: (pocket: Omit<SavingsPocket, 'id'>) => void;
  allowanceConfig: AllowanceConfig;
  allowanceMetrics: AllowanceMetrics;
  onOpenAllowanceSetup: () => void;
  onOpenReceiveAllowance: () => void;
  onAdvanceCycle?: () => void;
  isCycleAdvancing?: boolean;
  hasPendingCycleAdvance?: boolean;
  cycleStorageStatus?: 'loading' | 'empty' | 'restored' | 'error';
  reconstructedAllowances?: ReconstructedAllowanceRecord[];
  onTriggerRecovery?: () => void;
  recoveryNotice?: string | null;
  onDismissNotice?: () => void;
  isRecoveryModalOpen?: boolean;
  pendingRecoveryItems?: ReconstructedAllowanceRecord[];
  isRecoveryProcessing?: boolean;
  onConfirmRecovery?: () => void;
  onCancelRecovery?: () => void;
  onDepositToSavings?: (savingsPocketId: string, sourceWalletId: WalletId, amount: number) => { success: boolean; error?: string };
  onWithdrawFromSavings?: (savingsPocketId: string, destinationWalletId: WalletId, amount: number) => { success: boolean; error?: string };
  onDeleteSavingsPocket?: (pocketId: string) => { success: boolean; error?: string };
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  transactions,
  wallets,
  savingsPockets,
  onUpdatePocketSavings,
  onAddSavingsPocket,
  allowanceConfig,
  allowanceMetrics,
  onOpenAllowanceSetup,
  onOpenReceiveAllowance,
  onAdvanceCycle,
  isCycleAdvancing,
  hasPendingCycleAdvance,
  cycleStorageStatus,
  reconstructedAllowances,
  onTriggerRecovery,
  recoveryNotice,
  onDismissNotice,
  isRecoveryModalOpen,
  pendingRecoveryItems,
  isRecoveryProcessing,
  onConfirmRecovery,
  onCancelRecovery,
  onDepositToSavings,
  onWithdrawFromSavings,
  onDeleteSavingsPocket,
}) => {
  const [showAddPocketModal, setShowAddPocketModal] = useState(false);
  const [pocketTitle, setPocketTitle] = useState('');
  const [pocketTarget, setPocketTarget] = useState('');
  const [pocketCategory, setPocketCategory] = useState('Academics');
  const [pocketDate, setPocketDate] = useState('');

  const [savingsDeleteNotice, setSavingsDeleteNotice] = useState<string | null>(null);

  const handleDeletePocket = (pocketId: string) => {
    if (!onDeleteSavingsPocket) return;
    setSavingsDeleteNotice(null);
    const res = onDeleteSavingsPocket(pocketId);
    if (!res.success && res.error) {
      setSavingsDeleteNotice(res.error);
    }
  };

  const [depositPocket, setDepositPocket] = useState<SavingsPocket | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositWalletId, setDepositWalletId] = useState<WalletId>('bkash');
  const [depositError, setDepositError] = useState<string | null>(null);

  const [withdrawPocket, setWithdrawPocket] = useState<SavingsPocket | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawWalletId, setWithdrawWalletId] = useState<WalletId>('bkash');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const [isSubmittingSavings, setIsSubmittingSavings] = useState(false);

  const handleConfirmDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositPocket || isSubmittingSavings) return;
    const amount = parseFloat(depositAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setDepositError('Please enter a valid positive amount.');
      return;
    }

    const wallet = wallets.find((w) => w.id === depositWalletId);
    if (!wallet) {
      setDepositError('Selected wallet not found.');
      return;
    }

    if (wallet.balance < amount) {
      setDepositError(`Insufficient funds in ${wallet.name}. Available: ${formatTaka(wallet.balance)}`);
      return;
    }

    if (!onDepositToSavings) {
      setDepositError('Deposit handler not configured.');
      return;
    }

    setIsSubmittingSavings(true);
    setDepositError(null);

    const res = onDepositToSavings(depositPocket.id, depositWalletId, amount);
    setIsSubmittingSavings(false);

    if (res.success) {
      setDepositPocket(null);
      setDepositAmount('');
      setDepositError(null);
    } else {
      setDepositError(res.error || 'Deposit failed.');
    }
  };

  const handleConfirmWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawPocket || isSubmittingSavings) return;
    const amount = parseFloat(withdrawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setWithdrawError('Please enter a valid positive amount.');
      return;
    }

    if (withdrawPocket.savedAmount < amount) {
      setWithdrawError(`Insufficient savings balance in ${withdrawPocket.title}. Available: ${formatTaka(withdrawPocket.savedAmount)}`);
      return;
    }

    const wallet = wallets.find((w) => w.id === withdrawWalletId);
    if (!wallet) {
      setWithdrawError('Selected destination wallet not found.');
      return;
    }

    if (!onWithdrawFromSavings) {
      setWithdrawError('Withdrawal handler not configured.');
      return;
    }

    setIsSubmittingSavings(true);
    setWithdrawError(null);

    const res = onWithdrawFromSavings(withdrawPocket.id, withdrawWalletId, amount);
    setIsSubmittingSavings(false);

    if (res.success) {
      setWithdrawPocket(null);
      setWithdrawAmount('');
      setWithdrawError(null);
    } else {
      setWithdrawError(res.error || 'Withdrawal failed.');
    }
  };

  // Calculate expense category totals
  const expenses = transactions.filter((t) => t.type === 'expense');
  const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);

  const categoryTotals = expenses.reduce((acc, tx) => {
    acc[tx.category] = (acc[tx.category] || 0) + tx.amount;
    return acc;
  }, {} as Record<string, number>);

  const sortedCategories = Object.entries(categoryTotals)
    .map(([catId, amount]) => ({
      category: CATEGORIES[catId as keyof typeof CATEGORIES] || CATEGORIES.other,
      amount,
      percentage: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // MFS wallet balance distribution
  const totalLiquid = wallets.reduce((sum, w) => sum + w.balance, 0);

  const getPocketIcon = (name: string) => {
    switch (name) {
      case 'Laptop':
        return <Laptop className="w-5 h-5 text-indigo-600" />;
      case 'ShieldAlert':
        return <ShieldAlert className="w-5 h-5 text-rose-600" />;
      default:
        return <GraduationCap className="w-5 h-5 text-emerald-600" />;
    }
  };

  const handleCreatePocket = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(pocketTarget);
    if (!pocketTitle.trim() || !target) return;

    onAddSavingsPocket({
      title: pocketTitle.trim(),
      targetAmount: target,
      savedAmount: 0,
      category: pocketCategory,
      targetDate: pocketDate || '2026-12-31',
      iconName: 'GraduationCap',
    });

    setPocketTitle('');
    setPocketTarget('');
    setShowAddPocketModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Analytics Title */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2e8f0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#059669] uppercase tracking-wider mb-1">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              <span>Campus Expense Intelligence</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0f172a] tracking-tight">
              Student Spending Breakdown & Goals
            </h2>
            <p className="text-xs text-[#64748b] mt-1">
              Analyze where your cash, bKash, and Nagad balance goes each month
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">
              Period: November 2026
            </span>
          </div>
        </div>
      </div>

      {/* Inline Recovery Notice / Error Banner */}
      {recoveryNotice && (
        <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200/80 shadow-sm mb-5 flex items-start justify-between gap-3 text-xs">
          <div className="text-amber-900 font-medium leading-relaxed">
            {recoveryNotice}
          </div>
          {onDismissNotice && (
            <button
              type="button"
              onClick={onDismissNotice}
              className="text-amber-700 hover:text-amber-900 font-bold px-1"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* State-Driven Recovery Confirmation Modal */}
      {isRecoveryModalOpen && pendingRecoveryItems && pendingRecoveryItems.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                  i
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Restore Allowance History
                  </h3>
                  <p className="text-xs text-slate-500">
                    Reconstruct missing historical allowance records safely
                  </p>
                </div>
              </div>
              {onCancelRecovery && (
                <button
                  type="button"
                  onClick={onCancelRecovery}
                  disabled={isRecoveryProcessing}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="space-y-3 mb-6">
              <div className="bg-[#faf8ff] p-4 rounded-2xl border border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>Records to Add:</span>
                  <span className="font-bold text-slate-900">{pendingRecoveryItems.length} Records</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>Total Amount:</span>
                  <span className="font-bold text-[#059669] tnum">{formatTaka(pendingRecoveryItems.reduce((s, r) => s + r.amount, 0))}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>Intended Cycle:</span>
                  <span className="font-bold text-slate-900">Nov 1, 2026 — Nov 20, 2026</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                <strong className="text-slate-700">Financial Safety Guarantee:</strong> No genuine transactions, wallet balances, or core configurations will be modified. These records are purely for cycle audit and reporting.
              </p>
            </div>

            <div className="flex gap-3">
              {onCancelRecovery && (
                <button
                  type="button"
                  onClick={onCancelRecovery}
                  disabled={isRecoveryProcessing}
                  className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
              )}
              {onConfirmRecovery && (
                <button
                  type="button"
                  onClick={onConfirmRecovery}
                  disabled={isRecoveryProcessing}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857] shadow-sm shadow-[#059669]/25 transition-all disabled:opacity-50"
                >
                  {isRecoveryProcessing ? 'Restoring...' : 'Confirm Restore'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Allowance Planning Benchmark Card with Multi-Instalment Metrics */}
      <div className="bg-white rounded-3xl p-6 border border-[#e2e8f0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 mb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#059669] uppercase tracking-wider mb-0.5">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              <span>Allowance Cycle Management</span>
            </div>
            <h3 className="text-lg font-bold text-[#0f172a] tracking-tight">
              Planned Allowance Pace & Instalment Inflow
            </h3>
            <p className="text-xs text-[#64748b]">
              Current cycle runs from {formatReadableDate(allowanceMetrics.cycleStartDate)} to {formatReadableDate(allowanceConfig.nextDate)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onAdvanceCycle && (
              <button
                type="button"
                onClick={onAdvanceCycle}
                disabled={isCycleAdvancing || cycleStorageStatus === 'loading' || cycleStorageStatus === 'error'}
                title={
                  cycleStorageStatus === 'loading'
                    ? 'Restoring pending operations from storage...'
                    : cycleStorageStatus === 'error'
                    ? 'Cycle advancement blocked due to storage access failure.'
                    : 'Advance to the next allowance cycle'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-colors ${
                  cycleStorageStatus === 'loading' || cycleStorageStatus === 'error' || isCycleAdvancing
                    ? 'opacity-60 cursor-not-allowed text-slate-400 bg-slate-100'
                    : hasPendingCycleAdvance
                    ? 'text-amber-900 bg-amber-100 hover:bg-amber-200'
                    : allowanceMetrics.isOverdue || allowanceMetrics.isDueToday
                    ? 'text-amber-900 bg-amber-100 hover:bg-amber-200'
                    : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                }`}
              >
                <span>
                  {cycleStorageStatus === 'loading'
                    ? 'Restoring Storage...'
                    : cycleStorageStatus === 'error'
                    ? 'Storage Error'
                    : isCycleAdvancing
                    ? 'Advancing Cycle...'
                    : hasPendingCycleAdvance
                    ? 'Retry Cycle Advance →'
                    : allowanceMetrics.isOverdue || allowanceMetrics.isDueToday
                    ? 'Advance Overdue Cycle →'
                    : 'Advance Cycle →'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAllowanceSetup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Edit Schedule</span>
            </button>

            <button
              type="button"
              onClick={onOpenReceiveAllowance}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-sm transition-all"
            >
              <HandCoins className="w-3.5 h-3.5" />
              <span>Receive Allowance</span>
            </button>

            {onTriggerRecovery && (
              <button
                type="button"
                onClick={onTriggerRecovery}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-xl transition-all"
                title="Restore missing November 2026 allowance history audit records"
              >
                <span>Restore Missing History</span>
              </button>
            )}
          </div>
        </div>

        {/* Reconstructed Allowance Audit Section */}
        {reconstructedAllowances && reconstructedAllowances.length > 0 && (
          <div className="bg-amber-50/60 rounded-3xl p-6 border border-amber-200/60 shadow-sm mb-5">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-amber-900">
                Reconstructed Allowance History (Audit Records)
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                {reconstructedAllowances.length} Record(s)
              </span>
            </div>
            <p className="text-xs text-amber-700 mb-4">
              These records reflect historical allowance inflows for active cycles. No wallet balances, genuine transactions, or core configurations are affected.
            </p>
            <div className="space-y-2">
              {reconstructedAllowances.map((rec) => (
                <div key={rec.id} className="bg-white p-3.5 rounded-2xl border border-amber-200/50 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900 block">{formatTaka(rec.amount)}</span>
                    <span className="text-slate-500 block mt-0.5">
                      Cycle: {formatReadableDate(rec.cycleStartDate)} — {formatReadableDate(rec.cycleEndDate)}
                    </span>
                    <span className="text-slate-400 italic block mt-0.5">Note: {rec.note}</span>
                  </div>
                  <div className="text-right space-y-1">
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] block">
                      Date unverified
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 block">
                      Reconstructed — no wallet affected
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5 Core Allowance Cycle Figures */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          {/* 1. Planned Allowance */}
          <div className="p-3.5 bg-[#faf8ff] rounded-2xl border border-slate-100">
            <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">
              1. Planned Allowance
            </span>
            <div className="text-lg font-black text-slate-900 tnum">
              {formatTaka(allowanceConfig.amount)}
            </div>
            <span className="text-[10px] text-slate-400 capitalize block mt-0.5">
              {allowanceConfig.frequency} cycle
            </span>
          </div>

          {/* 2. Total Received */}
          <div className="p-3.5 bg-emerald-50/40 rounded-2xl border border-emerald-100/70">
            <span className="text-[10px] font-semibold text-[#059669] block mb-0.5">
              2. Total Received
            </span>
            <div className="text-lg font-black text-[#059669] tnum">
              {formatTaka(allowanceMetrics.totalReceived)}
            </div>
            <span className="text-[10px] text-[#059669] font-medium block mt-0.5">
              {allowanceMetrics.receivedPercentage}% of planned
            </span>
          </div>

          {/* 3. Total Spent */}
          <div className="p-3.5 bg-[#faf8ff] rounded-2xl border border-slate-100">
            <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">
              3. Total Spent
            </span>
            <div className="text-lg font-black text-[#dc2626] tnum">
              {formatTaka(allowanceMetrics.cycleExpenses)}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              {allowanceMetrics.burnRatePercentage}% of plan spent
            </span>
          </div>

          {/* 4. Remaining Planned Budget */}
          <div className="p-3.5 bg-[#faf8ff] rounded-2xl border border-slate-100">
            <span className="text-[10px] font-semibold text-slate-500 block mb-0.5">
              4. Remaining Budget
            </span>
            <div className="text-lg font-black text-slate-900 tnum">
              {formatTaka(allowanceMetrics.remainingPlannedAllowance)}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">
              {allowanceMetrics.overspentAmount > 0
                ? `Overspent by ${formatTaka(allowanceMetrics.overspentAmount)}`
                : 'Available budget'}
            </span>
          </div>

          {/* 5. Amount Still Expected */}
          <div className="p-3.5 bg-amber-50/50 rounded-2xl border border-amber-100 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-semibold text-amber-800 block mb-0.5">
              5. Still Expected
            </span>
            <div className="text-lg font-black text-amber-800 tnum">
              {formatTaka(allowanceMetrics.amountStillExpected)}
            </div>
            <span className="text-[10px] text-amber-700 font-medium block mt-0.5">
              {allowanceMetrics.amountStillExpected === 0 ? 'Fully received 🎉' : 'Pending instalments'}
            </span>
          </div>
        </div>

        {/* Secondary Info Strip: Suggested Daily Spend + Next Cycle Arrival */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
          <div className="p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-[#059669] block">
                Suggested Daily Spend Pace
              </span>
              <span className="text-[10px] text-slate-500 italic block">
                Pacing guide until next renewal (not guaranteed cash)
              </span>
            </div>
            <div className="text-xl font-black text-[#059669] tnum">
              {formatTaka(allowanceMetrics.suggestedDailySpend)}
              <span className="text-xs font-semibold text-slate-500 ml-1">/ day</span>
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-500 block">
                Next Cycle Arrival Date
              </span>
              <span className="text-xs font-bold text-slate-900">
                {formatReadableDate(allowanceConfig.nextDate)}
              </span>
            </div>
            <div>
              {allowanceMetrics.isOverdue ? (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                  Overdue by {Math.abs(allowanceMetrics.daysRemaining)}d
                </span>
              ) : allowanceMetrics.isDueToday ? (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 animate-pulse">
                  Due Today!
                </span>
              ) : (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669]">
                  {allowanceMetrics.daysRemaining} days remaining
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Two Column Grid: Category Breakdown & MFS Liquidity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-[#e2e8f0] shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-lg font-bold text-[#0f172a] tracking-tight">
                Spending by Category
              </h3>
              <p className="text-xs text-[#64748b]">
                Total expenditure: <span className="font-bold text-slate-800">{formatTaka(totalExpense)}</span>
              </p>
            </div>
            <PieChart className="w-5 h-5 text-slate-400" />
          </div>

          {sortedCategories.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No expense activity logged yet.</p>
          ) : (
            <div className="space-y-4">
              {sortedCategories.map((item) => (
                <div key={item.category.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{ backgroundColor: item.category.color }}
                      />
                      {item.category.name}
                    </span>
                    <span className="font-bold text-slate-900 tnum">
                      {formatTaka(item.amount)} ({item.percentage}%)
                    </span>
                  </div>

                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${item.percentage}%`,
                        backgroundColor: item.category.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* MFS Liquidity & Balance Distribution (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-[#e2e8f0] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0f172a] tracking-tight">
                MFS & Liquidity Split
              </h3>
              <span className="text-xs font-bold text-[#059669] bg-emerald-50 px-2 py-0.5 rounded-full tnum">
                {formatTaka(totalLiquid)}
              </span>
            </div>

            <p className="text-xs text-[#64748b] mb-4">
              Distribution of current student funds across mobile wallets and physical cash.
            </p>

            <div className="space-y-3">
              {wallets.map((w) => {
                const share = totalLiquid > 0 ? Math.round((w.balance / totalLiquid) * 100) : 0;
                return (
                  <div
                    key={w.id}
                    className="p-3 rounded-2xl border border-slate-100 bg-[#faf8ff] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: w.brandColor }}
                      />
                      <div>
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          {w.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {w.accountNumber}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-bold text-slate-900 block tnum">
                        {formatTaka(w.balance)}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        {share}% of funds
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 p-3.5 rounded-2xl bg-amber-50/60 border border-amber-100 text-xs text-amber-900">
            <span className="font-bold block mb-0.5">⚠️ Student Safety Tip:</span>
            Keep at least ৳1,000 emergency cash reserve in your pocket wallet for late night transit or offline merchant needs.
          </div>
        </div>
      </div>

      {/* Savings Pockets & Goals */}
      <div className="bg-white rounded-3xl p-6 border border-[#e2e8f0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[#059669] uppercase tracking-wider mb-0.5">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              <span>Targeted Savings</span>
            </div>
            <h3 className="text-xl font-bold text-[#0f172a] tracking-tight">
              Student Savings Goals (লক্ষ্যভিত্তিক সঞ্চয়)
            </h3>
            <p className="text-xs text-[#64748b]">
              Ring-fence your allowance and earnings for exam fees, semester needs, and tech gear
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddPocketModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-sm transition-all self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Create Goal Pocket</span>
          </button>
        </div>

        {savingsDeleteNotice && (
          <div className="mb-5 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start justify-between gap-3">
            <span className="font-medium leading-relaxed">{savingsDeleteNotice}</span>
            <button
              type="button"
              onClick={() => setSavingsDeleteNotice(null)}
              className="text-amber-700 hover:text-amber-900 font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {savingsPockets.map((pocket) => {
            const percent = Math.min(100, Math.round((pocket.savedAmount / pocket.targetAmount) * 100));
            const remaining = Math.max(0, pocket.targetAmount - pocket.savedAmount);

            return (
              <div
                key={pocket.id}
                className="p-5 rounded-2xl border border-slate-200 bg-[#faf8ff] flex flex-col justify-between hover:border-slate-300 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="w-10 h-10 rounded-2xl bg-white shadow-xs border border-slate-100 flex items-center justify-center">
                      {getPocketIcon(pocket.iconName)}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        Target: {pocket.targetDate}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeletePocket(pocket.id)}
                        title="Delete goal"
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 mb-1">
                    {pocket.title}
                  </h4>
                  <div className="flex items-baseline justify-between mb-2">
                    <span className="text-lg font-black text-[#059669] tnum">
                      {formatTaka(pocket.savedAmount)}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold tnum">
                      of {formatTaka(pocket.targetAmount)}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden mb-2">
                    <div
                      className="bg-[#059669] h-full rounded-full transition-all duration-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>

                  <span className="text-[11px] text-slate-500 font-medium block">
                    {percent}% achieved · {remaining > 0 ? `${formatTaka(remaining)} remaining` : 'Target Reached! 🎉'}
                  </span>

                  {['sp-1', 'sp-2', 'sp-3'].includes(pocket.id) && (
                    <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 mt-2 inline-block">
                      Legacy balance — not yet reconciled
                    </span>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDepositPocket(pocket);
                      setDepositAmount('');
                      setDepositError(null);
                      setDepositWalletId(wallets[0]?.id || 'bkash');
                    }}
                    className="flex-1 py-2 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl transition-colors shadow-sm"
                  >
                    Deposit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawPocket(pocket);
                      setWithdrawAmount('');
                      setWithdrawError(null);
                      setWithdrawWalletId(wallets[0]?.id || 'bkash');
                    }}
                    disabled={pocket.savedAmount <= 0}
                    className="flex-1 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors disabled:opacity-40"
                  >
                    Withdraw
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Pocket Modal */}
      {showAddPocketModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in duration-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Create Savings Goal Pocket
              </h3>
              <button
                type="button"
                onClick={() => setShowAddPocketModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePocket} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Goal Name
                </label>
                <input
                  type="text"
                  value={pocketTitle}
                  onChange={(e) => setPocketTitle(e.target.value)}
                  placeholder="e.g. Semester Registration Fee"
                  className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Target Amount in Taka (৳)
                </label>
                <input
                  type="number"
                  value={pocketTarget}
                  onChange={(e) => setPocketTarget(e.target.value)}
                  placeholder="5000"
                  className="w-full h-11 px-3 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Category
                </label>
                <select
                  value={pocketCategory}
                  onChange={(e) => setPocketCategory(e.target.value)}
                  className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                >
                  <option value="Academics">Academics & Semester</option>
                  <option value="Gadgets">Gadgets & Tech</option>
                  <option value="Emergency">Emergency Reserve</option>
                  <option value="Travel">Campus Tour / Travel</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Target Date
                </label>
                <input
                  type="date"
                  value={pocketDate}
                  onChange={(e) => setPocketDate(e.target.value)}
                  className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPocketModal(false)}
                  className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857]"
                >
                  Create Pocket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deposit Modal */}
      {depositPocket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in duration-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Deposit to Savings Goal
                </h3>
                <p className="text-xs text-slate-500 truncate max-w-[280px]">
                  {depositPocket.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDepositPocket(null)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1"
              >
                ✕
              </button>
            </div>

            {depositError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                {depositError}
              </div>
            )}

            <form onSubmit={handleConfirmDeposit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Amount in Taka (৳)
                </label>
                <input
                  type="number"
                  step="any"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="w-full h-11 px-3 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Source Wallet / Account
                </label>
                <select
                  value={depositWalletId}
                  onChange={(e) => setDepositWalletId(e.target.value as WalletId)}
                  className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (Available: {formatTaka(w.balance)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDepositPocket(null)}
                  disabled={isSubmittingSavings}
                  className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSavings}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857] shadow-sm disabled:opacity-50"
                >
                  {isSubmittingSavings ? 'Processing...' : 'Confirm Deposit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Withdrawal Modal */}
      {withdrawPocket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in duration-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Withdraw from Savings Goal
                </h3>
                <p className="text-xs text-slate-500 truncate max-w-[280px]">
                  {withdrawPocket.title} (Available: {formatTaka(withdrawPocket.savedAmount)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawPocket(null)}
                className="text-slate-400 hover:text-slate-600 text-lg p-1"
              >
                ✕
              </button>
            </div>

            {withdrawError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                {withdrawError}
              </div>
            )}

            <form onSubmit={handleConfirmWithdrawal} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Amount in Taka (৳)
                </label>
                <input
                  type="number"
                  step="any"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="e.g. 500"
                  className="w-full h-11 px-3 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Destination Wallet / Account
                </label>
                <select
                  value={withdrawWalletId}
                  onChange={(e) => setWithdrawWalletId(e.target.value as WalletId)}
                  className="w-full h-11 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#059669]"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setWithdrawPocket(null)}
                  disabled={isSubmittingSavings}
                  className="flex-1 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSavings}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#059669] rounded-xl hover:bg-[#047857] shadow-sm disabled:opacity-50"
                >
                  {isSubmittingSavings ? 'Processing...' : 'Confirm Withdrawal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
