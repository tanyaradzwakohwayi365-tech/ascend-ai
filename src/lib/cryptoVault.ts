import { syncUserToCloud, fetchUserFromCloud } from './supabaseCloud';

export type PlanTier = 'free' | 'monthly' | 'yearly' | 'founder';

export interface ProjectItem {
  id: string;
  title: string;
  techStack: string;
  link?: string;
  description: string;
}

export interface MemoryFact {
  id: string;
  category?: 'achievement' | 'goal' | 'preference' | 'skill' | 'general' | string;
  fact: string;
  content?: string;
  sourceMode?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  mode?: string;
}

export interface CareerSession {
  id: string;
  title: string;
  mode: 'tailor' | 'docs-suite' | 'ats' | 'interview' | 'outreach' | 'research' | 'general';
  jobDescription: string;
  documentOutput: string;
  messages: ChatMessage[];
  updatedAt: number;
}

export interface UserVault {
  planExpiresAt?: number;
  email: string;
  fullName: string;
  passwordSalt: string;
  passwordHash: string;
  recoverySalt: string;
  recoveryHash: string;
  encryptedRecoveryKey?: string;
  plan: PlanTier;
  creditsRemaining: number;
  lastCreditReset: string;
  masterResume: string;
  targetRole: string;
  experienceLevel: string;
  projects: ProjectItem[];
  aiMemories: MemoryFact[];
  activeChatHistory: ChatMessage[];
  generalChatHistory: ChatMessage[];
  sessions: CareerSession[];
  isBanned?: boolean;
  banReason?: string;
  createdAt: number;
}

export interface ActiveSession {
  email: string;
  token: string;
  lastActiveAt: number;
}

const VAULTS_STORAGE_KEY = 'ascendai_encrypted_vaults_v1';
const SESSION_STORAGE_KEY = 'ascendai_active_session_v1';
const LOCKER_KEY_STORAGE = 'ascendai_device_locker_seed_v1';
const FOUNDER_EMAIL = 'tanyaradzwakohwayi365@gmail.com';
const DAILY_FREE_CREDITS = 5;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSalt(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return toHex(array.buffer);
}

