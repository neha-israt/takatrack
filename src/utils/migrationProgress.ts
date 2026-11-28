/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MigrationItemStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'conflict'
  | 'failed'
  | 'skipped'
  | 'requires_manual_review';

export type MigrationEntityType =
  | 'wallets'
  | 'transactions'
  | 'savings_pockets'
  | 'allowance_configs'
  | 'reconstructed_allowances'
  | 'custom_presets'
  | 'user_settings';

export type ConflictDecision = 'keep_local' | 'keep_cloud' | 'skip';

export interface MigrationItemProgress {
  userId: string;
  snapshotVersion: number;
  entityType: MigrationEntityType;
  recordId: string;
  sourceCollection?: 'local' | 'cloud';
  occurrenceIndex?: number;
  status: MigrationItemStatus;
  attemptCount: number;
  lastAttemptAt?: string;
  completedAt?: string;
  lastError?: string;
  conflictDecision?: ConflictDecision;
  revision: number;
}

export interface ItemMigrationState {
  userId: string;
  snapshotVersion: number;
  revision: number;
  items: Record<string, MigrationItemProgress>;
  updatedAt: string;
}

export type ItemProgressReadResult =
  | { status: 'missing' }
  | { status: 'valid'; state: ItemMigrationState }
  | { status: 'corrupted'; rawValue: string }
  | { status: 'wrong_owner' }
  | { status: 'storage_error'; error: string };

const VALID_ENTITY_TYPES: MigrationEntityType[] = [
  'wallets',
  'transactions',
  'savings_pockets',
  'allowance_configs',
  'reconstructed_allowances',
  'custom_presets',
  'user_settings',
];

const VALID_STATUSES: MigrationItemStatus[] = [
  'pending',
  'in_progress',
  'completed',
  'conflict',
  'failed',
  'skipped',
  'requires_manual_review',
];

const VALID_DECISIONS: ConflictDecision[] = ['keep_local', 'keep_cloud', 'skip'];

export const SINGLETON_RECORD_ID = '__singleton__';

/**
 * Generates a structurally unambiguous, collision-safe stable item identity string.
 * Uses JSON-serialized objects for duplicates and cloud collections to ensure original record IDs
 * (even those containing colons or generated suffixes) are stored independently from metadata
 * and never recovered by string splitting or regex stripping.
 * Preserves existing unique-record stable keys byte-for-byte when occurrenceIndex === 0 and sourceCollection === 'local'.
 */
export function getItemStableId(
  userId: string,
  snapshotVersion: number,
  entityType: MigrationEntityType,
  recordId: string,
  occurrenceIndex: number = 0,
  sourceCollection: 'local' | 'cloud' = 'local'
): string {
  const trimmedUserId = typeof userId === 'string' ? userId.trim() : '';
  const isSingletonType = entityType === 'allowance_configs' || entityType === 'user_settings';
  const isValidRecordId = typeof recordId === 'string' && recordId.trim() !== '';

  if (isSingletonType) {
    const cleanRecordId = isValidRecordId ? recordId.trim() : SINGLETON_RECORD_ID;
    return `${trimmedUserId}:${snapshotVersion}:${entityType}:${cleanRecordId}`;
  }

  if (!isValidRecordId) {
    const missingIdx = occurrenceIndex > 0 ? occurrenceIndex : 0;
    const missingObj = {
      u: trimmedUserId,
      v: snapshotVersion,
      e: entityType,
      s: sourceCollection,
      r: '__missing_id__',
      i: missingIdx,
    };
    return `json:${JSON.stringify(missingObj)}`;
  }

  const cleanRecordId = recordId.trim();
  if (occurrenceIndex === 0 && sourceCollection === 'local') {
    return `${trimmedUserId}:${snapshotVersion}:${entityType}:${cleanRecordId}`;
  }

  const structuredObj = {
    u: trimmedUserId,
    v: snapshotVersion,
    e: entityType,
    s: sourceCollection,
    r: cleanRecordId,
    i: occurrenceIndex,
  };
  return `json:${JSON.stringify(structuredObj)}`;
}

/**
 * Validates strict state transitions for migration items.
 */
