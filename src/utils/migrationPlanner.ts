/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MigrationSnapshot, MigrationSnapshotKey, MIGRATION_SNAPSHOT_KEYS } from './migrationSnapshot';
import { UserDataPayload } from '../services/supabaseService';
import { Wallet, Transaction, SavingsPocket, AllowanceConfig, ReconstructedAllowanceRecord, ExpensePreset } from '../types/finance';

export type MigrationClassification =
  | 'local_only'
  | 'cloud_only'
  | 'identical'
  | 'conflict'
  | 'requires_manual_review';

export type MigrationProposedAction =
  | 'migrate_to_cloud'
  | 'keep_cloud'
  | 'prompt_conflict'
  | 'skip';

export type MigrationEntityType =
  | 'wallets'
  | 'transactions'
  | 'savingsPockets'
  | 'allowanceConfig'
  | 'reconstructedAllowances'
  | 'customPresets'
  | 'userSettings';

export interface MigrationPlanEntry {
  entityType: MigrationEntityType;
  localId?: string;
  cloudId?: string;
  classification: MigrationClassification;
  reason: string;
  proposedAction: MigrationProposedAction;
  conflictDetails?: {
    localVersion: unknown;
    cloudVersion: unknown;
    differingFields: string[];
  };
  rawLocalValue?: string | null;
}

export type MigrationPlanResult =
  | { success: true; entries: MigrationPlanEntry[] }
  | { success: false; error: string; errorType: 'invalid_snapshot' | 'wrong_owner' | 'storage_failure' };

/**
 * Helper to determine differing fields between two plain objects.
 */
function getDifferingFields(localObj: Record<string, unknown>, cloudObj: Record<string, unknown>): string[] {
  const allKeys = new Set([...Object.keys(localObj), ...Object.keys(cloudObj)]);
  const diffs: string[] = [];

  for (const key of allKeys) {
    const lVal = localObj[key];
    const cVal = cloudObj[key];
    if (JSON.stringify(lVal) !== JSON.stringify(cVal)) {
      diffs.push(key);
    }
  }
  return diffs;
}

/**
 * Validates snapshot integrity and ownership for planning.
 */
function validateSnapshotForPlanning(userId: string, snapshot: MigrationSnapshot): { valid: boolean; error?: string; errorType?: 'invalid_snapshot' | 'wrong_owner' } {
  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, error: 'Migration snapshot is null or invalid.', errorType: 'invalid_snapshot' };
  }
  if (snapshot.ownerUserId !== userId.trim()) {
    return { valid: false, error: 'Migration snapshot belongs to a different user account.', errorType: 'wrong_owner' };
  }
  if (snapshot.status !== 'verified') {
    return { valid: false, error: 'Migration snapshot is marked as corrupted or unverified.', errorType: 'invalid_snapshot' };
  }
  return { valid: true };
}

/**
 * Safely parses a raw localStorage string item.
 * Returns parsed object/array, or throws/returns special indicator if malformed.
 */
function parseRawStorageItem(rawItem: { exists: boolean; value: string | null }): { success: true; data: unknown } | { success: false; malformed: boolean } {
  if (!rawItem.exists || rawItem.value === null) {
    return { success: true, data: null };
  }
  try {
    const parsed = JSON.parse(rawItem.value);
    return { success: true, data: parsed };
  } catch {
    return { success: false, malformed: true };
  }
}

/**
 * Computes a deterministic, pure migration plan comparing the immutable pre-migration local snapshot
 * with the currently fetched Supabase cloud data payload.
 */
