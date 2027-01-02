const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
  ''
).trim();

export interface CloudUserRecord {
  email: string;
  name: string;
  password_hash: string;
  plan: string;
  credits: number;
  is_banned: boolean;
  vault_payload: Record<string, unknown>;
  updated_at?: string;
}

export interface CloudDeviceRecord {
  id: string;
  user_email: string;
  device_id: string;
  device_label: string;
  is_trusted: boolean;
  last_seen: string;
}

export interface CloudUpgradeRecord {
  id: string;
  user_email: string;
  plan_requested: string;
  payment_method: string;
  reference_code: string;
  status: string;
  created_at: string;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const cleanKey = SUPABASE_ANON_KEY.replace(/\s+/g, '');
  const headers: Record<string, string> = {
    apikey: cleanKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (cleanKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }
  return headers;
}

export function getOrCreateDeviceId(): { deviceId: string; deviceLabel: string } {
  if (typeof window === 'undefined') {
    return { deviceId: 'server', deviceLabel: 'Server' };
  }
  let deviceId = window.localStorage.getItem('ascend_device_id') || '';
  if (!deviceId) {
    deviceId = 'dev_' + Math.random().toString(36).slice(2) + '_' + Date.now().toString(36);
    window.localStorage.setItem('ascend_device_id', deviceId);
  }
  const ua = window.navigator.userAgent || '';
  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android Phone';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS Device';
  else if (/Windows/i.test(ua)) os = 'Windows PC';
  else if (/Mac/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return { deviceId, deviceLabel: os + ' (' + browser + ')' };
}
export async function sendEmailOtp(email: string): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  if (!isSupabaseConfigured()) return { ok: true, skipped: true };
  try {
    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/auth/v1/otp`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ email: email.trim().toLowerCase(), create_user: true }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { msg?: string; message?: string; error_description?: string };
      const detail = err.msg || err.message || err.error_description || '';
      if (res.status === 429 || detail.toLowerCase().includes('rate limit')) {
        return { ok: true, skipped: true };
      }
      return { ok: false, error: detail || `Verification service error (${res.status}).` };
    }
    return { ok: true };
  } catch {
    return { ok: true, skipped: true };
  }
}

export async function verifyEmailOtp(email: string, token: string): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  try {
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.trim();
    for (const otpType of ['email', 'signup', 'magiclink']) {
      const res = await fetch(SUPABASE_URL + '/auth/v1/verify', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ email: cleanEmail, token: cleanToken, type: otpType }),
      });
      if (res.ok) return { ok: true };
    }
    return { ok: false, error: 'Invalid or expired 6-digit verification code.' };
  } catch {
    return { ok: false, error: 'Network error while verifying code.' };
  }
}

export async function syncUserToCloud(record: CloudUserRecord): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const res = await fetch(SUPABASE_URL + '/rest/v1/ascend_users?on_conflict=email', {
      method: 'POST',
      headers: getHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        ...record,
        email: record.email.trim().toLowerCase(),
        updated_at: new Date().toISOString(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchUserFromCloud(email: string): Promise<CloudUserRecord | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const cleanEmail = encodeURIComponent(email.trim().toLowerCase());
    const res = await fetch(SUPABASE_URL + '/rest/v1/ascend_users?email=eq.' + cleanEmail + '&select=*', {
      headers: getHeaders(),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as CloudUserRecord[];
    return rows[0] || null;
  } catch {
    return null;
  }
}

export async function fetchAllCloudUsers(): Promise<CloudUserRecord[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const res = await fetch(SUPABASE_URL + '/rest/v1/ascend_users?select=*&order=updated_at.desc', {
      headers: getHeaders(),
    });
    if (!res.ok) return [];
    return (await res.json()) as CloudUserRecord[];
  } catch {
    return [];
  }
}

export async function registerAndCheckDevice(userEmail: string): Promise<{ isNewOrUntrusted: boolean; deviceLabel: string }> {
  const { deviceId, deviceLabel } = getOrCreateDeviceId();
  if (!isSupabaseConfigured()) return { isNewOrUntrusted: false, deviceLabel };
  try {
    const cleanEmail = userEmail.trim().toLowerCase();
    const res = await fetch(
      SUPABASE_URL + '/rest/v1/ascend_devices?user_email=eq.' + encodeURIComponent(cleanEmail) + '&device_id=eq.' + encodeURIComponent(deviceId),
      { headers: getHeaders() }
    );
    const rows = res.ok ? ((await res.json()) as CloudDeviceRecord[]) : [];
    const existing = rows[0];

    await fetch(SUPABASE_URL + '/rest/v1/ascend_devices?on_conflict=user_email,device_id', {
      method: 'POST',
      headers: getHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        user_email: cleanEmail,
        device_id: deviceId,
        device_label: deviceLabel,
        is_trusted: existing ? existing.is_trusted : false,
        last_seen: new Date().toISOString(),
      }),
    });

    return { isNewOrUntrusted: !existing || !existing.is_trusted, deviceLabel };
  } catch {
    return { isNewOrUntrusted: false, deviceLabel };
  }
}

export async function trustCurrentDevice(userEmail: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { deviceId, deviceLabel } = getOrCreateDeviceId();
  const cleanEmail = userEmail.trim().toLowerCase();
  await fetch(SUPABASE_URL + '/rest/v1/ascend_devices?on_conflict=user_email,device_id', {
    method: 'POST',
    headers: getHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({
      user_email: cleanEmail,
      device_id: deviceId,
      device_label: deviceLabel,
      is_trusted: true,
      last_seen: new Date().toISOString(),
    }),
  });
}

export async function fetchUserDevices(userEmail: string): Promise<CloudDeviceRecord[]> {
  if (!isSupabaseConfigured()) return [];
  const cleanEmail = encodeURIComponent(userEmail.trim().toLowerCase());
  const res = await fetch(SUPABASE_URL + '/rest/v1/ascend_devices?user_email=eq.' + cleanEmail + '&order=last_seen.desc', {
    headers: getHeaders(),
  });
  return res.ok ? ((await res.json()) as CloudDeviceRecord[]) : [];
}

export async function revokeOtherDevices(userEmail: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { deviceId } = getOrCreateDeviceId();
  const cleanEmail = encodeURIComponent(userEmail.trim().toLowerCase());
  await fetch(
    SUPABASE_URL + '/rest/v1/ascend_devices?user_email=eq.' + cleanEmail + '&device_id=neq.' + encodeURIComponent(deviceId),
    { method: 'DELETE', headers: getHeaders() }
  );
}

export async function submitCloudUpgradeRequest(req: {
  user_email: string;
  plan_requested: string;
  payment_method: string;
  reference_code: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase URL or API key missing in browser build.' };
  }
  try {
    const cleanUrl = SUPABASE_URL.trim().replace(/\/+$/, '');
    const res = await fetch(`${cleanUrl}/rest/v1/ascend_upgrade_requests`, {
      method: 'POST',
      headers: getHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify({
        ...req,
        user_email: req.user_email.trim().toLowerCase(),
        status: 'PENDING',
      }),
    });
    if (!res.ok) {
      const detail = await res.text();
      return { ok: false, error: `Supabase ${res.status}: ${detail}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
export async function fetchPendingUpgrades(): Promise<CloudUpgradeRecord[]> {
  if (!isSupabaseConfigured()) return [];
  const res = await fetch(SUPABASE_URL + '/rest/v1/ascend_upgrade_requests?order=created_at.desc', {
    headers: getHeaders(),
  });
  return res.ok ? ((await res.json()) as CloudUpgradeRecord[]) : [];
}

export async function resolveCloudUpgrade(id: string, status: 'APPROVED' | 'REJECTED'): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const res = await fetch(SUPABASE_URL + '/rest/v1/ascend_upgrade_requests?id=eq.' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: getHeaders({ Prefer: 'return=minimal' }),
    body: JSON.stringify({ status }),
  });
  return res.ok;
}

 
