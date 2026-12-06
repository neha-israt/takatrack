import { supabase } from '../lib/supabase';
import {
  Wallet,
  Transaction,
  SavingsPocket,
  AllowanceConfig,
  ReconstructedAllowanceRecord,
  ExpensePreset,
  WalletId,
  CategoryId,
  TransactionType,
  AllowanceFrequency,
} from '../types/finance';

// Database row interfaces matching verified Supabase schema
export interface DbWalletRow {
  id: string;
  user_id: string;
  name: string;
  account_number: string;
  balance: number | string;
  brand_color: string;
  tint_bg: string;
  text_color: string;
  type: string;
  provider_name: string;
}

export interface DbTransactionRow {
  id: string;
  user_id: string;
  title: string;
  amount: number | string;
  type: string;
  category: string;
  wallet_id: string;
  target_wallet_id: string | null;
  date: string;
  time: string;
  note: string | null;
  fee_deducted: number | string | null;
  cycle_end_date: string | null;
  savings_pocket_id: string | null;
  savings_action: string | null;
}

export interface DbSavingsPocketRow {
  id: string;
  user_id: string;
  title: string;
  target_amount: number | string;
  saved_amount: number | string;
  category: string;
  target_date: string;
  icon_name: string;
}

export interface DbAllowanceConfigRow {
  user_id: string;
  amount: number | string;
  frequency: string;
  next_date: string;
  cycle_start_date: string | null;
  last_received_date: string | null;
  preferred_day: number | null;
  early_receipt_ids: string[] | null;
}

export interface DbReconstructedAllowanceRow {
  id: string;
  user_id: string;
  amount: number | string;
  cycle_start_date: string;
  cycle_end_date: string;
  note: string;
}

export interface DbCustomPresetRow {
  id: string;
  user_id: string;
  label: string;
  amount: number | string;
  category: string;
  title: string;
  type: string | null;
  wallet_id: string | null;
}

export interface DbUserSettingsRow {
  user_id: string;
  show_balance: boolean;
}

export interface UserSettings {
  showBalance: boolean;
}

// Reusable runtime validation constants and helpers
const VALID_WALLET_IDS = ['bkash', 'nagad', 'rocket', 'cash', 'bank'] as const;
const VALID_WALLET_TYPES = ['mfs', 'cash', 'bank'] as const;
const VALID_TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const;
const VALID_CATEGORY_IDS = [
  'canteen',
  'tuition_income',
  'transit',
  'mess',
  'academics',
  'allowance',
  'utilities',
  'entertainment',
  'transfer',
  'savings',
  'other',
] as const;
const VALID_ALLOWANCE_FREQUENCIES = ['weekly', 'monthly'] as const;
const VALID_SAVINGS_ACTIONS = ['deposit', 'withdrawal'] as const;

function validateWalletId(val: unknown, fieldName = 'walletId'): WalletId {
  if (typeof val !== 'string' || !VALID_WALLET_IDS.includes(val as any)) {
    throw new Error(`Invalid ${fieldName}: "${val}". Expected one of: ${VALID_WALLET_IDS.join(', ')}`);
  }
  return val as WalletId;
}

function validateWalletType(val: unknown): Wallet['type'] {
  if (typeof val !== 'string' || !VALID_WALLET_TYPES.includes(val as any)) {
    throw new Error(`Invalid wallet type: "${val}". Expected one of: ${VALID_WALLET_TYPES.join(', ')}`);
  }
  return val as Wallet['type'];
}

function validateTransactionType(val: unknown): TransactionType {
  if (typeof val !== 'string' || !VALID_TRANSACTION_TYPES.includes(val as any)) {
    throw new Error(`Invalid transaction type: "${val}". Expected one of: ${VALID_TRANSACTION_TYPES.join(', ')}`);
  }
  return val as TransactionType;
}

function validatePresetType(val: unknown): 'expense' | 'income' {
  if (val !== 'expense' && val !== 'income') {
    throw new Error(`Invalid preset type: "${val}". Expected 'expense' or 'income'.`);
  }
  return val;
}

function validateCategoryId(val: unknown, fieldName = 'category'): CategoryId {
  if (typeof val !== 'string' || !VALID_CATEGORY_IDS.includes(val as any)) {
    throw new Error(`Invalid ${fieldName}: "${val}". Expected a valid CategoryId.`);
  }
  return val as CategoryId;
}

function validateAllowanceFrequency(val: unknown): AllowanceFrequency {
  if (typeof val !== 'string' || !VALID_ALLOWANCE_FREQUENCIES.includes(val as any)) {
    throw new Error(`Invalid allowance frequency: "${val}". Expected one of: ${VALID_ALLOWANCE_FREQUENCIES.join(', ')}`);
  }
  return val as AllowanceFrequency;
}

function validateSavingsAction(val: unknown): 'deposit' | 'withdrawal' {
  if (typeof val !== 'string' || !VALID_SAVINGS_ACTIONS.includes(val as any)) {
    throw new Error(`Invalid savings action: "${val}". Expected 'deposit' or 'withdrawal'.`);
  }
  return val as 'deposit' | 'withdrawal';
}

function parseNumeric(val: unknown, fieldName: string): number {
  if (val === null || val === undefined) {
    throw new Error(`Missing numeric value for ${fieldName}`);
  }
  const num = Number(val);
  if (Number.isNaN(num) || !Number.isFinite(num)) {
    throw new Error(`Invalid numeric value for ${fieldName}: "${val}"`);
  }
  return num;
}

function validateNonEmptyString(val: unknown, fieldName: string): string {
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`Invalid ${fieldName}: expected a non-empty string.`);
  }
  return val.trim();
}

