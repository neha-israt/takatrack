/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MIGRATION_SNAPSHOT_KEYS = [
  'takatrack_wallets',
  'takatrack_transactions',
  'takatrack_savings',
  'takatrack_allowance_config',
  'takatrack_reconstructed_allowances',
  'takatrack_custom_expense_presets',
  'takatrack_show_balance',
] as const;

export type MigrationSnapshotKey = typeof MIGRATION_SNAPSHOT_KEYS[number];

export type MigrationSnapshotStatus = 'verified' | 'corrupted';

export interface RawStorageItem {
  exists: boolean;
  value: string | null;
}

export interface MigrationSnapshot {
  schemaVersion: number;
  ownerUserId: string;
  createdAt: string;
  checksum: string;
  status: MigrationSnapshotStatus;
  rawStorage: Record<MigrationSnapshotKey, RawStorageItem>;
}

export type SnapshotResult =
  | { success: true; snapshot: MigrationSnapshot }
  | { success: false; error: string; errorType: 'corrupted' | 'storage_failure' | 'wrong_owner' };

const CURRENT_SCHEMA_VERSION = 1;

function computeChecksum(contentWithoutChecksum: string): string {
  let hash = 2166136261;
  for (let i = 0; i < contentWithoutChecksum.length; i++) {
    hash ^= contentWithoutChecksum.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(16);
}

function serializeForChecksum(snapshot: Omit<MigrationSnapshot, 'checksum'>): string {
  return JSON.stringify({
    schemaVersion: snapshot.schemaVersion,
    ownerUserId: snapshot.ownerUserId,
    createdAt: snapshot.createdAt,
    status: snapshot.status,
    rawStorage: snapshot.rawStorage,
  });
}

function getSnapshotKey(userId: string): string {
  return `takatrack_migration_snapshot_${userId.trim()}`;
}

/**
 * Creates or verifies an immutable pre-migration local data snapshot for the authenticated user.
 */
export function createOrVerifyMigrationSnapshot(userId: string): SnapshotResult {
  if (typeof userId !== 'string' || userId.trim() === '') {
    return { success: false, error: 'Invalid userId provided for migration snapshot.', errorType: 'storage_failure' };
  }

  const trimmedUserId = userId.trim();
  const storageKey = getSnapshotKey(trimmedUserId);

  let existingItem: string | null = null;
  try {
    existingItem = localStorage.getItem(storageKey);
  } catch (err) {
    return {
      success: false,
      error: `Failed to access localStorage for migration snapshot: ${err instanceof Error ? err.message : String(err)}`,
      errorType: 'storage_failure',
    };
  }

  if (existingItem !== null && existingItem.trim() !== '') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(existingItem);
    } catch {
      return {
        success: false,
        error: 'Existing migration snapshot is corrupted (invalid JSON).',
        errorType: 'corrupted',
      };
    }

    if (!parsed || typeof parsed !== 'object') {
      return {
        success: false,
        error: 'Existing migration snapshot is corrupted (not an object).',
        errorType: 'corrupted',
      };
    }

    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.schemaVersion !== 'number' ||
      candidate.schemaVersion !== CURRENT_SCHEMA_VERSION ||
      typeof candidate.ownerUserId !== 'string' ||
      candidate.ownerUserId.trim() !== trimmedUserId ||
      typeof candidate.createdAt !== 'string' ||
      isNaN(Date.parse(candidate.createdAt)) ||
      typeof candidate.checksum !== 'string' ||
      candidate.status !== 'verified' ||
      !candidate.rawStorage ||
      typeof candidate.rawStorage !== 'object'
    ) {
      return {
        success: false,
        error: 'Existing migration snapshot is corrupted or belongs to a different owner/version.',
        errorType: candidate.ownerUserId !== trimmedUserId ? 'wrong_owner' : 'corrupted',
      };
    }

    // Verify checksum
    const snapshotWithoutChecksum: Omit<MigrationSnapshot, 'checksum'> = {
      schemaVersion: candidate.schemaVersion as number,
      ownerUserId: candidate.ownerUserId as string,
      createdAt: candidate.createdAt as string,
      status: candidate.status as MigrationSnapshotStatus,
      rawStorage: candidate.rawStorage as Record<MigrationSnapshotKey, RawStorageItem>,
    };

    const expectedChecksum = computeChecksum(serializeForChecksum(snapshotWithoutChecksum));
    if (expectedChecksum !== candidate.checksum) {
      return {
        success: false,
        error: 'Existing migration snapshot checksum verification failed (tampered or corrupted data).',
        errorType: 'corrupted',
      };
    }

    return {
      success: true,
      snapshot: {
        ...snapshotWithoutChecksum,
        checksum: candidate.checksum,
      },
    };
  }

  // No snapshot exists yet; create one from current raw localStorage state
  const rawStorage: Record<MigrationSnapshotKey, RawStorageItem> = {} as any;

  try {
    for (const key of MIGRATION_SNAPSHOT_KEYS) {
      const rawVal = localStorage.getItem(key);
      if (rawVal === null) {
        rawStorage[key] = { exists: false, value: null };
      } else {
        rawStorage[key] = { exists: true, value: rawVal };
      }
    }
  } catch (err) {
    return {
      success: false,
      error: `Failed to read source localStorage keys during snapshot creation: ${err instanceof Error ? err.message : String(err)}`,
      errorType: 'storage_failure',
    };
  }

  const newSnapshotWithoutChecksum: Omit<MigrationSnapshot, 'checksum'> = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ownerUserId: trimmedUserId,
    createdAt: new Date().toISOString(),
    status: 'verified',
    rawStorage,
  };

  const checksum = computeChecksum(serializeForChecksum(newSnapshotWithoutChecksum));
  const newSnapshot: MigrationSnapshot = {
    ...newSnapshotWithoutChecksum,
    checksum,
  };

  let serialized: string;
  try {
    serialized = JSON.stringify(newSnapshot);
  } catch (err) {
    return {
      success: false,
      error: `Failed to serialize migration snapshot: ${err instanceof Error ? err.message : String(err)}`,
      errorType: 'storage_failure',
    };
  }

  try {
    localStorage.setItem(storageKey, serialized);
  } catch (err) {
    return {
      success: false,
      error: `Failed to write migration snapshot to localStorage: ${err instanceof Error ? err.message : String(err)}`,
      errorType: 'storage_failure',
    };
  }

  // Read back and verify
  let verifyItem: string | null = null;
  try {
    verifyItem = localStorage.getItem(storageKey);
  } catch (err) {
    return {
      success: false,
      error: `Failed to read back migration snapshot for verification: ${err instanceof Error ? err.message : String(err)}`,
      errorType: 'storage_failure',
    };
  }

  if (verifyItem !== serialized) {
    return {
      success: false,
      error: 'Migration snapshot verification failed: read-back content does not match written content.',
      errorType: 'corrupted',
    };
  }

  return {
    success: true,
    snapshot: newSnapshot,
  };
}
