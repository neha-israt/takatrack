/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface LocalDataOwner {
  owner_user_id: string;
  claimed_at: string;
  migration_version: number;
  status: 'claimed' | 'migrated';
}

export type OwnershipReadResult =
  | { status: 'missing' }
  | { status: 'valid'; owner: LocalDataOwner }
  | { status: 'corrupted'; rawValue: string }
  | { status: 'storage_error'; error: string };

export type OwnershipState = 'owner' | 'other_user' | 'unclaimed' | 'corrupted' | 'storage_error';

export type ConflictResolutionStatus = 'unresolved' | 'keep_local' | 'keep_cloud' | 'skip';

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface ConflictRecord {
  table: string;
  recordId: string;
  localVersion: JsonValue;
  cloudVersion: JsonValue;
  differingFields: string[];
  status: ConflictResolutionStatus;
  resolvedAt?: string;
}

export type TableProgressStatus = 'pending' | 'in_progress' | 'completed' | 'conflict';

const VALID_TABLE_PROGRESS: TableProgressStatus[] = ['pending', 'in_progress', 'completed', 'conflict'];
const VALID_CONFLICT_STATUSES: ConflictResolutionStatus[] = ['unresolved', 'keep_local', 'keep_cloud', 'skip'];

export interface MigrationProgress {
  userId: string;
  version: number;
  revision: number;
  tables: Record<string, TableProgressStatus>;
  conflicts: Record<string, ConflictRecord>;
  updatedAt: string;
}

export type ProgressReadResult =
  | { status: 'missing' }
  | { status: 'valid'; progress: MigrationProgress }
  | { status: 'corrupted'; rawValue: string }
  | { status: 'storage_error'; error: string };

const OWNERSHIP_STORAGE_KEY = 'takatrack_local_data_owner';
const CURRENT_MIGRATION_VERSION = 1;

const FINANCIAL_KEYS = [
  'takatrack_wallets',
  'takatrack_transactions',
  'takatrack_savings',
  'takatrack_allowance_config',
  'takatrack_reconstructed_allowances',
  'takatrack_custom_expense_presets',
] as const;

/**
 * Validates whether a given unknown value conforms to LocalDataOwner structure.
 */
export function validateLocalDataOwner(raw: unknown): LocalDataOwner | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const candidate = raw as Record<string, unknown>;

  if (
    typeof candidate.owner_user_id !== 'string' ||
    candidate.owner_user_id.trim() === '' ||
    typeof candidate.claimed_at !== 'string' ||
    isNaN(Date.parse(candidate.claimed_at)) ||
    typeof candidate.migration_version !== 'number' ||
    candidate.migration_version !== CURRENT_MIGRATION_VERSION ||
    (candidate.status !== 'claimed' && candidate.status !== 'migrated')
  ) {
    return null;
  }

  return {
    owner_user_id: candidate.owner_user_id.trim(),
    claimed_at: candidate.claimed_at,
    migration_version: candidate.migration_version,
    status: candidate.status,
  };
}

/**
 * Reads and validates the local data ownership marker from localStorage,
 * explicitly distinguishing between missing, valid, corrupted, and storage_error.
 */