function validatePositiveMonetaryAmount(val: unknown, fieldName: string): number {
  const num = parseNumeric(val, fieldName);
  if (num <= 0) {
    throw new Error(`Invalid ${fieldName}: amount must be greater than zero.`);
  }
  if (num > 9999999999.99) {
    throw new Error(`Invalid ${fieldName}: amount exceeds maximum allowed value.`);
  }
  const str = String(num);
  if (str.includes('.')) {
    const decimals = str.split('.')[1];
    if (decimals && decimals.length > 2) {
      throw new Error(`Invalid ${fieldName}: amount cannot have more than two decimal places.`);
    }
  }
  if (Math.round(num * 100) / 100 !== num) {
    throw new Error(`Invalid ${fieldName}: amount cannot have more than two decimal places.`);
  }
  return num;
}

function validateNonNegativeMonetaryAmount(val: unknown, fieldName: string): number {
  const num = parseNumeric(val, fieldName);
  if (num < 0) {
    throw new Error(`Invalid ${fieldName}: amount cannot be negative.`);
  }
  if (num > 9999999999.99) {
    throw new Error(`Invalid ${fieldName}: amount exceeds maximum allowed value.`);
  }
  const str = String(num);
  if (str.includes('.')) {
    const decimals = str.split('.')[1];
    if (decimals && decimals.length > 2) {
      throw new Error(`Invalid ${fieldName}: amount cannot have more than two decimal places.`);
    }
  }
  if (Math.round(num * 100) / 100 !== num) {
    throw new Error(`Invalid ${fieldName}: amount cannot have more than two decimal places.`);
  }
  return num;
}

// Explicit mapping functions with runtime validation
export function mapWalletFromDb(row: DbWalletRow): Wallet {
  return {
    id: validateWalletId(row.id, 'wallet.id'),
    name: row.name,
    accountNumber: row.account_number,
    balance: parseNumeric(row.balance, 'wallet.balance'),
    brandColor: row.brand_color,
    tintBg: row.tint_bg,
    textColor: row.text_color,
    type: validateWalletType(row.type),
    providerName: row.provider_name,
  };
}

export function mapTransactionFromDb(row: DbTransactionRow): Transaction {
  const tx: Transaction = {
    id: row.id,
    title: row.title,
    amount: parseNumeric(row.amount, 'transaction.amount'),
    type: validateTransactionType(row.type),
    category: validateCategoryId(row.category, 'transaction.category'),
    walletId: validateWalletId(row.wallet_id, 'transaction.walletId'),
    date: row.date,
    time: row.time,
  };

  if (row.target_wallet_id !== null && row.target_wallet_id !== undefined) {
    tx.targetWalletId = validateWalletId(row.target_wallet_id, 'transaction.targetWalletId');
  }
  if (row.note !== null && row.note !== undefined) {
    tx.note = row.note;
  }
  if (row.fee_deducted !== null && row.fee_deducted !== undefined) {
    tx.feeDeducted = parseNumeric(row.fee_deducted, 'transaction.feeDeducted');
  }
  if (row.cycle_end_date !== null && row.cycle_end_date !== undefined) {
    tx.cycleEndDate = row.cycle_end_date;
  }
  if (row.savings_pocket_id !== null && row.savings_pocket_id !== undefined) {
    tx.savingsPocketId = row.savings_pocket_id;
  }
  if (row.savings_action !== null && row.savings_action !== undefined) {
    tx.savingsAction = validateSavingsAction(row.savings_action);
  }

  return tx;
}

export function mapSavingsPocketFromDb(row: DbSavingsPocketRow): SavingsPocket {
  return {
    id: row.id,
    title: row.title,
    targetAmount: parseNumeric(row.target_amount, 'savingsPocket.targetAmount'),
    savedAmount: parseNumeric(row.saved_amount, 'savingsPocket.savedAmount'),
    category: row.category,
    targetDate: row.target_date,
    iconName: row.icon_name,
  };
}

export function mapAllowanceConfigFromDb(row: DbAllowanceConfigRow): AllowanceConfig {
  const config: AllowanceConfig = {
    amount: parseNumeric(row.amount, 'allowanceConfig.amount'),
    frequency: validateAllowanceFrequency(row.frequency),
    nextDate: row.next_date,
  };

  if (row.cycle_start_date !== null && row.cycle_start_date !== undefined) {
    config.cycleStartDate = row.cycle_start_date;
  }
  if (row.last_received_date !== null && row.last_received_date !== undefined) {
    config.lastReceivedDate = row.last_received_date;
  }
  if (row.preferred_day !== null && row.preferred_day !== undefined) {
    config.preferredDay = parseNumeric(row.preferred_day, 'allowanceConfig.preferredDay');
  }
  if (Array.isArray(row.early_receipt_ids)) {
    config.earlyReceiptIds = row.early_receipt_ids;
  }

  return config;
}

export function mapReconstructedAllowanceFromDb(row: DbReconstructedAllowanceRow): ReconstructedAllowanceRecord {
  return {
    id: row.id,
    amount: parseNumeric(row.amount, 'reconstructedAllowance.amount'),
    cycleStartDate: row.cycle_start_date,
    cycleEndDate: row.cycle_end_date,
    note: row.note,
  };
}

export function mapExpensePresetFromDb(row: DbCustomPresetRow): ExpensePreset {
  const preset: ExpensePreset = {
    id: row.id,
    label: row.label,
    amount: parseNumeric(row.amount, 'expensePreset.amount'),
    category: validateCategoryId(row.category, 'expensePreset.category'),
    title: row.title,
    isCustom: true,
  };

  if (row.type !== null && row.type !== undefined) {
    preset.type = validatePresetType(row.type);
  }
  if (row.wallet_id !== null && row.wallet_id !== undefined) {
    preset.walletId = validateWalletId(row.wallet_id, 'expensePreset.walletId');
  }

  return preset;
}

export function mapUserSettingsFromDb(row: DbUserSettingsRow): UserSettings {
  if (typeof row.show_balance !== 'boolean') {
    throw new Error(`Invalid user_settings show_balance: expected boolean, got ${typeof row.show_balance}`);
  }
  return {
    showBalance: row.show_balance,
  };
}

