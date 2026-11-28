import React from 'react';
import {
  Eye,
  EyeOff,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Settings2,
  HandCoins,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { formatTaka } from '../utils/formatters';
import { AllowanceConfig } from '../types/finance';
import { AllowanceMetrics, formatReadableDate, getTodayDateStr } from '../utils/allowanceUtils';

interface OverviewHeroProps {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  showBalance: boolean;
  onToggleShowBalance: () => void;
  onOpenAddModal: (type?: 'expense' | 'income') => void;
  onOpenTransfer: () => void;
  allowanceConfig: AllowanceConfig;
  allowanceMetrics: AllowanceMetrics;
  onOpenAllowanceSetup: () => void;
  onOpenReceiveAllowance: () => void;
  onAdvanceCycle?: () => void;
  isCycleAdvancing?: boolean;
  hasPendingCycleAdvance?: boolean;
  cycleStorageStatus?: 'loading' | 'empty' | 'restored' | 'error';
}

export const OverviewHero: React.FC<OverviewHeroProps> = ({
  totalBalance,
  monthlyIncome,
  monthlyExpense,
  showBalance,
  onToggleShowBalance,
  onOpenAddModal,
  onOpenTransfer,
  allowanceConfig,
  allowanceMetrics,
  onOpenAllowanceSetup,
  onOpenReceiveAllowance,
  onAdvanceCycle,
  isCycleAdvancing,
  hasPendingCycleAdvance,
  cycleStorageStatus,
}) => {
  const savingsRate =
    monthlyIncome > 0 ? Math.round(((monthlyIncome - monthlyExpense) / monthlyIncome) * 100) : 0;

  const {
    cycleExpenses,
    totalReceived,
    amountStillExpected,
    remainingPlannedAllowance,
    overspentAmount,
    receivedPercentage,
    burnRatePercentage,
    daysRemaining,
    isOverdue,
    isDueToday,
    suggestedDailySpend,
  } = allowanceMetrics;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-8">
      {/* Primary Balance Hero Card (7 cols on desktop) */}
      <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 border border-[#e2e8f0] shadow-sm relative overflow-hidden flex flex-col justify-between">
        {/* Subtle decorative background accent */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-br from-emerald-50 via-teal-50/30 to-transparent rounded-full -mr-16 -mt-16 pointer-events-none" />

        <div className="relative z-10">
          {/* Header Row: Label & Eye Toggle */}
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#059669]">
              <span className="w-2 h-2 rounded-full bg-[#059669]" />
              <span>Total Campus Balance</span>
            </div>

            <button
              type="button"
              onClick={onToggleShowBalance}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748b] hover:text-[#0f172a] bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 rounded-lg transition-colors border border-slate-200"
            >
              {showBalance ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide Balance</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show Balance</span>
                </>
              )}
            </button>
          </div>

          {/* Large Total Balance Display */}
          <div className="my-2">
            <h1 className="text-3xl sm:text-5xl font-black text-[#0f172a] tracking-tight tnum flex items-baseline">
              {showBalance ? formatTaka(totalBalance) : '৳ ••••••••'}
            </h1>
            <p className="text-xs text-[#64748b] mt-1 font-medium">
              Aggregated across MFS accounts, pocket cash & student bank
            </p>
          </div>

          {/* Monthly KPI Stats Strip */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4 mt-6 pt-5 border-t border-slate-100">
            <div>
              <span className="text-[11px] font-semibold text-[#64748b] block mb-0.5">
                Monthly Inflow
              </span>
              <div className="text-sm sm:text-base font-bold text-[#059669] tnum flex items-center gap-0.5">
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>{showBalance ? formatTaka(monthlyIncome) : '৳ ••••••••'}</span>
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-[#64748b] block mb-0.5">
                Monthly Expenses
              </span>
              <div className="text-sm sm:text-base font-bold text-[#dc2626] tnum flex items-center gap-0.5">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>{showBalance ? formatTaka(monthlyExpense) : '৳ ••••••••'}</span>
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-[#64748b] block mb-0.5">
                Net Savings
              </span>
              <div className="text-sm sm:text-base font-bold text-[#0f172a] tnum">
                {showBalance ? (savingsRate >= 0 ? `+${savingsRate}%` : `${savingsRate}%`) : '••••%'}
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="relative z-10 flex flex-wrap items-center gap-2 sm:gap-2.5 mt-6 pt-5 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onOpenAddModal('expense')}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-sm shadow-[#059669]/25 transition-all active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Expense</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAddModal('income')}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-[#059669] bg-[#d1fae5] hover:bg-[#a7f3d0] rounded-xl transition-all active:scale-[0.98]"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Add Income</span>
          </button>

          <button
            type="button"
            onClick={onOpenReceiveAllowance}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold text-slate-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/60 rounded-xl transition-all"
          >
            <HandCoins className="w-3.5 h-3.5 text-amber-700" />
            <span>Receive Allowance</span>
          </button>

          <button
            type="button"
            onClick={onOpenTransfer}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-[#0f172a] bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Transfer</span>
          </button>
        </div>
      </div>

      {/* Right Metric Card: Allowance Cycle & Spending Guard Engine (5 cols on desktop) */}
      <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-7 border border-[#e2e8f0] shadow-sm flex flex-col justify-between">
        <div>
          {/* Header Row: Title, Settings trigger & Days badge */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-[#0f172a] uppercase tracking-wider">
                Allowance Cycle
              </span>
              <button
                type="button"
                onClick={onOpenAllowanceSetup}
                title="Configure Allowance Amount & Frequency"
                className="p-1 text-slate-400 hover:text-[#059669] hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {isOverdue ? (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                Overdue by {Math.abs(daysRemaining)}d
              </span>
            ) : isDueToday ? (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 animate-pulse">
                Due Today!
              </span>
            ) : (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#059669]">
                {daysRemaining} Days Left
              </span>
            )}
          </div>

          {/* Suggested Daily Spending Limit Highlight Box */}
          {(() => {
            let isPaceUnsustainable = false;
            if (!isOverdue && !isDueToday && allowanceConfig.amount > 0) {
              const startParts = allowanceMetrics.cycleStartDate.split('-');
              const endParts = allowanceConfig.nextDate.split('-');
              const todayParts = getTodayDateStr().split('-');

              const startDate = new Date(parseInt(startParts[0], 10), parseInt(startParts[1], 10) - 1, parseInt(startParts[2], 10));
              const endDate = new Date(parseInt(endParts[0], 10), parseInt(endParts[1], 10) - 1, parseInt(endParts[2], 10));
              const todayDate = new Date(parseInt(todayParts[0], 10), parseInt(todayParts[1], 10) - 1, parseInt(todayParts[2], 10));

              const totalDays = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
              const elapsedDays = Math.round((todayDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

              if (totalDays > 0 && elapsedDays >= 0) {
                const elapsedProportion = elapsedDays / totalDays;
                const spendingProportion = cycleExpenses / allowanceConfig.amount;
                isPaceUnsustainable = spendingProportion > elapsedProportion;
              }
            }

            return (
              <div className={`p-4 rounded-2xl border mb-4 transition-all ${
                isPaceUnsustainable
                  ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                  : 'bg-[#faf8ff] border-slate-100 text-slate-900'
              }`}>
                <div className="flex items-center justify-between text-xs text-[#64748b] mb-1 font-semibold">
                  <span>Suggested Daily Limit</span>
                  <span className="capitalize text-[11px] px-1.5 py-0.5 rounded bg-white border border-slate-200">
                    {allowanceConfig.frequency}
                  </span>
                </div>

                <div className="text-3xl font-black text-[#059669] tnum tracking-tight">
                  {formatTaka(suggestedDailySpend)}
                  <span className="text-xs font-semibold text-slate-500 ml-1.5">/ day</span>
                </div>

                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Estimated suggested pace until next allowance on{' '}
                  <strong className="text-slate-700 font-semibold">
                    {formatReadableDate(allowanceConfig.nextDate)}
                  </strong>
                  . <span className="italic text-slate-400 block mt-0.5">(Estimate only, not a guaranteed balance)</span>
                </p>

                {isPaceUnsustainable && (
                  <div className="mt-2.5 pt-2 border-t border-amber-200/60 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>You're spending faster than your allowance can support.</span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Detailed Cycle Metrics Grid - 4 Columns */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-2.5 border-y border-slate-100 mb-3 text-left">
            <div>
              <span className="text-[10px] text-slate-500 font-semibold block">
                Planned
              </span>
              <span className="text-xs font-bold text-slate-900 tnum block">
                {formatTaka(allowanceConfig.amount)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-semibold block">
                Received So Far
              </span>
              <span className="text-xs font-bold text-[#059669] tnum block">
                {formatTaka(totalReceived)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-semibold block">
                Remaining Budget
              </span>
              <span className="text-xs font-bold text-slate-900 tnum block">
                {formatTaka(remainingPlannedAllowance)}
              </span>
              {overspentAmount > 0 && (
                <span className="text-[9px] font-bold text-red-600 block">
                  Overspent {formatTaka(overspentAmount)}
                </span>
              )}
            </div>
            <div>
              <span className="text-[10px] text-slate-500 font-semibold block">
                Still Expected
              </span>
              <span className="text-xs font-bold text-amber-700 tnum block">
                {formatTaka(amountStillExpected)}
              </span>
            </div>
          </div>

          {/* Progress Indicators: Distinct Receipt vs Spending */}
          <div className="space-y-3">
            {/* 1. Receipt Inflow Progress Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-slate-600">Allowance Received</span>
                <span className="tnum font-bold text-[#059669]">
                  {formatTaka(totalReceived)} of {formatTaka(allowanceConfig.amount)} ({receivedPercentage}%)
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#059669] transition-all duration-500"
                  style={{ width: `${receivedPercentage}%` }}
                />
              </div>
            </div>

            {/* 2. Spending Burn Rate Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-medium text-slate-500">
                <span>Cycle Spending Pace</span>
                <span className="tnum font-semibold text-slate-700">
                  {formatTaka(cycleExpenses)} spent ({burnRatePercentage}%)
                </span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    burnRatePercentage > 90 ? 'bg-red-500' : 'bg-slate-400'
                  }`}
                  style={{ width: `${burnRatePercentage}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quick Action Strip: Dates & Receive Allowance */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="truncate">Next: {formatReadableDate(allowanceConfig.nextDate)}</span>
          </div>

          <div className="flex items-center gap-2">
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
                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-lg border transition-colors ${
                  cycleStorageStatus === 'loading' || cycleStorageStatus === 'error' || isCycleAdvancing
                    ? 'opacity-60 cursor-not-allowed text-slate-400 border-slate-200 bg-slate-50'
                    : hasPendingCycleAdvance
                    ? 'text-amber-900 border-amber-300 bg-amber-100 font-semibold'
                    : isOverdue || isDueToday
                    ? 'text-amber-800 border-amber-300 bg-amber-50/50 hover:bg-amber-100 font-semibold'
                    : 'text-slate-500 border-slate-200 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span>
                  {cycleStorageStatus === 'loading'
                    ? 'Restoring Storage...'
                    : cycleStorageStatus === 'error'
                    ? 'Storage Error'
                    : isCycleAdvancing
                    ? 'Advancing...'
                    : hasPendingCycleAdvance
                    ? 'Retry Cycle Advance →'
                    : isOverdue || isDueToday
                    ? 'Start Next Cycle →'
                    : 'Advance Cycle →'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenReceiveAllowance}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] hover:text-[#047857] bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap"
            >
              <HandCoins className="w-3.5 h-3.5" />
              <span>Receive Allowance</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
