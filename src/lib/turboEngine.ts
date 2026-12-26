
const TURBO_CACHE_KEY = 'ascendai_turbo_cache_v1';
const TURBO_STATS_KEY = 'ascendai_turbo_stats_v1';

interface CachedEntry {
  text: string;
  createdAt: number;
}

export interface TurboTelemetry {
  totalAcceleratedRuns: number;
  instantCacheHits: number;
  averageLatencyMs: number;
}

function hashPayloadSignature(raw: string): string {
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 33) ^ raw.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

export function compressContextForSpeed(text: string, maxChars = 12000): string {
  if (!text) return '';
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxChars);
}

export function buildTurboSignature(parts: {
  engineId: string;
  prompt: string;
  masterResume?: string;
  jobDescription?: string;
  language?: string;
}): string {
  const joined = `${parts.engineId}|${parts.language || 'auto'}|${parts.prompt.trim()}|${(
    parts.masterResume || ''
  ).slice(0, 1500)}|${(parts.jobDescription || '').slice(0, 1500)}`;
  return hashPayloadSignature(joined);
}

export function getCachedTurboResponse(signature: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(TURBO_CACHE_KEY);
    if (!raw) return null;
    const cache: Record<string, CachedEntry> = JSON.parse(raw);
    const hit = cache[signature];
    if (!hit) return null;
    if (Date.now() - hit.createdAt > 12 * 60 * 60 * 1000) {
      delete cache[signature];
      localStorage.setItem(TURBO_CACHE_KEY, JSON.stringify(cache));
      return null;
    }
    recordTurboMetric(4, true);
    return hit.text;
  } catch {
    return null;
  }
}

export function saveCachedTurboResponse(signature: string, text: string): void {
  if (typeof window === 'undefined' || !text.trim()) return;
  try {
    const raw = localStorage.getItem(TURBO_CACHE_KEY);
    const cache: Record<string, CachedEntry> = raw ? JSON.parse(raw) : {};
    const keys = Object.keys(cache);
    if (keys.length >= 40) {
      delete cache[keys[0]];
    }
    cache[signature] = { text, createdAt: Date.now() };
    localStorage.setItem(TURBO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota limits
  }
}

export function recordTurboMetric(latencyMs: number, wasCacheHit = false): void {
  if (typeof window === 'undefined') return;
  try {
    const stats = getTurboTelemetry();
    const nextTotal = stats.totalAcceleratedRuns + 1;
    const nextAvg = Math.round(
      (stats.averageLatencyMs * stats.totalAcceleratedRuns + latencyMs) / nextTotal
    );
    const updated: TurboTelemetry = {
      totalAcceleratedRuns: nextTotal,
      instantCacheHits: stats.instantCacheHits + (wasCacheHit ? 1 : 0),
      averageLatencyMs: nextAvg,
    };
    localStorage.setItem(TURBO_STATS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
}

export function getTurboTelemetry(): TurboTelemetry {
  if (typeof window === 'undefined') {
    return { totalAcceleratedRuns: 0, instantCacheHits: 0, averageLatencyMs: 360 };
  }
  try {
    const raw = localStorage.getItem(TURBO_STATS_KEY);
    return raw
      ? JSON.parse(raw)
      : { totalAcceleratedRuns: 0, instantCacheHits: 0, averageLatencyMs: 360 };
  } catch {
    return { totalAcceleratedRuns: 0, instantCacheHits: 0, averageLatencyMs: 360 };
  }
}

 