export function readLocalDataOwner(): OwnershipReadResult {
  let item: string | null;
  try {
    item = localStorage.getItem(OWNERSHIP_STORAGE_KEY);
  } catch (err) {
    return {
      status: 'storage_error',
      error: err instanceof Error ? err.message : String(err),
    };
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

  const owner = validateLocalDataOwner(parsed);
  if (!owner) {
    return { status: 'corrupted', rawValue: item };
  }

  return { status: 'valid', owner };
}

/**
 * Checks whether existing financial localStorage keys contain valid data.
 * Distinguishes malformed JSON and storage access errors.
 */
export function hasExistingLocalFinancialData(): boolean {
  try {
    for (const key of FINANCIAL_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw !== null && raw.trim() !== '') {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch (parseErr) {
          throw new Error(`Malformed JSON in financial storage key "${key}": ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`);
        }

        if (Array.isArray(parsed)) {
          if (parsed.length > 0) return true;
        } else if (parsed && typeof parsed === 'object') {
          if (Object.keys(parsed).length > 0) return true;
        }
      }
    }
    return false;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Malformed JSON')) {
      throw err;
    }
    throw new Error(`Failed to inspect local financial data due to storage access error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Determines the ownership state of local data relative to the authenticated user.
 */
export function getLocalDataOwnershipState(userId: string): OwnershipState {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('Invalid userId provided to getLocalDataOwnershipState.');
  }

  const result = readLocalDataOwner();
  if (result.status === 'missing') {
    return 'unclaimed';
  }
  if (result.status === 'corrupted') {
    return 'corrupted';
  }
  if (result.status === 'storage_error') {
    return 'storage_error';
  }

  if (result.owner.owner_user_id === userId.trim()) {
    return 'owner';
  }

  return 'other_user';
}

/**
 * Claims ownership of existing local financial data for the authenticated user.
 */
export function claimLocalDataOwnership(userId: string): LocalDataOwner {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('Invalid userId provided to claimLocalDataOwnership.');
  }

  const trimmedUserId = userId.trim();

  if (!hasExistingLocalFinancialData()) {
    throw new Error('Ownership claim rejected: no existing local financial data found to claim.');
  }

  const readResult = readLocalDataOwner();

  if (readResult.status === 'storage_error') {
    throw new Error(`Ownership claim rejected due to storage access error: ${readResult.error}`);
  }

  if (readResult.status === 'corrupted') {
    throw new Error('Ownership claim rejected: existing ownership marker is corrupted or malformed.');
  }

  if (readResult.status === 'valid') {
    if (readResult.owner.owner_user_id === trimmedUserId) {
      return readResult.owner;
    } else {
      throw new Error('Ownership conflict: local financial data is already claimed by another user.');
    }
  }

  const newOwner: LocalDataOwner = {
    owner_user_id: trimmedUserId,
    claimed_at: new Date().toISOString(),
    migration_version: CURRENT_MIGRATION_VERSION,
    status: 'claimed',
  };

  try {
    localStorage.setItem(OWNERSHIP_STORAGE_KEY, JSON.stringify(newOwner));
    return newOwner;
  } catch (err) {
    throw new Error(`Failed to save ownership marker to localStorage: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function getProgressKey(userId: string): string {
  return `takatrack_migration_progress_${userId.trim()}`;
}

/**
 * Validates whether a given value is a genuine recursive JsonValue without circular references.
 */
export function validateJsonValue(val: unknown, seen = new Set<object>()): val is JsonValue {
  if (val === null) return true;
  const t = typeof val;
  if (t === 'string' || t === 'boolean') return true;
  if (t === 'number') {
    return Number.isFinite(val as number);
  }
  if (t === 'function' || t === 'undefined' || t === 'symbol' || t === 'bigint') {
    return false;
  }
  if (t === 'object') {
    if (val instanceof Date || val instanceof RegExp || val instanceof Error) {
      return false;
    }
    const obj = val as object;
    if (seen.has(obj)) {
      return false; // Circular reference detected
    }
    seen.add(obj);

    if (Array.isArray(val)) {
      for (const item of val) {
        if (!validateJsonValue(item, seen)) return false;
      }
    } else {
      // Must be a plain object
      const proto = Object.getPrototypeOf(val);
      if (proto !== null && proto !== Object.prototype) {
        return false;
      }
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (typeof k !== 'string') return false;
        if (!validateJsonValue(v, seen)) return false;
      }
    }
    seen.delete(obj);
    return true;
  }
  return false;
}

/**
 * Validates whether a given unknown value conforms to MigrationProgress structure.
 * Requires a strict non-negative safe integer revision.
 */
export function validateMigrationProgress(raw: unknown, expectedUserId: string): MigrationProgress | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const candidate = raw as Record<string, unknown>;

  if (
    typeof candidate.userId !== 'string' ||
    candidate.userId.trim() !== expectedUserId.trim() ||
    typeof candidate.version !== 'number' ||
    candidate.version !== CURRENT_MIGRATION_VERSION ||
    typeof candidate.revision !== 'number' ||
    !Number.isSafeInteger(candidate.revision) ||
    candidate.revision < 0 ||
    !candidate.tables ||
    typeof candidate.tables !== 'object' ||
    !candidate.conflicts ||
    typeof candidate.conflicts !== 'object' ||
    typeof candidate.updatedAt !== 'string' ||
    isNaN(Date.parse(candidate.updatedAt))
  ) {
    return null;
  }

  // Validate tables dictionary
  const tables = candidate.tables as Record<string, unknown>;
  const validatedTables: Record<string, TableProgressStatus> = {};
  for (const [tableName, status] of Object.entries(tables)) {
    if (typeof status !== 'string' || !VALID_TABLE_PROGRESS.includes(status as TableProgressStatus)) {
      return null;
    }
    validatedTables[tableName] = status as TableProgressStatus;
  }

  // Validate conflicts dictionary
  const conflicts = candidate.conflicts as Record<string, unknown>;
  const validatedConflicts: Record<string, ConflictRecord> = {};
  for (const [conflictKey, confVal] of Object.entries(conflicts)) {
    if (!confVal || typeof confVal !== 'object') {
      return null;
    }
    const c = confVal as Record<string, unknown>;
    if (
      typeof c.table !== 'string' ||
      c.table.trim() === '' ||
      typeof c.recordId !== 'string' ||
      c.recordId.trim() === '' ||
      !Array.isArray(c.differingFields) ||
      !c.differingFields.every((f) => typeof f === 'string') ||
      typeof c.status !== 'string' ||
      !VALID_CONFLICT_STATUSES.includes(c.status as ConflictResolutionStatus)
    ) {
      return null;
    }

    const status = c.status as ConflictResolutionStatus;
    const hasResolvedAt = c.resolvedAt !== undefined && c.resolvedAt !== null;

    if (status === 'unresolved') {
      if (hasResolvedAt) return null; // Unresolved must not have resolvedAt
    } else {
      // Resolved statuses ('keep_local', 'keep_cloud', 'skip') must have a valid resolvedAt timestamp
      if (!hasResolvedAt || typeof c.resolvedAt !== 'string' || isNaN(Date.parse(c.resolvedAt))) {
        return null;
      }
    }

    if (!validateJsonValue(c.localVersion) || !validateJsonValue(c.cloudVersion)) {
      return null;
    }

    validatedConflicts[conflictKey] = {
      table: c.table as string,
      recordId: c.recordId as string,
      localVersion: c.localVersion as JsonValue,
      cloudVersion: c.cloudVersion as JsonValue,
      differingFields: c.differingFields as string[],
      status: status,
      resolvedAt: c.resolvedAt as string | undefined,
    };
  }

  return {
    userId: expectedUserId.trim(),
    version: CURRENT_MIGRATION_VERSION,
    revision: candidate.revision,
    tables: validatedTables,
    conflicts: validatedConflicts,
    updatedAt: candidate.updatedAt,
  };
}

