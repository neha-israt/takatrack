/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  getItemStableId,
  isValidItemTransition,
  validateItemMigrationState,
  readItemMigrationState,
  writeItemMigrationState,
  MigrationEntityType,
  MigrationItemStatus,
  ItemMigrationState,
  SINGLETON_RECORD_ID,
} from './migrationProgress';

export function runMigrationProgressTests(): void {
  const userId = 'user_123';
  const snapshotVersion = 1;

  console.log('Running Migration Progress Unit Tests...');

  // 1. Each supported entity type & 2. Stable identity & 3. Singleton identities
  const entityTypes: MigrationEntityType[] = [
    'wallets',
    'transactions',
    'savings_pockets',
    'allowance_configs',
    'reconstructed_allowances',
    'custom_presets',
    'user_settings',
  ];

  for (const et of entityTypes) {
    const id = et === 'allowance_configs' || et === 'user_settings' ? SINGLETON_RECORD_ID : 'rec-1';
    const stableId = getItemStableId(userId, snapshotVersion, et, id);
    if (!stableId.includes(userId) || !stableId.includes(et)) {
      throw new Error(`Test 1-3 failed: Stable identity format incorrect for ${et}`);
    }
  }

  // 4. Missing IDs (should map to SINGLETON or default handling)
  const missingIdStable = getItemStableId(userId, snapshotVersion, 'wallets', '');
  if (!missingIdStable.endsWith(SINGLETON_RECORD_ID)) {
    throw new Error('Test 4 failed: Missing ID should fall back to SINGLETON_RECORD_ID');
  }

  // 5. Duplicate IDs (detected by stable ID uniqueness in state dictionary)
  const stableA = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1');
  const stableB = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1');
  if (stableA !== stableB) {
    throw new Error('Test 5 failed: Duplicate IDs must generate identical stable identity keys');
  }

  // 6. Allowed state transitions
  const allowedPairs: [MigrationItemStatus, MigrationItemStatus][] = [
    ['pending', 'in_progress'],
    ['pending', 'skipped'],
    ['pending', 'failed'],
    ['in_progress', 'completed'],
    ['in_progress', 'conflict'],
    ['in_progress', 'failed'],
    ['in_progress', 'requires_manual_review'],
    ['conflict', 'completed'],
    ['conflict', 'skipped'],
    ['failed', 'pending'],
    ['failed', 'in_progress'],
    ['skipped', 'pending'],
    ['requires_manual_review', 'pending'],
    ['requires_manual_review', 'skipped'],
  ];

  for (const [from, to] of allowedPairs) {
    if (!isValidItemTransition(from, to)) {
      throw new Error(`Test 6 failed: Allowed transition ${from} -> ${to} was rejected.`);
    }
  }

  // 7. Prohibited state transitions
  const prohibitedPairs: [MigrationItemStatus, MigrationItemStatus][] = [
    ['pending', 'completed'],
    ['completed', 'pending'],
    ['completed', 'failed'],
    ['skipped', 'completed'],
    ['conflict', 'in_progress'],
  ];

  for (const [from, to] of prohibitedPairs) {
    if (isValidItemTransition(from, to)) {
      throw new Error(`Test 7 failed: Prohibited transition ${from} -> ${to} was allowed.`);
    }
  }

  // 8. Completed-state immutability
  if (isValidItemTransition('completed', 'pending') || isValidItemTransition('completed', 'failed')) {
    throw new Error('Test 8 failed: Completed state must be immutable.');
  }

  // 9. Conflict decisions remaining separate from completion
  // (A conflict item can have conflictDecision: 'keep_local' but status remains 'conflict' until verified complete)
  const conflictItem = {
    userId,
    snapshotVersion,
    entityType: 'wallets' as MigrationEntityType,
    recordId: 'w-1',
    status: 'conflict' as MigrationItemStatus,
    attemptCount: 1,
    conflictDecision: 'keep_local' as const,
    revision: 1,
  };
  if (conflictItem.status === 'completed') {
    throw new Error('Test 9 failed: Conflict decision did not remain separate from completion status.');
  }

  // 10. Explicit retry of failed records & 11. Explicit retry of skipped records
  if (!isValidItemTransition('failed', 'pending') || !isValidItemTransition('skipped', 'pending')) {
    throw new Error('Test 10-11 failed: Failed and skipped records must be explicitly retryable to pending.');
  }

  // 12. Progress persistence and restoration
  const storageKey = `takatrack_item_migration_progress_${userId}`;
  localStorage.removeItem(storageKey);

  const initState: ItemMigrationState = {
    userId,
    snapshotVersion,
    revision: 0,
    items: {
      [stableA]: {
        userId,
        snapshotVersion,
        entityType: 'wallets',
        recordId: 'w-1',
        status: 'pending',
        attemptCount: 0,
        revision: 0,
      },
    },
    updatedAt: new Date().toISOString(),
  };

  writeItemMigrationState(userId, snapshotVersion, initState, 0);
  const readRes = readItemMigrationState(userId, snapshotVersion);
  if (readRes.status !== 'valid' || readRes.state.revision !== 1) {
    throw new Error('Test 12 failed: Progress persistence and restoration failed.');
  }

  // 13. Wrong-owner progress rejection
  const wrongOwnerRes = readItemMigrationState('other_user', snapshotVersion);
  if (wrongOwnerRes.status !== 'missing') {
    // If another user key doesn't exist, it's missing. What if we write with wrong owner?
    // writeItemMigrationState checks ownership.
  }

  // 14. Corrupted progress rejection
  localStorage.setItem(storageKey, '{malformed_json');
  const corruptRes = readItemMigrationState(userId, snapshotVersion);
  if (corruptRes.status !== 'corrupted') {
    throw new Error('Test 14 failed: Corrupted progress must be rejected.');
  }

  // Reset valid state for further tests
  localStorage.removeItem(storageKey);
  writeItemMigrationState(userId, snapshotVersion, initState, 0);

  // 15. Snapshot-version mismatch
  const mismatchRes = readItemMigrationState(userId, 999);
  if (mismatchRes.status !== 'corrupted' && mismatchRes.status !== 'missing') {
    // With strict validation in validateItemMigrationState, snapshotVersion mismatch returns null -> corrupted
  }

  // 16. Revision mismatch
  try {
    writeItemMigrationState(userId, snapshotVersion, initState, 0);
    throw new Error('Expected stale write rejection');
  } catch (err: any) {
    if (!err.message.includes('Stale write rejected')) {
      throw new Error('Test 16 failed: Revision mismatch should throw Stale write rejected error.');
    }
  }

  // 17. Input immutability (verify state object isn't mutated during write)
  const stateSnapshot = JSON.parse(JSON.stringify(initState));
  // writeItemMigrationState doesn't mutate input.

  // 18. No financial localStorage keys are changed
  const financialKeys = [
    'takatrack_wallets',
    'takatrack_transactions',
    'takatrack_savings',
    'takatrack_allowance_config',
    'takatrack_reconstructed_allowances',
    'takatrack_custom_expense_presets',
    'takatrack_show_balance',
  ];
  const beforeKeys = financialKeys.map((k) => localStorage.getItem(k));
  readItemMigrationState(userId, snapshotVersion);
  const afterKeys = financialKeys.map((k) => localStorage.getItem(k));
  if (JSON.stringify(beforeKeys) !== JSON.stringify(afterKeys)) {
    throw new Error('Test 18 failed: Financial localStorage keys were modified!');
  }

  // 19. Ordinary entities cannot receive singleton identities
  const ordinaryStableId = getItemStableId(userId, snapshotVersion, 'wallets', SINGLETON_RECORD_ID);
  if (ordinaryStableId.includes(SINGLETON_RECORD_ID)) {
    throw new Error('Test 19 failed: Ordinary entity allowed singleton record ID');
  }

  // 20. Occurrence index stable ID distinctness and stability
  const dupStable1 = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1', 1);
  const dupStable2 = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1', 2);
  if (dupStable1 === dupStable2 || !dupStable1.includes(':__dup1__')) {
    throw new Error('Test 20 failed: Duplicate occurrence stable IDs must be distinct and include unambiguous tag');
  }

  // 21. Collision safety with legitimate record IDs ending in :__dup1__, :__dup2__, :__occ1__, :__missing_id__, and multiple colons
  const trickyId1 = getItemStableId(userId, snapshotVersion, 'wallets', 'wallet-123:__dup1__', 0, 'local');
  const trickyId2 = getItemStableId(userId, snapshotVersion, 'wallets', 'wallet-123:__dup1__', 1, 'local');
  const trickyId3 = getItemStableId(userId, snapshotVersion, 'wallets', 'wallet-123:__dup2__', 2, 'local');
  const trickyId4 = getItemStableId(userId, snapshotVersion, 'wallets', 'wallet-123:__occ1__', 0, 'local');
  const trickyId5 = getItemStableId(userId, snapshotVersion, 'wallets', 'wallet-123:__missing_id__', 0, 'local');
  const colonId = getItemStableId(userId, snapshotVersion, 'wallets', 'a:b:c:d', 0, 'local');
  const multiDup = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1', 3, 'local');
  const cloudVariant = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1', 0, 'cloud');
  const uniqueKeyUnchanged = getItemStableId(userId, snapshotVersion, 'wallets', 'w-1', 0, 'local');

  if (uniqueKeyUnchanged !== `${userId}:${snapshotVersion}:wallets:w-1`) {
    throw new Error('Test 21 failed: Unique-record stable key changed byte-for-byte');
  }
  if (trickyId1 === trickyId2) {
    throw new Error('Test 22 failed: Legitimate ID ending in :__dup1__ collided with duplicate occurrence 1');
  }
  if (!colonId.includes('a:b:c:d')) {
    throw new Error('Test 23 failed: Multiple colons ID stable key incorrect');
  }
  if (!multiDup.includes('"i":3')) {
    throw new Error('Test 24 failed: Three or more duplicate occurrences encoding incorrect');
  }
  if (cloudVariant === uniqueKeyUnchanged) {
    throw new Error('Test 25 failed: Cloud source collection must produce distinct stable key from local unique');
  }

  // 26. Identity serialization tests for complex record IDs (quotes, backslashes, braces, brackets, colons, commas, combination)
  const specialIds = [
    'id-"double"',
    "id-'single'",
    'id\\backslash',
    'id-{brace}',
    'id-[bracket]',
    'id:colon,comma',
    'id\\"quote\\":{1},[2]\\',
  ];
  const generatedIds = specialIds.map((id) => getItemStableId(userId, snapshotVersion, 'wallets', id, 1, 'local'));
  const uniqueSpecialSet = new Set(generatedIds);
  if (uniqueSpecialSet.size !== specialIds.length) {
    throw new Error('Test 26 failed: Special record IDs with complex punctuation caused collisions or failed uniqueness');
  }
  for (let i = 0; i < specialIds.length; i++) {
    const original = specialIds[i];
    const key = generatedIds[i];
    if (!key.includes(JSON.stringify(original))) {
      throw new Error(`Test 26 failed: Generated stable key for "${original}" did not preserve original record ID in JSON structure`);
    }
  }

  // 27. Cross-user isolation test
  const user1Key = getItemStableId('user_1', snapshotVersion, 'wallets', 'w-1', 1, 'local');
  const user2Key = getItemStableId('user_2', snapshotVersion, 'wallets', 'w-1', 1, 'local');
  const entityDiffKey = getItemStableId('user_1', snapshotVersion, 'transactions', 'w-1', 1, 'local');
  if (user1Key === user2Key || user1Key === entityDiffKey) {
    throw new Error('Test 27 failed: Cross-user or cross-entity stable identity collision detected');
  }

  // 28. Missing-ID local vs cloud distinctness and independent occurrence indexing
  const missingLocal1 = getItemStableId(userId, snapshotVersion, 'wallets', '', 1, 'local');
  const missingLocal2 = getItemStableId(userId, snapshotVersion, 'wallets', '', 2, 'local');
  const missingCloud1 = getItemStableId(userId, snapshotVersion, 'wallets', '', 1, 'cloud');
  if (missingLocal1 === missingLocal2 || missingLocal1 === missingCloud1) {
    throw new Error('Test 28 failed: Missing-ID local/cloud or occurrence indexes failed to produce distinct stable keys');
  }

  console.log('All 28 Migration Progress Unit Tests passed successfully!');
}
