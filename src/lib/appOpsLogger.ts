
export interface DailyOpEvent {
  id: string;
  category: 'USER_SIGNUP' | 'USER_SIGNIN' | 'AI_TASK' | 'SUBSCRIPTION' | 'SECURITY' | 'ADMIN_BAN';
  actorEmail: string;
  detail: string;
  revenueDeltaUsd?: number;
  timestamp: number;
}

const OPS_LOG_KEY = 'ascendai_daily_ops_log_v1';

export function getAllDailyOps(): DailyOpEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OPS_LOG_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function logAppOperation(
  entry: Omit<DailyOpEvent, 'id' | 'timestamp'>
): DailyOpEvent {
  const fullEntry: DailyOpEvent = {
    ...entry,
    id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  };

  if (typeof window !== 'undefined') {
    const current = getAllDailyOps();
    const updated = [fullEntry, ...current].slice(0, 200);
    localStorage.setItem(OPS_LOG_KEY, JSON.stringify(updated));
  }

  return fullEntry;
}

export function getDailyOperationsSummary() {
  const ops = getAllDailyOps();
  const todayStr = new Date().toISOString().split('T')[0];

  const todayOps = ops.filter(
    (o) => new Date(o.timestamp).toISOString().split('T')[0] === todayStr
  );

  const aiTasksToday = todayOps.filter((o) => o.category === 'AI_TASK').length;
  const signupsToday = todayOps.filter((o) => o.category === 'USER_SIGNUP').length;
  const upgradesToday = todayOps.filter((o) => o.category === 'SUBSCRIPTION').length;
  const securityBlocksToday = todayOps.filter((o) => o.category === 'SECURITY').length;

  const last7Days: Array<{ date: string; tasks: number; revenueUsd: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split('T')[0];
    const dayItems = ops.filter(
      (o) => new Date(o.timestamp).toISOString().split('T')[0] === key
    );
    const dayRev = dayItems.reduce((sum, item) => sum + (item.revenueDeltaUsd || 0), 0);
    last7Days.push({
      date: key.slice(5),
      tasks: dayItems.length,
      revenueUsd: dayRev,
    });
  }

  return {
    allOps: ops,
    todayCount: todayOps.length,
    aiTasksToday,
    signupsToday,
    upgradesToday,
    securityBlocksToday,
    last7Days,
  };
}

 