/**
 * Reads migration progress for a given user, distinguishing between missing, valid, corrupted, and storage_error.
 */
export function readMigrationProgress(userId: string): ProgressReadResult {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('Invalid userId provided to readMigrationProgress.');
  }

  const trimmedUserId = userId.trim();
  let item: string | null;
  try {
    const key = getProgressKey(trimmedUserId);
    item = localStorage.getItem(key);
  } catch (err) {
    return {
      status: 'storage_error',
      error: err instanceof Error ? err.message : String(err),
    };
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

  const progress = validateMigrationProgress(parsed, trimmedUserId);
  if (!progress) {
    return { status: 'corrupted', rawValue: item };
  }

  return { status: 'valid', progress };
}

/**
 * Validates table status transitions:
 * - pending -> in_progress, conflict, completed
 * - in_progress -> conflict, completed
 * - conflict -> in_progress or completed (allowed only when no unresolved conflicts remain for that table)
 * - completed -> completed only
 */
function isValidTableTransition(current: TableProgressStatus | undefined, next: TableProgressStatus, hasUnresolvedConflicts: boolean): boolean {
  if (!current) {
    return next === 'pending' || next === 'in_progress' || next === 'completed';
  }
  if (current === 'completed') {
    return next === 'completed';
  }
  if (current === 'conflict') {
    if (next === 'in_progress' || next === 'completed') {
      return !hasUnresolvedConflicts;
    }
    return next === 'conflict';
  }
  if (current === 'pending' || current === 'in_progress') {
    return next === 'in_progress' || next === 'conflict' || next === 'completed' || next === 'pending';
  }
  return false;
}

