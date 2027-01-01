
'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  Sparkles,
  UserCheck,
  Loader2,
  Crown,
  FolderGit2,
  Plus,
  Trash2,
  ExternalLink,
  Brain,
  KeyRound,
} from 'lucide-react';
import {
  UserVault,
  ProjectItem,
  decryptSavedRecoveryKey,
  rotateVaultRecoveryKey,
  deleteUserVaultAccount,
} from '@/lib/cryptoVault';
import {
  addManualMemoryFact,
  deleteMemoryFact,
  clearAllMemoryFacts,
} from '@/lib/memoryEngine';
import {
  fetchUserDevices,
  revokeOtherDevices,
  CloudDeviceRecord,
} from '@/lib/supabaseCloud';

interface MasterProfileDrawerProps {
  vault: UserVault;
  onClose: () => void;
  onSaveVault: (updated: UserVault) => void;
  onUseCredit: () => boolean;
  onDeleteAccount: () => void;
}

export default function MasterProfileDrawer({
  vault,
  onClose,
  onSaveVault,
  onUseCredit,
  onDeleteAccount,
}: MasterProfileDrawerProps) {
  const [fullName, setFullName] = useState(vault.fullName);
  const [targetRole, setTargetRole] = useState(vault.targetRole);
  const [experienceLevel, setExperienceLevel] = useState(vault.experienceLevel || 'Mid-Level');
  const [masterResume, setMasterResume] = useState(vault.masterResume);
  const [projects, setProjects] = useState<ProjectItem[]>(vault.projects || []);

  // Projects Form State
  const [showAddProject, setShowAddProject] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projTech, setProjTech] = useState('');
  const [projLink, setProjLink] = useState('');
  const [projDesc, setProjDesc] = useState('');

  // Long-Term Memory State
  const [newMemoryInput, setNewMemoryInput] = useState('');

  // In-App Encrypted Recovery Key Locker State
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedLockerKey, setCopiedLockerKey] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
 // Subscription Countdown & Trusted Devices State
  const [devices, setDevices] = useState<CloudDeviceRecord[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [revokingDevices, setRevokingDevices] = useState(false);

  const loadTrustedDevices = async () => {
    setLoadingDevices(true);
    try {
      const list = await fetchUserDevices(vault.email);
      setDevices(list);
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    void loadTrustedDevices();
  }, [vault.email]);

  const handleRevokeOtherDevices = async () => {
    if (!window.confirm('Sign out and untrust all other browsers/devices for this account?')) return;
    setRevokingDevices(true);
    try {
      await revokeOtherDevices(vault.email);
      await loadTrustedDevices();
    } finally {
      setRevokingDevices(false);
    }
  };

  const daysRemaining =
    (vault.plan === 'monthly' || vault.plan === 'yearly') && vault.planExpiresAt
      ? Math.max(0, Math.ceil((vault.planExpiresAt - Date.now()) / (24 * 60 * 60 * 1000)))
      : null;
  const [optimizing, setOptimizing] = useState(false);
  const [enhancingProjectId, setEnhancingProjectId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleAddProject = () => {
    if (!projTitle.trim() || !projDesc.trim()) return;
    const newProj: ProjectItem = {
      id: `proj-${Date.now()}`,
      title: projTitle.trim(),
      techStack: projTech.trim(),
      link: projLink.trim(),
      description: projDesc.trim(),
    };
    setProjects((prev) => [newProj, ...prev]);
    setProjTitle('');
    setProjTech('');
    setProjLink('');
    setProjDesc('');
    setShowAddProject(false);
  };

  const handleEnhanceProjectWithAi = async (proj: ProjectItem) => {
    if (enhancingProjectId) return;
    if (!onUseCredit()) return;

    setEnhancingProjectId(proj.id);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'profile-optimizer',
          singleInput: `Rewrite this portfolio project description into 2 crisp, high-impact resume bullet points highlighting technical architecture and measurable outcomes:\nProject: ${proj.title}\nTech Stack: ${proj.techStack}\nDescription: ${proj.description}`,
          targetRole,
          experienceLevel,
          stream: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.text) {
        setProjects((prev) =>
          prev.map((item) =>
            item.id === proj.id ? { ...item, description: data.text.trim() } : item
          )
        );
      }
    } finally {
      setEnhancingProjectId(null);
    }
  };

  const handleOptimizeWithAi = async () => {
    if (!masterResume.trim()) return;
    if (!onUseCredit()) return;

    setOptimizing(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'profile-optimizer',
          singleInput: `Structure and enhance this raw resume into an executive Master Profile:\n\n${masterResume}`,
          targetRole,
          experienceLevel,
          stream: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.text) {
        setMasterResume(data.text);
      }
    } finally {
      setOptimizing(false);
    }
  };

  const handleToggleRevealSavedKey = async () => {
    if (revealedKey) {
      setRevealedKey(null);
      return;
    }
    const plain = await decryptSavedRecoveryKey(vault);
    setRevealedKey(plain || 'Key locked — click Rotate Key to generate a new saved key.');
  };

  const handleRotateKey = async () => {
    setRotatingKey(true);
    try {
      const { updatedVault, newPlainKey } = await rotateVaultRecoveryKey(vault);
      onSaveVault(updatedVault);
      setRevealedKey(newPlainKey);
    } finally {
      setRotatingKey(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UserVault = {
      ...vault,
      fullName: fullName.trim() || vault.fullName,
      targetRole: targetRole.trim(),
      experienceLevel,
      masterResume,
      projects,
    };
    onSaveVault(updated);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 650);
  };

  const memories = vault.aiMemories || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm">
      <div className="flex h-[100dvh] w-full max-w-2xl flex-col border-l border-zinc-800 bg-zinc-950 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 font-bold text-white">
              {vault.fullName.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">{vault.fullName}</h2>
                {vault.plan === 'founder' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    <Crown className="h-3 w-3" /> Founder
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">{vault.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-1 flex-col justify-between overflow-y-auto p-5">
          <div className="space-y-5">
            {/* Identity & Role */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Display Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">Experience Level</label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
                >
                  <option>Entry-Level / Graduate</option>
                  <option>Mid-Level</option>
                  <option>Senior / Lead</option>
                  <option>Executive / Director</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Target Job Title / Industry</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Full-Stack AI Engineer / Product Manager"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
              />
            </div>

            {/* Portfolio Projects Section */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderGit2 className="h-4 w-4 text-cyan-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    My Portfolio Projects ({projects.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddProject(!showAddProject)}
                  className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-3 py-1.5 text-xs font-bold text-white shadow hover:opacity-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showAddProject ? 'Cancel' : 'Add Project'}
                </button>
              </div>

              {showAddProject && (
                <div className="mb-4 space-y-3 rounded-xl border border-cyan-500/30 bg-zinc-950 p-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <input
                      type="text"
                      value={projTitle}
                      onChange={(e) => setProjTitle(e.target.value)}
                      placeholder="Project Name (e.g. AscendAI Web App)"
                      className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-xs"
                    />
                    <input
                      type="text"
                      value={projTech}
                      onChange={(e) => setProjTech(e.target.value)}
                      placeholder="Tech / Tools (e.g. Next.js, Gemini AI)"
                      className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-xs"
                    />
                  </div>
                  <input
                    type="url"
                    value={projLink}
                    onChange={(e) => setProjLink(e.target.value)}
                    placeholder="Live Demo or GitHub URL (optional)"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-xs"
                  />
                  <textarea
                    rows={3}
                    value={projDesc}
                    onChange={(e) => setProjDesc(e.target.value)}
                    placeholder="What did you build and what results did it achieve?"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-base text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-xs"
                  />
                  <button
                    type="button"
                    disabled={!projTitle.trim() || !projDesc.trim()}
                    onClick={handleAddProject}
                    className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    + Save Project to Profile
                  </button>
                </div>
              )}

              {projects.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No projects added yet. Click &ldquo;+ Add Project&rdquo; to showcase your builds.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 font-bold text-white">
                            <span>{proj.title}</span>
                            {proj.link && (
                              <a
                                href={proj.link}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-cyan-400 hover:underline"
                              >
                                Link <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          {proj.techStack && (
                            <span className="mt-0.5 inline-block text-[11px] text-violet-300">
                              {proj.techStack}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={enhancingProjectId === proj.id}
                            onClick={() => handleEnhanceProjectWithAi(proj)}
                            className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-2 py-1 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                          >
                            {enhancingProjectId === proj.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3 text-cyan-400" />
                            )}
                            Polish Bullet
                          </button>
                          <button
                            type="button"
                            onClick={() => setProjects((prev) => prev.filter((p) => p.id !== proj.id))}
                            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-900 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap leading-relaxed text-zinc-300">
                        {proj.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Long-Term AI Memory Manager */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-violet-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                    Long-Term AI Memory ({memories.length} Remembered)
                  </h3>
                </div>
                {memories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSaveVault(clearAllMemoryFacts(vault))}
                    className="text-[11px] font-semibold text-rose-400 hover:underline"
                  >
                    Clear All Memory
                  </button>
                )}
              </div>

              <div className="mb-3 flex gap-2">
                <input
                  type="text"
                  value={newMemoryInput}
                  onChange={(e) => setNewMemoryInput(e.target.value)}
                  placeholder="Add a permanent preference (e.g. 'Prefer remote fintech roles')..."
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newMemoryInput.trim()}
                  onClick={() => {
                    onSaveVault(addManualMemoryFact(vault, newMemoryInput));
                    setNewMemoryInput('');
                  }}
                  className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40"
                >
                  + Add
                </button>
              </div>

              {memories.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  AscendAI automatically remembers key preferences and career wins as you chat.
                </p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
                  {memories.map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-zinc-300"
                    >
                      <span>• {mem.fact}</span>
                      <button
                        type="button"
                        onClick={() => onSaveVault(deleteMemoryFact(vault, mem.id))}
                        className="ml-2 text-zinc-500 hover:text-rose-400"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Encrypted In-App Vault Recovery Key Locker */}
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <KeyRound className="h-3.5 w-3.5" />
                    Encrypted Vault Recovery Key Locker
                  </h3>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Protected with AES-GCM so you never lose your recovery key.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleRevealSavedKey}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    {revealedKey ? 'Hide Key' : 'View Saved Key'}
                  </button>
                  <button
                    type="button"
                    disabled={rotatingKey}
                    onClick={handleRotateKey}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
   {rotatingKey ? 'Rotating...' : 'Rotate Key'}
                  </button>
                </div>
              </div>

              {revealedKey && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                  <span className="font-mono text-sm font-bold tracking-wider text-cyan-300">
                    {revealedKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(revealedKey);
                      setCopiedLockerKey(true);
                      setTimeout(() => setCopiedLockerKey(false), 2000);
                    }}
                    className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                  >
                    {copiedLockerKey ? '✓ Copied' : 'Copy Key'}
                  </button>
                </div>
              )}
            </div>

            {/* Master Resume */}
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-zinc-300">
                  Master Resume / Career History
                </label>
                <div className="flex items-center gap-2">
                  {masterResume.trim() && (
                    <button
                      type="button"
                      onClick={() => setMasterResume('')}
                      className="text-xs font-semibold text-rose-400 hover:underline"
                    >
                      Clear Resume
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={optimizing || !masterResume.trim()}
                    onClick={handleOptimizeWithAi}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-40"
                  >
                    {optimizing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                    )}
                    Structure &amp; Polish with AI
                  </button>
                </div>
              </div>
              <textarea
                rows={7}
                value={masterResume}
                onChange={(e) => setMasterResume(e.target.value)}
                placeholder="Paste your full resume, skills, and work history here..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 text-base leading-relaxed text-white placeholder-zinc-500 focus:border-cyan-500 focus:outline-none sm:text-sm"
              />
            </div>
 {/* Subscription Renewal Countdown & Trusted Devices Manager */}
          <div className="rounded-2xl border border-cyan-500/30 bg-zinc-900/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Subscription & Device Security
                </h4>
                <p className="mt-1 text-xs text-zinc-300">
                  Current Plan:{' '}
                  <strong className="uppercase text-white">{vault.plan}</strong>
                  {daysRemaining !== null && vault.planExpiresAt && (
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        daysRemaining <= 5
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} left • Renews{' '}
                      {new Date(vault.planExpiresAt).toLocaleDateString()}
                    </span>
                  )}
                  {vault.plan === 'founder' && (
                    <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                      Lifetime Active
                    </span>
                  )}
                </p>
              </div>

              {devices.length > 1 && (
                <button
                  type="button"
                  disabled={revokingDevices}
                  onClick={() => void handleRevokeOtherDevices()}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                >
                  {revokingDevices ? 'Signing Out...' : 'Sign Out Other Devices'}
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Trusted Cloud Devices ({devices.length})</span>
                <button
                  type="button"
                  onClick={() => void loadTrustedDevices()}
                  disabled={loadingDevices}
                  className="text-cyan-400 hover:underline disabled:opacity-50"
                >
                  {loadingDevices ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>

              {devices.length === 0 ? (
                <p className="text-xs text-zinc-500">Current browser active.</p>
              ) : (
                <div className="space-y-1.5">
                  {devices.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-zinc-200">{d.device_label}</p>
                        <p className="text-[11px] text-zinc-500">
                          Last active: {new Date(d.last_seen).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          d.is_trusted
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {d.is_trusted ? 'Trusted' : 'Unverified'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

            {/* Danger Zone: Delete Entire Vault */}
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-rose-400">
                    Delete Vault &amp; All Local Data
                  </h4>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Permanently erases your profile, projects, memories, and keys from this device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        'Permanently delete your AscendAI vault and all saved data? This cannot be undone.'
                      )
                    ) {
                      deleteUserVaultAccount(vault.email);
                      onDeleteAccount();
                    }
                  }}
                  className="rounded-xl border border-rose-500/50 bg-rose-600/20 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-600 hover:text-white"
                >
                  Delete My Vault
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg hover:opacity-95"
            >
              {savedNotice ? <UserCheck className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {savedNotice ? 'Saved to Vault!' : 'Save Profile & Projects'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

 

 
              

 
