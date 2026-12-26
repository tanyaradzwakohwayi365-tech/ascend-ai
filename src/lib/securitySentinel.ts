export interface SecurityLogEntry {
  id: string;
  email: string;
  event: 'WRONG_PASSWORD' | 'WRONG_RECOVERY_KEY' | 'LOCKOUT_TRIGGERED' | 'SUCCESSFUL_UNLOCK';
  timestamp: number;
  aiAssessment: string;
}

export interface SentinelState {
  failedAttempts: number;
  lockoutUntil: number | null;
  lockoutCount: number;
  unreadAlerts: SecurityLogEntry[];
  history: SecurityLogEntry[];
}

const SENTINEL_STORAGE_KEY = 'ascendai_security_sentinel_v1';

function getAllSentinelStates(): Record<string, SentinelState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SENTINEL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAllSentinelStates(states: Record<string, SentinelState>): void {
  localStorage.setItem(SENTINEL_STORAGE_KEY, JSON.stringify(states));
}

export function getSentinelState(emailInput: string): SentinelState {
  const email = emailInput.trim().toLowerCase() || 'unknown_actor';
  const all = getAllSentinelStates();
  return (
    all[email] || {
      failedAttempts: 0,
      lockoutUntil: null,
      lockoutCount: 0,
      unreadAlerts: [],
      history: [],
    }
  );
}

export function getRemainingLockoutSeconds(emailInput: string): number {
  const state = getSentinelState(emailInput);
  if (!state.lockoutUntil) return 0;
  const diff = Math.ceil((state.lockoutUntil - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

export async function recordFailedAttempt(
  emailInput: string,
  type: 'WRONG_PASSWORD' | 'WRONG_RECOVERY_KEY'
): Promise<{
  state: SentinelState;
  warningMessage: string;
  isLocked: boolean;
  lockoutSeconds: number;
}> {
  const email = emailInput.trim().toLowerCase() || 'unknown_actor';
  const all = getAllSentinelStates();
  const state = getSentinelState(email);

  state.failedAttempts += 1;
  const now = Date.now();

  let isLocked = false;
  let lockoutSeconds = 0;
  let aiAssessment = '';

  if (state.failedAttempts >= 3) {
    state.lockoutCount += 1;
    lockoutSeconds = Math.min(60 * Math.pow(2, state.lockoutCount - 1), 600);
    state.lockoutUntil = now + lockoutSeconds * 1000;
    state.failedAttempts = 0;
    isLocked = true;

    aiAssessment = await fetchAiThreatAssessment(email, type, state.lockoutCount, lockoutSeconds);

    const lockEntry: SecurityLogEntry = {
      id: `${now}-lock`,
      email,
      event: 'LOCKOUT_TRIGGERED',
      timestamp: now,
      aiAssessment,
    };
    state.unreadAlerts.push(lockEntry);
    state.history = [lockEntry, ...state.history].slice(0, 20);
  } else {
    const remaining = 3 - state.failedAttempts;
    aiAssessment =
      type === 'WRONG_PASSWORD'
        ? `AI Sentinel Alert: Unrecognized password signature detected. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before active vault lockdown.`
        : `AI Sentinel Alert: Invalid Vault Recovery Key signature. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before recovery freeze.`;

    const failEntry: SecurityLogEntry = {
      id: `${now}-fail`,
      email,
      event: type,
      timestamp: now,
      aiAssessment,
    };
    state.unreadAlerts.push(failEntry);
    state.history = [failEntry, ...state.history].slice(0, 20);
  }

  all[email] = state;
  saveAllSentinelStates(all);

  return {
    state,
    warningMessage: aiAssessment,
    isLocked,
    lockoutSeconds,
  };
}

export function clearFailedCounterOnSuccess(emailInput: string): SecurityLogEntry[] {
  const email = emailInput.trim().toLowerCase();
  const all = getAllSentinelStates();
  const state = getSentinelState(email);

  const alertsToShow = [...state.unreadAlerts];
  state.failedAttempts = 0;
  state.lockoutUntil = null;
  state.unreadAlerts = [];

  const successEntry: SecurityLogEntry = {
    id: `${Date.now()}-ok`,
    email,
    event: 'SUCCESSFUL_UNLOCK',
    timestamp: Date.now(),
    aiAssessment: 'Vault identity verified via PBKDF2-SHA256.',
  };
  state.history = [successEntry, ...state.history].slice(0, 20);

  all[email] = state;
  saveAllSentinelStates(all);

  return alertsToShow;
}

async function fetchAiThreatAssessment(
  email: string,
  attemptType: string,
  lockoutCount: number,
  lockoutSeconds: number
): Promise<string> {
  try {
    const res = await fetch('/api/sentinel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, attemptType, lockoutCount, lockoutSeconds }),
    });
    if (!res.ok) throw new Error('Sentinel API offline');
    const data = await res.json();
    if (data.assessment) return data.assessment;
  } catch {
    // Fallback if offline
  }
  return `AI Security Sentinel: Repeated credential mismatch blocked (Incident #${lockoutCount}). Vault locked for ${lockoutSeconds}s to prevent unauthorized access.`;
}

 