export function isValidItemTransition(current: MigrationItemStatus, next: MigrationItemStatus): boolean {
  if (current === 'completed') {
    return next === 'completed'; // Terminal and immutable
  }
  if (current === 'pending') {
    return next === 'in_progress' || next === 'skipped' || next === 'failed';
  }
  if (current === 'in_progress') {
    return next === 'completed' || next === 'conflict' || next === 'failed' || next === 'requires_manual_review';
  }
  if (current === 'conflict') {
    return next === 'completed' || next === 'skipped';
  }
  if (current === 'failed') {
    return next === 'pending' || next === 'in_progress';
  }
  if (current === 'skipped') {
    return next === 'pending';
  }
  if (current === 'requires_manual_review') {
    return next === 'pending' || next === 'skipped';
  }
  return false;
}

/**
 * Validates whether an unknown value conforms to ItemMigrationState.
 */
export function validateItemMigrationState(raw: unknown, expectedUserId: string, expectedSnapshotVersion: number): ItemMigrationState | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const candidate = raw as Record<string, unknown>;

  if (
    typeof candidate.userId !== 'string' ||
    candidate.userId.trim() !== expectedUserId.trim() ||
    typeof candidate.snapshotVersion !== 'number' ||
    candidate.snapshotVersion !== expectedSnapshotVersion ||
    typeof candidate.revision !== 'number' ||
    !Number.isSafeInteger(candidate.revision) ||
    candidate.revision < 0 ||
    !candidate.items ||
    typeof candidate.items !== 'object' ||
    typeof candidate.updatedAt !== 'string' ||
    isNaN(Date.parse(candidate.updatedAt))
  ) {
    return null;
  }

  const items = candidate.items as Record<string, unknown>;
  const validatedItems: Record<string, MigrationItemProgress> = {};

  for (const [key, itemVal] of Object.entries(items)) {
    if (!itemVal || typeof itemVal !== 'object') {
      return null;
    }
    const it = itemVal as Record<string, unknown>;
    const isSingletonType = it.entityType === 'allowance_configs' || it.entityType === 'user_settings';

    if (
      typeof it.userId !== 'string' ||
      it.userId.trim() !== expectedUserId.trim() ||
      typeof it.snapshotVersion !== 'number' ||
      it.snapshotVersion !== expectedSnapshotVersion ||
      typeof it.entityType !== 'string' ||
      !VALID_ENTITY_TYPES.includes(it.entityType as MigrationEntityType) ||
      typeof it.recordId !== 'string' ||
      (!isSingletonType && it.recordId === SINGLETON_RECORD_ID) ||
      (!isSingletonType && it.recordId.trim() === '') ||
      (isSingletonType && it.recordId.trim() === '' && it.recordId !== SINGLETON_RECORD_ID) ||
      typeof it.status !== 'string' ||
      !VALID_STATUSES.includes(it.status as MigrationItemStatus) ||
      typeof it.attemptCount !== 'number' ||
      !Number.isSafeInteger(it.attemptCount) ||
      it.attemptCount < 0 ||
      typeof it.revision !== 'number' ||
      !Number.isSafeInteger(it.revision) ||
      it.revision < 0
    ) {
      return null;
    }

    if (it.lastAttemptAt !== undefined && it.lastAttemptAt !== null) {
      if (typeof it.lastAttemptAt !== 'string' || isNaN(Date.parse(it.lastAttemptAt))) return null;
    }
    if (it.completedAt !== undefined && it.completedAt !== null) {
      if (typeof it.completedAt !== 'string' || isNaN(Date.parse(it.completedAt))) return null;
    }
    if (it.lastError !== undefined && it.lastError !== null) {
      if (typeof it.lastError !== 'string') return null;
    }
    if (it.conflictDecision !== undefined && it.conflictDecision !== null) {
      if (typeof it.conflictDecision !== 'string' || !VALID_DECISIONS.includes(it.conflictDecision as ConflictDecision)) return null;
    }

    const sourceCol = (it as any).sourceCollection === 'cloud' ? 'cloud' : 'local';
    const occIdx = typeof (it as any).occurrenceIndex === 'number' ? (it as any).occurrenceIndex : 0;

    const stableId = getItemStableId(expectedUserId, expectedSnapshotVersion, it.entityType as MigrationEntityType, it.recordId as string, occIdx, sourceCol);
    if (key !== stableId) {
      return null; // Key mismatch with stable ID
    }

    validatedItems[key] = {
      userId: expectedUserId.trim(),
      snapshotVersion: expectedSnapshotVersion,
      entityType: it.entityType as MigrationEntityType,
      recordId: it.recordId as string,
      sourceCollection: sourceCol,
      occurrenceIndex: occIdx,
      status: it.status as MigrationItemStatus,
      attemptCount: it.attemptCount as number,
      lastAttemptAt: it.lastAttemptAt as string | undefined,
      completedAt: it.completedAt as string | undefined,
      lastError: it.lastError as string | undefined,
      conflictDecision: it.conflictDecision as ConflictDecision | undefined,
      revision: it.revision as number,
    };
  }

  return {
    userId: expectedUserId.trim(),
    snapshotVersion: expectedSnapshotVersion,
    revision: candidate.revision,
    items: validatedItems,
    updatedAt: candidate.updatedAt,
  };
}