export function computeMigrationPlan(
  userId: string,
  localSnapshot: MigrationSnapshot,
  cloudSnapshot: UserDataPayload
): MigrationPlanResult {
  if (typeof userId !== 'string' || userId.trim() === '') {
    return { success: false, error: 'Invalid userId provided for migration planning.', errorType: 'wrong_owner' };
  }

  const validation = validateSnapshotForPlanning(userId, localSnapshot);
  if (!validation.valid) {
    return { success: false, error: validation.error!, errorType: validation.errorType! };
  }

  const entries: MigrationPlanEntry[] = [];
  const rawStorage = localSnapshot.rawStorage;

  // Helper to process multi-record entities with independent local and cloud duplicate and missing ID detection
  function processMultiRecordEntity(
    entityType: MigrationEntityType,
    rawStorageItem: { exists: boolean; value: string | null },
    localArray: any[],
    cloudArray: any[]
  ): void {
    const localIdCounts = new Map<string, number>();
    for (const lItem of localArray) {
      const id = lItem && lItem.id !== undefined && lItem.id !== null ? String(lItem.id).trim() : '';
      if (id !== '') {
        localIdCounts.set(id, (localIdCounts.get(id) || 0) + 1);
      }
    }

    const cloudIdCounts = new Map<string, number>();
    for (const cItem of cloudArray) {
      const id = cItem && cItem.id !== undefined && cItem.id !== null ? String(cItem.id).trim() : '';
      if (id !== '') {
        cloudIdCounts.set(id, (cloudIdCounts.get(id) || 0) + 1);
      }
    }

    const cloudMap = new Map<string, any[]>();
    for (const cItem of cloudArray) {
      const id = cItem && cItem.id !== undefined && cItem.id !== null ? String(cItem.id).trim() : '';
      if (id !== '') {
        const list = cloudMap.get(id) || [];
        list.push(cItem);
        cloudMap.set(id, list);
      }
    }

    const seenLocalOccurrence = new Map<string, number>();
    const processedCloudIds = new Set<string>();

    for (let idx = 0; idx < localArray.length; idx++) {
      const lItem = localArray[idx];
      const rawId = lItem && lItem.id !== undefined && lItem.id !== null ? String(lItem.id).trim() : '';

      if (rawId === '') {
        const missingOccurrence = seenLocalOccurrence.get('__missing__') || 0;
        seenLocalOccurrence.set('__missing__', missingOccurrence + 1);
        entries.push({
          entityType,
          classification: 'requires_manual_review',
          reason: `Record ID is missing or empty for ordinary entity in "${entityType}". Requires manual review.`,
          proposedAction: 'skip',
          rawLocalValue: JSON.stringify(lItem),
        });
        continue;
      }

      const localCount = localIdCounts.get(rawId) || 1;
      const cloudCount = cloudIdCounts.get(rawId) || 0;
      const currentOccurrence = seenLocalOccurrence.get(rawId) || 0;
      seenLocalOccurrence.set(rawId, currentOccurrence + 1);

      if (localCount > 1 || cloudCount > 1) {
        const sourceSide = localCount > 1 && cloudCount > 1 ? 'both local and cloud' : localCount > 1 ? 'local' : 'cloud';
        entries.push({
          entityType,
          localId: rawId,
          classification: 'requires_manual_review',
          reason: `Duplicate record ID "${rawId}" detected on ${sourceSide} side for entity type "${entityType}" (local occurrence ${currentOccurrence + 1} of ${localCount}, cloud count ${cloudCount}). Requires manual review to prevent ambiguous matching.`,
          proposedAction: 'skip',
          conflictDetails: {
            localVersion: lItem,
            cloudVersion: cloudMap.get(rawId) || null,
            differingFields: ['id'],
          },
        });
        continue;
      }

      processedCloudIds.add(rawId);
      const cloudList = cloudMap.get(rawId);
      const cItem = cloudList && cloudList.length === 1 ? cloudList[0] : undefined;

      if (!cItem) {
        entries.push({
          entityType,
          localId: rawId,
          classification: 'local_only',
          reason: `Record "${rawId}" exists locally in "${entityType}" but is absent in cloud.`,
          proposedAction: 'migrate_to_cloud',
        });
      } else {
        const differing = getDifferingFields(lItem, cItem);
        if (differing.length === 0) {
          entries.push({
            entityType,
            localId: rawId,
            cloudId: rawId,
            classification: 'identical',
            reason: `Record "${rawId}" in "${entityType}" is identical between local and cloud.`,
            proposedAction: 'skip',
          });
        } else {
          entries.push({
            entityType,
            localId: rawId,
            cloudId: rawId,
            classification: 'conflict',
            reason: `Record "${rawId}" in "${entityType}" differs in fields: ${differing.join(', ')}.`,
            proposedAction: 'prompt_conflict',
            conflictDetails: {
              localVersion: lItem,
              cloudVersion: cItem,
              differingFields: differing,
            },
          });
        }
      }
    }

    const emittedCloudDuplicates = new Set<string>();
    for (const cItem of cloudArray) {
      const cId = cItem && cItem.id !== undefined && cItem.id !== null ? String(cItem.id).trim() : '';
      if (cId === '') continue;

      const cloudCount = cloudIdCounts.get(cId) || 1;
      const localCount = localIdCounts.get(cId) || 0;

      if (cloudCount > 1) {
        if (!emittedCloudDuplicates.has(cId)) {
          emittedCloudDuplicates.add(cId);
          const cloudList = cloudMap.get(cId) || [];
          for (let ci = 0; ci < cloudList.length; ci++) {
            entries.push({
              entityType,
              cloudId: cId,
              classification: 'requires_manual_review',
              reason: `Duplicate record ID "${cId}" detected on cloud side for entity type "${entityType}" (occurrence ${ci + 1} of ${cloudCount}). Requires manual review.`,
              proposedAction: 'skip',
              conflictDetails: {
                localVersion: null,
                cloudVersion: cloudList[ci],
                differingFields: ['id'],
              },
            });
          }
        }
        continue;
      }

      if (!processedCloudIds.has(cId) && localCount === 0) {
        entries.push({
          entityType,
          cloudId: cId,
          classification: 'cloud_only',
          reason: `Record "${cId}" exists in cloud for "${entityType}" but is absent locally.`,
          proposedAction: 'keep_cloud',
        });
      }
    }
  }

  // 1. Wallets
  const walletsRaw = rawStorage['takatrack_wallets'];
  const parsedWallets = parseRawStorageItem(walletsRaw);
  if (!parsedWallets.success) {
    entries.push({
      entityType: 'wallets',
      classification: 'requires_manual_review',
      reason: 'Local wallets storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: walletsRaw.value,
    });
  } else {
    const localWallets: Wallet[] = Array.isArray(parsedWallets.data) ? parsedWallets.data : [];
    const cloudWallets: Wallet[] = cloudSnapshot.wallets || [];
    processMultiRecordEntity('wallets', walletsRaw, localWallets, cloudWallets);
  }

  // 2. Transactions
  const txRaw = rawStorage['takatrack_transactions'];
  const parsedTx = parseRawStorageItem(txRaw);
  if (!parsedTx.success) {
    entries.push({
      entityType: 'transactions',
      classification: 'requires_manual_review',
      reason: 'Local transactions storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: txRaw.value,
    });
  } else {
    const localTx: Transaction[] = Array.isArray(parsedTx.data) ? parsedTx.data : [];
    const cloudTx: Transaction[] = cloudSnapshot.transactions || [];
    processMultiRecordEntity('transactions', txRaw, localTx, cloudTx);
  }

  // 3. Savings Pockets
  const savingsRaw = rawStorage['takatrack_savings'];
  const parsedSavings = parseRawStorageItem(savingsRaw);
  if (!parsedSavings.success) {
    entries.push({
      entityType: 'savingsPockets',
      classification: 'requires_manual_review',
      reason: 'Local savings pockets storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: savingsRaw.value,
    });
  } else {
    const localSavings: SavingsPocket[] = Array.isArray(parsedSavings.data) ? parsedSavings.data : [];
    const cloudSavings: SavingsPocket[] = cloudSnapshot.savingsPockets || [];
    processMultiRecordEntity('savingsPockets', savingsRaw, localSavings, cloudSavings);
  }

  // 4. Allowance Configuration (Singleton)
  const allowanceRaw = rawStorage['takatrack_allowance_config'];
  const parsedAllowance = parseRawStorageItem(allowanceRaw);
  if (!parsedAllowance.success) {
    entries.push({
      entityType: 'allowanceConfig',
      classification: 'requires_manual_review',
      reason: 'Local allowance config storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: allowanceRaw.value,
    });
  } else {
    const localAllowance: AllowanceConfig | null = parsedAllowance.data && typeof parsedAllowance.data === 'object' ? (parsedAllowance.data as AllowanceConfig) : null;
    const cloudAllowance: AllowanceConfig | null = cloudSnapshot.allowanceConfig;

    if (localAllowance && !cloudAllowance) {
      entries.push({
        entityType: 'allowanceConfig',
        classification: 'local_only',
        reason: 'Allowance configuration exists locally but is absent in cloud.',
        proposedAction: 'migrate_to_cloud',
      });
    } else if (!localAllowance && cloudAllowance) {
      entries.push({
        entityType: 'allowanceConfig',
        classification: 'cloud_only',
        reason: 'Allowance configuration exists in cloud but is absent locally.',
        proposedAction: 'keep_cloud',
      });
    } else if (localAllowance && cloudAllowance) {
      const differing = getDifferingFields(localAllowance as any, cloudAllowance as any);
      if (differing.length === 0) {
        entries.push({
          entityType: 'allowanceConfig',
          classification: 'identical',
          reason: 'Allowance configuration is identical between local and cloud.',
          proposedAction: 'skip',
        });
      } else {
        entries.push({
          entityType: 'allowanceConfig',
          classification: 'conflict',
          reason: `Allowance configuration differs in fields: ${differing.join(', ')}.`,
          proposedAction: 'prompt_conflict',
          conflictDetails: {
            localVersion: localAllowance,
            cloudVersion: cloudAllowance,
            differingFields: differing,
          },
        });
      }
    }
  }

  // 5. Reconstructed Allowances
  const reconRaw = rawStorage['takatrack_reconstructed_allowances'];
  const parsedRecon = parseRawStorageItem(reconRaw);
  if (!parsedRecon.success) {
    entries.push({
      entityType: 'reconstructedAllowances',
      classification: 'requires_manual_review',
      reason: 'Local reconstructed allowances storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: reconRaw.value,
    });
  } else {
    const localRecon: ReconstructedAllowanceRecord[] = Array.isArray(parsedRecon.data) ? parsedRecon.data : [];
    const cloudRecon: ReconstructedAllowanceRecord[] = cloudSnapshot.reconstructedAllowances || [];
    processMultiRecordEntity('reconstructedAllowances', reconRaw, localRecon, cloudRecon);
  }

  // 6. Custom Presets
  const presetsRaw = rawStorage['takatrack_custom_expense_presets'];
  const parsedPresets = parseRawStorageItem(presetsRaw);
  if (!parsedPresets.success) {
    entries.push({
      entityType: 'customPresets',
      classification: 'requires_manual_review',
      reason: 'Local custom expense presets storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: presetsRaw.value,
    });
  } else {
    const localPresets: ExpensePreset[] = Array.isArray(parsedPresets.data) ? parsedPresets.data : [];
    const cloudPresets: ExpensePreset[] = cloudSnapshot.customPresets || [];
    processMultiRecordEntity('customPresets', presetsRaw, localPresets, cloudPresets);
  }

  // 7. User Settings (showBalance)
  const settingsRaw = rawStorage['takatrack_show_balance'];
  const parsedSettings = parseRawStorageItem(settingsRaw);
  if (!parsedSettings.success) {
    entries.push({
      entityType: 'userSettings',
      classification: 'requires_manual_review',
      reason: 'Local user settings storage contains malformed JSON.',
      proposedAction: 'skip',
      rawLocalValue: settingsRaw.value,
    });
  } else {
    const localShowBalance = parsedSettings.data !== null && parsedSettings.data !== undefined ? Boolean(parsedSettings.data) : null;
    const cloudShowBalance = cloudSnapshot.userSettings ? cloudSnapshot.userSettings.showBalance : null;

    if (localShowBalance !== null && cloudShowBalance === null) {
      entries.push({
        entityType: 'userSettings',
        classification: 'local_only',
        reason: 'User settings (showBalance) exists locally but is absent in cloud.',
        proposedAction: 'migrate_to_cloud',
      });
    } else if (localShowBalance === null && cloudShowBalance !== null) {
      entries.push({
        entityType: 'userSettings',
        classification: 'cloud_only',
        reason: 'User settings (showBalance) exists in cloud but is absent locally.',
        proposedAction: 'keep_cloud',
      });
    } else if (localShowBalance !== null && cloudShowBalance !== null) {
      if (localShowBalance === cloudShowBalance) {
        entries.push({
          entityType: 'userSettings',
          classification: 'identical',
          reason: 'User settings (showBalance) is identical between local and cloud.',
          proposedAction: 'skip',
        });
      } else {
        entries.push({
          entityType: 'userSettings',
          classification: 'conflict',
          reason: `User settings showBalance differs (local: ${localShowBalance}, cloud: ${cloudShowBalance}).`,
          proposedAction: 'prompt_conflict',
          conflictDetails: {
            localVersion: { showBalance: localShowBalance },
            cloudVersion: { showBalance: cloudShowBalance },
            differingFields: ['showBalance'],
          },
        });
      }
    }
  }

  return { success: true, entries };
}
