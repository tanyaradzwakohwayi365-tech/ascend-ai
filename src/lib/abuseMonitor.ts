
import { setUserBanStatus } from './cryptoVault';
import { logAppOperation } from './appOpsLogger';

export interface UserAbuseIncident {
  id: string;
  userEmail: string;
  userName: string;
  category: 'ABUSIVE_OR_UNSAFE' | 'PROMPT_INJECTION' | 'OUT_OF_SCOPE' | 'BRUTE_FORCE';
  reason: string;
  snippet: string;
  riskLevel: 'LOW' | 'ELEVATED' | 'CRITICAL';
  timestamp: number;
}

const ABUSE_LOG_KEY = 'ascendai_user_abuse_incidents_v1';

export function getAllAbuseIncidents(): UserAbuseIncident[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ABUSE_LOG_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function recordUserAbuseIncident(input: {
  userEmail: string;
  userName: string;
  category: UserAbuseIncident['category'];
  reason: string;
  snippet: string;
  autoBanThreshold?: number;
}): { incident: UserAbuseIncident; totalUserStrikes: number; autoBanned: boolean } {
  const email = input.userEmail.trim().toLowerCase();
  const existing = getAllAbuseIncidents();
  const priorUserCount = existing.filter((i) => i.userEmail === email).length;
  const totalUserStrikes = priorUserCount + 1;

  const riskLevel: UserAbuseIncident['riskLevel'] =
    input.category === 'ABUSIVE_OR_UNSAFE' || totalUserStrikes >= 3
      ? 'CRITICAL'
      : input.category === 'PROMPT_INJECTION' || totalUserStrikes === 2
      ? 'ELEVATED'
      : 'LOW';

  const incident: UserAbuseIncident = {
    id: `abuse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userEmail: email,
    userName: input.userName,
    category: input.category,
    reason: input.reason,
    snippet: input.snippet.slice(0, 180),
    riskLevel,
    timestamp: Date.now(),
  };

  if (typeof window !== 'undefined') {
    localStorage.setItem(ABUSE_LOG_KEY, JSON.stringify([incident, ...existing].slice(0, 200)));
  }

  logAppOperation({
    category: 'SECURITY',
    actorEmail: email,
    detail: `AI Guard flagged ${input.userName} (${email}) — ${input.category} [Strike #${totalUserStrikes}]`,
  });

  let autoBanned = false;
  const threshold = input.autoBanThreshold ?? 3;
  if (email !== 'tanyaradzwakohwayi365@gmail.com' && totalUserStrikes >= threshold) {
    setUserBanStatus(
      email,
      true,
      `Auto-banned by AscendAI Behavioral Engine after ${totalUserStrikes} policy violations (${input.category}).`
    );
    logAppOperation({
      category: 'ADMIN_BAN',
      actorEmail: 'AI_ABUSE_ENGINE',
      detail: `Autonomous AI Engine banned ${email} after ${totalUserStrikes} abuse strikes`,
    });
    autoBanned = true;
  }

  return { incident, totalUserStrikes, autoBanned };
}

export function clearAbuseIncidentsForUser(emailInput: string): void {
  const email = emailInput.trim().toLowerCase();
  const remaining = getAllAbuseIncidents().filter((i) => i.userEmail !== email);
  localStorage.setItem(ABUSE_LOG_KEY, JSON.stringify(remaining));
}

 