// Helper to retrieve authenticated user ID
export async function getCurrentUserId(): Promise<string> {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    throw new Error(error?.message || 'No authenticated user found.');
  }
  return user.id;
}

// User data payload structure returned by fetchUserData
export interface UserDataPayload {
  wallets: Wallet[];
  transactions: Transaction[];
  savingsPockets: SavingsPocket[];
  allowanceConfig: AllowanceConfig | null;
  reconstructedAllowances: ReconstructedAllowanceRecord[];
  customPresets: ExpensePreset[];
  userSettings: UserSettings | null;
}

// Read-only fetchUserData function
export async function fetchUserData(userId: string): Promise<UserDataPayload> {
  if (!userId) {
    throw new Error('No user ID provided for fetchUserData.');
  }

  const [
    walletsRes,
    transactionsRes,
    pocketsRes,
    allowanceRes,
    reconstructedRes,
    presetsRes,
    settingsRes,
  ] = await Promise.all([
    supabase.from('wallets').select('*').eq('user_id', userId),
    supabase.from('transactions').select('*').eq('user_id', userId).order('date', { ascending: false }).order('time', { ascending: false }),
    supabase.from('savings_pockets').select('*').eq('user_id', userId),
    supabase.from('allowance_configs').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('reconstructed_allowances').select('*').eq('user_id', userId),
    supabase.from('custom_presets').select('*').eq('user_id', userId),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  if (walletsRes.error) {
    throw new Error(`Failed to fetch wallets: ${walletsRes.error.message}`);
  }
  if (transactionsRes.error) {
    throw new Error(`Failed to fetch transactions: ${transactionsRes.error.message}`);
  }
  if (pocketsRes.error) {
    throw new Error(`Failed to fetch savings pockets: ${pocketsRes.error.message}`);
  }
  if (allowanceRes.error) {
    throw new Error(`Failed to fetch allowance config: ${allowanceRes.error.message}`);
  }
  if (reconstructedRes.error) {
    throw new Error(`Failed to fetch reconstructed allowances: ${reconstructedRes.error.message}`);
  }
  if (presetsRes.error) {
    throw new Error(`Failed to fetch custom presets: ${presetsRes.error.message}`);
  }
  if (settingsRes.error) {
    throw new Error(`Failed to fetch user settings: ${settingsRes.error.message}`);
  }

  const wallets = (walletsRes.data || []).map(mapWalletFromDb);
  const transactions = (transactionsRes.data || []).map(mapTransactionFromDb);
  const savingsPockets = (pocketsRes.data || []).map(mapSavingsPocketFromDb);
  const allowanceConfig = allowanceRes.data ? mapAllowanceConfigFromDb(allowanceRes.data) : null;
  const reconstructedAllowances = (reconstructedRes.data || []).map(mapReconstructedAllowanceFromDb);
  const customPresets = (presetsRes.data || []).map(mapExpensePresetFromDb);
  const userSettings = settingsRes.data ? mapUserSettingsFromDb(settingsRes.data) : null;

  return {
    wallets,
    transactions,
    savingsPockets,
    allowanceConfig,
    reconstructedAllowances,
    customPresets,
    userSettings,
  };
}

// Phase 2A CRUD operations

export async function fetchUserSettings(): Promise<UserSettings | null> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch user settings: ${error.message}`);
  }

  return data ? mapUserSettingsFromDb(data) : null;
}

export async function saveUserSettings(settings: UserSettings): Promise<void> {
  const userId = await getCurrentUserId();
  const { error } = await supabase
    .from('user_settings')
    .upsert({
      user_id: userId,
      show_balance: settings.showBalance,
    }, {
      onConflict: 'user_id',
    });

  if (error) {
    throw new Error(`Failed to save user settings: ${error.message}`);
  }
}

export async function fetchCustomPresets(): Promise<ExpensePreset[]> {
  const userId = await getCurrentUserId();
  const { data, error } = await supabase
    .from('custom_presets')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    throw new Error(`Failed to fetch custom presets: ${error.message}`);
  }

  return (data || []).map(mapExpensePresetFromDb);
}

export async function createCustomPreset(preset: ExpensePreset): Promise<void> {
  const userId = await getCurrentUserId();

  const id = validateNonEmptyString(preset.id, 'expensePreset.id');
  const label = validateNonEmptyString(preset.label, 'expensePreset.label');
  const title = validateNonEmptyString(preset.title, 'expensePreset.title');
  const amount = validatePositiveMonetaryAmount(preset.amount, 'expensePreset.amount');
  const category = validateCategoryId(preset.category, 'expensePreset.category');

  let type: string | null = null;
  if (preset.type !== undefined) {
    type = validatePresetType(preset.type);
  }

  let walletId: string | null = null;
  if (preset.walletId !== undefined) {
    walletId = validateWalletId(preset.walletId, 'expensePreset.walletId');
  }

  const { error } = await supabase.from('custom_presets').insert({
    id,
    user_id: userId,
    label,
    amount,
    category,
    title,
    type,
    wallet_id: walletId,
  });

  if (error) {
    throw new Error(`Failed to create custom preset: ${error.message}`);
  }
}

export async function updateCustomPreset(preset: ExpensePreset): Promise<void> {
  const userId = await getCurrentUserId();

  const id = validateNonEmptyString(preset.id, 'expensePreset.id');
  const label = validateNonEmptyString(preset.label, 'expensePreset.label');
  const title = validateNonEmptyString(preset.title, 'expensePreset.title');
  const amount = validatePositiveMonetaryAmount(preset.amount, 'expensePreset.amount');
  const category = validateCategoryId(preset.category, 'expensePreset.category');

  let type: string | null = null;
  if (preset.type !== undefined) {
    type = validatePresetType(preset.type);
  }

  let walletId: string | null = null;
  if (preset.walletId !== undefined) {
    walletId = validateWalletId(preset.walletId, 'expensePreset.walletId');
  }

  const { data, error } = await supabase
    .from('custom_presets')
    .update({
      label,
      amount,
      category,
      title,
      type,
      wallet_id: walletId,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select();

  if (error) {
    throw new Error(`Failed to update custom preset: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error(`Custom preset with ID ${id} not found or access denied.`);
  }
}

