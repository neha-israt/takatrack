/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './lib/supabase';
import { AuthScreen } from './components/AuthScreen';
import { AuthenticatedDashboard } from './components/AuthenticatedDashboard';
import { Session } from '@supabase/supabase-js';
import { Loader2, ShieldAlert, AlertTriangle, RefreshCw, LogOut, CheckCircle2 } from 'lucide-react';
import {
  getLocalDataOwnershipState,
  readLocalDataOwner,
  claimLocalDataOwnership,
  hasExistingLocalFinancialData,
} from './utils/ownershipUtils';
import { fetchUserData, UserDataPayload } from './services/supabaseService';
import { createOrVerifyMigrationSnapshot } from './utils/migrationSnapshot';
import { computeMigrationPlan } from './utils/migrationPlanner';

type AppInitState =
  | 'loading_session'
  | 'auth_required'
  | 'password_recovery_required'
  | 'checking_ownership'
  | 'ownership_claim_required'
  | 'ownership_conflict'
  | 'ownership_recovery_required'
  | 'loading_cloud_data'
  | 'migration_pending'
  | 'initialization_error'
  | 'ready';

function isCloudEmptyHelper(data: UserDataPayload | null): boolean {
  if (!data) return true;
  return (
    (!data.wallets || data.wallets.length === 0) &&
    (!data.transactions || data.transactions.length === 0) &&
    (!data.savingsPockets || data.savingsPockets.length === 0) &&
    !data.allowanceConfig &&
    (!data.reconstructedAllowances || data.reconstructedAllowances.length === 0) &&
    (!data.customPresets || data.customPresets.length === 0)
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [initState, setInitState] = useState<AppInitState>('loading_session');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [cloudData, setCloudData] = useState<UserDataPayload | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const seqIdRef = useRef<number>(0);
  const sessionResolvedRef = useRef<boolean>(false);

  useEffect(() => {
    let mounted = true;

    // 1. Register auth state change listener with synchronous state update and deferred user session handling
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (!mounted) return;
      sessionResolvedRef.current = true;
      seqIdRef.current += 1;
      const eventSeq = seqIdRef.current;
      setSession(currentSession);

      if (!currentSession) {
        setInitState('auth_required');
        setCloudData(null);
        setErrorMessage(null);
        setIsProcessing(false);
      } else if (event === 'PASSWORD_RECOVERY') {
        setCloudData(null);
        setInitState('password_recovery_required');
        setErrorMessage(null);
        setIsProcessing(false);
      } else {
        setCloudData(null);
        // Defer handleUserSession until after the auth callback has returned
        setTimeout(() => {
          if (!mounted) return;
          if (eventSeq !== seqIdRef.current) return; // Discard if superseded
          handleUserSession(currentSession, eventSeq);
        }, 0);
      }
    });

    // 2. Get initial session with explicit error handling & stale-error ignore if already resolved
    supabase.auth.getSession()
      .then(({ data: { session: currentSession }, error }) => {
        if (!mounted) return;
        if (error) {
          if (sessionResolvedRef.current) {
            return;
          }
          setInitState('initialization_error');
          setCloudData(null);
          setErrorMessage(error.message || 'Failed to retrieve Supabase session.');
          return;
        }

        if (!sessionResolvedRef.current) {
          sessionResolvedRef.current = true;
          seqIdRef.current += 1;
          const initialSeq = seqIdRef.current;
          setSession(currentSession);
          if (!currentSession) {
            setInitState('auth_required');
            setCloudData(null);
          } else {
            setCloudData(null);
            setTimeout(() => {
              if (!mounted) return;
              if (initialSeq !== seqIdRef.current) return;
              handleUserSession(currentSession, initialSeq);
            }, 0);
          }
        }
      })
      .catch((err) => {
        if (!mounted) return;
        if (sessionResolvedRef.current) {
          return;
        }
        setInitState('initialization_error');
        setCloudData(null);
        setErrorMessage(err?.message || 'Failed to retrieve Supabase session.');
      });

    return () => {
      mounted = false;
      seqIdRef.current += 1; // Invalidate pending async work on unmount
      subscription.unsubscribe();
    };
  }, []);

  const handleUserSession = async (currentSession: Session, passedSeq?: number) => {
    const currentSeq = passedSeq !== undefined ? passedSeq : ++seqIdRef.current;
    if (currentSeq !== seqIdRef.current) return;

    setInitState('checking_ownership');
    setErrorMessage(null);
    setCloudData(null);

    try {
      // 1. Validate candidate session remotely before any local ownership check
      const { data: { user }, error } = await supabase.auth.getUser();

      if (currentSeq !== seqIdRef.current) return; // Stale request guard

      if (error || !user) {
        const status = (error as any)?.status;
        const msg = error?.message?.toLowerCase() || '';
        const isConfirmedInvalid =
          status === 401 ||
          msg.includes('jwt expired') ||
          msg.includes('invalid jwt') ||
          msg.includes('user from sub claim') ||
          msg.includes('not found') ||
          msg.includes('no authenticated user');

        if (isConfirmedInvalid) {
          // Confirmed invalid auth: local sign out cleanup and return to auth required
          seqIdRef.current += 1;
          setSession(null);
          setInitState('auth_required');
          setCloudData(null);
          setErrorMessage('Your session has expired or is no longer valid. Please sign in again.');
          try {
            await supabase.auth.signOut({ scope: 'local' });
          } catch (signOutErr) {
            // Ignore local signout error
          }
          return;
        } else {
          // Ambiguous 403, network failure, timeout, server error -> retryable initialization error
          setInitState('initialization_error');
          setCloudData(null);
          setErrorMessage(error?.message || 'Failed to connect or verify session with Supabase cloud.');
          return;
        }
      }

      const userId = user.id;
      const ownershipState = getLocalDataOwnershipState(userId);

      if (currentSeq !== seqIdRef.current) return; // Stale request guard

      if (ownershipState === 'unclaimed') {
        let hasLocalData = false;
        try {
          hasLocalData = hasExistingLocalFinancialData();
        } catch (err) {
          if (currentSeq !== seqIdRef.current) return;
          setInitState('ownership_recovery_required');
          setCloudData(null);
          setErrorMessage('Error inspecting local financial storage. The data may be malformed or inaccessible.');
          return;
        }

        if (currentSeq !== seqIdRef.current) return;

        if (hasLocalData) {
          setInitState('ownership_claim_required');
          setCloudData(null);
          return;
        } else {
          loadCloudData(currentSession, userId, currentSeq);
          return;
        }
      } else if (ownershipState === 'owner') {
        loadCloudData(currentSession, userId, currentSeq);
        return;
      } else if (ownershipState === 'other_user') {
        setInitState('ownership_conflict');
        setCloudData(null);
        return;
      } else {
        setInitState('ownership_recovery_required');
        setCloudData(null);
        setErrorMessage('Local data ownership marker is corrupted or inaccessible.');
        return;
      }
    } catch (err: any) {
      if (currentSeq !== seqIdRef.current) return;
      setInitState('initialization_error');
      setCloudData(null);
      setErrorMessage(err?.message || 'An unexpected error occurred during session validation.');
    }
  };

  const loadCloudData = async (currentSession: Session, userId: string, currentSeq: number) => {
    if (currentSeq !== seqIdRef.current) return;
    setInitState('loading_cloud_data');
    setErrorMessage(null);
    setCloudData(null);

    try {
      let hasLocal = false;
      try {
        hasLocal = hasExistingLocalFinancialData();
      } catch (err: any) {
        if (currentSeq !== seqIdRef.current) return;
        setInitState('ownership_recovery_required');
        setCloudData(null);
        setErrorMessage('Error inspecting local financial storage. The data may be malformed or inaccessible.');
        return;
      }

      if (currentSeq !== seqIdRef.current) return;

      const snapshotResult = createOrVerifyMigrationSnapshot(userId);
      if (!snapshotResult.success) {
        if (currentSeq !== seqIdRef.current) return;
        setInitState('initialization_error');
        setCloudData(null);
        setErrorMessage(snapshotResult.error || 'Failed to create or verify pre-migration local snapshot.');
        return;
      }

      if (currentSeq !== seqIdRef.current) return;

      const data = await fetchUserData(userId);

      if (currentSeq !== seqIdRef.current) return;

      if (hasLocal && !isCloudEmptyHelper(data)) {
        const planResult = computeMigrationPlan(userId, snapshotResult.snapshot, data);
        if (planResult.success) {
          const hasReviewItems = planResult.entries.some(
            (e) =>
              e.classification === 'conflict' ||
              e.classification === 'requires_manual_review' ||
              e.classification === 'local_only'
          );
          if (hasReviewItems) {
            setInitState('migration_pending');
            setCloudData(data);
            return;
          }
        }
      }

      setCloudData(data);
      setInitState('ready');
    } catch (err: any) {
      if (currentSeq !== seqIdRef.current) return;
      setCloudData(null);
      setInitState('initialization_error');
      setErrorMessage(err?.message || 'Failed to connect or retrieve data from Supabase cloud.');
    }
  };

  const handleClaimOwnership = async () => {
    if (!session || isProcessing) return;
    setIsProcessing(true);
    setErrorMessage(null);
    setCloudData(null);
    const currentSeq = ++seqIdRef.current;

    try {
      claimLocalDataOwnership(session.user.id);
      if (currentSeq !== seqIdRef.current) return;
      setIsProcessing(false);
      loadCloudData(session, session.user.id, currentSeq);
    } catch (err: any) {
      if (currentSeq !== seqIdRef.current) return;
      setIsProcessing(false);
      setErrorMessage(err?.message || 'Failed to claim local financial ownership.');
    }
  };

  const handleRetry = () => {
    if (session) {
      handleUserSession(session);
    }
  };

  const handleSignOut = async () => {
    // 1. Immediately increment sequence ID to invalidate pending async work
    seqIdRef.current += 1;
    // 2. Immediately clear session, cloudData, and move to auth_required, keeping dashboard unmounted
    setSession(null);
    setInitState('auth_required');
    setCloudData(null);
    setErrorMessage(null);
    setIsProcessing(false);

    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setErrorMessage(error.message || 'Failed to sign out cleanly.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to sign out cleanly.');
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordLoading) return;
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPassword || !confirmPassword) {
      setPasswordError('Please fill in both password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setPasswordLoading(true);
    const currentSeq = ++seqIdRef.current;

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (currentSeq !== seqIdRef.current) return;
      if (error) throw error;

      setPasswordSuccess('Password updated successfully! Loading your dashboard...');
      setTimeout(() => {
        if (currentSeq !== seqIdRef.current) return;
        if (session) {
          handleUserSession(session, currentSeq);
        }
      }, 1500);
    } catch (err: any) {
      if (currentSeq !== seqIdRef.current) return;
      setPasswordError(err?.message || 'Failed to update password. Please try again.');
    } finally {
      if (currentSeq === seqIdRef.current) {
        setPasswordLoading(false);
      }
    }
  };

  // Render States
  if (initState === 'loading_session' || initState === 'checking_ownership' || initState === 'loading_cloud_data') {
    const loadingText =
      initState === 'loading_session'
        ? 'Restoring TakaTrack Session...'
        : initState === 'checking_ownership'
        ? 'Verifying Local Data Ownership...'
        : 'Connecting to Supabase Cloud...';

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#059669] flex items-center justify-center shadow-sm">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
            {loadingText}
          </span>
        </div>
      </div>
    );
  }

  if (initState === 'password_recovery_required') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 sm:p-8 shadow-xl border border-slate-100">
          <div className="mb-6 pb-4 border-b border-slate-100">
            <h2 className="text-xl font-bold text-slate-900">Set New Password</h2>
            <p className="text-xs text-slate-500 mt-1">
              Please enter your new password below to secure your TakaTrack account.
            </p>
          </div>

          {passwordError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-2.5 text-xs text-red-700 animate-in fade-in">
              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-2.5 text-xs text-emerald-800 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                New Password
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669] transition-all"
                  required
                  minLength={6}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#059669] transition-all"
                  required
                  minLength={6}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={passwordLoading || !!passwordSuccess}
              className="w-full h-12 text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] rounded-xl shadow-md shadow-[#059669]/25 transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
            >
              {passwordLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Update Password</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (initState === 'auth_required' || !session) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        {errorMessage && (
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-red-100 mb-4 text-center animate-in fade-in">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto mb-3 shadow-sm">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">Sign-Out Notice</h3>
            <p className="text-xs text-slate-600 mb-4">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all"
            >
              Continue to Login
            </button>
          </div>
        )}
        <AuthScreen />
      </div>
    );
  }

  if (initState === 'ownership_claim_required') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 sm:p-8 shadow-xl border border-slate-100 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-[#059669] flex items-center justify-center mx-auto mb-4 shadow-sm">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mb-2">
            Claim Existing Local Financial Data
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
            We detected existing financial records stored on this browser. Claiming associates these records with your currently authenticated account ({session.user.email}).
          </p>

          {errorMessage && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 text-left">
              {errorMessage}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleClaimOwnership}
              disabled={isProcessing}
              className="w-full h-11 bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isProcessing && <Loader2 className="w-4 h-4 animate-spin" />}
              Claim & Sync to Cloud
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full h-11 text-slate-500 hover:text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (initState === 'ownership_conflict') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 sm:p-8 shadow-xl border border-slate-100 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mb-2">
            Ownership Conflict
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
            The local financial records on this browser belong to another user account. For your security and data privacy, you cannot access or claim another user's local dataset.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (initState === 'migration_pending') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 sm:p-8 shadow-xl border border-amber-100 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mb-2">
            Migration Review Required
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
            We detected existing local financial records and cloud records that require review. To prevent data loss or overwriting, automatic cloud precedence is blocked. Your local records remain preserved.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out / Return
          </button>
        </div>
      </div>
    );
  }

  if (initState === 'ownership_recovery_required' || initState === 'initialization_error') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-7 sm:p-8 shadow-xl border border-slate-100 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight mb-2">
            Initialization Error
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mb-4 leading-relaxed">
            {errorMessage || 'An error occurred while initializing your TakaTrack session.'}
          </p>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleRetry}
              className="w-full h-11 bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Initialization
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (initState !== 'ready') {
    return null;
  }

  return (
    <AuthenticatedDashboard
      key={session.user.id}
      user={session.user}
      onSignOut={handleSignOut}
      initialCloudData={cloudData}
    />
  );
}
