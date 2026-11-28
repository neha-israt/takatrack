import { AllowanceConfig, AllowanceFrequency, Transaction, ReconstructedAllowanceRecord } from '../types/finance';

export const DEFAULT_ALLOWANCE_CONFIG: AllowanceConfig = {
  amount: 8000,
  frequency: 'monthly',
  nextDate: '2026-11-20',
  cycleStartDate: '2026-11-01',
  lastReceivedDate: '2026-11-01',
  preferredDay: 20,
};

/**
 * Returns the number of days in a given year and month.
 * @param year full year (e.g. 2026)
 * @param month 1-indexed month (1 = Jan, 2 = Feb, ..., 12 = Dec)
 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getTodayDateStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const date = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getDaysRemaining(nextDateStr: string): number {
  if (!nextDateStr) return 0;
  const todayParts = getTodayDateStr().split('-');
  const nextParts = nextDateStr.split('-');

  const today = new Date(
    parseInt(todayParts[0], 10),
    parseInt(todayParts[1], 10) - 1,
    parseInt(todayParts[2], 10)
  );
  const target = new Date(
    parseInt(nextParts[0], 10),
    parseInt(nextParts[1], 10) - 1,
    parseInt(nextParts[2], 10)
  );

  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Advances allowance date by 1 cycle (weekly or monthly).
 * For monthly cycles, clamps to the target month's maximum days to prevent
 * JavaScript Date overflow (e.g. Jan 31 -> Feb 28/29 instead of March 3).
 * If preferredDay is supplied (e.g. 31), restores that preferred anchor day
 * in subsequent longer months (e.g. Feb 28 -> Mar 31).
 */