export async function deriveKeyHash(secret: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const saltBytes = new Uint8Array(
    saltHex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return toHex(derivedBits);
}

async function getDeviceLockerCryptoKey(): Promise<CryptoKey> {
  let seedHex = localStorage.getItem(LOCKER_KEY_STORAGE);
  if (!seedHex || seedHex.length < 64) {
    seedHex = generateSalt() + generateSalt();
    localStorage.setItem(LOCKER_KEY_STORAGE, seedHex);
  }
  const rawBytes = new Uint8Array(
    seedHex.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
  );
  return crypto.subtle.importKey('raw', rawBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptRecoveryKeyForVault(plainKey: string): Promise<string> {
  const key = await getDeviceLockerCryptoKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plainKey.trim().toUpperCase());
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `${toHex(iv.buffer)}:${toHex(ciphertext)}`;
}

export async function decryptSavedRecoveryKey(vault: UserVault): Promise<string | null> {
  if (!vault.encryptedRecoveryKey) return null;
  try {
    const [ivHex, cipherHex] = vault.encryptedRecoveryKey.split(':');
    if (!ivHex || !cipherHex) return null;
    const key = await getDeviceLockerCryptoKey();
    const iv = new Uint8Array(ivHex.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)));
    const cipherBytes = new Uint8Array(
      cipherHex.match(/.{1,2}/g)!.map((b) => parseInt(b, 16))
    );
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

export function generateRecoveryKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randomValues = new Uint8Array(12);
  crypto.getRandomValues(randomValues);
  const raw = Array.from(randomValues)
    .map((v) => chars[v % chars.length])
    .join('');
  return `ASC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function validatePasswordStrength(password: string): {
  isValid: boolean;
  rules: {
    minLength: boolean;
    hasUppercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
} {
  const rules = {
    minLength: password.length >= 10,
    hasUppercase: /[A-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };
  return {
    isValid: Object.values(rules).every(Boolean),
    rules,
  };
}

export function getAllVaults(): Record<string, UserVault> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(VAULTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, UserVault>) : {};
  } catch {
    return {};
  }
}

function saveAllVaults(vaults: Record<string, UserVault>): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(VAULTS_STORAGE_KEY, JSON.stringify(vaults));
}

function pushVaultToCloud(vault: UserVault): void {
  void syncUserToCloud({
    email: vault.email,
    name: vault.fullName,
    password_hash: vault.passwordHash,
    plan: vault.plan,
    credits: vault.creditsRemaining,
    is_banned: Boolean(vault.isBanned),
    vault_payload: vault as unknown as Record<string, unknown>,
  });
}

export async function registerUserVault(
  fullName: string,
  emailInput: string,
  password: string
): Promise<{ vault: UserVault; plainRecoveryKey: string; recoveryKey: string }> {
  const email = emailInput.trim().toLowerCase();
  const vaults = getAllVaults();
  if (vaults[email]) {
    throw new Error('An account with this email already exists.');
  }

  const existingCloud = await fetchUserFromCloud(email);
  if (existingCloud) {
    throw new Error('An account with this email already exists in the cloud.');
  }

  const passwordSalt = generateSalt();
  const passwordHash = await deriveKeyHash(password, passwordSalt);
  const recoveryKey = generateRecoveryKey();
  const recoverySalt = generateSalt();
  const recoveryHash = await deriveKeyHash(recoveryKey, recoverySalt);
  const encryptedRecoveryKey = await encryptRecoveryKeyForVault(recoveryKey);

  const isFounder = email === FOUNDER_EMAIL;
  const today = new Date().toISOString().split('T')[0];

  const newVault: UserVault = {
    email,
    fullName: fullName.trim(),
    passwordSalt,
    passwordHash,
    recoverySalt,
    recoveryHash,
    encryptedRecoveryKey,
    plan: isFounder ? 'founder' : 'free',
    creditsRemaining: isFounder ? 999999 : DAILY_FREE_CREDITS,
    lastCreditReset: today,
    masterResume: '',
    targetRole: '',
    experienceLevel: 'Mid-Level',
    projects: [],
    aiMemories: [],
    activeChatHistory: [],
    generalChatHistory: [],
    sessions: [],
    isBanned: false,
    createdAt: Date.now(),
  };

  vaults[email] = newVault;
  saveAllVaults(vaults);
  pushVaultToCloud(newVault);
  return { vault: newVault, plainRecoveryKey: recoveryKey, recoveryKey };

}

export async function verifySignInCredentials(
  emailInput: string,
  password: string
): Promise<UserVault | null> {
  const email = emailInput.trim().toLowerCase();
  const vaults = getAllVaults();
  let vault: UserVault | undefined = vaults[email];

  const cloudRecord = await fetchUserFromCloud(email);
  if (cloudRecord && cloudRecord.vault_payload && typeof cloudRecord.vault_payload === 'object') {
    const cloudVault = cloudRecord.vault_payload as unknown as UserVault;
    if (cloudVault.email && cloudVault.passwordHash) {
      vault = {
        ...cloudVault,
        plan: (cloudRecord.plan as PlanTier) || cloudVault.plan,
        creditsRemaining:
          typeof cloudRecord.credits === 'number'
            ? cloudRecord.credits
            : cloudVault.creditsRemaining,
        isBanned: Boolean(cloudRecord.is_banned),
      };
      vaults[email] = vault;
      saveAllVaults(vaults);
    }
  }

  if (!vault) return null;

  const candidateHash = await deriveKeyHash(password, vault.passwordSalt);
  if (candidateHash !== vault.passwordHash) {
    return null;
  }

  return normalizeDailyCredits(vault);
}

export async function resetPasswordWithRecoveryKey(
  emailInput: string,
  recoveryKeyInput: string,
  newPassword: string
): Promise<{ vault: UserVault; newPlainRecoveryKey: string } | null> {
  const email = emailInput.trim().toLowerCase();
  const vaults = getAllVaults();
  let vault: UserVault | undefined = vaults[email];

  if (!vault) {
    const cloudRecord = await fetchUserFromCloud(email);
    if (cloudRecord && cloudRecord.vault_payload && typeof cloudRecord.vault_payload === 'object') {
      const cloudVault = cloudRecord.vault_payload as unknown as UserVault;
      if (cloudVault.email && cloudVault.recoveryHash) {
        vault = cloudVault;
      }
    }
  }

  if (!vault) {
    return null;
  }

  const candidateRecoveryHash = await deriveKeyHash(
    recoveryKeyInput.trim().toUpperCase(),
    vault.recoverySalt
  );
  if (candidateRecoveryHash !== vault.recoveryHash) {
    return null;
  }

  const newSalt = generateSalt();
  const newHash = await deriveKeyHash(newPassword, newSalt);
  const newPlainRecoveryKey = generateRecoveryKey();
  const newRecoverySalt = generateSalt();
  const newRecoveryHash = await deriveKeyHash(newPlainRecoveryKey, newRecoverySalt);
  const newEncryptedRecoveryKey = await encryptRecoveryKeyForVault(newPlainRecoveryKey);

  const updatedVault: UserVault = {
    ...vault,
    passwordSalt: newSalt,
    passwordHash: newHash,
    recoverySalt: newRecoverySalt,
    recoveryHash: newRecoveryHash,
    encryptedRecoveryKey: newEncryptedRecoveryKey,
  };

  vaults[email] = updatedVault;
  saveAllVaults(vaults);
  pushVaultToCloud(updatedVault);
  return { vault: updatedVault, newPlainRecoveryKey };
}
  export function normalizeDailyCredits(vault: UserVault): UserVault {
  const today = new Date().toISOString().split('T')[0];
  let updated = { ...vault };

  if (updated.email === FOUNDER_EMAIL && updated.plan !== 'founder') {
    updated.plan = 'founder';
    updated.creditsRemaining = 999999;
    updated.planExpiresAt = undefined;
  }

  if (
    (updated.plan === 'monthly' || updated.plan === 'yearly') &&
    updated.planExpiresAt &&
    Date.now() > updated.planExpiresAt
  ) {
    updated.plan = 'free';
    updated.creditsRemaining = DAILY_FREE_CREDITS;
    updated.lastCreditReset = today;
    updated.planExpiresAt = undefined;
    updateUserVault(updated);
    return updated;
  }

  if (updated.plan === 'free' && updated.lastCreditReset !== today) {
    updated.creditsRemaining = DAILY_FREE_CREDITS;
    updated.lastCreditReset = today;
    updateUserVault(updated);
  }

  return updated;
}

export function createActiveSession(emailInput: string): ActiveSession {
  const email = emailInput.trim().toLowerCase();
  const session: ActiveSession = {
    email,
    token: generateSalt(),
    lastActiveAt: Date.now(),
  };
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function getActiveSession(): ActiveSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ActiveSession) : null;
  } catch {
    return null;
  }
}

export function touchActiveSession(): void {
  const current = getActiveSession();
  if (!current) return;
  current.lastActiveAt = Date.now();
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(current));
}

export function clearActiveSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

export function getVaultByEmail(emailInput: string): UserVault | null {
  const email = emailInput.trim().toLowerCase();
  const vaults = getAllVaults();
  const vault = vaults[email];
  if (!vault) return null;
  return normalizeDailyCredits(vault);
}

export function updateUserVault(updated: UserVault): void {
  const vaults = getAllVaults();
  vaults[updated.email] = updated;
  saveAllVaults(vaults);
  pushVaultToCloud(updated);
}

export function setUserBanStatus(
  emailInput: string,
  isBanned: boolean,
  banReason?: string
): UserVault | null {
  const email = emailInput.trim().toLowerCase();
  const vaults = getAllVaults();
  const target = vaults[email];
  if (!target) return null;
  target.isBanned = isBanned;
  target.banReason = isBanned
    ? banReason || 'Account suspended by Founder Command Center.'
    : undefined;
  vaults[email] = target;
  saveAllVaults(vaults);
  pushVaultToCloud(target);
  return target;
}

export function deleteUserVaultAccount(emailInput: string): void {
  const email = emailInput.trim().toLowerCase();
  const vaults = getAllVaults();
  delete vaults[email];
  saveAllVaults(vaults);
  const active = getActiveSession();
  if (active && active.email === email) {
    clearActiveSession();
  }
}

export function saveOutputToVault(
  vault: UserVault,
  sessionInput: {
    id?: string;
    title: string;
    mode: CareerSession['mode'];
    jobDescription: string;
    documentOutput: string;
    messages: ChatMessage[];
  }
): UserVault {
  const existingIndex = sessionInput.id
    ? vault.sessions.findIndex((s) => s.id === sessionInput.id)
    : -1;

  const entry: CareerSession = {
    id: sessionInput.id || `session_${Date.now()}`,
    title:
      sessionInput.title.trim() ||
      `${sessionInput.mode.toUpperCase()} — ${new Date().toLocaleDateString()}`,
    mode: sessionInput.mode,
    jobDescription: sessionInput.jobDescription,
    documentOutput: sessionInput.documentOutput,
    messages: sessionInput.messages,
    updatedAt: Date.now(),
  };

  const nextSessions = [...vault.sessions];
  if (existingIndex >= 0) {
    nextSessions[existingIndex] = entry;
  } else {
    nextSessions.unshift(entry);
  }

  const updated: UserVault = {
    ...vault,
    sessions: nextSessions,
  };
  updateUserVault(updated);
  return updated;
}

export function deleteOutputFromVault(vault: UserVault, sessionId: string): UserVault {
  const updated: UserVault = {
    ...vault,
    sessions: vault.sessions.filter((s) => s.id !== sessionId),
  };
  updateUserVault(updated);
  return updated;
}
export function hasAnyLocalVault(): boolean {
  return Object.keys(getAllVaults()).length > 0;
}
export async function rotateVaultRecoveryKey(
  vault: UserVault
): Promise<{ updatedVault: UserVault; newPlainKey: string }> {
  const newPlainKey = generateRecoveryKey();
  const recoverySalt = generateSalt();
  const recoveryHash = await deriveKeyHash(newPlainKey, recoverySalt);
  const encryptedRecoveryKey = await encryptRecoveryKeyForVault(newPlainKey);

  const updatedVault: UserVault = {
    ...vault,
    recoverySalt,
    recoveryHash,
    encryptedRecoveryKey,
  };
  updateUserVault(updatedVault);
  return { updatedVault, newPlainKey };
}

 


 
 


 