function getItemProgressStorageKey(userId: string): string {
  return `takatrack_item_migration_progress_${userId.trim()}`;
}

/**
 * Reads item-level migration progress for a given user and snapshot version.
 */
export function readItemMigrationState(userId: string, snapshotVersion: number): ItemProgressReadResult {
  if (typeof userId !== 'string' || userId.trim() === '') {
    return { status: 'storage_error', error: 'Invalid userId provided.' };
  }

  const trimmedUserId = userId.trim();
  let item: string | null = null;
  try {
    item = localStorage.getItem(getItemProgressStorageKey(trimmedUserId));
  } catch (err) {
    return { status: 'storage_error', error: err instanceof Error ? err.message : String(err) };
  }

  if (item === null || item.trim() === '') {
    return { status: 'missing' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(item);
  } catch {
    return { status: 'corrupted', rawValue: item };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { status: 'corrupted', rawValue: item };
  }

  const candidate = parsed as Record<string, unknown>;
  if (typeof candidate.userId === 'string' && candidate.userId.trim() !== trimmedUserId) {
    return { status: 'wrong_owner' };
  }

  const validated = validateItemMigrationState(parsed, trimmedUserId, snapshotVersion);
  if (!validated) {
    return { status: 'corrupted', rawValue: item };
  }

  return { status: 'valid', state: validated };
}

/**
 * Writes item-level migration progress with strict revision validation and state transition checks.
 */
export function writeItemMigrationState(
  userId: string,
  snapshotVersion: number,
  newState: ItemMigrationState,
  expectedRevision: number
): void {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('Invalid userId provided.');
  }
  if (
    typeof expectedRevision !== 'number' ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0
  ) {
    throw new Error('Invalid expectedRevision: expectedRevision must be a non-negative safe integer.');
  }

  const trimmedUserId = userId.trim();
  const readRes = readItemMigrationState(trimmedUserId, snapshotVersion);

  if (readRes.status === 'storage_error') {
    throw new Error(`Failed to read existing progress: ${readRes.error}`);
  }
  if (readRes.status === 'corrupted') {
    throw new Error('Write rejected: existing progress data is corrupted.');
  }
  if (readRes.status === 'wrong_owner') {
    throw new Error('Write rejected: progress belongs to a different user.');
  }

  let currentRevision = 0;
  let existingState: ItemMigrationState | null = null;

  if (readRes.status === 'valid') {
    existingState = readRes.state;
    currentRevision = existingState.revision;
  }

  if (expectedRevision !== currentRevision) {
    throw new Error(`Stale write rejected: expected revision ${expectedRevision}, but current stored revision is ${currentRevision}.`);
  }

  // Validate item state transitions against existing state
  const existingItems = existingState ? existingState.items : {};
  const mergedItems: Record<string, MigrationItemProgress> = { ...existingItems };

  for (const [stableId, newItem] of Object.entries(newState.items)) {
    const oldItem = existingItems[stableId];
    if (oldItem) {
      if (!isValidItemTransition(oldItem.status, newItem.status)) {
        throw new Error(`Invalid migration item transition for "${stableId}" from "${oldItem.status}" to "${newItem.status}".`);
      }
    } else {
      if (newItem.status !== 'pending' && newItem.status !== 'requires_manual_review') {
        throw new Error(`New migration item "${stableId}" must start with status "pending" or "requires_manual_review".`);
      }
    }
    mergedItems[stableId] = {
      ...newItem,
      userId: trimmedUserId,
      snapshotVersion,
    };
  }

  const finalState: ItemMigrationState = {
    userId: trimmedUserId,
    snapshotVersion,
    revision: currentRevision + 1,
    items: mergedItems,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(getItemProgressStorageKey(trimmedUserId), JSON.stringify(finalState));
  } catch (err) {
    throw new Error(`Failed to write item migration state to localStorage: ${err instanceof Error ? err.message : String(err)}`);
  }
}
