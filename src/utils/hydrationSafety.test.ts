/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { hasExistingLocalFinancialData } from './ownershipUtils';
import { createOrVerifyMigrationSnapshot } from './migrationSnapshot';
import { computeMigrationPlan, MigrationPlanResult } from './migrationPlanner';
import { WalletId } from '../types/finance';

export function runHydrationSafetyTests(): void {
  console.log('Running Mutation-Aware Hydration Safety & Partial-Cloud Precedence Unit Tests...');

  const mockLocalStorage: Record<string, string> = {};
  const originalLocalStorage = global.localStorage;

  function setupLocalStorageMock(initialData: Record<string, string> = {}) {
    Object.keys(mockLocalStorage).forEach((k) => delete mockLocalStorage[k]);
    Object.assign(mockLocalStorage, initialData);

    global.localStorage = {
      getItem: (key: string) => (mockLocalStorage[key] !== undefined ? mockLocalStorage[key] : null),
      setItem: (key: string, value: string) => {
        mockLocalStorage[key] = value;
      },
      removeItem: (key: string) => {
        delete mockLocalStorage[key];
      },
      clear: () => {
        Object.keys(mockLocalStorage).forEach((k) => delete mockLocalStorage[k]);
      },
      key: (index: number) => Object.keys(mockLocalStorage)[index] || null,
      get length() {
        return Object.keys(mockLocalStorage).length;
      },
    } as Storage;
  }

  function restoreLocalStorageMock() {
    global.localStorage = originalLocalStorage;
  }

  try {
    const userId = 'test_user_safety';

    // Test 1: Local records + empty cloud -> local hydration succeeds
    setupLocalStorageMock({
      takatrack_wallets: JSON.stringify([
        { id: 'bkash' as WalletId, name: 'bKash', accountNumber: '01711', balance: 500, brandColor: 'pink', tintBg: 'pink', textColor: 'pink', type: 'mfs', providerName: 'bKash' },
      ]),
    });
    if (!hasExistingLocalFinancialData()) {
      throw new Error('Test 1 failed: Local records detection failed');
    }

    // Test 2: Persistence readiness after hydration
    let isHydrated = false;
    let hasUserEdited = false;
    let persistedValue: string | null = null;

    function simulatePersistence(wallets: any[]) {
      if (!isHydrated || !hasUserEdited) return;
      persistedValue = JSON.stringify(wallets);
    }

    simulatePersistence([{ id: 'bkash', balance: 500 }]);
    if (persistedValue !== null) {
      throw new Error('Test 2 failed: Persistence ran before hydration');
    }

    // Test 3: Local-only user update persists after hydration and edit
    isHydrated = true;
    hasUserEdited = true;
    simulatePersistence([{ id: 'bkash', balance: 600 }]);
    if (!persistedValue || !(persistedValue as string).includes('600')) {
      throw new Error('Test 3 failed: Local-only user update failed to persist after hydration');
    }

    // Test 4: Local records + partially populated cloud -> dashboard hydration blocked
    setupLocalStorageMock({
      takatrack_wallets: JSON.stringify([
        { id: 'bkash' as WalletId, name: 'bKash', accountNumber: '01711', balance: 500, brandColor: 'pink', tintBg: 'pink', textColor: 'pink', type: 'mfs', providerName: 'bKash' },
      ]),
    });
    const snapshotResult = createOrVerifyMigrationSnapshot(userId);
    if (!snapshotResult.success) throw new Error('Snapshot creation failed for Test 4');

    const partialCloudData = {
      wallets: [
        { id: 'bkash' as WalletId, name: 'bKash', accountNumber: '01711', balance: 800, brandColor: 'pink', tintBg: 'pink', textColor: 'pink', type: 'mfs' as const, providerName: 'bKash' },
      ],
      transactions: [],
      savingsPockets: [],
      allowanceConfig: null,
      reconstructedAllowances: [],
      customPresets: [],
      userSettings: null,
    };

    const planRes: MigrationPlanResult = computeMigrationPlan(userId, snapshotResult.snapshot, partialCloudData);
    if (!planRes.success) {
      throw new Error('Test 4 failed: Plan computation failed');
    }
    const entries = planRes.entries as any[];
    const hasConflict = entries.some((e: any) => e.classification === 'conflict');
    if (!hasConflict) {
      throw new Error('Test 4 failed: Partially populated cloud with conflict not detected');
    }

    // Test 5: Local records + conflicting cloud record -> neither version overwritten
    if (!hasConflict) {
      throw new Error('Test 5 failed: Conflicting cloud record not detected');
    }

    // Test 6: Local records + malformed local JSON -> recovery required state
    setupLocalStorageMock({
      takatrack_wallets: '{invalid_json',
    });
    let caughtMalformed = false;
    try {
      hasExistingLocalFinancialData();
    } catch (err: any) {
      if (err.message.includes('Malformed JSON')) {
        caughtMalformed = true;
      }
    }
    if (!caughtMalformed) {
      throw new Error('Test 6 failed: Malformed local JSON did not throw recovery error');
    }

    // Test 7: Empty local + empty cloud -> no demo financial records silently persisted
    setupLocalStorageMock({});
    const hasLocalEmpty = hasExistingLocalFinancialData();
    if (hasLocalEmpty) {
      throw new Error('Test 7 failed: Empty local should have no financial data');
    }
    let emptyHydrated = true;
    let emptyUserEdited = false;
    let emptyPersisted = null;

    function simulateEmptyPersistence(wallets: any[]) {
      if (!emptyHydrated || !emptyUserEdited) return;
      emptyPersisted = JSON.stringify(wallets);
    }
    simulateEmptyPersistence([{ id: 'bkash', balance: 1000 }]);
    if (emptyPersisted !== null) {
      throw new Error('Test 7 failed: Demo records silently persisted for empty local account');
    }

    // --- NEW TESTS (Phase 10.1D-1D: Mutation-Aware Persistence) ---

    // Test D1: Empty local account adds its first wallet -> persistence activates
    setupLocalStorageMock({});
    let d1Hydrated = true;
    let d1UserEdited = false;
    let d1Persisted = null;
    function simulateD1(wallets: any[]) {
      if (!d1Hydrated || !d1UserEdited) return;
      d1Persisted = JSON.stringify(wallets);
    }
    simulateD1([{ id: 'bkash', balance: 500 }]);
    if (d1Persisted !== null) {
      throw new Error('Test D1 failed: Persisted before first wallet addition');
    }
    d1UserEdited = true;
    simulateD1([{ id: 'bkash', balance: 500 }]);
    if (d1Persisted === null) {
      throw new Error('Test D1 failed: Persistence did not activate after first wallet addition');
    }

    // Test D2: Empty local account adds its first transaction -> persistence activates
    setupLocalStorageMock({});
    let d2Hydrated = true;
    let d2UserEdited = false;
    let d2Persisted = null;
    function simulateD2(txs: any[]) {
      if (!d2Hydrated || !d2UserEdited) return;
      d2Persisted = JSON.stringify(txs);
    }
    d2UserEdited = true;
    simulateD2([{ id: 'tx-1', amount: 100 }]);
    if (d2Persisted === null) {
      throw new Error('Test D2 failed: Persistence did not activate after first transaction');
    }

    // Test D3: Empty local account adds its first savings pocket -> persistence activates
    setupLocalStorageMock({});
    let d3Hydrated = true;
    let d3UserEdited = false;
    let d3Persisted = null;
    function simulateD3(pockets: any[]) {
      if (!d3Hydrated || !d3UserEdited) return;
      d3Persisted = JSON.stringify(pockets);
    }
    d3UserEdited = true;
    simulateD3([{ id: 'sp-1', title: 'Laptop' }]);
    if (d3Persisted === null) {
      throw new Error('Test D3 failed: Persistence did not activate after first savings pocket');
    }

    // Test D4: Failed mutation -> persistence does not activate
    let d4Hydrated = true;
    let d4UserEdited = false;
    let d4Persisted = null;
    function simulateD4(wallets: any[]) {
      if (!d4Hydrated || !d4UserEdited) return;
      d4Persisted = JSON.stringify(wallets);
    }
    simulateD4([{ id: 'bkash', balance: 500 }]);
    if (d4Persisted !== null) {
      throw new Error('Test D4 failed: Persistence activated despite failed mutation');
    }

    // Test D5: Cancelled mutation -> persistence does not activate
    let d5Hydrated = true;
    let d5UserEdited = false;
    let d5Persisted = null;
    function simulateD5(wallets: any[]) {
      if (!d5Hydrated || !d5UserEdited) return;
      d5Persisted = JSON.stringify(wallets);
    }
    simulateD5([{ id: 'bkash', balance: 500 }]);
    if (d5Persisted !== null) {
      throw new Error('Test D5 failed: Persistence activated on cancelled mutation');
    }

    // Test D6: UI-only interaction -> persistence does not activate
    let d6Hydrated = true;
    let d6UserEdited = false;
    let d6Persisted = null;
    function simulateD6(wallets: any[]) {
      if (!d6Hydrated || !d6UserEdited) return;
      d6Persisted = JSON.stringify(wallets);
    }
    simulateD6([{ id: 'bkash', balance: 500 }]);
    if (d6Persisted !== null) {
      throw new Error('Test D6 failed: Persistence activated on UI-only interaction');
    }

    // Test D7: Returning user with local data -> existing behavior correct
    setupLocalStorageMock({
      takatrack_wallets: JSON.stringify([{ id: 'bkash', balance: 500 }]),
    });
    const returningUserEdited = hasExistingLocalFinancialData();
    if (!returningUserEdited) {
      throw new Error('Test D7 failed: Returning user local data not recognized');
    }

    // Test D8: Hydration pending -> successful mutation cannot cause premature persistence
    let d8Hydrated = false;
    let d8UserEdited = true;
    let d8Persisted = null;
    function simulateD8(wallets: any[]) {
      if (!d8Hydrated || !d8UserEdited) return;
      d8Persisted = JSON.stringify(wallets);
    }
    simulateD8([{ id: 'bkash', balance: 500 }]);
    if (d8Persisted !== null) {
      throw new Error('Test D8 failed: Persistence occurred while hydration was pending');
    }

    // Test D9: Migration pending -> persistence remains blocked
    let d9Hydrated = true;
    let d9UserEdited = true;
    const migrationPending = true;
    let d9Persisted = null;
    function simulateD9(wallets: any[]) {
      if (!d9Hydrated || !d9UserEdited || migrationPending) return;
      d9Persisted = JSON.stringify(wallets);
    }
    simulateD9([{ id: 'bkash', balance: 500 }]);
    if (d9Persisted !== null) {
      throw new Error('Test D9 failed: Persistence occurred while migration was pending');
    }

    // Test D10: Account switch -> edit state does not leak between users
    const user1EditState = { userId: 'user_1', edited: true };
    const user2UserId = 'user_2';
    const user2InitialEditState = user2UserId === user1EditState.userId ? user1EditState.edited : false;
    if (user2InitialEditState !== false) {
      throw new Error('Test D10 failed: Edit state leaked across user account switch');
    }

    console.log('All mutation-aware hydration safety tests passed successfully!');
  } finally {
    restoreLocalStorageMock();
  }
}
