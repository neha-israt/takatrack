export type WalletId = 'bkash' | 'nagad' | 'rocket' | 'cash' | 'bank';

export interface Wallet {
  id: WalletId;
  name: string;
  accountNumber: string;
  balance: number;
  brandColor: string;
  tintBg: string;
  textColor: string;
  type: 'mfs' | 'cash' | 'bank';
  providerName: string;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export type CategoryId = 
  | 'canteen'
  | 'tuition_income'
  | 'transit'
  | 'mess'
  | 'academics'
  | 'allowance'
  | 'utilities'
  | 'entertainment'
  | 'transfer'
  | 'savings'
  | 'other';

export interface Category {
  id: CategoryId;
  name: string;
  iconName: string;
  color: string;
  bgColor: string;
}

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: CategoryId;
  walletId: WalletId;
  targetWalletId?: WalletId;
  date: string;
  time: string;
  note?: string;
  feeDeducted?: number;
  cycleEndDate?: string;
  savingsPocketId?: string;
  savingsAction?: 'deposit' | 'withdrawal';
}

export interface SavingsPocket {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  category: string;
  targetDate: string;
  iconName: string;
}

export type AllowanceFrequency = 'weekly' | 'monthly';

export interface AllowanceConfig {
  amount: number;
  frequency: AllowanceFrequency;
  nextDate: string; // YYYY-MM-DD
  cycleStartDate?: string; // YYYY-MM-DD start date of active cycle
  lastReceivedDate?: string; // YYYY-MM-DD date of latest instalment receipt
  preferredDay?: number; // 1-31 preferred anchor day of month
  earlyReceiptIds?: string[]; // IDs of early allowance receipts credited to this active cycle
}

export interface ReconstructedAllowanceRecord {
  id: string;
  amount: number;
  cycleStartDate: string; // YYYY-MM-DD
  cycleEndDate: string;   // YYYY-MM-DD
  note: string;
}

export interface ExpensePreset {
  id: string;
  label: string;
  amount: number;
  category: CategoryId;
  title: string;
  type?: 'expense' | 'income';
  walletId?: WalletId;
  isCustom?: boolean;
}

