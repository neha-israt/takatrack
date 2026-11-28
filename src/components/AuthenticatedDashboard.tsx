/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Wallet,
  Transaction,
  SavingsPocket,
  WalletId,
  AllowanceConfig,
  ReconstructedAllowanceRecord,
  ExpensePreset,
} from '../types/finance';
import {
  INITIAL_WALLETS,
  INITIAL_TRANSACTIONS,
  INITIAL_SAVINGS_POCKETS,
} from '../data/initialData';
import {
  DEFAULT_ALLOWANCE_CONFIG,
  calculateAllowanceMetrics,
  advanceNextAllowanceDate,
  getDaysInMonth,
  getCycleStartDate,
  getTodayDateStr,
  loadReconstructedAllowances,
  validateReconstructedRecord,
  isValidDateFormat,
} from '../utils/allowanceUtils';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { OverviewHero } from './OverviewHero';
import { WalletCard } from './WalletCard';
import { RecentTransactions } from './RecentTransactions';
import { AnalyticsView } from './AnalyticsView';
import { LedgerView } from './LedgerView';
import { AddTransactionModal } from './AddTransactionModal';
import { TransferModal } from './TransferModal';
import { EditBalanceModal } from './EditBalanceModal';
import { AllowanceSetupModal } from './AllowanceSetupModal';
import { ReceiveAllowanceModal } from './ReceiveAllowanceModal';
import { ArrowRightLeft, Target } from 'lucide-react';
import { formatTaka } from '../utils/formatters';
import { User } from '@supabase/supabase-js';
import { UserDataPayload, recordExpenseTransaction, recordIncomeTransaction, recordTransferTransaction, depositToSavings, withdrawFromSavings, confirmAllowanceReceipt, advanceAllowanceCycleIdempotent, getCurrentUserId } from '../services/supabaseService';
import { hasExistingLocalFinancialData } from '../utils/ownershipUtils';

interface AuthenticatedDashboardProps {
  user: User;
  onSignOut: () => void;
  initialCloudData?: UserDataPayload | null;
}

