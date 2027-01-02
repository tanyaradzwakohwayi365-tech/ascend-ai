
'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Crown,
  Lock,
  ShieldAlert,
  Users,
  DollarSign,
  Sliders,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  RefreshCw,
  Cpu,
  Send,
  Loader2,
  RotateCcw,
  Download,
  AlertTriangle,
  Activity,
  Sparkles,
} from 'lucide-react';
import {
  UserVault,
  deriveKeyHash,
  getAllVaults,
  updateUserVault,
  deleteUserVaultAccount,
  setUserBanStatus,
  PlanTier,
} from '@/lib/cryptoVault';
import { recordFailedAttempt, getRemainingLockoutSeconds } from '@/lib/securitySentinel';
import {
  getLiveAppConfig,
  saveLiveAppConfig,
  resetLiveAppConfig,
  LiveAppConfig,
} from '@/lib/appConfigStore';
import { logAppOperation, getDailyOperationsSummary, DailyOpEvent } from '@/lib/appOpsLogger';
import {
  getAllAbuseIncidents,
  clearAbuseIncidentsForUser,
  UserAbuseIncident,
} from '@/lib/abuseMonitor';
import {
  fetchAllCloudUsers,
  fetchPendingUpgrades,
  resolveCloudUpgrade,
  syncUserToCloud,
  CloudUpgradeRecord,
} from '@/lib/supabaseCloud';

interface FounderDashboardModalProps {
  vault: UserVault;
  onClose: () => void;
  onVaultChange: (updated: UserVault) => void;
}

type AdminTab = 'overview' | 'users' | 'revenue' | 'live-updates' | 'abuse' | 'ai-engines';

