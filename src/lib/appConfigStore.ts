
export interface LiveAppConfig {
  appName: string;
  tagline: string;
  activeTextModel: string;
  freeDailyCredits: number;
  prices: {
    monthly: number;
    yearly: number;
    lifetime: number;
  };
  paystackLinks: {
    monthly: string;
    yearly: string;
    lifetime: string;
  };
  features: {
    allowSignups: boolean;
    deepResearch: boolean;
    imageStudio: boolean;
    voiceAudio: boolean;
    maintenanceMode: boolean;
  };
  globalAnnouncement: string;
  customSystemOverride: string;
  manualRevenueEntries: Array<{
    id: string;
    label: string;
    amountUsd: number;
    tier: 'monthly' | 'yearly' | 'founder';
    createdAt: number;
  }>;
  updatedAt: number;
}

const APP_CONFIG_KEY = 'ascendai_live_app_config_v1';

export const DEFAULT_APP_CONFIG: LiveAppConfig = {
  appName: 'AscendAI',
  tagline: 'Your unfair advantage to land your next role.',
  activeTextModel: 'gemini-3.5-flash-lite',
  freeDailyCredits: 5,
  prices: {
    monthly: 12,
    yearly: 79,
    lifetime: 149,
  },
  paystackLinks: {
    monthly: '',
    yearly: '',
    lifetime: '',
  },
  features: {
    allowSignups: true,
    deepResearch: true,
    imageStudio: true,
    voiceAudio: true,
    maintenanceMode: false,
  },
  globalAnnouncement: '',
  customSystemOverride: '',
  manualRevenueEntries: [],
  updatedAt: Date.now(),
};

export function getLiveAppConfig(): LiveAppConfig {
  if (typeof window === 'undefined') return DEFAULT_APP_CONFIG;
  try {
    const raw = localStorage.getItem(APP_CONFIG_KEY);
    if (!raw) return DEFAULT_APP_CONFIG;
    return { ...DEFAULT_APP_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_APP_CONFIG;
  }
}

export function saveLiveAppConfig(next: LiveAppConfig): LiveAppConfig {
  const stamped: LiveAppConfig = { ...next, updatedAt: Date.now() };
  if (typeof window !== 'undefined') {
    localStorage.setItem(APP_CONFIG_KEY, JSON.stringify(stamped));
    window.dispatchEvent(new Event('ascendai-config-updated'));
  }
  return stamped;
}

export function resetLiveAppConfig(): LiveAppConfig {
  return saveLiveAppConfig(DEFAULT_APP_CONFIG);
}

 
