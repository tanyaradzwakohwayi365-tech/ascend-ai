
'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, Wrench, Target } from 'lucide-react';

export interface AtsResultData {
  score: number;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  criticalFixes: string[];
}

interface AtsScorecardProps {
  data: AtsResultData;
  onAutoFixMissingKeywords: (missing: string[]) => void;
}

export default function AtsScorecard({ data, onAutoFixMissingKeywords }: AtsScorecardProps) {
  const scoreColor =
    data.score >= 80
      ? 'text-emerald-400 border-emerald-500/50'
      : data.score >= 60
      ? 'text-amber-400 border-amber-500/50'
      : 'text-rose-400 border-rose-500/50';

  return (
    <div className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 text-white">
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div
          className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 bg-zinc-950 ${scoreColor}`}
        >
          <span className="text-2xl font-extrabold">{data.score}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">/ 100 ATS</span>
        </div>
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
            <Target className="h-3.5 w-3.5" />
            ATS Compatibility Report
          </div>
          <p className="mt-1 text-sm text-zinc-200">{data.summary}</p>
        </div>
      </div>

      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Matched Keywords ({data.matchedKeywords.length})
        </h4>
        <div className="flex flex-wrap gap-1.5">
          {data.matchedKeywords.map((kw) => (
            <span
              key={kw}
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300"
            >
              {kw}
            </span>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            Missing Keywords ({data.missingKeywords.length})
          </h4>
          {data.missingKeywords.length > 0 && (
            <button
              type="button"
              onClick={() => onAutoFixMissingKeywords(data.missingKeywords)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-3 py-1.5 text-xs font-bold text-white shadow hover:opacity-95"
            >
              <Wrench className="h-3.5 w-3.5" />
              Auto-Fix Resume with Missing Keywords
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {data.missingKeywords.map((kw) => (
            <span
              key={kw}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300"
            >
              {kw}
            </span>
          ))}
        </div>
      </div>

      {data.criticalFixes.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            Recommended Improvements
          </h4>
          <ul className="space-y-1.5 text-xs text-zinc-300">
            {data.criticalFixes.map((fix, i) => (
              <li key={i}>• {fix}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

 