export async function deleteCustomPreset(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  const validId = validateNonEmptyString(id, 'expensePreset.id');

  const { data, error } = await supabase
    .from('custom_presets')
    .delete()
    .eq('id', validId)
    .eq('user_id', userId)
    .select();

  if (error) {
    throw new Error(`Failed to delete custom preset: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error(`Custom preset with ID ${validId} not found or access denied.`);
  }
}

// Savings Pocket CRUD operations

export async function createSavingsPocket(pocket: SavingsPocket): Promise<void> {
  await getCurrentUserId();

  const id = validateNonEmptyString(pocket.id, 'savingsPocket.id');
  const title = validateNonEmptyString(pocket.title, 'savingsPocket.title');
  const category = validateNonEmptyString(pocket.category, 'savingsPocket.category');
  const targetDate = validateDateString(pocket.targetDate, 'savingsPocket.targetDate');
  const iconName = validateNonEmptyString(pocket.iconName, 'savingsPocket.iconName');

  const targetAmount = validatePositiveMonetaryAmount(pocket.targetAmount, 'savingsPocket.targetAmount');

  const { error: rpcError } = await supabase.rpc('create_savings_pocket_secure', {
    p_id: id,
    p_title: title,
    p_target_amount: targetAmount,
    p_category: category,
    p_target_date: targetDate,
    p_icon_name: iconName,
  });

  if (rpcError) {
    throw new Error(`Failed to create savings pocket via Supabase: ${rpcError.message}`);
  }
}

export async function updateSavingsPocket(pocket: SavingsPocket): Promise<void> {
  await getCurrentUserId();

  const id = validateNonEmptyString(pocket.id, 'savingsPocket.id');
  const title = validateNonEmptyString(pocket.title, 'savingsPocket.title');
  const category = validateNonEmptyString(pocket.category, 'savingsPocket.category');
  const targetDate = validateDateString(pocket.targetDate, 'savingsPocket.targetDate');
  const iconName = validateNonEmptyString(pocket.iconName, 'savingsPocket.iconName');

  const targetAmount = validatePositiveMonetaryAmount(pocket.targetAmount, 'savingsPocket.targetAmount');

  const { error: rpcError } = await supabase.rpc('update_savings_pocket_metadata_secure', {
    p_id: id,
    p_title: title,
    p_target_amount: targetAmount,
    p_category: category,
    p_target_date: targetDate,
    p_icon_name: iconName,
  });

  if (rpcError) {
    throw new Error(`Failed to update savings pocket via Supabase: ${rpcError.message}`);
  }
}

export async function deleteSavingsPocket(id: string): Promise<void> {
  await getCurrentUserId();
  const validId = validateNonEmptyString(id, 'savingsPocket.id');

  const { error: rpcError } = await supabase.rpc('delete_savings_pocket_secure', {
    p_id: validId,
  });

  if (rpcError) {
    throw new Error(`Failed to delete savings pocket via Supabase: ${rpcError.message}`);
  }
}

// Phase 2C Allowance and Reconstructed Allowance operations

function validateDateString(val: unknown, fieldName: string): string {
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    throw new Error(`Invalid ${fieldName}: expected YYYY-MM-DD date string.`);
  }
  const [yearStr, monthStr, dayStr] = val.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new Error(`Invalid ${fieldName}: "${val}" is an impossible calendar date.`);
  }

  return val;
}

export async function saveAllowanceConfig(config: AllowanceConfig): Promise<void> {
  const userId = await getCurrentUserId();

  const amount = validatePositiveMonetaryAmount(config.amount, 'allowanceConfig.amount');
  const frequency = validateAllowanceFrequency(config.frequency);
  const nextDate = validateDateString(config.nextDate, 'allowanceConfig.nextDate');

  let cycleStartDate: string | null = null;
  if (config.cycleStartDate !== undefined && config.cycleStartDate !== null) {
    cycleStartDate = validateDateString(config.cycleStartDate, 'allowanceConfig.cycleStartDate');
  }

  let lastReceivedDate: string | null = null;
  if (config.lastReceivedDate !== undefined && config.lastReceivedDate !== null) {
    lastReceivedDate = validateDateString(config.lastReceivedDate, 'allowanceConfig.lastReceivedDate');
  }

  let preferredDay: number | null = null;
  if (config.preferredDay !== undefined && config.preferredDay !== null) {
    const day = config.preferredDay;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 31) {
      throw new Error(`Invalid allowanceConfig.preferredDay: expected a number integer between 1 and 31.`);
    }
    preferredDay = day;
  }

  let earlyReceiptIds: string[] | null = null;
  if (config.earlyReceiptIds !== undefined && config.earlyReceiptIds !== null) {
    if (!Array.isArray(config.earlyReceiptIds)) {
      throw new Error(`Invalid allowanceConfig.earlyReceiptIds: expected array of strings.`);
    }
    earlyReceiptIds = config.earlyReceiptIds.map((id, idx) => validateNonEmptyString(id, `allowanceConfig.earlyReceiptIds[${idx}]`));
  }

  const { error } = await supabase.from('allowance_configs').upsert({
    user_id: userId,
    amount,
    frequency,
    next_date: nextDate,
    cycle_start_date: cycleStartDate,
    last_received_date: lastReceivedDate,
    preferred_day: preferredDay,
    early_receipt_ids: earlyReceiptIds,
  }, {
    onConflict: 'user_id',
  });

  if (error) {
    throw new Error(`Failed to save allowance config: ${error.message}`);
  }
}

export async function createReconstructedAllowances(
  records: ReconstructedAllowanceRecord[]
): Promise<void> {
  if (!Array.isArray(records)) {
    throw new Error('Invalid reconstructed allowances: expected an array.');
  }
  if (records.length === 0) {
    return;
  }

  const userId = await getCurrentUserId();

  const formattedRows = records.map((record, index) => {
    const id = validateNonEmptyString(record.id, `reconstructedAllowance[${index}].id`);
    const note = validateNonEmptyString(record.note, `reconstructedAllowance[${index}].note`);
    const amount = validatePositiveMonetaryAmount(record.amount, `reconstructedAllowance[${index}].amount`);
    const cycleStartDate = validateDateString(record.cycleStartDate, `reconstructedAllowance[${index}].cycleStartDate`);
    const cycleEndDate = validateDateString(record.cycleEndDate, `reconstructedAllowance[${index}].cycleEndDate`);

    if (cycleEndDate < cycleStartDate) {
      throw new Error(`Invalid date range at reconstructedAllowance[${index}]: cycleEndDate cannot be earlier than cycleStartDate.`);
    }

    return {
      id,
      user_id: userId,
      amount,
      cycle_start_date: cycleStartDate,
      cycle_end_date: cycleEndDate,
      note,
    };
  });

  const { error } = await supabase.from('reconstructed_allowances').insert(formattedRows);

  if (error) {
    throw new Error(`Failed to create reconstructed allowances: ${error.message}`);
  }
}

// Phase 2A RPC Integration: Ordinary Expense Creation
function isExactTransactionMatch(existingTx: DbTransactionRow, tx: {
  id: string;
  title: string;
  amount: number;
  category: string;
  walletId: string;
  date: string;
  time: string;
  note?: string;
}): boolean {
  const existingNote = existingTx.note !== null && existingTx.note !== undefined ? String(existingTx.note).trim() : null;
  const newNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : null;

  return (
    existingTx.id === tx.id &&
    existingTx.title === tx.title &&
    Number(existingTx.amount) === Number(tx.amount) &&
    existingTx.type === 'expense' &&
    existingTx.category === tx.category &&
    existingTx.wallet_id === tx.walletId &&
    existingTx.date === tx.date &&
    existingTx.time === tx.time &&
    existingNote === newNote &&
    existingTx.cycle_end_date === null
  );
}

export async function recordExpenseTransaction(tx: {
  id: string;
  title: string;
  amount: number;
  category: string;
  walletId: string;
  date: string;
  time: string;
  note?: string;
}): Promise<void> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'transaction.id');
  const validTitle = validateNonEmptyString(tx.title, 'transaction.title');
  const validAmount = validatePositiveMonetaryAmount(tx.amount, 'transaction.amount');
  const validCategory = validateCategoryId(tx.category, 'transaction.category');
  const validWalletId = validateWalletId(tx.walletId, 'transaction.walletId');
  const validDate = validateNonEmptyString(tx.date, 'transaction.date');
  const validTime = validateNonEmptyString(tx.time, 'transaction.time');
  const validNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : null;

  // 1. Check if transaction with this ID already exists (idempotency / uncertain network outcome check)
  const { data: existingTx, error: queryError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', validId)
    .eq('user_id', userId)
    .maybeSingle();

  if (queryError) {
    throw new Error(`Failed to verify existing transaction state: ${queryError.message}`);
  }

  if (existingTx) {
    // Validate complete 10-field semantic match for retry reconciliation
    if (isExactTransactionMatch(existingTx, tx)) {
      // Already committed successfully in a previous timed-out attempt
      return;
    } else {
      throw new Error('Transaction conflict: An existing transaction with this ID has differing details.');
    }
  }

  // 2. Invoke deployed record_transaction RPC using exact parameter names
  const { error: rpcError } = await supabase.rpc('record_transaction', {
    p_id: validId,
    p_title: validTitle,
    p_amount: validAmount,
    p_type: 'expense',
    p_category: validCategory,
    p_wallet_id: validWalletId,
    p_date: validDate,
    p_time: validTime,
    p_note: validNote,
    p_cycle_end_date: null,
  });

  if (rpcError) {
    // 3. Handle uncertain network timeout / error outcome: re-verify if transaction was committed
    const { data: retryCheck, error: retryQueryError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', validId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!retryQueryError && retryCheck && isExactTransactionMatch(retryCheck, tx)) {
      // Successfully committed despite network error/timeout
      return;
    }

    throw new Error(`Failed to record expense via Supabase: ${rpcError.message}`);
  }
}

// Phase 2A RPC Integration: Ordinary Income Creation
function isExactIncomeMatch(existingTx: DbTransactionRow, tx: {
  id: string;
  title: string;
  amount: number;
  category: string;
  walletId: string;
  date: string;
  time: string;
  note?: string;
}): boolean {
  const existingNote = existingTx.note !== null && existingTx.note !== undefined ? String(existingTx.note).trim() : null;
  const newNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : null;

  return (
    existingTx.id === tx.id &&
    existingTx.title === tx.title &&
    Number(existingTx.amount) === Number(tx.amount) &&
    existingTx.type === 'income' &&
    existingTx.category === tx.category &&
    existingTx.wallet_id === tx.walletId &&
    existingTx.date === tx.date &&
    existingTx.time === tx.time &&
    existingNote === newNote &&
    existingTx.cycle_end_date === null
  );
}

export async function recordIncomeTransaction(tx: {
  id: string;
  title: string;
  amount: number;
  category: string;
  walletId: string;
  date: string;
  time: string;
  note?: string;
}): Promise<void> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'transaction.id');
  const validTitle = validateNonEmptyString(tx.title, 'transaction.title');
  const validAmount = validatePositiveMonetaryAmount(tx.amount, 'transaction.amount');
  const validCategory = validateCategoryId(tx.category, 'transaction.category');
  if (validCategory !== 'tuition_income' && validCategory !== 'other') {
    throw new Error(`Invalid category for ordinary income: "${validCategory}". Ordinary income only permits "tuition_income" or "other". Special categories such as "allowance" or "savings" must use their dedicated operations.`);
  }
  const validWalletId = validateWalletId(tx.walletId, 'transaction.walletId');
  const validDate = validateNonEmptyString(tx.date, 'transaction.date');
  const validTime = validateNonEmptyString(tx.time, 'transaction.time');
  const validNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : null;

  // 1. Check if transaction with this ID already exists (idempotency / uncertain network outcome check)
  const { data: existingTx, error: queryError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', validId)
    .eq('user_id', userId)
    .maybeSingle();

  if (queryError) {
    throw new Error(`Failed to verify existing transaction state: ${queryError.message}`);
  }

  if (existingTx) {
    // Validate complete 10-field semantic match for retry reconciliation
    if (isExactIncomeMatch(existingTx, tx)) {
      // Already committed successfully in a previous timed-out attempt
      return;
    } else {
      throw new Error('Transaction conflict: An existing transaction with this ID has differing details.');
    }
  }

  // 2. Invoke deployed record_transaction RPC using exact parameter names
  const { error: rpcError } = await supabase.rpc('record_transaction', {
    p_id: validId,
    p_title: validTitle,
    p_amount: validAmount,
    p_type: 'income',
    p_category: validCategory,
    p_wallet_id: validWalletId,
    p_date: validDate,
    p_time: validTime,
    p_note: validNote,
    p_cycle_end_date: null,
  });

  if (rpcError) {
    // 3. Handle uncertain network timeout / error outcome: re-verify if transaction was committed
    const { data: retryCheck, error: retryQueryError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', validId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!retryQueryError && retryCheck && isExactIncomeMatch(retryCheck, tx)) {
      // Successfully committed despite network error/timeout
      return;
    }

    throw new Error(`Failed to record income via Supabase: ${rpcError.message}`);
  }
}

// Phase 2A RPC Integration: Wallet-to-Wallet Transfers
function isExactTransferMatch(existingTx: DbTransactionRow, tx: {
  id: string;
  sourceWalletId: string;
  targetWalletId: string;
  amount: number;
  fee: number;
  date: string;
  time: string;
  note?: string;
}): boolean {
  const feeVal = Number(tx.fee || 0);
  const expectedTotalAmount = Number(tx.amount) + feeVal;
  const expectedTitle = `Transfer to ${tx.targetWalletId.toUpperCase()}`;

  const trimmedNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : '';
  const expectedNote = trimmedNote !== '' 
    ? trimmedNote 
    : `Inter-wallet transfer with fee ৳${feeVal}`;

  const existingNote = existingTx.note !== null && existingTx.note !== undefined ? String(existingTx.note).trim() : null;

  const expectedFee = feeVal > 0 ? feeVal : null;
  const actualFee = existingTx.fee_deducted !== null && existingTx.fee_deducted !== undefined ? Number(existingTx.fee_deducted) : null;

  return (
    existingTx.id === tx.id &&
    existingTx.title === expectedTitle &&
    Number(existingTx.amount) === expectedTotalAmount &&
    existingTx.type === 'transfer' &&
    existingTx.category === 'transfer' &&
    existingTx.wallet_id === tx.sourceWalletId &&
    existingTx.target_wallet_id === tx.targetWalletId &&
    existingTx.date === tx.date &&
    existingTx.time === tx.time &&
    actualFee === expectedFee &&
    existingNote === expectedNote &&
    existingTx.cycle_end_date === null &&
    existingTx.savings_pocket_id === null &&
    existingTx.savings_action === null
  );
}

export async function recordTransferTransaction(tx: {
  id: string;
  sourceWalletId: string;
  targetWalletId: string;
  amount: number;
  fee: number;
  date: string;
  time: string;
  note?: string;
}): Promise<void> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'transaction.id');
  const validSourceWalletId = validateWalletId(tx.sourceWalletId, 'transaction.sourceWalletId');
  const validTargetWalletId = validateWalletId(tx.targetWalletId, 'transaction.targetWalletId');
  if (validSourceWalletId === validTargetWalletId) {
    throw new Error('Source and destination wallets must be different.');
  }

  const validAmount = validatePositiveMonetaryAmount(tx.amount, 'transaction.amount');
  const validFee = tx.fee !== undefined && tx.fee !== null ? validateNonNegativeMonetaryAmount(tx.fee, 'transaction.fee') : 0;
  const validDate = validateDateString(tx.date, 'transaction.date');
  const validTime = validateNonEmptyString(tx.time, 'transaction.time');
  const validNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : null;

  // 1. Check if transaction with this ID already exists (idempotency / uncertain network outcome check)
  const { data: existingTx, error: queryError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', validId)
    .eq('user_id', userId)
    .maybeSingle();

  if (queryError) {
    throw new Error(`Failed to verify existing transfer state: ${queryError.message}`);
  }

  if (existingTx) {
    if (isExactTransferMatch(existingTx, tx)) {
      return;
    } else {
      throw new Error('Transaction conflict: An existing transfer with this ID has differing details.');
    }
  }

  // 2. Invoke deployed transfer_funds RPC with exact parameter contract
  const { error: rpcError } = await supabase.rpc('transfer_funds', {
    p_id: validId,
    p_from_wallet_id: validSourceWalletId,
    p_to_wallet_id: validTargetWalletId,
    p_amount: validAmount,
    p_fee: validFee,
    p_date: validDate,
    p_time: validTime,
    p_note: validNote,
  });

  if (rpcError) {
    // 3. Handle uncertain network timeout / error outcome: re-verify if transaction was committed
    const { data: retryCheck, error: retryQueryError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', validId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!retryQueryError && retryCheck && isExactTransferMatch(retryCheck, tx)) {
      return;
    }

    throw new Error(`Failed to execute transfer via Supabase: ${rpcError.message}`);
  }
}

// Phase 2A RPC Integration: Savings Deposit
function isExactDepositMatch(existingTx: DbTransactionRow, tx: {
  id: string;
  savingsPocketId: string;
  walletId: string;
  amount: number;
  date: string;
  time: string;
  pocketTitle: string;
}): boolean {
  const expectedTitle = `Savings Deposit: ${tx.pocketTitle}`;
  const expectedNote = `Internal deposit into savings goal "${tx.pocketTitle}"`;
  const existingNote = existingTx.note !== null && existingTx.note !== undefined ? String(existingTx.note).trim() : null;

  return (
    existingTx.id === tx.id &&
    existingTx.title === expectedTitle &&
    Number(existingTx.amount) === Number(tx.amount) &&
    existingTx.type === 'expense' &&
    existingTx.category === 'savings' &&
    existingTx.wallet_id === tx.walletId &&
    existingTx.date === tx.date &&
    existingTx.time === tx.time &&
    existingNote === expectedNote &&
    existingTx.fee_deducted === null &&
    existingTx.cycle_end_date === null &&
    existingTx.savings_pocket_id === tx.savingsPocketId &&
    existingTx.savings_action === 'deposit' &&
    existingTx.target_wallet_id === null
  );
}

export async function depositToSavings(tx: {
  id: string;
  savingsPocketId: string;
  walletId: string;
  amount: number;
  date: string;
  time: string;
}): Promise<void> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'transaction.id');
  const validSavingsPocketId = validateNonEmptyString(tx.savingsPocketId, 'transaction.savingsPocketId');
  const validWalletId = validateWalletId(tx.walletId, 'transaction.walletId');
  const validAmount = validatePositiveMonetaryAmount(tx.amount, 'transaction.amount');
  const validDate = validateDateString(tx.date, 'transaction.date');
  const validTime = validateNonEmptyString(tx.time, 'transaction.time');

  // Fetch savings pocket title for exact title & note reconciliation
  const { data: pocket, error: pocketErr } = await supabase
    .from('savings_pockets')
    .select('title')
    .eq('id', validSavingsPocketId)
    .eq('user_id', userId)
    .single();

  if (pocketErr || !pocket) {
    throw new Error('Savings pocket not found or access denied.');
  }
  const pocketTitle = pocket.title;

  const matchParams = { ...tx, pocketTitle };

  // 1. Check if transaction with this ID already exists (idempotency / uncertain network outcome check)
  const { data: existingTx, error: queryError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', validId)
    .eq('user_id', userId)
    .maybeSingle();

  if (queryError) {
    throw new Error(`Failed to verify existing deposit state: ${queryError.message}`);
  }

  if (existingTx) {
    if (isExactDepositMatch(existingTx, matchParams)) {
      return;
    } else {
      throw new Error('Transaction conflict: An existing savings deposit with this ID has differing details.');
    }
  }

  // 2. Invoke deployed deposit_to_savings RPC with exact parameter contract
  const { error: rpcError } = await supabase.rpc('deposit_to_savings', {
    p_id: validId,
    p_savings_pocket_id: validSavingsPocketId,
    p_wallet_id: validWalletId,
    p_amount: validAmount,
    p_date: validDate,
    p_time: validTime,
  });

  if (rpcError) {
    // 3. Handle uncertain network timeout / error outcome: re-verify if transaction was committed
    const { data: retryCheck, error: retryQueryError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', validId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!retryQueryError && retryCheck && isExactDepositMatch(retryCheck, matchParams)) {
      return;
    }

    throw new Error(`Failed to execute savings deposit via Supabase: ${rpcError.message}`);
  }
}

// Phase 2A RPC Integration: Savings Withdrawal
function isExactWithdrawalMatch(existingTx: DbTransactionRow, tx: {
  id: string;
  savingsPocketId: string;
  walletId: string;
  amount: number;
  date: string;
  time: string;
  pocketTitle: string;
}): boolean {
  const expectedTitle = `Savings Withdrawal: ${tx.pocketTitle}`;
  const expectedNote = `Withdrawal from savings goal "${tx.pocketTitle}" into wallet`;
  const existingNote = existingTx.note !== null && existingTx.note !== undefined ? String(existingTx.note).trim() : null;

  return (
    existingTx.id === tx.id &&
    existingTx.title === expectedTitle &&
    Number(existingTx.amount) === Number(tx.amount) &&
    existingTx.type === 'income' &&
    existingTx.category === 'savings' &&
    existingTx.wallet_id === tx.walletId &&
    existingTx.date === tx.date &&
    existingTx.time === tx.time &&
    existingNote === expectedNote &&
    existingTx.fee_deducted === null &&
    existingTx.cycle_end_date === null &&
    existingTx.savings_pocket_id === tx.savingsPocketId &&
    existingTx.savings_action === 'withdrawal' &&
    existingTx.target_wallet_id === null
  );
}

export async function withdrawFromSavings(tx: {
  id: string;
  savingsPocketId: string;
  walletId: string;
  amount: number;
  date: string;
  time: string;
}): Promise<void> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'transaction.id');
  const validSavingsPocketId = validateNonEmptyString(tx.savingsPocketId, 'transaction.savingsPocketId');
  const validWalletId = validateWalletId(tx.walletId, 'transaction.walletId');
  const validAmount = validatePositiveMonetaryAmount(tx.amount, 'transaction.amount');
  const validDate = validateDateString(tx.date, 'transaction.date');
  const validTime = validateNonEmptyString(tx.time, 'transaction.time');

  // Fetch savings pocket title for exact title & note reconciliation
  const { data: pocket, error: pocketErr } = await supabase
    .from('savings_pockets')
    .select('title')
    .eq('id', validSavingsPocketId)
    .eq('user_id', userId)
    .single();

  if (pocketErr || !pocket) {
    throw new Error('Savings pocket not found or access denied.');
  }
  const pocketTitle = pocket.title;

  const matchParams = { ...tx, pocketTitle };

  // 1. Check if transaction with this ID already exists (idempotency / uncertain network outcome check)
  const { data: existingTx, error: queryError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', validId)
    .eq('user_id', userId)
    .maybeSingle();

  if (queryError) {
    throw new Error(`Failed to verify existing withdrawal state: ${queryError.message}`);
  }

  if (existingTx) {
    if (isExactWithdrawalMatch(existingTx, matchParams)) {
      return;
    } else {
      throw new Error('Transaction conflict: An existing savings withdrawal with this ID has differing details.');
    }
  }

  // 2. Invoke deployed withdraw_from_savings RPC with exact parameter contract
  const { error: rpcError } = await supabase.rpc('withdraw_from_savings', {
    p_id: validId,
    p_savings_pocket_id: validSavingsPocketId,
    p_wallet_id: validWalletId,
    p_amount: validAmount,
    p_date: validDate,
    p_time: validTime,
  });

  if (rpcError) {
    // 3. Handle uncertain network timeout / error outcome: re-verify if transaction was committed
    const { data: retryCheck, error: retryQueryError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', validId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!retryQueryError && retryCheck && isExactWithdrawalMatch(retryCheck, matchParams)) {
      return;
    }

    throw new Error(`Failed to execute savings withdrawal via Supabase: ${rpcError.message}`);
  }
}

// Phase 2A RPC Integration: Allowance Receipt Confirmation
function isExactAllowanceReceiptMatch(existingTx: DbTransactionRow, tx: {
  id: string;
  amount: number;
  walletId: string;
  date: string;
  time: string;
  note?: string;
}): boolean {
  const expectedTitle = 'Allowance Received';
  const trimmedNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : '';
  const expectedNote = trimmedNote !== '' ? trimmedNote : 'Allowance installment credited';
  const existingNote = existingTx.note !== null && existingTx.note !== undefined ? String(existingTx.note).trim() : null;

  return (
    existingTx.id === tx.id &&
    existingTx.title === expectedTitle &&
    Number(existingTx.amount) === Number(tx.amount) &&
    existingTx.type === 'income' &&
    existingTx.category === 'allowance' &&
    existingTx.wallet_id === tx.walletId &&
    existingTx.date === tx.date &&
    existingTx.time === tx.time &&
    existingNote === expectedNote &&
    existingTx.fee_deducted === null &&
    existingTx.cycle_end_date === null &&
    existingTx.savings_pocket_id === null &&
    existingTx.savings_action === null &&
    existingTx.target_wallet_id === null
  );
}

export async function confirmAllowanceReceipt(tx: {
  id: string;
  amount: number;
  walletId: string;
  date: string;
  time: string;
  note?: string;
}): Promise<void> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'transaction.id');
  const validAmount = validatePositiveMonetaryAmount(tx.amount, 'transaction.amount');
  const validWalletId = validateWalletId(tx.walletId, 'transaction.walletId');
  const validDate = validateDateString(tx.date, 'transaction.date');
  const validTime = validateNonEmptyString(tx.time, 'transaction.time');
  const validNote = tx.note !== undefined && tx.note !== null ? String(tx.note).trim() : 'Allowance installment credited';

  // 1. Check if transaction with this ID already exists (idempotency / uncertain network outcome check)
  const { data: existingTx, error: queryError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', validId)
    .eq('user_id', userId)
    .maybeSingle();

  if (queryError) {
    throw new Error(`Failed to verify existing allowance receipt state: ${queryError.message}`);
  }

  if (existingTx) {
    if (isExactAllowanceReceiptMatch(existingTx, { ...tx, note: validNote })) {
      return;
    } else {
      throw new Error('Transaction conflict: An existing allowance receipt with this ID has differing details.');
    }
  }

  // 2. Invoke deployed confirm_allowance_receipt RPC with exact parameter contract
  const { error: rpcError } = await supabase.rpc('confirm_allowance_receipt', {
    p_id: validId,
    p_amount: validAmount,
    p_wallet_id: validWalletId,
    p_date: validDate,
    p_time: validTime,
    p_note: validNote,
  });

  if (rpcError) {
    // 3. Handle uncertain network timeout / error outcome: re-verify if transaction was committed
    const { data: retryCheck, error: retryQueryError } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', validId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!retryQueryError && retryCheck && isExactAllowanceReceiptMatch(retryCheck, { ...tx, note: validNote })) {
      return;
    }

    throw new Error(`Failed to confirm allowance receipt via Supabase: ${rpcError.message}`);
  }
}

// Phase 2A RPC Integration: Idempotent Allowance Cycle Advancement
export async function advanceAllowanceCycleIdempotent(tx: {
  id: string;
  expectedNextDate: string;
}): Promise<{ success: boolean; status: string; oldNextDate: string; newNextDate: string; cycleStartDate: string }> {
  const userId = await getCurrentUserId();

  const validId = validateNonEmptyString(tx.id, 'request.id');
  const validExpectedDate = validateDateString(tx.expectedNextDate, 'request.expectedNextDate');

  const { data, error } = await supabase.rpc('advance_allowance_cycle_idempotent', {
    p_id: validId,
    p_expected_next_date: validExpectedDate,
  });

  if (error) {
    throw new Error(`Failed to advance allowance cycle: ${error.message}`);
  }

  if (!data || !Array.isArray(data) || data.length === 0) {
    throw new Error('Invalid response from advance_allowance_cycle_idempotent RPC.');
  }

  const row = data[0];
  return {
    success: Boolean(row.success),
    status: String(row.status),
    oldNextDate: String(row.old_next_date),
    newNextDate: String(row.new_next_date),
    cycleStartDate: String(row.cycle_start_date),
  };
}