export const AuthenticatedDashboard: React.FC<AuthenticatedDashboardProps> = ({
  user,
  onSignOut,
  initialCloudData,
}) => {
  const isCloudEmpty = initialCloudData ? (
    (!initialCloudData.wallets || initialCloudData.wallets.length === 0) &&
    (!initialCloudData.transactions || initialCloudData.transactions.length === 0) &&
    (!initialCloudData.savingsPockets || initialCloudData.savingsPockets.length === 0) &&
    !initialCloudData.allowanceConfig &&
    (!initialCloudData.reconstructedAllowances || initialCloudData.reconstructedAllowances.length === 0) &&
    (!initialCloudData.customPresets || initialCloudData.customPresets.length === 0)
  ) : true;

  const hasLocal = hasExistingLocalFinancialData();
  const useCloud = initialCloudData !== undefined && initialCloudData !== null && (!isCloudEmpty || !hasLocal);

  // Hydration persistence guard ref: starts false and is marked complete after initial mount
  const isHydratedRef = useRef<boolean>(false);
  const hasUserEditedRef = useRef<boolean>(hasExistingLocalFinancialData());

  const markUserEdited = () => {
    hasUserEditedRef.current = true;
  };

  useEffect(() => {
    isHydratedRef.current = true;
  }, []);

  // Navigation Tabs: 'overview' | 'wallets' | 'budgets' | 'ledger'
  const [currentTab, setCurrentTab] = useState<string>('overview');

  // Persistence State (Cloud Data takes precedence when present and non-empty, or when local has no data)
  const [wallets, setWallets] = useState<Wallet[]>(() => {
    if (useCloud && initialCloudData && Array.isArray(initialCloudData.wallets)) {
      return initialCloudData.wallets;
    }
    const saved = localStorage.getItem('takatrack_wallets');
    return saved ? JSON.parse(saved) : INITIAL_WALLETS;
  });

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    if (useCloud && initialCloudData && Array.isArray(initialCloudData.transactions)) {
      return initialCloudData.transactions;
    }
    const saved = localStorage.getItem('takatrack_transactions');
    return saved ? JSON.parse(saved) : INITIAL_TRANSACTIONS;
  });

  const [savingsPockets, setSavingsPockets] = useState<SavingsPocket[]>(() => {
    if (useCloud && initialCloudData && Array.isArray(initialCloudData.savingsPockets)) {
      return initialCloudData.savingsPockets;
    }
    const saved = localStorage.getItem('takatrack_savings');
    return saved ? JSON.parse(saved) : INITIAL_SAVINGS_POCKETS;
  });

  const [allowanceConfig, setAllowanceConfig] = useState<AllowanceConfig>(() => {
    if (useCloud && initialCloudData) {
      if (initialCloudData.allowanceConfig) {
        let parsed = initialCloudData.allowanceConfig;
        if (!parsed.preferredDay && parsed.nextDate) {
          parsed.preferredDay = parseInt(parsed.nextDate.split('-')[2], 10);
        }
        const today = getTodayDateStr();
        if (parsed.cycleStartDate && parsed.cycleStartDate > today && today < parsed.nextDate) {
          parsed.cycleStartDate = today;
        }
        if (!parsed.cycleStartDate) {
          parsed.cycleStartDate =
            parsed.lastReceivedDate && parsed.lastReceivedDate <= parsed.nextDate
              ? parsed.lastReceivedDate
              : getCycleStartDate(parsed);
        }
        return parsed;
      } else {
        return DEFAULT_ALLOWANCE_CONFIG;
      }
    }

    const saved = localStorage.getItem('takatrack_allowance_config');
    if (saved) {
      let parsed = JSON.parse(saved);

      // Controlled correction: Restore intended allowance configuration from accidental test state
      if (parsed.nextDate === '2026-06-18') {
        parsed = {
          ...parsed,
          amount: 8000,
          frequency: 'monthly',
          cycleStartDate: '2026-11-01',
          nextDate: '2026-11-20',
          preferredDay: 20,
          lastReceivedDate: parsed.lastReceivedDate ?? '2026-11-01',
        };
        localStorage.setItem('takatrack_allowance_config', JSON.stringify(parsed));
      }

      if (!parsed.preferredDay && parsed.nextDate) {
        parsed.preferredDay = parseInt(parsed.nextDate.split('-')[2], 10);
      }
      const today = getTodayDateStr();
      // Auto-heal: If cycleStartDate was set to a future date due to previous manual advance bug,
      // clamp it to today so existing localStorage data is immediately healed.
      if (parsed.cycleStartDate && parsed.cycleStartDate > today && today < parsed.nextDate) {
        parsed.cycleStartDate = today;
      }
      if (!parsed.cycleStartDate) {
        parsed.cycleStartDate =
          parsed.lastReceivedDate && parsed.lastReceivedDate <= parsed.nextDate
            ? parsed.lastReceivedDate
            : getCycleStartDate(parsed);
      }
      return parsed;
    }
    return DEFAULT_ALLOWANCE_CONFIG;
  });

  const [showBalance, setShowBalance] = useState<boolean>(() => {
    if (useCloud && initialCloudData && initialCloudData.userSettings && typeof initialCloudData.userSettings.showBalance === 'boolean') {
      return initialCloudData.userSettings.showBalance;
    }
    const saved = localStorage.getItem('takatrack_show_balance');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [reconstructedAllowances, setReconstructedAllowances] = useState<ReconstructedAllowanceRecord[]>(() => {
    if (useCloud && initialCloudData && Array.isArray(initialCloudData.reconstructedAllowances)) {
      return initialCloudData.reconstructedAllowances;
    }
    return loadReconstructedAllowances();
  });

  const [isRecoveryModalOpen, setIsRecoveryModalOpen] = useState(false);
  const [pendingRecoveryItems, setPendingRecoveryItems] = useState<ReconstructedAllowanceRecord[]>([]);
  const [isRecoveryProcessing, setIsRecoveryProcessing] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  const savingsLockRef = useRef<boolean>(false);

  const [customPresets, setCustomPresets] = useState<ExpensePreset[]>(() => {
    if (useCloud && initialCloudData && Array.isArray(initialCloudData.customPresets)) {
      return initialCloudData.customPresets;
    }
    const saved = localStorage.getItem('takatrack_custom_expense_presets');
    return saved ? JSON.parse(saved) : [
      { id: 'preset_lib_1', label: 'Library Print ৳40', amount: 40, category: 'academics', title: 'Library Document Print', type: 'expense', isCustom: true },
      { id: 'preset_coffee_1', label: 'Coffee with Mate ৳80', amount: 80, category: 'canteen', title: 'Coffee at TSC', type: 'expense', isCustom: true },
    ];
  });

  const handleCreatePreset = (preset: Omit<ExpensePreset, 'id' | 'isCustom'>) => {
    const newPreset: ExpensePreset = {
      ...preset,
      id: 'custom_preset_' + Date.now(),
      isCustom: true,
    };
    setCustomPresets((prev) => [newPreset, ...prev]);
    markUserEdited();
  };

  const handleUpdatePreset = (id: string, updated: Omit<ExpensePreset, 'id' | 'isCustom'>) => {
    setCustomPresets((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updated, isCustom: true } : p))
    );
    markUserEdited();
  };

  const handleDeletePreset = (id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
    markUserEdited();
  };

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalInitialType, setAddModalInitialType] = useState<'expense' | 'income'>('expense');
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferDefaultSource, setTransferDefaultSource] = useState<WalletId>('bkash');
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [isAllowanceSetupOpen, setIsAllowanceSetupOpen] = useState(false);
  const [isReceiveAllowanceOpen, setIsReceiveAllowanceOpen] = useState(false);

  // Sync to localStorage (Protected by hydration guard and user edit check)
  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_wallets', JSON.stringify(wallets));
  }, [wallets]);

  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_transactions', JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_savings', JSON.stringify(savingsPockets));
  }, [savingsPockets]);

  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_allowance_config', JSON.stringify(allowanceConfig));
  }, [allowanceConfig]);

  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_show_balance', JSON.stringify(showBalance));
  }, [showBalance]);

  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_reconstructed_allowances', JSON.stringify(reconstructedAllowances));
  }, [reconstructedAllowances]);

  useEffect(() => {
    if (!isHydratedRef.current || !hasUserEditedRef.current) return;
    localStorage.setItem('takatrack_custom_expense_presets', JSON.stringify(customPresets));
  }, [customPresets]);

  // Financial Calculations
  const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);

  const monthlyIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  // Allowance Engine Metrics
  const allowanceMetrics = calculateAllowanceMetrics(allowanceConfig, transactions, reconstructedAllowances);

  // Handlers
  const handleOpenAddModal = (type: 'expense' | 'income') => {
    setAddModalInitialType(type);
    setIsAddModalOpen(true);
  };

  const handleOpenTransfer = (sourceId?: WalletId) => {
    if (sourceId) {
      setTransferDefaultSource(sourceId);
    }
    setIsTransferModalOpen(true);
  };

  // Pending expense operation structure binding request ID and originating user ID
  interface PendingExpenseOperation {
    requestId: string;
    originatingUserId: string;
  }

  // Durable pending expense operation structure (Implementation 6C.1)
  interface PendingDurableExpenseOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    payload: {
      title: string;
      amount: number;
      category: string;
      walletId: WalletId;
      date: string;
      time: string;
      note?: string;
    };
  }

  const getStorageKey = (userId: string) => `takatrack_pending_expense_${userId}`;
  const getQuarantineKey = (userId: string) => `takatrack_quarantined_pending_expense_${userId}`;

  const loadStoredPendingExpense = (userId: string): PendingDurableExpenseOperation | null => {
    const key = getStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !parsed.requestId.trim()) {
        throw new Error('Invalid requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId.trim() !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (!parsed.payload || typeof parsed.payload !== 'object') {
        throw new Error('Missing payload');
      }
      const { title, amount, category, walletId, date, time } = parsed.payload;
      if (
        typeof title !== 'string' ||
        typeof amount !== 'number' || isNaN(amount) ||
        typeof category !== 'string' ||
        typeof walletId !== 'string' ||
        typeof date !== 'string' ||
        typeof time !== 'string'
      ) {
        throw new Error('Invalid payload fields');
      }

      return parsed as PendingDurableExpenseOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending expense operation:', err);
      try {
        localStorage.setItem(getQuarantineKey(userId), raw);
        localStorage.removeItem(key);
      } catch (qErr) {
        console.error('Failed to quarantine pending expense:', qErr);
      }
      return null;
    }
  };

  interface PendingDurableIncomeOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    payload: {
      title: string;
      amount: number;
      category: string;
      walletId: WalletId;
      date: string;
      time: string;
      note?: string;
    };
  }

  const getIncomeStorageKey = (userId: string) => `takatrack_pending_income_${userId}`;
  const getIncomeQuarantineKey = (userId: string) => `takatrack_quarantined_pending_income_${userId}`;

  const loadStoredPendingIncome = (userId: string): PendingDurableIncomeOperation | null => {
    const key = getIncomeStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !parsed.requestId.trim()) {
        throw new Error('Invalid requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId.trim() !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (!parsed.payload || typeof parsed.payload !== 'object') {
        throw new Error('Missing payload');
      }
      const { title, amount, category, walletId, date, time } = parsed.payload;
      if (
        typeof title !== 'string' ||
        typeof amount !== 'number' || isNaN(amount) ||
        typeof category !== 'string' ||
        typeof walletId !== 'string' ||
        typeof date !== 'string' ||
        typeof time !== 'string'
      ) {
        throw new Error('Invalid payload fields');
      }

      return parsed as PendingDurableIncomeOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending income operation:', err);
      try {
        localStorage.setItem(getIncomeQuarantineKey(userId), raw);
        localStorage.removeItem(key);
      } catch (qErr) {
        console.error('Failed to quarantine pending income:', qErr);
      }
      return null;
    }
  };

  interface PendingDurableTransferOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    payload: {
      sourceWalletId: WalletId;
      targetWalletId: WalletId;
      amount: number;
      fee: number;
      date: string;
      time: string;
      note?: string;
    };
  }

  const getTransferStorageKey = (userId: string) => `takatrack_pending_transfer_${userId}`;
  const getTransferQuarantineKey = (userId: string) => `takatrack_quarantined_pending_transfer_${userId}`;

  const loadStoredPendingTransfer = (userId: string): PendingDurableTransferOperation | null => {
    const key = getTransferStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !parsed.requestId.trim()) {
        throw new Error('Invalid requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId.trim() !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (!parsed.payload || typeof parsed.payload !== 'object') {
        throw new Error('Missing payload');
      }
      const { sourceWalletId, targetWalletId, amount, fee, date, time } = parsed.payload;
      if (
        typeof sourceWalletId !== 'string' ||
        typeof targetWalletId !== 'string' ||
        typeof amount !== 'number' || isNaN(amount) ||
        typeof fee !== 'number' || isNaN(fee) ||
        typeof date !== 'string' ||
        typeof time !== 'string'
      ) {
        throw new Error('Invalid payload fields');
      }

      return parsed as PendingDurableTransferOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending transfer operation:', err);
      try {
        localStorage.setItem(getTransferQuarantineKey(userId), raw);
        localStorage.removeItem(key);
      } catch (qErr) {
        console.error('Failed to quarantine pending transfer:', qErr);
      }
      return null;
    }
  };

  interface PendingCycleAdvanceOperation {
    requestId: string;
    originatingUserId: string;
    expectedNextDate: string;
  }
  const pendingExpenseRef = useRef<PendingDurableExpenseOperation | null>(
    user ? loadStoredPendingExpense(user.id) : null
  );
  const pendingIncomeRef = useRef<PendingDurableIncomeOperation | null>(
    user ? loadStoredPendingIncome(user.id) : null
  );
  const pendingTransferRef = useRef<PendingDurableTransferOperation | null>(
    user ? loadStoredPendingTransfer(user.id) : null
  );

  interface PendingDurableSavingsDepositOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    payload: {
      savingsPocketId: string;
      walletId: string;
      amount: number;
      date: string;
      time: string;
    };
  }

  const getDepositStorageKey = (userId: string) => `takatrack_pending_savings_deposit_${userId}`;
  const getDepositQuarantineKey = (userId: string) => `takatrack_quarantined_savings_deposit_${userId}`;

  const loadStoredPendingDeposit = (userId: string): PendingDurableSavingsDepositOperation | null => {
    const key = getDepositStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !parsed.requestId.trim()) {
        throw new Error('Invalid requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId.trim() !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (!parsed.payload || typeof parsed.payload !== 'object') {
        throw new Error('Missing payload');
      }
      const { savingsPocketId, walletId, amount, date, time } = parsed.payload;
      if (
        typeof savingsPocketId !== 'string' ||
        typeof walletId !== 'string' ||
        typeof amount !== 'number' || isNaN(amount) ||
        typeof date !== 'string' ||
        typeof time !== 'string'
      ) {
        throw new Error('Invalid payload fields');
      }

      return parsed as PendingDurableSavingsDepositOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending savings deposit operation:', err);
      try {
        localStorage.setItem(getDepositQuarantineKey(userId), raw);
        localStorage.removeItem(key);
      } catch (qErr) {
        console.error('Failed to quarantine pending savings deposit:', qErr);
      }
      return null;
    }
  };

  const pendingDepositRef = useRef<PendingDurableSavingsDepositOperation | null>(
    user ? loadStoredPendingDeposit(user.id) : null
  );

  interface PendingDurableSavingsWithdrawalOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    payload: {
      savingsPocketId: string;
      walletId: string;
      amount: number;
      date: string;
      time: string;
    };
  }

  const getWithdrawalStorageKey = (userId: string) => `takatrack_pending_savings_withdrawal_${userId}`;
  const getWithdrawalQuarantineKey = (userId: string) => `takatrack_quarantined_savings_withdrawal_${userId}`;

  const loadStoredPendingWithdrawal = (userId: string): PendingDurableSavingsWithdrawalOperation | null => {
    const key = getWithdrawalStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !parsed.requestId.trim()) {
        throw new Error('Invalid requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId.trim() !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (!parsed.payload || typeof parsed.payload !== 'object') {
        throw new Error('Missing payload');
      }
      const { savingsPocketId, walletId, amount, date, time } = parsed.payload;
      if (
        typeof savingsPocketId !== 'string' ||
        typeof walletId !== 'string' ||
        typeof amount !== 'number' || isNaN(amount) ||
        typeof date !== 'string' ||
        typeof time !== 'string'
      ) {
        throw new Error('Invalid payload fields');
      }

      return parsed as PendingDurableSavingsWithdrawalOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending savings withdrawal operation:', err);
      try {
        localStorage.setItem(getWithdrawalQuarantineKey(userId), raw);
        localStorage.removeItem(key);
      } catch (qErr) {
        console.error('Failed to quarantine pending savings withdrawal:', qErr);
      }
      return null;
    }
  };

  const pendingWithdrawalRef = useRef<PendingDurableSavingsWithdrawalOperation | null>(
    user ? loadStoredPendingWithdrawal(user.id) : null
  );

  interface PendingDurableAllowanceReceiptOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    payload: {
      amount: number;
      walletId: WalletId;
      date: string;
      time: string;
      note?: string;
    };
  }

  const getAllowanceStorageKey = (userId: string) => `takatrack_pending_allowance_receipt_${userId}`;
  const getAllowanceQuarantineKey = (userId: string) => `takatrack_quarantined_pending_allowance_receipt_${userId}`;

  const loadStoredPendingAllowanceReceipt = (userId: string): PendingDurableAllowanceReceiptOperation | null => {
    const key = getAllowanceStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !parsed.requestId.trim()) {
        throw new Error('Invalid requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId.trim() !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (!parsed.payload || typeof parsed.payload !== 'object') {
        throw new Error('Missing payload');
      }
      const { amount, walletId, date, time } = parsed.payload;
      if (
        typeof amount !== 'number' || isNaN(amount) ||
        typeof walletId !== 'string' ||
        typeof date !== 'string' ||
        typeof time !== 'string'
      ) {
        throw new Error('Invalid payload fields');
      }

      return parsed as PendingDurableAllowanceReceiptOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending allowance receipt operation:', err);
      try {
        localStorage.setItem(getAllowanceQuarantineKey(userId), raw);
        localStorage.removeItem(key);
      } catch (qErr) {
        console.error('Failed to quarantine pending allowance receipt:', qErr);
      }
      return null;
    }
  };

  const pendingAllowanceReceiptRef = useRef<PendingDurableAllowanceReceiptOperation | null>(
    user ? loadStoredPendingAllowanceReceipt(user.id) : null
  );

  interface PendingDurableCycleAdvanceOperation {
    version: number;
    requestId: string;
    originatingUserId: string;
    expectedNextDate: string;
  }

  const getCycleAdvanceStorageKey = (userId: string) => `takatrack_pending_cycle_advance_${userId}`;
  const getCycleAdvanceQuarantineKey = (userId: string) => `takatrack_quarantined_pending_cycle_advance_${userId}`;

  const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  const loadStoredPendingCycleAdvance = (userId: string): PendingDurableCycleAdvanceOperation | null => {
    const key = getCycleAdvanceStorageKey(userId);
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch (readErr) {
      console.error('Failed to read pending cycle advance from localStorage:', readErr);
      throw new Error('Storage read failure: unable to verify pending cycle operations securely.');
    }

    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Not an object');
      }
      if (parsed.version !== 1) {
        throw new Error('Unsupported schema version');
      }
      if (typeof parsed.requestId !== 'string' || !uuidV4Regex.test(parsed.requestId)) {
        throw new Error('Invalid or malformed UUID v4 requestId');
      }
      if (typeof parsed.originatingUserId !== 'string' || parsed.originatingUserId !== userId) {
        throw new Error('Invalid or mismatched originatingUserId');
      }
      if (typeof parsed.expectedNextDate !== 'string' || !isValidDateFormat(parsed.expectedNextDate)) {
        throw new Error('Invalid or impossible expectedNextDate calendar date');
      }

      return parsed as PendingDurableCycleAdvanceOperation;
    } catch (err) {
      console.warn('Quarantining malformed or unsupported pending cycle advance operation:', err);
      let quarantineSuccess = false;
      try {
        localStorage.setItem(getCycleAdvanceQuarantineKey(userId), raw);
        localStorage.removeItem(key);
        quarantineSuccess = true;
      } catch (qErr) {
        console.error('Failed to quarantine pending cycle advance:', qErr);
      }
      if (!quarantineSuccess) {
        throw new Error('Storage quarantine failure: unable to securely isolate malformed cycle operation.');
      }
      return null;
    }
  };

  const pendingCycleAdvanceRef = useRef<PendingDurableCycleAdvanceOperation | null>(null);
  const cycleAdvanceLockRef = useRef(false);
  const [isCycleAdvancing, setIsCycleAdvancing] = useState(false);
  const [cycleStorageStatus, setCycleStorageStatus] = useState<'loading' | 'empty' | 'restored' | 'error'>('loading');
  const [cycleStorageUserId, setCycleStorageUserId] = useState<string | null>(null);

  const effectiveCycleStorageStatus: 'loading' | 'empty' | 'restored' | 'error' = !user
    ? 'empty'
    : cycleStorageUserId !== user.id
    ? 'loading'
    : cycleStorageStatus;

  useEffect(() => {
    if (!user) {
      pendingCycleAdvanceRef.current = null;
      setCycleStorageStatus('empty');
      setCycleStorageUserId(null);
      return;
    }

    setCycleStorageStatus('loading');
    setCycleStorageUserId(user.id);
    try {
      const restored = loadStoredPendingCycleAdvance(user.id);
      if (restored) {
        pendingCycleAdvanceRef.current = restored;
        setCycleStorageStatus('restored');
      } else {
        pendingCycleAdvanceRef.current = null;
        setCycleStorageStatus('empty');
      }
      setCycleStorageUserId(user.id);
    } catch (err: any) {
      console.error('Failed to load pending cycle advance during effect:', err);
      pendingCycleAdvanceRef.current = null;
      setCycleStorageStatus('error');
      setCycleStorageUserId(user.id);
    }
  }, [user?.id]);

  const handleAddTransaction = async (newTx: Omit<Transaction, 'id'>) => {
    if (newTx.type === 'expense' && user) {
      if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
        alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
        return;
      }

      const storageKey = getStorageKey(user.id);

      // Initialize pending operation if not present, persisting complete payload
      if (!pendingExpenseRef.current) {
        const newOp: PendingDurableExpenseOperation = {
          version: 1,
          requestId: crypto.randomUUID(),
          originatingUserId: user.id,
          payload: {
            title: newTx.title,
            amount: newTx.amount,
            category: newTx.category,
            walletId: newTx.walletId,
            date: newTx.date,
            time: newTx.time,
            note: newTx.note,
          },
        };
        pendingExpenseRef.current = newOp;
        try {
          localStorage.setItem(storageKey, JSON.stringify(newOp));
        } catch (err: any) {
          console.error('Failed to persist pending expense to localStorage:', err);
          if (pendingExpenseRef.current && pendingExpenseRef.current.requestId === newOp.requestId) {
            pendingExpenseRef.current = null;
          }
          alert('Expense submission failed: Safe recovery storage is unavailable, so the expense was not submitted. Please check storage permissions or space.');
          return;
        }
      }

      const { requestId, originatingUserId, payload } = pendingExpenseRef.current;

      // Verify current authenticated user matches originating user before invocation/retry
      if (user.id !== originatingUserId) {
        alert('Account ownership mismatch: The pending expense operation belongs to a different user session. Please start a fresh submission under the current account.');
        return;
      }

      try {
        await recordExpenseTransaction({
          id: requestId,
          title: payload.title,
          amount: payload.amount,
          category: payload.category,
          walletId: payload.walletId,
          date: payload.date,
          time: payload.time,
          note: payload.note,
        });

        // 1. FRESH SESSION VERIFICATION: Perform a fresh auth lookup from Supabase
        const freshUserId = await getCurrentUserId();
        if (freshUserId !== originatingUserId) {
          console.warn('Account switched during transaction execution (fresh session verification failed). Discarding asynchronous state update.');
          return;
        }

        // Confirmed success: update visible wallet balance and transaction state using exact stored payload
        const confirmedTx: Transaction = {
          id: requestId,
          title: payload.title,
          amount: payload.amount,
          type: 'expense',
          category: payload.category as any,
          walletId: payload.walletId,
          date: payload.date,
          time: payload.time,
          note: payload.note,
        };

        setWallets((prev) =>
          prev.map((w) => {
            if (w.id === confirmedTx.walletId) {
              return { ...w, balance: w.balance - confirmedTx.amount };
            }
            return w;
          })
        );

        setTransactions((prev) => [confirmedTx, ...prev]);
        markUserEdited();

        // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
        if (pendingExpenseRef.current && pendingExpenseRef.current.requestId === requestId) {
          pendingExpenseRef.current = null;
          try {
            localStorage.removeItem(storageKey);
          } catch (err) {
            console.error('Failed to clear pending expense from localStorage:', err);
          }
        }
      } catch (err: any) {
        console.error('Failed to record expense via Supabase RPC:', err);
        alert(`Expense recording failed: ${err.message || 'Unknown error'}. Your request ID and payload have been retained in storage for safe retry under this account.`);
        // Retain pendingExpenseRef.current and localStorage storageKey for retry
      }
    } else if (newTx.type === 'income' && user) {
      if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
        alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
        return;
      }

      const storageKey = getIncomeStorageKey(user.id);

      if (!pendingIncomeRef.current) {
        const newOp: PendingDurableIncomeOperation = {
          version: 1,
          requestId: crypto.randomUUID(),
          originatingUserId: user.id,
          payload: {
            title: newTx.title,
            amount: newTx.amount,
            category: newTx.category,
            walletId: newTx.walletId,
            date: newTx.date,
            time: newTx.time,
            note: newTx.note,
          },
        };
        pendingIncomeRef.current = newOp;
        try {
          localStorage.setItem(storageKey, JSON.stringify(newOp));
        } catch (err: any) {
          console.error('Failed to persist pending income to localStorage:', err);
          if (pendingIncomeRef.current && pendingIncomeRef.current.requestId === newOp.requestId) {
            pendingIncomeRef.current = null;
          }
          alert('Income submission failed: Safe recovery storage is unavailable, so the income was not submitted. Please check storage permissions or space.');
          return;
        }
      }

      const { requestId, originatingUserId, payload } = pendingIncomeRef.current;

      if (user.id !== originatingUserId) {
        alert('Account ownership mismatch: The pending income operation belongs to a different user session. Please start a fresh submission under the current account.');
        return;
      }

      try {
        await recordIncomeTransaction({
          id: requestId,
          title: payload.title,
          amount: payload.amount,
          category: payload.category,
          walletId: payload.walletId,
          date: payload.date,
          time: payload.time,
          note: payload.note,
        });

        // 1. FRESH SESSION VERIFICATION: Perform a fresh auth lookup from Supabase
        const freshUserId = await getCurrentUserId();
        if (freshUserId !== originatingUserId) {
          console.warn('Account switched during income transaction execution (fresh session verification failed). Discarding asynchronous state update.');
          return;
        }

        // Confirmed success: update visible wallet balance and transaction state using exact stored payload
        const confirmedTx: Transaction = {
          id: requestId,
          title: payload.title,
          amount: payload.amount,
          type: 'income',
          category: payload.category as any,
          walletId: payload.walletId,
          date: payload.date,
          time: payload.time,
          note: payload.note,
        };

        setWallets((prev) =>
          prev.map((w) => {
            if (w.id === confirmedTx.walletId) {
              return { ...w, balance: w.balance + confirmedTx.amount };
            }
            return w;
          })
        );

        setTransactions((prev) => [confirmedTx, ...prev]);
        markUserEdited();

        // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
        if (pendingIncomeRef.current && pendingIncomeRef.current.requestId === requestId) {
          pendingIncomeRef.current = null;
          try {
            localStorage.removeItem(storageKey);
          } catch (err) {
            console.error('Failed to clear pending income from localStorage:', err);
          }
        }
      } catch (err: any) {
        console.error('Failed to record income via Supabase RPC:', err);
        alert(`Income recording failed: ${err.message || 'Unknown error'}. Your request ID and payload have been retained in storage for safe retry under this account.`);
      }
    } else {
      const tx: Transaction = {
        ...newTx,
        id: 'tx-' + Date.now(),
      };

      setWallets((prev) =>
        prev.map((w) => {
          if (w.id === tx.walletId) {
            const delta = tx.type === 'income' ? tx.amount : -tx.amount;
            return { ...w, balance: w.balance + delta };
          }
          return w;
        })
      );

      setTransactions((prev) => [tx, ...prev]);
      markUserEdited();
    }
  };

  const handleTransferFunds = async (fromId: WalletId, toId: WalletId, amount: number, fee: number, note?: string) => {
    if (amount <= 0) return;
    if (fromId === toId) {
      alert('Source and destination wallets must be different.');
      return;
    }

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().slice(0, 5);

    if (user) {
      if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
        alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
        return;
      }

      const storageKey = getTransferStorageKey(user.id);

      if (!pendingTransferRef.current) {
        const newOp: PendingDurableTransferOperation = {
          version: 1,
          requestId: crypto.randomUUID(),
          originatingUserId: user.id,
          payload: {
            sourceWalletId: fromId,
            targetWalletId: toId,
            amount,
            fee,
            date: dateStr,
            time: timeStr,
            note,
          },
        };
        pendingTransferRef.current = newOp;
        try {
          localStorage.setItem(storageKey, JSON.stringify(newOp));
        } catch (err: any) {
          console.error('Failed to persist pending transfer to localStorage:', err);
          if (pendingTransferRef.current && pendingTransferRef.current.requestId === newOp.requestId) {
            pendingTransferRef.current = null;
          }
          alert('Transfer submission failed: Safe recovery storage is unavailable, so the transfer was not submitted. Please check storage permissions or space.');
          return;
        }
      }

      const { requestId, originatingUserId, payload } = pendingTransferRef.current;

      if (user.id !== originatingUserId) {
        alert('Account ownership mismatch: The pending transfer operation belongs to a different user session. Please start a fresh submission under the current account.');
        return;
      }

      try {
        await recordTransferTransaction({
          id: requestId,
          sourceWalletId: payload.sourceWalletId,
          targetWalletId: payload.targetWalletId,
          amount: payload.amount,
          fee: payload.fee,
          date: payload.date,
          time: payload.time,
          note: payload.note,
        });

        // 1. FRESH SESSION VERIFICATION: Perform a fresh auth lookup from Supabase
        const freshUserId = await getCurrentUserId();
        if (freshUserId !== originatingUserId) {
          console.warn('Account switched during transfer execution (fresh session verification failed). Discarding asynchronous state update.');
          return;
        }

        const totalDeduction = payload.amount + payload.fee;
        setWallets((prev) =>
          prev.map((w) => {
            if (w.id === payload.sourceWalletId) {
              return { ...w, balance: w.balance - totalDeduction };
            }
            if (w.id === payload.targetWalletId) {
              return { ...w, balance: w.balance + payload.amount };
            }
            return w;
          })
        );

        const transferTx: Transaction = {
          id: requestId,
          title: `Transfer to ${payload.targetWalletId.toUpperCase()}`,
          amount: totalDeduction,
          type: 'transfer',
          category: 'transfer',
          walletId: payload.sourceWalletId,
          targetWalletId: payload.targetWalletId,
          date: payload.date,
          time: payload.time,
          note: payload.note || `Inter-wallet transfer with fee ৳${payload.fee}`,
          feeDeducted: payload.fee > 0 ? payload.fee : undefined,
        };

        setTransactions((prev) => [transferTx, ...prev]);
        markUserEdited();

        // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
        if (pendingTransferRef.current && pendingTransferRef.current.requestId === requestId) {
          pendingTransferRef.current = null;
          try {
            localStorage.removeItem(storageKey);
          } catch (err) {
            console.error('Failed to clear pending transfer from localStorage:', err);
          }
        }
      } catch (err: any) {
        console.error('Failed to execute transfer via Supabase RPC:', err);
        alert(`Transfer failed: ${err.message || 'Unknown error'}. Your request ID and payload have been retained in storage for safe retry under this account.`);
      }
    } else {
      setWallets((prev) =>
        prev.map((w) => {
          if (w.id === fromId) {
            return { ...w, balance: w.balance - (amount + fee) };
          }
          if (w.id === toId) {
            return { ...w, balance: w.balance + amount };
          }
          return w;
        })
      );

      const transferTx: Transaction = {
        id: 'tx-transfer-' + Date.now(),
        title: `Transfer to ${toId.toUpperCase()}`,
        amount: amount + fee,
        type: 'transfer',
        category: 'transfer',
        walletId: fromId,
        targetWalletId: toId,
        date: dateStr,
        time: timeStr,
        note: note || `Inter-wallet transfer with fee ৳${fee}`,
        feeDeducted: fee > 0 ? fee : undefined,
      };

      setTransactions((prev) => [transferTx, ...prev]);
      markUserEdited();
    }
  };

  const handleSaveWalletBalance = (walletId: WalletId, newBalance: number) => {
    setWallets((prev) =>
      prev.map((w) => (w.id === walletId ? { ...w, balance: newBalance } : w))
    );
    markUserEdited();
  };

  const handleDeleteTransaction = (id: string) => {
    if (user !== null) {
      alert("Transactions cannot currently be deleted while you are signed in. This protects your financial history. Transaction correction functionality is not yet available.");
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    markUserEdited();
  };

  const handleSaveAllowanceConfig = (newConfig: AllowanceConfig) => {
    setAllowanceConfig(newConfig);
    markUserEdited();
  };

  const handleConfirmReceivedAllowance = async (amount: number, walletId: WalletId, date: string, note: string) => {
    if (!amount || amount <= 0) return;

    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 5);

    if (user) {
      if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
        alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
        return;
      }

      const storageKey = getAllowanceStorageKey(user.id);

      if (!pendingAllowanceReceiptRef.current) {
        const newOp: PendingDurableAllowanceReceiptOperation = {
          version: 1,
          requestId: crypto.randomUUID(),
          originatingUserId: user.id,
          payload: {
            amount,
            walletId,
            date,
            time: timeStr,
            note,
          },
        };
        pendingAllowanceReceiptRef.current = newOp;
        try {
          localStorage.setItem(storageKey, JSON.stringify(newOp));
        } catch (err: any) {
          console.error('Failed to persist pending allowance receipt to localStorage:', err);
          if (pendingAllowanceReceiptRef.current && pendingAllowanceReceiptRef.current.requestId === newOp.requestId) {
            pendingAllowanceReceiptRef.current = null;
          }
          alert('Allowance receipt submission failed: Safe recovery storage is unavailable, so the allowance receipt was not submitted. Please check storage permissions or space.');
          return;
        }
      }

      const { requestId, originatingUserId, payload } = pendingAllowanceReceiptRef.current;

      if (user.id !== originatingUserId) {
        alert('Account ownership mismatch: The pending allowance receipt belongs to a different user session. Please start a fresh submission under the current account.');
        return;
      }

      try {
        await confirmAllowanceReceipt({
          id: requestId,
          amount: payload.amount,
          walletId: payload.walletId,
          date: payload.date,
          time: payload.time,
          note: payload.note,
        });

        // 1. FRESH SESSION VERIFICATION
        const freshUserId = await getCurrentUserId();
        if (freshUserId !== originatingUserId) {
          console.warn('Account switched during allowance receipt execution (fresh session verification failed). Discarding asynchronous state update.');
          return;
        }

        // Confirmed success: update allowance config (lastReceivedDate only, no cycle advancement), wallet balance, and transaction state using exact stored payload
        const updatedConfig: AllowanceConfig = {
          ...allowanceConfig,
          lastReceivedDate: payload.date,
        };
        setAllowanceConfig(updatedConfig);

        setWallets((prev) =>
          prev.map((w) => (w.id === payload.walletId ? { ...w, balance: w.balance + payload.amount } : w))
        );

        const allowanceTx: Transaction = {
          id: requestId,
          title: 'Allowance Received',
          amount: payload.amount,
          type: 'income',
          category: 'allowance',
          walletId: payload.walletId,
          date: payload.date,
          time: payload.time,
          note: payload.note || 'Allowance installment credited',
        };

        setTransactions((prev) => [allowanceTx, ...prev]);
        markUserEdited();

        // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
        if (pendingAllowanceReceiptRef.current && pendingAllowanceReceiptRef.current.requestId === requestId) {
          pendingAllowanceReceiptRef.current = null;
          try {
            localStorage.removeItem(storageKey);
          } catch (err) {
            console.error('Failed to clear pending allowance receipt from localStorage:', err);
          }
        }
      } catch (err: any) {
        console.error('Failed to confirm allowance receipt via Supabase RPC:', err);
        alert(`Allowance receipt confirmation failed: ${err.message || 'Unknown error'}. Your request ID and payload have been retained in storage for safe retry under this account.`);
      }
    } else {
      // Unauthenticated local-only mode
      const updatedConfig: AllowanceConfig = {
        ...allowanceConfig,
        lastReceivedDate: date,
      };
      setAllowanceConfig(updatedConfig);

      const allowanceTx: Transaction = {
        id: 'tx-allowance-' + Date.now(),
        title: 'Allowance Received',
        amount,
        type: 'income',
        category: 'allowance',
        walletId,
        date,
        time: timeStr,
        note: note || 'Allowance installment credited',
      };

      setWallets((prev) =>
        prev.map((w) => (w.id === walletId ? { ...w, balance: w.balance + amount } : w))
      );

      setTransactions((prev) => [allowanceTx, ...prev]);
      markUserEdited();
    }
  };

  const handleAdvanceCycle = async () => {
    if (cycleAdvanceLockRef.current) return;

    if (user && effectiveCycleStorageStatus === 'loading') {
      alert('Cycle advancement storage check is still in progress. Please wait a moment.');
      return;
    }

    if (user && effectiveCycleStorageStatus === 'error') {
      alert('Cycle advancement is disabled due to a storage access failure. Please check browser storage permissions or space.');
      return;
    }

    if (user && cycleStorageUserId !== user.id) {
      alert('Account session transition in progress. Please wait for storage verification.');
      return;
    }

    cycleAdvanceLockRef.current = true;
    setIsCycleAdvancing(true);

    try {
      if (user) {
        if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
          alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
          return;
        }

        const storageKey = getCycleAdvanceStorageKey(user.id);

        if (effectiveCycleStorageStatus !== 'restored' && effectiveCycleStorageStatus !== 'empty') {
          try {
            const restored = loadStoredPendingCycleAdvance(user.id);
            if (restored) {
              pendingCycleAdvanceRef.current = restored;
              setCycleStorageStatus('restored');
            } else {
              pendingCycleAdvanceRef.current = null;
              setCycleStorageStatus('empty');
            }
            setCycleStorageUserId(user.id);
          } catch (storageErr: any) {
            console.error('Storage read or quarantine failure during cycle advance check:', storageErr);
            setCycleStorageStatus('error');
            setCycleStorageUserId(user.id);
            alert(`Cycle advancement blocked: ${storageErr.message || 'Storage access failure'}. Please check browser storage permissions or space.`);
            return;
          }
        }

        if (pendingCycleAdvanceRef.current && pendingCycleAdvanceRef.current.originatingUserId !== user.id) {
          pendingCycleAdvanceRef.current = null;
        }

        if (!pendingCycleAdvanceRef.current) {
          if (!allowanceConfig || !allowanceConfig.nextDate) {
            alert('No active allowance cycle configuration found.');
            return;
          }
          const newRequestId = crypto.randomUUID();
          if (!uuidV4Regex.test(newRequestId) || !isValidDateFormat(allowanceConfig.nextDate)) {
            alert('Generated request ID or cycle date validation failed.');
            return;
          }
          const newOp: PendingDurableCycleAdvanceOperation = {
            version: 1,
            requestId: newRequestId,
            originatingUserId: user.id,
            expectedNextDate: allowanceConfig.nextDate,
          };
          pendingCycleAdvanceRef.current = newOp;
          try {
            localStorage.setItem(storageKey, JSON.stringify(newOp));
            setCycleStorageStatus('restored');
            setCycleStorageUserId(user.id);
          } catch (err: any) {
            console.error('Failed to persist pending cycle advance to localStorage:', err);
            if (pendingCycleAdvanceRef.current && pendingCycleAdvanceRef.current.requestId === newOp.requestId) {
              pendingCycleAdvanceRef.current = null;
            }
            setCycleStorageStatus('error');
            setCycleStorageUserId(user.id);
            alert('Cycle advancement submission failed: Safe recovery storage is unavailable, so the cycle advancement was not submitted. Please check storage permissions or space.');
            return;
          }
        }

        const { requestId, originatingUserId, expectedNextDate } = pendingCycleAdvanceRef.current;

        if (user.id !== originatingUserId) {
          alert('Account ownership mismatch: The pending cycle advancement belongs to a different user session. Please start a fresh submission under the current account.');
          return;
        }

        if (!uuidV4Regex.test(requestId) || !isValidDateFormat(expectedNextDate)) {
          alert('Pending cycle operation has invalid request parameters. Operation aborted for safety.');
          return;
        }

        try {
          const result = await advanceAllowanceCycleIdempotent({
            id: requestId,
            expectedNextDate,
          });

          // 1. FRESH SESSION VERIFICATION
          const freshUserId = await getCurrentUserId();
          if (freshUserId !== originatingUserId) {
            console.warn('Account switched during cycle advancement execution (fresh session verification failed). Discarding asynchronous state update.');
            return;
          }

          if (result.success && (result.status === 'SUCCESS' || result.status === 'RECONCILED_EXISTING')) {
            setAllowanceConfig((prev) => ({
              ...prev,
              cycleStartDate: result.cycleStartDate,
              nextDate: result.newNextDate,
            }));
            markUserEdited();

            // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
            if (pendingCycleAdvanceRef.current && pendingCycleAdvanceRef.current.requestId === requestId) {
              pendingCycleAdvanceRef.current = null;
              setCycleStorageStatus('empty');
              setCycleStorageUserId(user.id);
              try {
                localStorage.removeItem(storageKey);
              } catch (err) {
                console.error('Failed to clear pending cycle advance from localStorage:', err);
              }
            }
          } else {
            throw new Error(`Unexpected advancement status: ${result.status}`);
          }
        } catch (err: any) {
          console.error('Failed to advance allowance cycle via Supabase RPC:', err);
          alert(`Cycle advancement failed: ${err.message || 'Unknown error'}. Your request ID has been retained in storage for safe retry under this account.`);
        }
      } else {
        if (!allowanceConfig || !allowanceConfig.nextDate) {
          alert('No active allowance cycle configuration found.');
          return;
        }
        // Unauthenticated local-only behavior
        const nextDate = advanceNextAllowanceDate(allowanceConfig.nextDate, allowanceConfig.frequency);
        setAllowanceConfig((prev) => ({
          ...prev,
          cycleStartDate: prev.nextDate,
          nextDate,
        }));
        markUserEdited();
      }
    } finally {
      setIsCycleAdvancing(false);
      cycleAdvanceLockRef.current = false;
    }
  };

  const handleTriggerReconstructedRecovery = (reconstructed: ReconstructedAllowanceRecord[]) => {
    setPendingRecoveryItems(reconstructed);
    setIsRecoveryModalOpen(true);
  };

  const handleConfirmRecovery = () => {
    setIsRecoveryProcessing(true);
    setTimeout(() => {
      const updatedRecords = [...reconstructedAllowances, ...pendingRecoveryItems];
      setReconstructedAllowances(updatedRecords);
      try {
        localStorage.setItem('takatrack_reconstructed_allowances', JSON.stringify(updatedRecords));
      } catch (err) {
        console.error('Failed to save reconstructed allowances', err);
      }
      setIsRecoveryProcessing(false);
      setIsRecoveryModalOpen(false);
      setPendingRecoveryItems([]);
      setRecoveryNotice('Historical allowance cycles successfully synchronized.');
      markUserEdited();
    }, 400);
  };

  const handleCancelRecovery = () => {
    setIsRecoveryModalOpen(false);
    setPendingRecoveryItems([]);
  };

  const handleUpdatePocketSavings = (pocketId: string, delta: number) => {
    setSavingsPockets((prev) =>
      prev.map((p) => {
        if (p.id === pocketId) {
          const updated = Math.max(0, p.savedAmount + delta);
          return { ...p, savedAmount: updated };
        }
        return p;
      })
    );
    markUserEdited();
  };

  const handleAddSavingsPocket = (newPocket: Omit<SavingsPocket, 'id' | 'savedAmount'>) => {
    const pocket: SavingsPocket = {
      ...newPocket,
      id: 'sp-' + Date.now(),
      savedAmount: 0,
    };
    setSavingsPockets((prev) => [...prev, pocket]);
    markUserEdited();
  };

  const handleDeleteSavingsPocket = (pocketId: string) => {
    const pocket = savingsPockets.find((p) => p.id === pocketId);
    if (!pocket) return;

    if (pocket.savedAmount > 0) {
      alert('You cannot delete this savings goal while it still contains money. Withdraw the remaining balance first.');
      return;
    }

    setSavingsPockets((prev) => prev.filter((p) => p.id !== pocketId));
    markUserEdited();
  };

  const handleDepositToSavings = async (savingsPocketId: string, walletId: string, amount: number) => {
    if (savingsLockRef.current) return;
    savingsLockRef.current = true;

    try {
      if (!amount || amount <= 0) return;

      const wallet = wallets.find((w) => w.id === walletId);
      const pocket = savingsPockets.find((p) => p.id === savingsPocketId);

      if (!wallet || !pocket) return;
      if (wallet.balance < amount) {
        alert('Insufficient wallet balance for this savings deposit.');
        return;
      }

      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().slice(0, 5);

      if (user) {
        if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
          alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
          return;
        }

        const storageKey = getDepositStorageKey(user.id);

        if (!pendingDepositRef.current) {
          const newOp: PendingDurableSavingsDepositOperation = {
            version: 1,
            requestId: crypto.randomUUID(),
            originatingUserId: user.id,
            payload: {
              savingsPocketId,
              walletId,
              amount,
              date: dateStr,
              time: timeStr,
            },
          };
          pendingDepositRef.current = newOp;
          try {
            localStorage.setItem(storageKey, JSON.stringify(newOp));
          } catch (err: any) {
            console.error('Failed to persist pending savings deposit to localStorage:', err);
            if (pendingDepositRef.current && pendingDepositRef.current.requestId === newOp.requestId) {
              pendingDepositRef.current = null;
            }
            alert('Savings deposit submission failed: Safe recovery storage is unavailable, so the deposit was not submitted. Please check storage permissions or space.');
            return;
          }
        }

        const { requestId, originatingUserId, payload } = pendingDepositRef.current;

        if (user.id !== originatingUserId) {
          alert('Account ownership mismatch: The pending savings deposit belongs to a different user session. Please start a fresh submission under the current account.');
          return;
        }

        try {
          await depositToSavings({
            id: requestId,
            savingsPocketId: payload.savingsPocketId,
            walletId: payload.walletId,
            amount: payload.amount,
            date: payload.date,
            time: payload.time,
          });

          // 1. FRESH SESSION VERIFICATION
          const freshUserId = await getCurrentUserId();
          if (freshUserId !== originatingUserId) {
            console.warn('Account switched during savings deposit execution (fresh session verification failed). Discarding asynchronous state update.');
            return;
          }

          // Confirmed success: update state using exact stored payload
          setWallets((prev) =>
            prev.map((w) => (w.id === payload.walletId ? { ...w, balance: w.balance - payload.amount } : w))
          );
          setSavingsPockets((prev) =>
            prev.map((p) => (p.id === payload.savingsPocketId ? { ...p, savedAmount: p.savedAmount + payload.amount } : p))
          );

          const auditTx: Transaction = {
            id: requestId,
            title: `Savings Deposit: ${pocket.title}`,
            amount: payload.amount,
            type: 'expense',
            category: 'savings',
            walletId: payload.walletId as WalletId,
            date: payload.date,
            time: payload.time,
            note: `Internal deposit into savings goal "${pocket.title}"`,
            savingsPocketId: payload.savingsPocketId,
            savingsAction: 'deposit',
          };

          setTransactions((prev) => [auditTx, ...prev]);
          markUserEdited();

          // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
          if (pendingDepositRef.current && pendingDepositRef.current.requestId === requestId) {
            pendingDepositRef.current = null;
            try {
              localStorage.removeItem(storageKey);
            } catch (err) {
              console.error('Failed to clear pending savings deposit from localStorage:', err);
            }
          }
        } catch (err: any) {
          console.error('Failed to execute savings deposit via Supabase RPC:', err);
          alert(`Savings deposit failed: ${err.message || 'Unknown error'}. Your request ID and payload have been retained in storage for safe retry under this account.`);
        }
      } else {
        // Unauthenticated local-only mode
        setWallets((prev) =>
          prev.map((w) => (w.id === walletId ? { ...w, balance: w.balance - amount } : w))
        );
        setSavingsPockets((prev) =>
          prev.map((p) => (p.id === savingsPocketId ? { ...p, savedAmount: p.savedAmount + amount } : p))
        );

        const auditTx: Transaction = {
          id: 'tx-savings-deposit-' + Date.now(),
          title: `Savings Deposit: ${pocket.title}`,
          amount,
          type: 'expense',
          category: 'savings',
          walletId: walletId as WalletId,
          date: dateStr,
          time: timeStr,
          note: `Internal deposit into savings goal "${pocket.title}"`,
          savingsPocketId,
          savingsAction: 'deposit',
        };

        setTransactions((prev) => [auditTx, ...prev]);
        markUserEdited();
      }
    } finally {
      savingsLockRef.current = false;
    }
  };

  const handleWithdrawFromSavings = async (savingsPocketId: string, walletId: string, amount: number) => {
    if (savingsLockRef.current) return;
    savingsLockRef.current = true;

    try {
      if (!amount || amount <= 0) return;

      const wallet = wallets.find((w) => w.id === walletId);
      const pocket = savingsPockets.find((p) => p.id === savingsPocketId);

      if (!wallet || !pocket) return;
      if (pocket.savedAmount < amount) {
        alert('Insufficient savings balance for this withdrawal.');
        return;
      }

      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().slice(0, 5);

      if (user) {
        if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
          alert('Secure UUID generation (crypto.randomUUID) is unavailable in this environment. Cannot proceed safely with cloud financial operation.');
          return;
        }

        const storageKey = getWithdrawalStorageKey(user.id);

        if (!pendingWithdrawalRef.current) {
          const newOp: PendingDurableSavingsWithdrawalOperation = {
            version: 1,
            requestId: crypto.randomUUID(),
            originatingUserId: user.id,
            payload: {
              savingsPocketId,
              walletId,
              amount,
              date: dateStr,
              time: timeStr,
            },
          };
          pendingWithdrawalRef.current = newOp;
          try {
            localStorage.setItem(storageKey, JSON.stringify(newOp));
          } catch (err: any) {
            console.error('Failed to persist pending savings withdrawal to localStorage:', err);
            if (pendingWithdrawalRef.current && pendingWithdrawalRef.current.requestId === newOp.requestId) {
              pendingWithdrawalRef.current = null;
            }
            alert('Savings withdrawal submission failed: Safe recovery storage is unavailable, so the withdrawal was not submitted. Please check storage permissions or space.');
            return;
          }
        }

        const { requestId, originatingUserId, payload } = pendingWithdrawalRef.current;

        if (user.id !== originatingUserId) {
          alert('Account ownership mismatch: The pending savings withdrawal belongs to a different user session. Please start a fresh submission under the current account.');
          return;
        }

        try {
          await withdrawFromSavings({
            id: requestId,
            savingsPocketId: payload.savingsPocketId,
            walletId: payload.walletId,
            amount: payload.amount,
            date: payload.date,
            time: payload.time,
          });

          // 1. FRESH SESSION VERIFICATION
          const freshUserId = await getCurrentUserId();
          if (freshUserId !== originatingUserId) {
            console.warn('Account switched during savings withdrawal execution (fresh session verification failed). Discarding asynchronous state update.');
            return;
          }

          // Confirmed success: update state using exact stored payload
          setSavingsPockets((prev) =>
            prev.map((p) => (p.id === payload.savingsPocketId ? { ...p, savedAmount: p.savedAmount - payload.amount } : p))
          );
          setWallets((prev) =>
            prev.map((w) => (w.id === payload.walletId ? { ...w, balance: w.balance + payload.amount } : w))
          );

          const auditTx: Transaction = {
            id: requestId,
            title: `Savings Withdrawal: ${pocket.title}`,
            amount: payload.amount,
            type: 'income',
            category: 'savings',
            walletId: payload.walletId as WalletId,
            date: payload.date,
            time: payload.time,
            note: `Withdrawal from savings goal "${pocket.title}" into wallet`,
            savingsPocketId: payload.savingsPocketId,
            savingsAction: 'withdrawal',
          };

          setTransactions((prev) => [auditTx, ...prev]);
          markUserEdited();

          // 2. REQUEST IDENTITY GUARD & SUCCESS CLEANUP
          if (pendingWithdrawalRef.current && pendingWithdrawalRef.current.requestId === requestId) {
            pendingWithdrawalRef.current = null;
            try {
              localStorage.removeItem(storageKey);
            } catch (err) {
              console.error('Failed to clear pending savings withdrawal from localStorage:', err);
            }
          }
        } catch (err: any) {
          console.error('Failed to execute savings withdrawal via Supabase RPC:', err);
          alert(`Savings withdrawal failed: ${err.message || 'Unknown error'}. Your request ID and payload have been retained in storage for safe retry under this account.`);
        }
      } else {
        // Unauthenticated local-only mode
        setSavingsPockets((prev) =>
          prev.map((p) => (p.id === savingsPocketId ? { ...p, savedAmount: p.savedAmount - amount } : p))
        );
        setWallets((prev) =>
          prev.map((w) => (w.id === walletId ? { ...w, balance: w.balance + amount } : w))
        );

        const auditTx: Transaction = {
          id: 'tx-savings-withdrawal-' + Date.now(),
          title: `Savings Withdrawal: ${pocket.title}`,
          amount,
          type: 'income',
          category: 'savings',
          walletId: walletId as WalletId,
          date: dateStr,
          time: timeStr,
          note: `Withdrawal from savings goal "${pocket.title}" into wallet`,
          savingsPocketId,
          savingsAction: 'withdrawal',
        };

        setTransactions((prev) => [auditTx, ...prev]);
        markUserEdited();
      }
    } finally {
      savingsLockRef.current = false;
    }
  };

  const handleResetDemoData = () => {
    if (window.confirm('Reset all sample data to default? This will clear current customized local data.')) {
      localStorage.clear();
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8ff] text-[#0f172a] flex flex-col font-sans selection:bg-[#059669]/20 selection:text-[#047857]">
      {/* Header */}
      <Header
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenAddModal={() => handleOpenAddModal('expense')}
        onSignOut={onSignOut}
        userEmail={user.email}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
        {currentTab === 'overview' && (
          <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
            <OverviewHero
              totalBalance={totalBalance}
              monthlyIncome={monthlyIncome}
              monthlyExpense={monthlyExpense}
              showBalance={showBalance}
              onToggleShowBalance={() => {
                setShowBalance(!showBalance);
                markUserEdited();
              }}
              onOpenAddModal={(type) => handleOpenAddModal(type || 'expense')}
              onOpenTransfer={() => handleOpenTransfer()}
              allowanceConfig={allowanceConfig}
              allowanceMetrics={allowanceMetrics}
              onOpenAllowanceSetup={() => setIsAllowanceSetupOpen(true)}
              onOpenReceiveAllowance={() => setIsReceiveAllowanceOpen(true)}
              onAdvanceCycle={handleAdvanceCycle}
              isCycleAdvancing={isCycleAdvancing}
              hasPendingCycleAdvance={pendingCycleAdvanceRef.current !== null}
              cycleStorageStatus={effectiveCycleStorageStatus}
            />

            {/* Two-column layout on desktop for accounts & activity */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Column 1: Wallets Summary (5 cols on desktop) */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#475569]">
                    Active Wallets ({wallets.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('wallets')}
                    className="text-xs font-bold text-[#059669] hover:underline"
                  >
                    View All Accounts →
                  </button>
                </div>

                <div className="space-y-3">
                  {wallets.map((wallet) => (
                    <WalletCard
                      key={wallet.id}
                      wallet={wallet}
                      isActive={false}
                      onSelect={(id) => handleOpenTransfer(id as WalletId)}
                      onTransfer={(w) => handleOpenTransfer(w.id)}
                      onEditBalance={setEditingWallet}
                      showBalance={showBalance}
                    />
                  ))}
                </div>
              </div>

              {/* Column 2: Ledger & Activity Stream (7 cols on desktop) */}
              <div className="lg:col-span-7">
                <RecentTransactions
                  transactions={transactions}
                  wallets={wallets}
                  savingsPockets={savingsPockets}
                  onDeleteTransaction={handleDeleteTransaction}
                  onOpenAddModal={() => handleOpenAddModal('expense')}
                  user={user}
                />
              </div>
            </div>
          </div>
        )}

        {currentTab === 'wallets' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e2e8f0] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-[#059669] uppercase tracking-wider mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#059669]" />
                  <span>Student Liquidity & Accounts</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0f172a] tracking-tight">
                  Accounts & MFS Wallets
                </h2>
                <p className="text-xs text-[#64748b] mt-1">
                  Manage balances, initiate inter-wallet transfers, and record ATM withdrawals
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleOpenTransfer()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-sm transition-all self-start sm:self-auto"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>Inter-Wallet Transfer</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {wallets.map((wallet) => (
                <WalletCard
                  key={wallet.id}
                  wallet={wallet}
                  isActive={false}
                  onSelect={(id) => handleOpenTransfer(id as WalletId)}
                  onTransfer={(w) => handleOpenTransfer(w.id)}
                  onEditBalance={setEditingWallet}
                  showBalance={showBalance}
                />
              ))}
            </div>
          </div>
        )}

        {currentTab === 'budgets' && (
          <AnalyticsView
            transactions={transactions}
            wallets={wallets}
            savingsPockets={savingsPockets}
            onUpdatePocketSavings={handleUpdatePocketSavings}
            onAddSavingsPocket={handleAddSavingsPocket}
            allowanceConfig={allowanceConfig}
            allowanceMetrics={allowanceMetrics}
            onOpenAllowanceSetup={() => setIsAllowanceSetupOpen(true)}
            onOpenReceiveAllowance={() => setIsReceiveAllowanceOpen(true)}
            onAdvanceCycle={handleAdvanceCycle}
            isCycleAdvancing={isCycleAdvancing}
            hasPendingCycleAdvance={pendingCycleAdvanceRef.current !== null}
            cycleStorageStatus={effectiveCycleStorageStatus}
            reconstructedAllowances={reconstructedAllowances}
            onTriggerRecovery={() => handleTriggerReconstructedRecovery([])}
            recoveryNotice={recoveryNotice}
            onDismissNotice={() => setRecoveryNotice(null)}
            isRecoveryModalOpen={isRecoveryModalOpen}
            pendingRecoveryItems={pendingRecoveryItems}
            isRecoveryProcessing={isRecoveryProcessing}
            onConfirmRecovery={handleConfirmRecovery}
            onCancelRecovery={handleCancelRecovery}
            onDepositToSavings={(pocketId, walletId, amt) => {
              handleDepositToSavings(pocketId, walletId, amt);
              return { success: true };
            }}
            onWithdrawFromSavings={(pocketId, walletId, amt) => {
              handleWithdrawFromSavings(pocketId, walletId, amt);
              return { success: true };
            }}
            onDeleteSavingsPocket={(pocketId) => {
              handleDeleteSavingsPocket(pocketId);
              return { success: true };
            }}
          />
        )}

        {currentTab === 'ledger' && (
          <LedgerView
            transactions={transactions}
            wallets={wallets}
            savingsPockets={savingsPockets}
            onDeleteTransaction={handleDeleteTransaction}
            onOpenAddModal={() => handleOpenAddModal('expense')}
            user={user}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-[#e2e8f0] bg-white py-6">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748b]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#0f172a]">TakaTrack Student Edition</span>
            <span>·</span>
            <span>Student Allowance & Expense Management</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleResetDemoData}
              className="text-[#64748b] hover:text-[#059669] transition-colors font-medium underline"
            >
              Reset Sample Data
            </button>
            <span>·</span>
            <span>Bangladeshi Taka (৳) Tabular Engine</span>
          </div>
        </div>
      </footer>

      {/* Mobile Ergonomic Bottom Tab Bar */}
      <MobileNav
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenAddModal={() => handleOpenAddModal('expense')}
      />

      {/* Modals */}
      <AddTransactionModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddTransaction={handleAddTransaction}
        wallets={wallets}
        initialType={addModalInitialType}
        customPresets={customPresets}
        onCreatePreset={handleCreatePreset}
        onUpdatePreset={handleUpdatePreset}
        onDeletePreset={handleDeletePreset}
      />

      <TransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        wallets={wallets}
        onTransferFunds={handleTransferFunds}
        defaultSourceWalletId={transferDefaultSource}
      />

      <EditBalanceModal
        wallet={editingWallet}
        isOpen={!!editingWallet}
        onClose={() => setEditingWallet(null)}
        onSaveBalance={(walletId, balance) => handleSaveWalletBalance(walletId as WalletId, balance)}
      />

      <AllowanceSetupModal
        isOpen={isAllowanceSetupOpen}
        onClose={() => setIsAllowanceSetupOpen(false)}
        config={allowanceConfig}
        onSaveConfig={handleSaveAllowanceConfig}
      />

      <ReceiveAllowanceModal
        isOpen={isReceiveAllowanceOpen}
        onClose={() => setIsReceiveAllowanceOpen(false)}
        config={allowanceConfig}
        metrics={allowanceMetrics}
        wallets={wallets}
        onConfirmReceipt={handleConfirmReceivedAllowance}
      />
    </div>
  );
};
