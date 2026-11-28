/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { computeMigrationPlan } from './migrationPlanner';
import { MigrationSnapshot } from './migrationSnapshot';
import { UserDataPayload } from '../services/supabaseService';
import { WalletId } from '../types/finance';

function createMockSnapshot(userId: string, rawStorageOverrides: Record<string, { exists: boolean; value: string | null }>): MigrationSnapshot {
  return {
    schemaVersion: 1,
    ownerUserId: userId,
    createdAt: new Date().toISOString(),
    checksum: 'mock_checksum',
    status: 'verified',
    rawStorage: {
      takatrack_wallets: { exists: false, value: null },
      takatrack_transactions: { exists: false, value: null },
      takatrack_savings: { exists: false, value: null },
      takatrack_allowance_config: { exists: false, value: null },
      takatrack_reconstructed_allowances: { exists: false, value: null },
      takatrack_custom_expense_presets: { exists: false, value: null },
      takatrack_show_balance: { exists: false, value: null },
      ...rawStorageOverrides,
    },
  };
}

function createEmptyCloudPayload(): UserDataPayload {
  return {
    wallets: [],
    transactions: [],
    savingsPockets: [],
    allowanceConfig: null,
    reconstructedAllowances: [],
    customPresets: [],
    userSettings: null,
  };
}