/**
 * Writes migration progress for a given user with mandatory strict revision validation:
 * - expectedRevision is mandatory and must be a non-negative safe integer.
 * - For missing progress, expectedRevision must be 0.
 * - For existing progress, expectedRevision must match current stored revision exactly.
 * - Anti-regression rules and explicit table transition policies.
 * - Immutable conflict decision locking (resolved decisions cannot be changed).
 */
export function writeMigrationProgress(
  userId: string,
  progress: MigrationProgress,
  expectedRevision: number
): void {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('Invalid userId provided to writeMigrationProgress.');
  }
  if (!progress || progress.userId !== userId.trim()) {
    throw new Error('Progress object userId does not match requested userId.');
  }

  if (
    typeof expectedRevision !== 'number' ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0
  ) {
    throw new Error('Invalid expectedRevision: expectedRevision must be a non-negative safe integer.');
  }

  const trimmedUserId = userId.trim();
  const readResult = readMigrationProgress(trimmedUserId);

  if (readResult.status === 'storage_error') {
    throw new Error(`Failed to write migration progress due to storage access error: ${readResult.error}`);
  }

  if (readResult.status === 'corrupted') {
    throw new Error('Write rejected: existing migration progress data in storage is malformed or corrupted and cannot be safely overwritten.');
  }

  let currentRevision = 0;
  let existingProgress: MigrationProgress | null = null;

  if (readResult.status === 'missing') {
    if (expectedRevision !== 0) {
      throw new Error(`Stale write rejected: expected revision 0 for new progress record, but got ${expectedRevision}.`);
    }
  } else if (readResult.status === 'valid') {
    existingProgress = readResult.progress;
    currentRevision = existingProgress.revision;
    if (expectedRevision !== currentRevision) {
      throw new Error(`Stale write rejected: expected revision ${expectedRevision}, but current stored revision is ${currentRevision}.`);
    }
  }

  // Check if any table has unresolved conflicts
  const hasUnresolved = (tbl: string, confs: Record<string, ConflictRecord>) => {
    return Object.values(confs).some((c) => c.table === tbl && c.status === 'unresolved');
  };

  // Merge table statuses with strict transition policy
  const mergedTables: Record<string, TableProgressStatus> = existingProgress ? { ...existingProgress.tables } : {};
  const currentConflicts = existingProgress ? { ...existingProgress.conflicts } : {};
  const incomingConflicts = progress.conflicts || {};
  const combinedConflicts = { ...currentConflicts, ...incomingConflicts };

  for (const [table, newStatus] of Object.entries(progress.tables)) {
    const currentStatus = mergedTables[table];
    const tableHasUnresolved = hasUnresolved(table, combinedConflicts);

    if (!isValidTableTransition(currentStatus, newStatus, tableHasUnresolved)) {
      throw new Error(`Invalid table status transition for "${table}" from "${currentStatus || 'none'}" to "${newStatus}".`);
    }
    mergedTables[table] = newStatus;
  }

  // Merge conflicts with immutable resolved decision enforcement
  const mergedConflicts: Record<string, ConflictRecord> = { ...currentConflicts };
  for (const [conflictId, newConflict] of Object.entries(incomingConflicts)) {
    if (!validateJsonValue(newConflict.localVersion) || !validateJsonValue(newConflict.cloudVersion)) {
      throw new Error(`Invalid JSON value snapshot in conflict "${conflictId}".`);
    }

    const existingConflict = mergedConflicts[conflictId];
    if (existingConflict) {
      // Rule: Once resolved (keep_local, keep_cloud, skip), decision is immutable.
      const isExistingResolved = existingConflict.status !== 'unresolved';
      const isIncomingResolved = newConflict.status !== 'unresolved';

      if (isExistingResolved) {
        // Reject any attempt to replace or change a resolved conflict decision
        if (existingConflict.status !== newConflict.status) {
          throw new Error(`Conflict resolution immutability violation: conflict "${conflictId}" is already resolved as "${existingConflict.status}" and cannot be changed to "${newConflict.status}".`);
        }
        // Preserve original resolved conflict record exactly
        continue;
      }

      if (isIncomingResolved && existingConflict.status === 'unresolved') {
        // Transition from unresolved to resolved
        if (newConflict.resolvedAt === undefined || newConflict.resolvedAt === null || isNaN(Date.parse(newConflict.resolvedAt))) {
          throw new Error(`Resolved conflict "${conflictId}" must include a valid resolvedAt timestamp.`);
        }
        mergedConflicts[conflictId] = {
          ...existingConflict,
          ...newConflict,
          localVersion: existingConflict.localVersion,
          cloudVersion: existingConflict.cloudVersion,
        };
      } else {
        // Both unresolved
        mergedConflicts[conflictId] = {
          ...existingConflict,
          ...newConflict,
          localVersion: existingConflict.localVersion,
          cloudVersion: existingConflict.cloudVersion,
        };
      }
    } else {
      // Brand new conflict record
      if (newConflict.status !== 'unresolved') {
        if (newConflict.resolvedAt === undefined || newConflict.resolvedAt === null || isNaN(Date.parse(newConflict.resolvedAt))) {
          throw new Error(`Resolved conflict "${conflictId}" must include a valid resolvedAt timestamp.`);
        }
      }
      mergedConflicts[conflictId] = { ...newConflict };
    }
  }

  const finalProgress: MigrationProgress = {
    userId: trimmedUserId,
    version: CURRENT_MIGRATION_VERSION,
    revision: currentRevision + 1, // Monotonic increment exactly once
    tables: mergedTables,
    conflicts: mergedConflicts,
    updatedAt: new Date().toISOString(),
  };

  try {
    const key = getProgressKey(trimmedUserId);
    localStorage.setItem(key, JSON.stringify(finalProgress));
  } catch (err) {
    throw new Error(`Failed to write migration progress to localStorage: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Records a conflict resolution decision for a specific record safely and immutably.
 * Requires an existing unresolved conflict, preserves versions, records resolvedAt,
 * and persists using mandatory stale write protection.
 */
export function recordConflictResolution(
  userId: string,
  conflictId: string,
  decision: 'keep_local' | 'keep_cloud' | 'skip'
): void {
  if (typeof userId !== 'string' || userId.trim() === '') {
    throw new Error('Invalid userId provided to recordConflictResolution.');
  }
  if (typeof conflictId !== 'string' || conflictId.trim() === '') {
    throw new Error('Invalid conflictId provided.');
  }
  if (!['keep_local', 'keep_cloud', 'skip'].includes(decision)) {
    throw new Error(`Invalid conflict resolution decision: "${decision}".`);
  }

  const readResult = readMigrationProgress(userId);
  if (readResult.status !== 'valid') {
    throw new Error(`Cannot record conflict resolution: migration progress for user is ${readResult.status}.`);
  }

  const progress = readResult.progress;
  if (!progress.conflicts || !progress.conflicts[conflictId]) {
    throw new Error(`Conflict record with ID "${conflictId}" not found in user migration progress.`);
  }

  const existingConflict = progress.conflicts[conflictId];
  if (existingConflict.status !== 'unresolved') {
    throw new Error(`Conflict "${conflictId}" has already been resolved with status "${existingConflict.status}". Repeated decisions are rejected.`);
  }

  const resolvedAtStr = new Date().toISOString();

  // Create immutable copy of conflict record with decision applied
  const updatedConflict: ConflictRecord = {
    ...existingConflict,
    localVersion: JSON.parse(JSON.stringify(existingConflict.localVersion)),
    cloudVersion: JSON.parse(JSON.stringify(existingConflict.cloudVersion)),
    status: decision,
    resolvedAt: resolvedAtStr,
  };

  const updatedProgress: MigrationProgress = {
    ...progress,
    tables: { ...progress.tables },
    conflicts: {
      ...progress.conflicts,
      [conflictId]: updatedConflict,
    },
    updatedAt: new Date().toISOString(),
  };

  // Persist using mandatory stale write protection (passing current expected revision)
  writeMigrationProgress(userId, updatedProgress, progress.revision);
}
