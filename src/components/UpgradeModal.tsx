
'use client';

import React from 'react';
import { X, Check, Crown, Sparkles, Zap } from 'lucide-react';
import { PlanTier } from '@/lib/cryptoVault';
import { getLiveAppConfig } from '@/lib/appConfigStore';

interface UpgradeModalProps {
  currentPlan: PlanTier;
  onClose: () => void;
  onSelectPlan: (plan: PlanTier) => void;
}

export default function UpgradeModal({ currentPlan, onClose, onSelectPlan }: UpgradeModalProps) {
  const cfg = getLiveAppConfig();

  const plans: Array<{
    id: PlanTier;
    name: string;
    price: string;
    period: string;
    badge?: string;
    description: string;
    features: string[];
    cta: string;
  }> = [
    {
      id: 'free',
      name: 'Starter (Free)',
      price: '$0',
      period: '/ forever',
      description: 'Essential daily tools to test AscendAI.',
      features: [
        `${cfg.freeDailyCredits} AI generations per day (resets every 24h)`,
        'Resume, Cover Letter & Invoice Suite',
        'Voice, Camera & File Reader',
        'Live Document Editor & Multi-Format Export',
      ],
      cta: currentPlan === 'free' ? 'Current Plan' : 'Free Tier',
    },
    {
      id: 'monthly',
      name: 'Pro Monthly',
      price: `$${cfg.prices.monthly}`,
      period: '/ month',
      description: 'Full unlimited power for active professionals.',
      features: [
        'Unlimited AI generations & audio replies',
        'Unlimited 0–100 ATS Match Scans & Auto-Fix',
        'Unlimited AI Image Creation & Studio Editing',
        'Deep Web Research & Isolated General Assistant',
      ],
      cta: currentPlan === 'monthly' ? 'Active Plan' : 'Choose Monthly',
    },
    {
      id: 'yearly',
      name: 'Pro Yearly',
      price: `$${cfg.prices.yearly}`,
      period: '/ year',
      badge: 'MOST POPULAR • SAVE 45%',
      description: 'Best value for continuous career & business growth.',
      features: [
        'Everything in Pro Monthly',
        'Priority Gemini 3.5 Flash-Lite & Imagen 3 access',
        'Unlimited saved sessions & Long-Term AI Memory',
        'Full multimodal voice, camera, PDF & document suite',
      ],
      cta: currentPlan === 'yearly' ? 'Active Plan' : 'Choose Yearly',
    },
    {
      id: 'founder',
      name: "Founder's Lifetime",
      price: `$${cfg.prices.lifetime}`,
      period: 'one-time',
      badge: 'LIMITED LIFETIME DEAL',
      description: 'Pay once and own Pro forever with zero recurring bills.',
      features: [
        'Lifetime unlimited access to all 13 AI engines',
        'Permanent VIP Founder badge on your profile',
        'All future AscendAI tools included free',
        'Zero monthly or yearly renewals ever',
      ],
      cta: currentPlan === 'founder' ? 'Active Founder Vault' : 'Unlock Lifetime',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-5">
      <div className="relative max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-white shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-6 text-center">
          <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            Upgrade Your AscendAI Vault
          </div>
          <h2 className="text-2xl font-extrabold sm:text-3xl">Simple, Transparent Global Plans</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Start free with {cfg.freeDailyCredits} daily credits, or unlock unlimited AI power with Monthly, Yearly, or Lifetime access.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => {
            const isCurrent = currentPlan === p.id;
            const highlight = p.id === 'yearly' || p.id === 'founder';
            return (
              <div
                key={p.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  highlight
                    ? 'border-violet-500/60 bg-gradient-to-b from-violet-950/30 to-zinc-900/90'
                    : 'border-zinc-800 bg-zinc-900/60'
                }`}
              >
                <div>
                  {p.badge ? (
                    <span className="mb-3 inline-block rounded-full bg-gradient-to-r from-violet-600 to-cyan-500 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                      {p.badge}
                    </span>
                  ) : (
                    <span className="mb-3 inline-block h-5" />
                  )}
                  <h3 className="text-lg font-bold">{p.name}</h3>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold">{p.price}</span>
                    <span className="text-xs text-zinc-400">{p.period}</span>
                  </div>
                  <p className="mt-2 text-xs text-zinc-400">{p.description}</p>

                  <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-4 text-xs text-zinc-300">
                    {p.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || p.id === 'free'}
                  onClick={() => onSelectPlan(p.id)}
                  className={`mt-6 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
                    isCurrent
                      ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : highlight
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-lg hover:opacity-95'
                      : 'border border-zinc-700 bg-zinc-800 text-white hover:bg-zinc-700'
                  } disabled:cursor-default`}
                >
                  {p.id === 'founder' ? (
                    <Crown className="h-3.5 w-3.5" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  {p.cta}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

 