export function runMigrationPlannerTests(): void {
  const userId = 'user_123';

  console.log('Running Migration Planner Unit Tests...');

  // 1. Local-only wallet
  const snap1 = createMockSnapshot(userId, {
    takatrack_wallets: {
      exists: true,
      value: JSON.stringify([{ id: 'bkash' as WalletId, name: 'bKash', accountNumber: '01711', balance: 500, brandColor: 'pink', tintBg: 'pink', textColor: 'pink', type: 'mfs', providerName: 'bKash' }]),
    },
  });
  const res1 = computeMigrationPlan(userId, snap1, createEmptyCloudPayload());
  if (!res1.success || res1.entries.length !== 1 || res1.entries[0].classification !== 'local_only') {
    throw new Error('Test 1 failed: Local-only wallet');
  }

  // 2. Cloud-only wallet
  const snap2 = createMockSnapshot(userId, {});
  const cloud2 = createEmptyCloudPayload();
  cloud2.wallets = [{ id: 'nagad' as WalletId, name: 'Nagad', accountNumber: '01811', balance: 1000, brandColor: 'orange', tintBg: 'orange', textColor: 'orange', type: 'mfs', providerName: 'Nagad' }];
  const res2 = computeMigrationPlan(userId, snap2, cloud2);
  if (!res2.success || res2.entries.length !== 1 || res2.entries[0].classification !== 'cloud_only') {
    throw new Error('Test 2 failed: Cloud-only wallet');
  }

  // 3. Identical wallet
  const walletObj = { id: 'bkash' as WalletId, name: 'bKash', accountNumber: '01711', balance: 500, brandColor: 'pink', tintBg: 'pink', textColor: 'pink', type: 'mfs' as const, providerName: 'bKash' };
  const snap3 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: JSON.stringify([walletObj]) } });
  const cloud3 = createEmptyCloudPayload();
  cloud3.wallets = [walletObj];
  const res3 = computeMigrationPlan(userId, snap3, cloud3);
  if (!res3.success || res3.entries[0].classification !== 'identical') {
    throw new Error('Test 3 failed: Identical wallet');
  }

  // 4. Wallet balance conflict
  const localWallet = { ...walletObj, balance: 500 };
  const cloudWallet = { ...walletObj, balance: 600 };
  const snap4 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: JSON.stringify([localWallet]) } });
  const cloud4 = createEmptyCloudPayload();
  cloud4.wallets = [cloudWallet];
  const res4 = computeMigrationPlan(userId, snap4, cloud4);
  if (!res4.success || res4.entries[0].classification !== 'conflict') {
    throw new Error('Test 4 failed: Wallet balance conflict');
  }

  // 5. Local-only transaction
  const txObj = { id: 'tx-1', title: 'Coffee', amount: 80, type: 'expense' as const, category: 'canteen' as const, walletId: 'bkash' as WalletId, date: '2026-11-15', time: '10:00' };
  const snap5 = createMockSnapshot(userId, { takatrack_transactions: { exists: true, value: JSON.stringify([txObj]) } });
  const res5 = computeMigrationPlan(userId, snap5, createEmptyCloudPayload());
  if (!res5.success || res5.entries[0].classification !== 'local_only') {
    throw new Error('Test 5 failed: Local-only transaction');
  }

  // 6. Identical transaction
  const snap6 = createMockSnapshot(userId, { takatrack_transactions: { exists: true, value: JSON.stringify([txObj]) } });
  const cloud6 = createEmptyCloudPayload();
  cloud6.transactions = [txObj];
  const res6 = computeMigrationPlan(userId, snap6, cloud6);
  if (!res6.success || res6.entries[0].classification !== 'identical') {
    throw new Error('Test 6 failed: Identical transaction');
  }

  // 7. Same transaction ID with different amount
  const cloudTx = { ...txObj, amount: 90 };
  const snap7 = createMockSnapshot(userId, { takatrack_transactions: { exists: true, value: JSON.stringify([txObj]) } });
  const cloud7 = createEmptyCloudPayload();
  cloud7.transactions = [cloudTx];
  const res7 = computeMigrationPlan(userId, snap7, cloud7);
  if (!res7.success || res7.entries[0].classification !== 'conflict') {
    throw new Error('Test 7 failed: Same transaction ID with different amount');
  }

  // 8. Different transaction IDs with identical-looking content
  const txLocal = { id: 'tx-1', title: 'Lunch', amount: 100, type: 'expense' as const, category: 'canteen' as const, walletId: 'cash' as WalletId, date: '2026-11-15', time: '12:00' };
  const txCloud = { id: 'tx-2', title: 'Lunch', amount: 100, type: 'expense' as const, category: 'canteen' as const, walletId: 'cash' as WalletId, date: '2026-11-15', time: '12:00' };
  const snap8 = createMockSnapshot(userId, { takatrack_transactions: { exists: true, value: JSON.stringify([txLocal]) } });
  const cloud8 = createEmptyCloudPayload();
  cloud8.transactions = [txCloud];
  const res8 = computeMigrationPlan(userId, snap8, cloud8);
  if (!res8.success || res8.entries.length !== 2 || res8.entries.some(e => e.classification === 'conflict')) {
    throw new Error('Test 8 failed: Different transaction IDs should not conflict');
  }

  // 9. Savings balance conflict
  const savingsLocal = { id: 'sp-1', title: 'Laptop', targetAmount: 50000, savedAmount: 10000, category: 'gadgets', targetDate: '2027-01-01', iconName: 'laptop' };
  const savingsCloud = { ...savingsLocal, savedAmount: 15000 };
  const snap9 = createMockSnapshot(userId, { takatrack_savings: { exists: true, value: JSON.stringify([savingsLocal]) } });
  const cloud9 = createEmptyCloudPayload();
  cloud9.savingsPockets = [savingsCloud];
  const res9 = computeMigrationPlan(userId, snap9, cloud9);
  if (!res9.success || res9.entries[0].classification !== 'conflict') {
    throw new Error('Test 9 failed: Savings balance conflict');
  }

  // 10. Allowance configuration conflict
  const allowanceLocal = { amount: 8000, frequency: 'monthly' as const, nextDate: '2026-11-20' };
  const allowanceCloud = { amount: 10000, frequency: 'monthly' as const, nextDate: '2026-11-20' };
  const snap10 = createMockSnapshot(userId, { takatrack_allowance_config: { exists: true, value: JSON.stringify(allowanceLocal) } });
  const cloud10 = createEmptyCloudPayload();
  cloud10.allowanceConfig = allowanceCloud;
  const res10 = computeMigrationPlan(userId, snap10, cloud10);
  if (!res10.success || res10.entries[0].classification !== 'conflict') {
    throw new Error('Test 10 failed: Allowance configuration conflict');
  }

  // 11. Reconstructed allowance ID conflict
  const reconLocal = { id: 'rec-1', amount: 8000, cycleStartDate: '2026-10-01', cycleEndDate: '2026-10-31', note: 'October Allowance' };
  const reconCloud = { ...reconLocal, amount: 8500 };
  const snap11 = createMockSnapshot(userId, { takatrack_reconstructed_allowances: { exists: true, value: JSON.stringify([reconLocal]) } });
  const cloud11 = createEmptyCloudPayload();
  cloud11.reconstructedAllowances = [reconCloud];
  const res11 = computeMigrationPlan(userId, snap11, cloud11);
  if (!res11.success || res11.entries[0].classification !== 'conflict') {
    throw new Error('Test 11 failed: Reconstructed allowance conflict');
  }

  // 12. Custom preset ID conflict
  const presetLocal = { id: 'preset-1', label: 'Snack', amount: 50, category: 'canteen' as const, title: 'Snack at Hall', isCustom: true };
  const presetCloud = { ...presetLocal, amount: 60 };
  const snap12 = createMockSnapshot(userId, { takatrack_custom_expense_presets: { exists: true, value: JSON.stringify([presetLocal]) } });
  const cloud12 = createEmptyCloudPayload();
  cloud12.customPresets = [presetCloud];
  const res12 = computeMigrationPlan(userId, snap12, cloud12);
  if (!res12.success || res12.entries[0].classification !== 'conflict') {
    throw new Error('Test 12 failed: Custom preset conflict');
  }

  // 13. showBalance false versus true
  const snap13 = createMockSnapshot(userId, { takatrack_show_balance: { exists: true, value: 'false' } });
  const cloud13 = createEmptyCloudPayload();
  cloud13.userSettings = { showBalance: true };
  const res13 = computeMigrationPlan(userId, snap13, cloud13);
  if (!res13.success || res13.entries[0].classification !== 'conflict') {
    throw new Error('Test 13 failed: showBalance conflict');
  }

  // 14. Missing local key versus explicitly stored empty array
  const snap14 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: '[]' } });
  const cloud14 = createEmptyCloudPayload();
  const res14 = computeMigrationPlan(userId, snap14, cloud14);
  if (!res14.success || res14.entries.length !== 0) {
    throw new Error('Test 14 failed: Explicitly stored empty array should yield no migration entries');
  }

  // 15. Malformed local JSON
  const snap15 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: '{malformed_json' } });
  const res15 = computeMigrationPlan(userId, snap15, createEmptyCloudPayload());
  if (!res15.success || res15.entries[0].classification !== 'requires_manual_review') {
    throw new Error('Test 15 failed: Malformed local JSON handling');
  }

  // 16. Wrong-owner snapshot
  const wrongSnap = createMockSnapshot('other_user', {});
  const res16 = computeMigrationPlan(userId, wrongSnap, createEmptyCloudPayload());
  if (res16.success || res16.errorType !== 'wrong_owner') {
    throw new Error('Test 16 failed: Wrong-owner snapshot rejection');
  }

  // 17. Invalid checksum / unverified snapshot
  const invalidSnap = createMockSnapshot(userId, {});
  invalidSnap.status = 'corrupted';
  const res17 = computeMigrationPlan(userId, invalidSnap, createEmptyCloudPayload());
  if (res17.success || res17.errorType !== 'invalid_snapshot') {
    throw new Error('Test 17 failed: Invalid snapshot status rejection');
  }

  // 18. Empty local and cloud datasets
  const snap18 = createMockSnapshot(userId, {});
  const res18 = computeMigrationPlan(userId, snap18, createEmptyCloudPayload());
  if (!res18.success || res18.entries.length !== 0) {
    throw new Error('Test 18 failed: Empty datasets should yield zero entries');
  }

  // 19. Deterministic output for repeated identical inputs
  const snap19 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: JSON.stringify([walletObj]) } });
  const cloud19 = createEmptyCloudPayload();
  cloud19.wallets = [walletObj];
  const pA = computeMigrationPlan(userId, snap19, cloud19);
  const pB = computeMigrationPlan(userId, snap19, cloud19);
  if (JSON.stringify(pA) !== JSON.stringify(pB)) {
    throw new Error('Test 19 failed: Non-deterministic output');
  }

  // 20. Input objects remain unchanged after planning
  const snap20 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: JSON.stringify([walletObj]) } });
  const snap20Copy = JSON.parse(JSON.stringify(snap20));
  const cloud20 = createEmptyCloudPayload();
  computeMigrationPlan(userId, snap20, cloud20);
  if (JSON.stringify(snap20) !== JSON.stringify(snap20Copy)) {
    throw new Error('Test 20 failed: Input mutation detected');
  }

  // 21. Two wallets with the same ID -> both require manual review
  const duplicateWallets = [walletObj, { ...walletObj, name: 'Duplicate Wallet' }];
  const snap21 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: JSON.stringify(duplicateWallets) } });
  const res21 = computeMigrationPlan(userId, snap21, createEmptyCloudPayload());
  if (!res21.success || res21.entries.length !== 2 || res21.entries.some(e => e.classification !== 'requires_manual_review')) {
    throw new Error('Test 21 failed: Duplicate wallets must both require manual review independently');
  }

  // 22. Three transactions with the same ID -> all three require manual review
  const duplicateTx = [txObj, txObj, txObj];
  const snap22 = createMockSnapshot(userId, { takatrack_transactions: { exists: true, value: JSON.stringify(duplicateTx) } });
  const res22 = computeMigrationPlan(userId, snap22, createEmptyCloudPayload());
  if (!res22.success || res22.entries.length !== 3 || res22.entries.some(e => e.classification !== 'requires_manual_review')) {
    throw new Error('Test 22 failed: Three duplicate transactions must all require manual review');
  }

  // 23. Missing ID for ordinary entity -> requires manual review
  const missingIdWallet = { name: 'No ID Wallet', balance: 100 };
  const snap23 = createMockSnapshot(userId, { takatrack_wallets: { exists: true, value: JSON.stringify([missingIdWallet]) } });
  const res23 = computeMigrationPlan(userId, snap23, createEmptyCloudPayload());
  if (!res23.success || res23.entries.length !== 1 || res23.entries[0].classification !== 'requires_manual_review') {
    throw new Error('Test 23 failed: Ordinary entity with missing ID must require manual review');
  }

  // 24. Two cloud wallets with the same ID -> require manual review
  const snap24 = createMockSnapshot(userId, {});
  const cloud24 = createEmptyCloudPayload();
  cloud24.wallets = [walletObj, { ...walletObj, name: 'Cloud Dup' }];
  const res24 = computeMigrationPlan(userId, snap24, cloud24);
  if (!res24.success || res24.entries.length !== 2 || res24.entries.some(e => e.classification !== 'requires_manual_review')) {
    throw new Error('Test 24 failed: Cloud wallet duplicates must require manual review');
  }

  // 25. Cloud duplicate transactions, savings pockets, reconstructed allowances, and custom presets
  const snap25 = createMockSnapshot(userId, {});
  const cloud25 = createEmptyCloudPayload();
  cloud25.transactions = [txObj, { ...txObj, amount: 200 }];
  cloud25.savingsPockets = [{ id: 'sp-1', title: 'Laptop', targetAmount: 50000, savedAmount: 10000, category: 'gadgets', targetDate: '2027-01-01', iconName: 'laptop' }, { id: 'sp-1', title: 'Laptop 2', targetAmount: 50000, savedAmount: 12000, category: 'gadgets', targetDate: '2027-01-01', iconName: 'laptop' }];
  cloud25.reconstructedAllowances = [{ id: 'rec-1', amount: 8000, cycleStartDate: '2026-10-01', cycleEndDate: '2026-10-31', note: 'Oct' }, { id: 'rec-1', amount: 9000, cycleStartDate: '2026-10-01', cycleEndDate: '2026-10-31', note: 'Oct 2' }];
  cloud25.customPresets = [{ id: 'preset-1', label: 'Snack', amount: 50, category: 'canteen', title: 'Snack', isCustom: true }, { id: 'preset-1', label: 'Snack 2', amount: 70, category: 'canteen', title: 'Snack 2', isCustom: true }];

  const res25 = computeMigrationPlan(userId, snap25, cloud25);
  if (!res25.success || res25.entries.length !== 8 || res25.entries.some(e => e.classification !== 'requires_manual_review')) {
    throw new Error('Test 25 failed: All cloud entity duplicates across categories must require manual review');
  }

  console.log('All 26 Migration Planner Unit Tests passed successfully!');
}
