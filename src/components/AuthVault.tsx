
'use client';

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import Logo from './Logo';
import {
  registerUserVault,
  verifySignInCredentials,
  resetPasswordWithRecoveryKey,
  createActiveSession,
  validatePasswordStrength,
  decryptSavedRecoveryKey,
  getAllVaults,
  UserVault,
} from '@/lib/cryptoVault';
import {
  recordFailedAttempt,
  getRemainingLockoutSeconds,
  clearFailedCounterOnSuccess,
  SecurityLogEntry,
} from '@/lib/securitySentinel';
import { logAppOperation } from '@/lib/appOpsLogger';
import {
  sendEmailOtp,
  verifyEmailOtp,
  registerAndCheckDevice,
  trustCurrentDevice,
  isSupabaseConfigured,
} from '@/lib/supabaseCloud';
 
interface AuthVaultProps {
  initialMode?: 'signin' | 'signup';
  onAuthenticated: (vault: UserVault, alerts: SecurityLogEntry[]) => void;
  onBackToLanding?: () => void;
}

export default function AuthVault({
  initialMode = 'signin',
  onAuthenticated,
  onBackToLanding,
}: AuthVaultProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
const [otpChallenge, setOtpChallenge] = useState<{
    reason: 'signup' | 'new_device';
    vault: UserVault;
    recoveryKey?: string;
    unreadAlerts: SecurityLogEntry[];
    deviceLabel: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpResentBanner, setOtpResentBanner] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentinelBanner, setSentinelBanner] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState<string | null>(null);
  const [pendingVault, setPendingVault] = useState<UserVault | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    const vaults = getAllVaults();
    const emails = Object.keys(vaults);
    if (emails.length === 1 && !email) {
      setEmail(emails[0]);
    }
  }, [email]);

  useEffect(() => {
    if (!email) return;
    const check = () => {
      const rem = getRemainingLockoutSeconds(email);
      setLockoutSeconds(rem);
    };
    check();
    const interval = setInterval(check, 1000);
    return () => clearInterval(interval);
  }, [email, sentinelBanner]);

  const strength = validatePasswordStrength(password);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSentinelBanner(null);
    setLoading(true);
    try {
      const { vault, plainRecoveryKey } = await registerUserVault(fullName, email, password);
      logAppOperation({
        category: 'USER_SIGNUP',
        actorEmail: vault.email,
        detail: `New user registered: ${vault.fullName} (${vault.email}) [${vault.plan.toUpperCase()}]`,
      });
        const { deviceLabel } = await registerAndCheckDevice(vault.email);
   if (isSupabaseConfigured()) {
     const otpRes = await sendEmailOtp(vault.email);
     if (!otpRes.ok) {
       throw new Error(otpRes.error || 'Could not send 6-digit verification code.');
     }
      if (otpRes.skipped) {
       await trustCurrentDevice(vault.email);
       setPendingVault(vault);
       setIssuedRecoveryKey(plainRecoveryKey);
       return;
     } 
     setOtpCode('');
     setOtpResentBanner(null);
     setOtpChallenge({
       reason: 'signup',
       vault,
       recoveryKey: plainRecoveryKey,
       unreadAlerts: [],
       deviceLabel,
     });
   } else {
     await trustCurrentDevice(vault.email);
     setPendingVault(vault);
     setIssuedRecoveryKey(plainRecoveryKey);
   }

    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const remainingLock = getRemainingLockoutSeconds(email);
    if (remainingLock > 0) {
      setLockoutSeconds(remainingLock);
      return;
    }

    setLoading(true);
    try {
      const vault = await verifySignInCredentials(email, password);
      if (!vault) {
        const result = await recordFailedAttempt(email, 'WRONG_PASSWORD');
        setSentinelBanner(result.warningMessage);
        if (result.isLocked) {
          setLockoutSeconds(result.lockoutSeconds);
        }
        setLoading(false);
        return;
      }

       const unreadAlerts = clearFailedCounterOnSuccess(vault.email);
   const { isNewOrUntrusted, deviceLabel } = await registerAndCheckDevice(vault.email);
   if (isSupabaseConfigured() && isNewOrUntrusted) {
     const otpRes = await sendEmailOtp(vault.email);
     if (!otpRes.ok) {
       throw new Error(otpRes.error || 'Could not send 6-digit new-device verification code.');
     }
      if (otpRes.skipped) {
       await trustCurrentDevice(vault.email);
       createActiveSession(vault.email);
       onAuthenticated(vault, unreadAlerts);
       return;
     }

     logAppOperation({
       category: 'USER_SIGNIN',
       actorEmail: vault.email,
       detail: `New device sign-in detected (${deviceLabel}) — 6-digit OTP sent to ${vault.email}`,
     });
     setOtpCode('');
     setOtpResentBanner(null);
     setOtpChallenge({
       reason: 'new_device',
       vault,
       unreadAlerts,
       deviceLabel,
     });
     return;
   }

   createActiveSession(vault.email);
   logAppOperation({
     category: 'USER_SIGNIN',
     actorEmail: vault.email,
     detail: `User signed in: ${vault.fullName} (${vault.email}) on ${deviceLabel}`,
   });
   onAuthenticated(vault, unreadAlerts);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const remainingLock = getRemainingLockoutSeconds(email);
    if (remainingLock > 0) {
      setLockoutSeconds(remainingLock);
      return;
    }

    setLoading(true);
    try {
      const result = await resetPasswordWithRecoveryKey(email, recoveryKeyInput, password);
      if (!result) {
        const sentinelRes = await recordFailedAttempt(email, 'WRONG_RECOVERY_KEY');
        setSentinelBanner(sentinelRes.warningMessage);
        if (sentinelRes.isLocked) {
          setLockoutSeconds(sentinelRes.lockoutSeconds);
        }
        setLoading(false);
        return;
      }

      clearFailedCounterOnSuccess(result.vault.email);
      setPendingVault(result.vault);
      setIssuedRecoveryKey(result.newPlainRecoveryKey);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecoveryKey = () => {
    if (!issuedRecoveryKey) return;
    navigator.clipboard.writeText(issuedRecoveryKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleDownloadRecoveryKey = () => {
    if (!issuedRecoveryKey || !pendingVault) return;
    const content = `ASCENDAI VAULT RECOVERY KEY\nAccount: ${pendingVault.email}\nName: ${pendingVault.fullName}\nRecovery Key: ${issuedRecoveryKey}\n\nKeep this file safe. Also stored encrypted inside your in-app Profile Key Locker.`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AscendAI-Recovery-Key-${pendingVault.email}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEnterWorkspaceAfterKeySave = () => {
    if (!pendingVault) return;
    createActiveSession(pendingVault.email);
    onAuthenticated(pendingVault, []);
  };
const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const check = await verifyEmailOtp(otpChallenge.vault.email, otpCode);
      if (!check.ok) {
        setErrorMsg(check.error || 'Invalid 6-digit verification code.');
        return;
      }
      await trustCurrentDevice(otpChallenge.vault.email);
      const challenge = otpChallenge;
      setOtpChallenge(null);
      setOtpCode('');

      if (challenge.reason === 'signup' && challenge.recoveryKey) {
        setPendingVault(challenge.vault);
        setIssuedRecoveryKey(challenge.recoveryKey);
      } else {
        createActiveSession(challenge.vault.email);
        logAppOperation({
          category: 'USER_SIGNIN',
          actorEmail: challenge.vault.email,
          detail: `New device verified & trusted: ${challenge.deviceLabel}`,
        });
        onAuthenticated(challenge.vault, challenge.unreadAlerts);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallenge) return;
    setErrorMsg(null);
    setOtpResentBanner(null);
    setLoading(true);
    try {
      const res = await sendEmailOtp(otpChallenge.vault.email);
      if (!res.ok) {
        setErrorMsg(res.error || 'Failed to resend code.');
      } else {
        setOtpResentBanner(`A fresh 6-digit code was sent to ${otpChallenge.vault.email}.`);
      }
    } finally {
      setLoading(false);
    }
  };

  if (otpChallenge) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#09090b] p-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-zinc-950 p-6 shadow-2xl">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold">
                {otpChallenge.reason === 'signup'
                  ? 'Verify Your Email Address'
                  : 'New Device Security Check'}
              </h2>
              <p className="text-xs text-zinc-400">Device: {otpChallenge.deviceLabel}</p>
            </div>
          </div>

          <p className="mb-4 text-sm text-zinc-300">
            {otpChallenge.reason === 'signup'
              ? 'We sent a 6-digit verification code to '
              : 'Unrecognized device detected. We sent a 6-digit security code to '}
            <strong className="text-white">{otpChallenge.vault.email}</strong>.
          </p>

          {errorMsg && (
            <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {otpResentBanner && (
            <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              {otpResentBanner}
            </div>
          )}

          <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                Enter 6-Digit Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] text-white outline-none focus:border-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="w-full rounded-xl bg-amber-500 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Trust This Device'}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs">
            <button
              type="button"
              disabled={loading}
              onClick={handleResendOtp}
              className="text-amber-400 hover:underline disabled:opacity-50"
            >
              Resend 6-digit code
            </button>
            <button
              type="button"
              onClick={() => {
                setOtpChallenge(null);
                setOtpCode('');
                setErrorMsg(null);
              }}
              className="text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (issuedRecoveryKey && pendingVault) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#09090B] p-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-emerald-500/40 bg-zinc-950 p-6 shadow-2xl">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Vault Recovery Key Issued</h2>
              <p className="text-xs text-zinc-400">Saved in your encrypted in-app locker + backup below</p>
            </div>
          </div>

          <p className="mb-4 text-sm text-zinc-300">
            Your vault for <strong className="text-white">{pendingVault.email}</strong> is encrypted with PBKDF2-SHA256. Save this key for cross-device recovery:
          </p>

          <div className="mb-4 flex items-center justify-between rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 font-mono text-base font-bold tracking-wider text-cyan-300">
            <span>{issuedRecoveryKey}</span>
            <button
              type="button"
              onClick={handleCopyRecoveryKey}
              className="rounded-lg bg-zinc-800 p-2 text-zinc-300 hover:text-white"
              title="Copy Recovery Key"
            >
              {copiedKey ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadRecoveryKey}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-800"
          >
            <Download className="h-4 w-4" />
            Download Recovery Key (.txt)
          </button>

          <button
            type="button"
            onClick={handleEnterWorkspaceAfterKeySave}
            className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-3 text-sm font-bold text-white shadow-lg transition hover:opacity-95"
          >
            Continue to AscendAI Workspace →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#09090B] p-4 text-white">
      <div className="w-full max-w-md">
        {onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to AscendAI Overview
          </button>
        )}

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-6 shadow-2xl sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo size="md" />
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] font-semibold text-violet-300">
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
              AI Security Sentinel Active • PBKDF2 Encrypted
            </div>
          </div>
       {mode !== 'reset' && (
            <div className="mb-6 grid grid-cols-2 rounded-xl border border-zinc-800 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSentinelBanner(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'signin'
                      ? 'bg-cyan-500 text-zinc-950 font-bold shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setSentinelBanner(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Create Vault
              </button>
            </div>
          )}

          {sentinelBanner && (
            <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-400">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                AI Security Sentinel Detection
              </div>
              <p>{sentinelBanner}</p>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {lockoutSeconds > 0 && (
            <div className="mb-4 rounded-xl border border-red-500/50 bg-red-950/50 p-3.5 text-center text-xs text-red-200">
              <Lock className="mx-auto mb-1 h-5 w-5 text-red-400" />
              <strong>Vault Locked by AI Sentinel</strong>
              <p className="mt-1">Try again in {lockoutSeconds} seconds or use Forgot Password.</p>
            </div>
          )}

          <form
            onSubmit={
              mode === 'signup'
                ? handleSignUp
                : mode === 'reset'
                ? handlePasswordReset
                : handleSignIn
            }
            className="space-y-4"
          >
            {mode === 'signup' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
              />
            </div>

            {mode === 'reset' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-300">
                    12-Character Vault Recovery Key
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      const vaults = getAllVaults();
                      const targetVault = vaults[email.trim().toLowerCase()];
                      if (!targetVault) {
                        setErrorMsg('Enter your registered email first to check for a saved key.');
                        return;
                      }
                      const savedPlain = await decryptSavedRecoveryKey(targetVault);
                      if (savedPlain) {
                        setRecoveryKeyInput(savedPlain);
                        setErrorMsg(null);
                      } else {
                        setErrorMsg('No saved key found on this device — paste your backup key.');
                      }
                    }}
                    className="text-xs font-semibold text-amber-300 hover:underline"
                  >
                    🔑 Auto-Fill Saved Key
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={recoveryKeyInput}
                  onChange={(e) => setRecoveryKeyInput(e.target.value)}
                  placeholder="ASC-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 font-mono text-base uppercase text-cyan-300 placeholder-zinc-600 focus:border-cyan-500 focus:outline-none sm:text-sm"
                />
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-300">
                  {mode === 'reset' ? 'New Strict Password' : 'Password'}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMsg(null);
                      setSentinelBanner(null);
                    }}
                    className="text-xs font-medium text-cyan-400 hover:underline"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 pr-10 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {(mode === 'signup' || mode === 'reset') && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3 text-[11px]">
                <div className={`flex items-center gap-1.5 ${strength.rules.minLength ? 'text-emerald-400' : 'text-zinc-500'}`}>
                  {strength.rules.minLength ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                  10+ Characters
                </div>
                <div className={`flex items-center gap-1.5 ${strength.rules.hasUppercase ? 'text-emerald-400' : 'text-zinc-500'}`}>
                  {strength.rules.hasUppercase ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                  1 Uppercase (A-Z)
                </div>
                <div className={`flex items-center gap-1.5 ${strength.rules.hasNumber ? 'text-emerald-400' : 'text-zinc-500'}`}>
                  {strength.rules.hasNumber ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                  1 Number (0-9)
                </div>
                <div className={`flex items-center gap-1.5 ${strength.rules.hasSymbol ? 'text-emerald-400' : 'text-zinc-500'}`}>
                  {strength.rules.hasSymbol ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                  1 Symbol (!@#$%)
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                loading ||
                lockoutSeconds > 0 ||
                ((mode === 'signup' || mode === 'reset') && !strength.isValid)
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-3 text-sm font-bold text-white shadow-lg transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading && <RefreshCw className="h-4 w-4 animate-spin" />}
              {mode === 'signup'
                ? 'Create Encrypted Vault'
                : mode === 'reset'
                ? 'Verify Key & Reset Password'
                : 'Unlock AscendAI Vault'}
            </button>
         {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setSentinelBanner(null);
                }}
                className="w-full text-center text-xs font-medium text-zinc-400 hover:text-white"
              >
                ← Return to Sign In
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

 


 

          
 