export function advanceNextAllowanceDate(
  fromDateStr: string,
  frequency: AllowanceFrequency,
  preferredDay?: number
): string {
  const parts = fromDateStr.split('-');
  const fromYear = parseInt(parts[0], 10);
  const fromMonth = parseInt(parts[1], 10);
  const fromDay = parseInt(parts[2], 10);

  if (frequency === 'weekly') {
    const date = new Date(fromYear, fromMonth - 1, fromDay);
    date.setDate(date.getDate() + 7);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Monthly advancement using pure calendar arithmetic
  let targetYear = fromYear;
  let targetMonth = fromMonth + 1;
  if (targetMonth > 12) {
    targetMonth = 1;
    targetYear += 1;
  }

  const daysInTargetMonth = getDaysInMonth(targetYear, targetMonth);
  // Anchor to preferredDay if configured, else fall back to fromDay
  const anchorDay = preferredDay !== undefined ? preferredDay : fromDay;
  const targetDay = Math.min(anchorDay, daysInTargetMonth);

  const yearStr = String(targetYear);
  const monthStr = String(targetMonth).padStart(2, '0');
  const dayStr = String(targetDay).padStart(2, '0');
  return `${yearStr}-${monthStr}-${dayStr}`;
}

/**
 * Returns the cycle start date. If config.cycleStartDate is present, returns that.
 * Otherwise, derives it by rolling back one cycle using safe month-clamping.
 */
export function getCycleStartDate(config: AllowanceConfig): string {
  if (config.cycleStartDate) {
    return config.cycleStartDate;
  }

  const parts = config.nextDate.split('-');
  const fromYear = parseInt(parts[0], 10);
  const fromMonth = parseInt(parts[1], 10);
  const fromDay = parseInt(parts[2], 10);

  if (config.frequency === 'weekly') {
    const date = new Date(fromYear, fromMonth - 1, fromDay);
    date.setDate(date.getDate() - 7);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Monthly rollback using pure calendar arithmetic
  let targetYear = fromYear;
  let targetMonth = fromMonth - 1;
  if (targetMonth < 1) {
    targetMonth = 12;
    targetYear -= 1;
  }

  const daysInTargetMonth = getDaysInMonth(targetYear, targetMonth);
  const anchorDay = config.preferredDay !== undefined ? config.preferredDay : fromDay;
  const targetDay = Math.min(anchorDay, daysInTargetMonth);

  const yearStr = String(targetYear);
  const monthStr = String(targetMonth).padStart(2, '0');
  const dayStr = String(targetDay).padStart(2, '0');
  return `${yearStr}-${monthStr}-${dayStr}`;
}

export interface AllowanceMetrics {
  cycleStartDate: string;
  cycleEndDate: string;
  cycleExpenses: number;
  totalReceived: number;
  amountStillExpected: number;
  remainingPlannedAllowance: number;
  overspentAmount: number;
  receivedPercentage: number;
  burnRatePercentage: number;
  daysRemaining: number;
  isOverdue: boolean;
  isDueToday: boolean;
  suggestedDailySpend: number;
}

export function isValidDateFormat(dateStr: string): boolean {
  if (typeof dateStr !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parts = dateStr.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return false;
  if (year < 2000 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  const daysInMonth = new Date(year, month, 0).getDate();
  return day >= 1 && day <= daysInMonth;
}

export function validateReconstructedRecord(item: unknown): item is ReconstructedAllowanceRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.trim().length > 0 &&
    typeof r.amount === 'number' &&
    Number.isFinite(r.amount) &&
    r.amount > 0 &&
    typeof r.cycleStartDate === 'string' &&
    isValidDateFormat(r.cycleStartDate) &&
    typeof r.cycleEndDate === 'string' &&
    isValidDateFormat(r.cycleEndDate) &&
    r.cycleStartDate <= r.cycleEndDate &&
    typeof r.note === 'string' &&
    r.note.trim().length > 0
  );
}

export function loadReconstructedAllowances(): ReconstructedAllowanceRecord[] {
  try {
    const saved = localStorage.getItem('takatrack_reconstructed_allowances');
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];

    const validMap = new Map<string, ReconstructedAllowanceRecord>();
    for (const item of parsed) {
      if (validateReconstructedRecord(item)) {
        validMap.set(item.id, item); // Deduplicates by unique ID
      }
    }
    return Array.from(validMap.values());
  } catch {
    return [];
  }
}

export function calculateAllowanceMetrics(
  config: AllowanceConfig,
  transactions: Transaction[],
  reconstructedAllowances: ReconstructedAllowanceRecord[] = []
): AllowanceMetrics {
  const cycleStartDate = getCycleStartDate(config);
  const cycleEndDate = config.nextDate;

  // 1. Total received: Sum of actual allowance receipts for the active cycle
  // Only actual allowance income counts (type === 'income' && category === 'allowance')
  const genuineReceived = transactions
    .filter((tx) => {
      // Step 1: Reject transactions unless they are income with category 'allowance'
      if (tx.type !== 'income' || tx.category !== 'allowance') return false;

      // Step 2: Check explicit cycle association FIRST:
      // - If tx.cycleEndDate matches the active cycleEndDate, include the receipt.
      // - If tx.id exists in config.earlyReceiptIds, include it.
      if (tx.cycleEndDate && tx.cycleEndDate === cycleEndDate) {
        return true;
      }
      if (config.earlyReceiptIds && config.earlyReceiptIds.includes(tx.id)) {
        return true;
      }

      // Step 3: Narrowly scoped fallback for user-created allowance receipts with stale metadata (IDs starting with 'tx-al-')
      // whose dates fall within the active cycle date range [cycleStartDate, cycleEndDate],
      // placed before any rejection of stale cycleEndDate metadata.
      if (tx.id.startsWith('tx-al-') && tx.date >= cycleStartDate && tx.date <= cycleEndDate) {
        return true;
      }

      // If the transaction was explicitly stamped for a DIFFERENT cycle,
      // it must not be captured by the fallback.
      if (tx.cycleEndDate && tx.cycleEndDate !== cycleEndDate) {
        return false;
      }

      // Step 4: Exclude untagged demo seed transactions (like tx-6) and out-of-range receipts.
      return false;
    })
    .reduce((sum, tx) => sum + tx.amount, 0);

  // Reconstructed cycle allowance records matching active cycle boundaries exactly
  const reconstructedReceived = reconstructedAllowances
    .filter(
      (rec) =>
        validateReconstructedRecord(rec) &&
        rec.cycleStartDate === cycleStartDate &&
        rec.cycleEndDate === cycleEndDate
    )
    .reduce((sum, rec) => sum + rec.amount, 0);

  const totalReceived = genuineReceived + reconstructedReceived;

  // 2. Total eligible expenses within the current allowance cycle
  // Exclude transfers and savings pocket movements.
  // For an overdue active cycle (today > cycleEndDate), allow expenses through the current date (today).
  // For a cycle that has not become overdue, preserve its existing scheduled end boundary (cycleEndDate).
  const today = getTodayDateStr();
  const effectiveExpenseEndDate = today > cycleEndDate ? today : cycleEndDate;

  const cycleExpenses = transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        tx.category !== 'transfer' &&
        tx.date >= cycleStartDate &&
        tx.date <= effectiveExpenseEndDate
    )
    .reduce((sum, tx) => sum + tx.amount, 0);

  // 3. Remaining planned budget = Planned allowance - Total eligible expenses
  // Never add received money to planned allowance to avoid double-budgeting
  const remainingPlannedAllowance = Math.max(0, config.amount - cycleExpenses);
  const overspentAmount = Math.max(0, cycleExpenses - config.amount);

  // 4. Amount still expected = Max(0, Planned allowance - Total received)
  const amountStillExpected = Math.max(0, config.amount - totalReceived);

  // Progress metrics
  const receivedPercentage =
    config.amount > 0 ? Math.min(100, Math.round((totalReceived / config.amount) * 100)) : 0;
  const burnRatePercentage =
    config.amount > 0 ? Math.min(100, Math.round((cycleExpenses / config.amount) * 100)) : 0;

  const daysRemaining = getDaysRemaining(config.nextDate);
  const isOverdue = daysRemaining < 0;
  const isDueToday = daysRemaining === 0;

  // Suggested daily spending limit:
  // If due today or overdue, avoid negative / NaN division
  let suggestedDailySpend = 0;
  if (isDueToday) {
    suggestedDailySpend = remainingPlannedAllowance;
  } else if (isOverdue) {
    suggestedDailySpend = 0;
  } else {
    const safeDays = Math.max(1, daysRemaining);
    suggestedDailySpend = Math.max(0, Math.round(remainingPlannedAllowance / safeDays));
  }

  return {
    cycleStartDate,
    cycleEndDate,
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
  };
}