export default function FounderDashboardModal({
  vault,
  onClose,
  onVaultChange,
}: FounderDashboardModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [config, setConfig] = useState<LiveAppConfig>(() => getLiveAppConfig());
  const [allVaults, setAllVaults] = useState<UserVault[]>(() => Object.values(getAllVaults()));
  const [opsSummary, setOpsSummary] = useState(() => getDailyOperationsSummary());
  const [abuseIncidents, setAbuseIncidents] = useState<UserAbuseIncident[]>(() =>
    getAllAbuseIncidents()
  );
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const [revLabel, setRevLabel] = useState('');
  const [revAmount, setRevAmount] = useState('12');
  const [revTier, setRevTier] = useState<'monthly' | 'yearly' | 'founder'>('monthly');

  const [aiEngineChoice, setAiEngineChoice] = useState<'founder-analyst' | 'founder-updater'>(
    'founder-updater'
  );
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [aiRunning, setAiRunning] = useState(false);

  const [abuseAiReport, setAbuseAiReport] = useState('');
  const [investigatingAbuse, setInvestigatingAbuse] = useState(false);

  const triggerToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2500);
  };
 const [cloudUpgrades, setCloudUpgrades] = useState<CloudUpgradeRecord[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);

  const syncCloudDashboardData = async () => {
     setLoadingCloud(true);
    let localQueue: typeof cloudUpgrades = [];
    try {
      localQueue = JSON.parse(localStorage.getItem('ascend_local_upgrade_requests') || '[]');
    } catch {
      localQueue = [];
    }
    if (localQueue.length > 0) {
      setCloudUpgrades(localQueue);
    }

    try {
      const [cloudUsers, upgrades] = await Promise.all([fetchAllCloudUsers(), fetchPendingUpgrades()]);
      setCloudUpgrades([...localQueue, ...upgrades]);

      if (cloudUsers.length > 0) {
        const localMap: Record<string, UserVault> = { ...getAllVaults() };
        for (const cu of cloudUsers) {
          const payload = cu.vault_payload as unknown as UserVault | undefined;
          if (payload && payload.email) {
            localMap[cu.email] = {
              ...payload,
              plan: (cu.plan as PlanTier) || payload.plan,
              creditsRemaining:
                typeof cu.credits === 'number' ? cu.credits : payload.creditsRemaining,
              isBanned: Boolean(cu.is_banned),
            };
          }
        }
        setAllVaults(Object.values(localMap));
      }
    } finally {
      setLoadingCloud(false);
    }
  };

  useEffect(() => {
    if (unlocked) {
      void syncCloudDashboardData();
    }
  }, [unlocked]);

  const handleResolveUpgrade = async (
    req: CloudUpgradeRecord,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    const ok = await resolveCloudUpgrade(req.id, decision);
    if (!ok) {
      triggerToast('Cloud error updating request.');
      return;
    }
    if (decision === 'APPROVED') {
      const tierRaw = req.plan_requested.toLowerCase();
      const targetPlan: PlanTier =
        tierRaw === 'monthly' || tierRaw === 'yearly' || tierRaw === 'founder'
          ? tierRaw
          : 'monthly';

      const existing = allVaults.find(
        (v) => v.email.toLowerCase() === req.user_email.toLowerCase()
      );
       const durationMs =
        targetPlan === 'monthly'
          ? 30 * 24 * 60 * 60 * 1000
          : targetPlan === 'yearly'
          ? 365 * 24 * 60 * 60 * 1000
          : undefined;
      const planExpiresAt = durationMs ? Date.now() + durationMs : undefined;

      if (existing) {
        const upgraded: UserVault = {
          ...existing,
          plan: targetPlan,
          creditsRemaining: 999999,
          planExpiresAt,
        };
        updateUserVault(upgraded);
        if (upgraded.email === vault.email) {
          onVaultChange(upgraded);
        }
      } else {
        await syncUserToCloud({
          email: req.user_email,
          name: req.user_email.split('@')[0],
          password_hash: '',
          plan: targetPlan,
          credits: 999999,
          is_banned: false,
          vault_payload: { planExpiresAt },
        });
      }
      triggerToast(`Approved ${req.user_email} → ${targetPlan.toUpperCase()}!`);
    } else {
      triggerToast(`Rejected upgrade request for ${req.user_email}.`);
    }
    await syncCloudDashboardData();
  };

  const syncAllDashboardData = () => {
    const latestMap = getAllVaults();
    setAllVaults(Object.values(latestMap));
    setOpsSummary(getDailyOperationsSummary());
    setAbuseIncidents(getAllAbuseIncidents());
    if (latestMap[vault.email]) onVaultChange(latestMap[vault.email]);
  };

  const recordFounderOp = (
    category: DailyOpEvent['category'],
    detail: string,
    revenueDeltaUsd?: number
  ) => {
    logAppOperation({ category, actorEmail: vault.email, detail, revenueDeltaUsd });
    syncAllDashboardData();
  };

  const handleVerifyFounderPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const remaining = getRemainingLockoutSeconds(vault.email);
    if (remaining > 0) {
      setErrorBanner(`AI Sentinel Lockout active. Retry in ${remaining}s.`);
      return;
    }
    setVerifying(true);
    try {
      const candidateHash = await deriveKeyHash(passcode, vault.passwordSalt);
      if (candidateHash !== vault.passwordHash) {
        const res = await recordFailedAttempt(vault.email, 'WRONG_PASSWORD');
        setErrorBanner(res.warningMessage);
        return;
      }
      setUnlocked(true);
      setPasscode('');
      recordFounderOp('USER_SIGNIN', 'Founder unlocked Executive Command Center');
    } finally {
      setVerifying(false);
    }
  };

  const handleChangeUserPlan = (targetUser: UserVault, nextPlan: PlanTier) => {
    const updated: UserVault = {
      ...targetUser,
      plan: nextPlan,
      creditsRemaining: nextPlan === 'free' ? config.freeDailyCredits : 999999,
    };
    updateUserVault(updated);
    const priceDelta =
      nextPlan === 'monthly'
        ? config.prices.monthly
        : nextPlan === 'yearly'
        ? config.prices.yearly
        : nextPlan === 'founder' && targetUser.email !== vault.email
        ? config.prices.lifetime
        : 0;
    recordFounderOp('SUBSCRIPTION', `Set ${targetUser.email} to ${nextPlan.toUpperCase()}`, priceDelta);
    triggerToast(`Updated ${targetUser.fullName} to ${nextPlan.toUpperCase()}`);
  };

  const handleToggleBanUser = (targetUser: UserVault) => {
    if (targetUser.email === vault.email) return;
    if (targetUser.isBanned) {
      setUserBanStatus(targetUser.email, false);
      recordFounderOp('ADMIN_BAN', `Unbanned ${targetUser.email}`);
      triggerToast(`Unbanned ${targetUser.fullName}`);
    } else {
      const reason =
        window.prompt(`Ban reason for ${targetUser.fullName}:`, 'Policy violation') ||
        'Policy violation';
      setUserBanStatus(targetUser.email, true, reason);
      recordFounderOp('ADMIN_BAN', `Banned ${targetUser.email} — ${reason}`);
      triggerToast(`Banned ${targetUser.fullName}`);
    }
  };

  const handleSaveLiveConfig = (nextConfig: LiveAppConfig, detail: string, toast = 'Updated!') => {
    const saved = saveLiveAppConfig(nextConfig);
    setConfig(saved);
    recordFounderOp('AI_TASK', detail);
    triggerToast(toast);
  };

  const totalUsersCount = allVaults.length;
  const activeSubscribersCount = allVaults.filter((u) => u.plan !== 'free' && !u.isBanned).length;
  const bannedUsersCount = allVaults.filter((u) => u.isBanned).length;
  const conversionRate =
    totalUsersCount > 0 ? Math.round((activeSubscribersCount / totalUsersCount) * 100) : 0;

  const autoSubRevenue = allVaults.reduce((sum, u) => {
    if (u.plan === 'monthly') return sum + config.prices.monthly;
    if (u.plan === 'yearly') return sum + config.prices.yearly;
    if (u.plan === 'founder' && u.email !== vault.email) return sum + config.prices.lifetime;
    return sum;
  }, 0);

  const manualRevenueTotal = config.manualRevenueEntries.reduce((s, i) => s + i.amountUsd, 0);
  const totalRevenueUsd = autoSubRevenue + manualRevenueTotal;
  const todayRevenueUsd = opsSummary.last7Days[opsSummary.last7Days.length - 1]?.revenueUsd || 0;
  const priorRevenueUsd = Math.max(0, totalRevenueUsd - todayRevenueUsd);
  const revenueGrowthPct =
    priorRevenueUsd > 0
      ? Math.round((todayRevenueUsd / priorRevenueUsd) * 100)
      : totalRevenueUsd > 0
      ? 100
      : 0;

  const handleRunFounderAi = async (
    customPrompt?: string,
    engineOverride?: 'founder-analyst' | 'founder-updater'
  ) => {
    const targetEngine = engineOverride || aiEngineChoice;
    const promptText = (customPrompt ?? aiPrompt).trim();
    if (!promptText || aiRunning) return;
    setAiEngineChoice(targetEngine);
    setAiRunning(true);
    setAiOutput('');
    recordFounderOp('AI_TASK', `Executed ${targetEngine}`);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: targetEngine,
          singleInput: `Users: ${totalUsersCount}, Subs: ${activeSubscribersCount}, Revenue: $${totalRevenueUsd}\n\n${promptText}`,
          stream: false,
        }),
      });
      const data = await res.json();
      setAiOutput(data.text || data.error || 'Done.');
    } finally {
      setAiRunning(false);
    }
  };

  const flaggedUsersList = Object.values(
    abuseIncidents.reduce<
      Record<string, { userEmail: string; userName: string; incidents: UserAbuseIncident[] }>
    >((acc, item) => {
      if (!acc[item.userEmail]) {
        acc[item.userEmail] = {
          userEmail: item.userEmail,
          userName: item.userName,
          incidents: [],
        };
      }
      acc[item.userEmail].incidents.push(item);
      return acc;
    }, {})
  );

  const handleRunAiAbuseReport = async () => {
    if (investigatingAbuse) return;
    setInvestigatingAbuse(true);
    setAbuseAiReport('');
    recordFounderOp('SECURITY', 'Executed AI User Abuse Investigator');
    try {
      const payload =
        abuseIncidents.length === 0
          ? 'Zero abuse incidents recorded.'
          : abuseIncidents
              .map(
                (i) =>
                  `${i.userName} (${i.userEmail}): [${i.category}] ${i.reason} — "${i.snippet}"`
              )
              .join('\n');
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'abuse-investigator',
          singleInput: payload,
          stream: false,
        }),
      });
      const data = await res.json();
      setAbuseAiReport(data.text || 'Report complete.');
    } finally {
      setInvestigatingAbuse(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2 backdrop-blur-md sm:p-5">
      <div className="flex max-h-[95dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-zinc-950 text-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900/70 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-violet-600">
              <Crown className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-extrabold sm:text-lg">
      AscendAI Founder&apos;s Command Center
              </h2>
              <p className="text-xs text-zinc-400">
                Day-to-Day Ops • Users &amp; Bans • Revenue • Live Updater • AI Abuse Monitor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {saveToast && (
              <span className="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                ✓ {saveToast}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!unlocked ? (
          <form onSubmit={handleVerifyFounderPass} className="mx-auto my-12 w-full max-w-md space-y-4 px-5">
            <div className="text-center">
              <Lock className="mx-auto mb-2 h-8 w-8 text-amber-400" />
              <h3 className="text-lg font-bold">Verify Founder Credentials</h3>
              <p className="mt-1 text-xs text-zinc-400">
                Enter your Founder password to unlock full platform operations &amp; controls.
              </p>
            </div>

            {errorBanner && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                <ShieldAlert className="mb-1 inline h-4 w-4 text-amber-400" /> {errorBanner}
              </div>
            )}

            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter Founder Password..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 pr-10 text-sm text-white"
              />
              <button
                type="button"
                onClick={() => setShowPasscode(!showPasscode)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
              >
                {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={verifying || !passcode}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-violet-600 py-3 text-sm font-bold text-white"
            >
              {verifying && <RefreshCw className="h-4 w-4 animate-spin" />}
              <span>{verifying ? 'Verifying...' : 'Unlock Founder Dashboard'}</span>
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-zinc-800 bg-zinc-900/40 px-4 py-2.5">
              {[
                { id: 'overview' as AdminTab, label: `Daily Ops (${opsSummary.todayCount})`, icon: Activity },
                { id: 'users' as AdminTab, label: `Users & Bans (${totalUsersCount})`, icon: Users },
                { id: 'revenue' as AdminTab, label: `Revenue ($${totalRevenueUsd})`, icon: DollarSign },
                { id: 'live-updates' as AdminTab, label: 'Live App Updater', icon: Sliders },
                { id: 'abuse' as AdminTab, label: `Abuse Reports (${flaggedUsersList.length})`, icon: AlertTriangle },
                { id: 'ai-engines' as AdminTab, label: 'Founder AI Engines', icon: Cpu },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-amber-500 to-violet-600 text-white'
                      : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {activeTab === 'overview' && (
                <>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                      <span className="text-xs text-zinc-400">Total Users</span>
                      <div className="mt-1 text-2xl font-extrabold">{totalUsersCount}</div>
                      <span className="text-[11px] text-rose-400">{bannedUsersCount} banned</span>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                      <span className="text-xs text-zinc-400">Subscribers</span>
                      <div className="mt-1 text-2xl font-extrabold text-cyan-400">{activeSubscribersCount}</div>
                      <span className="text-[11px] text-zinc-400">{conversionRate}% conversion</span>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                      <span className="text-xs text-zinc-400">Revenue &amp; Growth</span>
                      <div className="mt-1 text-2xl font-extrabold text-emerald-400">${totalRevenueUsd}</div>
                      <span className="text-[11px] text-emerald-300">+{revenueGrowthPct}% growth</span>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                      <span className="text-xs text-zinc-400">Today&apos;s Ops</span>
                      <div className="mt-1 text-2xl font-extrabold text-violet-400">{opsSummary.todayCount}</div>
                      <span className="text-[11px] text-zinc-400">{opsSummary.aiTasksToday} AI runs</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        syncAllDashboardData();
                        triggerToast('Synced!');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-bold"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-cyan-400" />
                      <span>Sync Live Ops</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [opsSummary.allOps.map((o) => `${o.category}: ${o.detail}`).join('\n')],
                          { type: 'text/plain' }
                        );
                        const a = document.createElement('a');
                        a.href = URL.createObjectURL(blob);
                        a.download = `AscendAI-Ops-${Date.now()}.txt`;
                        a.click();
                        recordFounderOp('AI_TASK', 'Exported Daily Ops');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Export Ops (.TXT)</span>
                    </button>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 text-xs">
                    <h4 className="font-bold uppercase tracking-wider text-zinc-300">
                      Live Day-to-Day Operations Stream
                    </h4>
                    {opsSummary.allOps.slice(0, 20).map((op) => (
                      <div
                        key={op.id}
                        className="flex items-center justify-between border-b border-zinc-800/60 py-1.5"
                      >
                        <span>
                          <strong className="text-cyan-400">[{op.category}]</strong> {op.detail}
                        </span>
                        <span className="text-zinc-500">
                          {new Date(op.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeTab === 'users' && (
                <div className="space-y-3">
                  {allVaults.map((u) => (
                    <div
                      key={u.email}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 text-xs"
                    >
                      <div>
                        <strong className="text-sm text-white">{u.fullName}</strong> ({u.email}) —{' '}
                        <span className="uppercase text-cyan-400">{u.plan}</span>
                        {u.isBanned && (
                          <span className="ml-2 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold">
                            BANNED
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['free', 'monthly', 'yearly', 'founder'] as PlanTier[]).map((t) => (
                          <button
                            key={t}
  type="button"
                            onClick={() => handleChangeUserPlan(u, t)}
                            className={`rounded-lg px-2.5 py-1 font-bold uppercase ${
                              u.plan === t
                                ? 'bg-cyan-500 text-zinc-950'
                                : 'bg-zinc-950 text-zinc-300'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                        {u.email !== vault.email && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleBanUser(u)}
                              className={`rounded-lg px-2.5 py-1 font-bold text-white ${
                                u.isBanned ? 'bg-emerald-600' : 'bg-amber-600'
                              }`}
                            >
                              {u.isBanned ? 'Unban' : 'Ban User'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteUserVaultAccount(u.email);
                                recordFounderOp('ADMIN_BAN', `Deleted ${u.email}`);
                              }}
                              className="rounded-lg bg-rose-600/20 p-1.5 text-rose-300"
                              title="Delete User"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'revenue' && (
                <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                   <div className="rounded-xl border border-emerald-500/30 bg-zinc-950 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Cloud Upgrade & Payment Queue ({cloudUpgrades.filter((u) => u.status === 'PENDING').length} Pending)
                </h4>
                <button
                  type="button"
                  onClick={() => void syncCloudDashboardData()}
                  disabled={loadingCloud}
                  className="rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {loadingCloud ? 'Syncing...' : 'Refresh Cloud'}
                </button>
              </div>

              {cloudUpgrades.length === 0 ? (
                <p className="text-xs text-zinc-500">No cloud payment submissions yet.</p>
              ) : (
                <div className="space-y-2">
                  {cloudUpgrades.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {req.user_email}{' '}
                          <span className="ml-1 rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                            {req.plan_requested}
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                          {req.payment_method} • Ref: <strong className="text-emerald-300">{req.reference_code}</strong>
                        </p>
                      </div>

                      {req.status === 'PENDING' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleResolveUpgrade(req, 'APPROVED')}
                            className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-emerald-400"
                          >
                            Approve & Upgrade
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResolveUpgrade(req, 'REJECTED')}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            req.status === 'APPROVED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {req.status}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="text-[11px] text-zinc-400">Monthly ($)</label>
                      <input
                        type="number"
                        value={config.prices.monthly}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            prices: { ...config.prices, monthly: Number(e.target.value) },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400">Yearly ($)</label>
                      <input
                        type="number"
                        value={config.prices.yearly}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            prices: { ...config.prices, yearly: Number(e.target.value) },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400">Lifetime ($)</label>
                      <input
                        type="number"
                        value={config.prices.lifetime}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            prices: { ...config.prices, lifetime: Number(e.target.value) },
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400">Free Daily Credits</label>
                      <input
                        type="number"
                        value={config.freeDailyCredits}
                        onChange={(e) =>
                          setConfig({ ...config, freeDailyCredits: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleSaveLiveConfig(config, 'Updated live pricing', 'Pricing saved!')
                    }
                    className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white"
                  >
                    Save Live Pricing
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const amt = Number(revAmount);
                      if (!revLabel.trim() || isNaN(amt) || amt <= 0) return;
                      const nextCfg: LiveAppConfig = {
                        ...config,
                        manualRevenueEntries: [
                          {
                            id: `rev-${Date.now()}`,
                            label: revLabel.trim(),
                            amountUsd: amt,
                            tier: revTier,
                            createdAt: Date.now(),
                          },
                          ...config.manualRevenueEntries,
                        ],
                      };
                      const saved = saveLiveAppConfig(nextCfg);
                      setConfig(saved);
                      recordFounderOp('SUBSCRIPTION', `Recorded sale: ${revLabel.trim()}`, amt);
                      setRevLabel('');
                    }}
                    className="flex flex-wrap gap-2 border-t border-zinc-800 pt-4"
                  >
                    <input
                      type="text"
                      value={revLabel}
                      onChange={(e) => setRevLabel(e.target.value)}
                      placeholder="Sale label (e.g. Paystack Pro Yearly)"
                      className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="number"
                      value={revAmount}
                      onChange={(e) => setRevAmount(e.target.value)}
                      className="w-24 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                    />
                    <select
                      value={revTier}
                      onChange={(e) =>
                        setRevTier(e.target.value as 'monthly' | 'yearly' | 'founder')
                      }
                      className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                      <option value="founder">Lifetime</option>
                    </select>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Record Sale</span>
                    </button>
                  </form>
                </div>
              )}

              {activeTab === 'live-updates' && (
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs">
                  <input
                    type="text"
                    value={config.activeTextModel}
                    onChange={(e) => setConfig({ ...config, activeTextModel: e.target.value })}
                    placeholder="Active Gemini Model"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-cyan-300"
                  />
                  <input
                    type="text"
                    value={config.globalAnnouncement}
                    onChange={(e) => setConfig({ ...config, globalAnnouncement: e.target.value })}
                    placeholder="Live Global Announcement Banner..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white"
                  />
                  <textarea
                    rows={3}
                    value={config.customSystemOverride}
                    onChange={(e) => setConfig({ ...config, customSystemOverride: e.target.value })}
                    placeholder="Live Global AI System Directive..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveLiveConfig(
                          config,
                          'Pushed live app configuration',
                          'Live updates pushed!'
                        )
                      }
                      className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 font-bold text-white"
                    >
                      Push All Updates Live
                    </button>
                    <button
                      type="button"
 onClick={() => {
                        setConfig(resetLiveAppConfig());
                        recordFounderOp('AI_TASK', 'Reset defaults');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 font-semibold"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Defaults</span>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'abuse' && (
                <div className="space-y-3 text-xs">
                  <button
                    type="button"
                    disabled={investigatingAbuse}
                    onClick={handleRunAiAbuseReport}
                    className="rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 px-4 py-2 font-bold text-white"
                  >
                    {investigatingAbuse ? 'Investigating...' : 'Run AI Abuse Investigation'}
                  </button>
                  {abuseAiReport && (
                    <div className="whitespace-pre-wrap rounded-xl border border-amber-500/40 bg-zinc-900 p-4">
                      {abuseAiReport}
                    </div>
                  )}
                  {flaggedUsersList.length === 0 ? (
                    <p className="text-zinc-400">Zero user abuse violations recorded.</p>
                  ) : (
                    flaggedUsersList.map((offender) => {
                      const rec = allVaults.find((v) => v.email === offender.userEmail);
                      return (
                        <div
                          key={offender.userEmail}
                          className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong>
                              {offender.userName} ({offender.userEmail}) —{' '}
                              {offender.incidents.length} Strike(s)
                            </strong>
                            <div className="flex gap-1.5">
                              {rec && offender.userEmail !== vault.email && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleBanUser(rec)}
                                  className="rounded-lg bg-rose-600 px-3 py-1 font-bold text-white"
                                >
                                  {rec.isBanned ? 'Unban' : 'Ban Offender'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  clearAbuseIncidentsForUser(offender.userEmail);
                                  syncAllDashboardData();
                                }}
                                className="rounded-lg border border-zinc-700 px-3 py-1"
                              >
                                Clear Log
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeTab === 'ai-engines' && (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAiEngineChoice('founder-updater')}
                      className={`rounded-xl px-4 py-2 font-bold ${
                        aiEngineChoice === 'founder-updater'
                          ? 'bg-violet-600 text-white'
                          : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      App Update Architect
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiEngineChoice('founder-analyst')}
                      className={`rounded-xl px-4 py-2 font-bold ${
                        aiEngineChoice === 'founder-analyst'
                          ? 'bg-amber-600 text-white'
                          : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      Executive Revenue Analyst
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRunFounderAi();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="Ask Founder AI Engine..."
                      className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-white"
                    />
                    <button
                      type="submit"
                      disabled={aiRunning || !aiPrompt.trim()}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 font-bold text-white"
                    >
                      {aiRunning ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      <span>Execute</span>
                    </button>
                  </form>

                  {aiOutput && (
                    <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                      <div className="whitespace-pre-wrap">{aiOutput}</div>
                      {aiEngineChoice === 'founder-updater' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveLiveConfig(
                              { ...config, customSystemOverride: aiOutput },
                              'Applied AI rule live',
                              'Applied live!'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Apply Live to App</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

 

 

 

 
