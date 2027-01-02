'use client';

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  ImagePlus,
  Landmark,
  ShieldCheck,
  Sparkles,
  Ticket,
  Wallet,
  Zap,
  X,
} from 'lucide-react';
import {
  PlanTier,
  getActiveSession,
  getAllVaults,
  updateUserVault,
} from '@/lib/cryptoVault';
import { getLiveAppConfig } from '@/lib/appConfigStore';
import { submitCloudUpgradeRequest } from '@/lib/supabaseCloud';
interface UpgradeModalProps {
  currentPlan: PlanTier;
  onClose: () => void;
  onSelectPlan: (plan: PlanTier) => void;
}

const SA_BANK_NAME = process.env.NEXT_PUBLIC_SA_BANK_NAME || 'Bank Zero (Mukuru)';
const SA_ACCOUNT_HOLDER = process.env.NEXT_PUBLIC_SA_ACCOUNT_HOLDER || '';
const SA_ACCOUNT_NUMBER = process.env.NEXT_PUBLIC_SA_ACCOUNT_NUMBER || '';
const SA_BRANCH_CODE = process.env.NEXT_PUBLIC_SA_BRANCH_CODE || '888000';
const USDT_WALLET = process.env.NEXT_PUBLIC_USDT_WALLET || '';

export default function UpgradeModal({ currentPlan, onClose, onSelectPlan }: UpgradeModalProps) {
  const cfg = getLiveAppConfig();
  const activeSession = getActiveSession();

  const [region, setRegion] = useState<'ZA' | 'GLOBAL'>('ZA');
  const [selectedTier, setSelectedTier] = useState<PlanTier | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    'MUKURU_BANK_ZERO' | 'VOUCHER_1V_OTT' | 'CRYPTO_USDT'
  >('MUKURU_BANK_ZERO');
  const [referenceCode, setReferenceCode] = useState('');
  const [payerEmail, setPayerEmail] = useState(activeSession?.email || '');
  const [receiptFile, setReceiptFile] = useState<{
    name: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultBanner, setResultBanner] = useState<{
    autoApproved: boolean;
    message: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const plans: Array<{
    id: PlanTier;
    name: string;
    price: string;
    zarApprox: string;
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
      zarApprox: 'R0',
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
      zarApprox: `~R${Math.round(cfg.prices.monthly * 18.5)}`,
      period: '/ month',
      description: 'Full unlimited power for active professionals.',
      features: [
        'Unlimited AI generations & audio replies',
        'Unlimited 0-100 ATS Match Scans & Auto-Fix',
        'Unlimited AI Image Creation & Studio Editing',
        'Deep Web Research & Isolated General Assistant',
      ],
      cta: currentPlan === 'monthly' ? 'Active Plan' : 'Choose Monthly',
    },
    {
      id: 'yearly',
      name: 'Pro Yearly',
      price: `$${cfg.prices.yearly}`,
      zarApprox: `~R${Math.round(cfg.prices.yearly * 18.5)}`,
      period: '/ year',
      badge: 'MOST POPULAR • SAVE 45%',
      description: 'Best value for continuous career & business growth.',
      features: [
        'Everything in Pro Monthly',
        'Priority Gemini & Imagen Studio access',
        'Unlimited saved sessions & Long-Term AI Memory',
        'Full multimodal voice, camera, PDF & document suite',
      ],
      cta: currentPlan === 'yearly' ? 'Active Plan' : 'Choose Yearly',
    },
    {
      id: 'founder',
      name: "Founder's Lifetime",
      price: `$${cfg.prices.lifetime}`,
      zarApprox: `~R${Math.round(cfg.prices.lifetime * 18.5)}`,
      period: 'one-time',
      badge: 'LIMITED LIFETIME DEAL',
      description: 'Pay once and own Pro forever with zero recurring bills.',
      features: [
        'Lifetime unlimited access to all AI engines',
        'Permanent VIP Founder badge on your profile',
        'All future AscendAI tools included free',
        'Zero monthly or yearly renewals ever',
      ],
      cta: currentPlan === 'founder' ? 'Active Founder Vault' : 'Unlock Lifetime',
    },
  ];

  const handleChoosePlan = (planId: PlanTier) => {
    if (planId === 'free' || planId === currentPlan) return;
    setSelectedTier(planId);
    setResultBanner(null);
    setSubmitError(null);
    setReferenceCode('');
    setReceiptFile(null);
    setPaymentMethod(region === 'ZA' ? 'MUKURU_BANK_ZERO' : 'CRYPTO_USDT');
  };

  const handleCopyAccount = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2000);
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const img = new Image();
  const objectUrl = URL.createObjectURL(file);
  img.onload = () => {
    const maxDim = 1024;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx > -1) {
        setReceiptFile({
          name: file.name,
          mimeType: 'image/jpeg',
          base64: dataUrl.slice(commaIdx + 1),
        });
      }
    }
    URL.revokeObjectURL(objectUrl);
  };
  img.src = objectUrl;
  };

  const handleSubmitPaymentProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTier) return;
    const emailClean = payerEmail.trim().toLowerCase();
    const refClean = referenceCode.trim();
    if (!emailClean || !refClean) {
      setSubmitError('Please enter your account email and payment reference / TxID / voucher PIN.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: emailClean,
          plan_requested: selectedTier.toUpperCase(),
          payment_method: paymentMethod,
          reference_code: refClean,
          receipt_base64: receiptFile?.base64,
          receipt_mime_type: receiptFile?.mimeType,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        autoApproved?: boolean;
        planExpiresAt?: number;
        message?: string;
        error?: string;
      };

      if (res.ok && data.ok) {
        if (data.autoApproved) {
          const localVault = getAllVaults()[emailClean];
          if (localVault) {
            updateUserVault({
              ...localVault,
              plan: selectedTier,
              creditsRemaining: 999999,
              planExpiresAt: data.planExpiresAt,
            });
          }
          onSelectPlan(selectedTier);
        }
   if (!data.autoApproved) {
          const saved = await submitCloudUpgradeRequest({
            user_email: emailClean,
            plan_requested: selectedTier.toUpperCase(),
            payment_method: paymentMethod,
            reference_code: refClean,
          });
          if (!saved.ok) {
            try {
              const existing = JSON.parse(localStorage.getItem('ascend_local_upgrade_requests') || '[]');
              existing.unshift({
                id: `local_${Date.now()}`,
                user_email: emailClean,
                plan_requested: selectedTier.toUpperCase(),
                payment_method: paymentMethod,
                reference_code: refClean,
                status: 'PENDING',
                created_at: new Date().toISOString(),
              });
              localStorage.setItem('ascend_local_upgrade_requests', JSON.stringify(existing));
            } catch {}
          }
        }

        setResultBanner({
          autoApproved: Boolean(data.autoApproved),
          message:
            data.message ||
            'Payment proof submitted! Your upgrade will activate once verified.',
        });
        return;
      }

      const savedDirect = await submitCloudUpgradeRequest({
        user_email: emailClean,
        plan_requested: selectedTier.toUpperCase(),
        payment_method: paymentMethod,
        reference_code: refClean,
      });

      if (!savedDirect.ok) {
        try {
          const existing = JSON.parse(localStorage.getItem('ascend_local_upgrade_requests') || '[]');
          existing.unshift({
            id: `local_${Date.now()}`,
            user_email: emailClean,
            plan_requested: selectedTier.toUpperCase(),
            payment_method: paymentMethod,
            reference_code: refClean,
            status: 'PENDING',
            created_at: new Date().toISOString(),
          });
          localStorage.setItem('ascend_local_upgrade_requests', JSON.stringify(existing));
        } catch {}
      }

      setResultBanner({
        autoApproved: false,
        message: 'Payment proof submitted! Your upgrade will activate once verified.',
      });
    } catch {
      const savedFallback = await submitCloudUpgradeRequest({
        user_email: emailClean,
        plan_requested: selectedTier.toUpperCase(),
        payment_method: paymentMethod,
        reference_code: refClean,
      });
      if (!savedFallback.ok) {
        try {
          const existing = JSON.parse(localStorage.getItem('ascend_local_upgrade_requests') || '[]');
          existing.unshift({
            id: `local_${Date.now()}`,
            user_email: emailClean,
            plan_requested: selectedTier.toUpperCase(),
            payment_method: paymentMethod,
            reference_code: refClean,
            status: 'PENDING',
            created_at: new Date().toISOString(),
          });
          localStorage.setItem('ascend_local_upgrade_requests', JSON.stringify(existing));
        } catch {}
      }
      setResultBanner({
        autoApproved: false,
        message: 'Payment proof submitted! Your upgrade will activate once verified.',
      }); 
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-5">
      <div className="relative max-h-[92dvh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-white shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-6 text-center">
          <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            AI &amp; Blockchain Instant Verification
          </div>
          <h2 className="text-2xl font-extrabold sm:text-3xl">Upgrade Your AscendAI Vault</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Start free with {cfg.freeDailyCredits} daily credits, or unlock unlimited AI power with Monthly, Yearly, or Lifetime.
          </p>

          <div className="mt-4 inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setRegion('ZA');
                setPaymentMethod('MUKURU_BANK_ZERO');
              }}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
                region === 'ZA' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              South Africa (ZAR • Mukuru / Bank Zero / 1Voucher)
            </button>
            <button
              type="button"
              onClick={() => {
                setRegion('GLOBAL');
                setPaymentMethod('CRYPTO_USDT');
              }}
              className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
                region === 'GLOBAL' ? 'bg-cyan-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Global (USD • Instant USDT / USDC)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => {
            const isCurrent = p.id === currentPlan;
            const isSelected = p.id === selectedTier;
            const isFounder = p.id === 'founder';
            return (
              <div
                key={p.id}
  className={`relative flex flex-col justify-between rounded-2xl border p-5 transition ${
                  isSelected
                    ? 'border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400'
                    : isFounder
                    ? 'border-amber-500/40 bg-gradient-to-b from-amber-500/10 to-zinc-900/60'
                    : 'border-zinc-800 bg-zinc-900/50'
                }`}
              >
                <div>
                  {p.badge && (
                    <span className="mb-2 inline-block rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">
                      {p.badge}
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    {isFounder ? (
                      <Crown className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Zap className="h-4 w-4 text-cyan-400" />
                    )}
                    <h3 className="text-base font-bold">{p.name}</h3>
                  </div>

                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold">
                      {region === 'ZA' ? p.zarApprox : p.price}
                    </span>
                    <span className="text-xs text-zinc-400">{p.period}</span>
                  </div>
                  {region === 'ZA' && p.id !== 'free' && (
                    <p className="text-[11px] text-zinc-500">
                      USD equivalent: {p.price} {p.period}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-zinc-400">{p.description}</p>

                  <ul className="mt-4 space-y-2 text-xs text-zinc-300">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || p.id === 'free'}
                  onClick={() => handleChoosePlan(p.id)}
                  className={`mt-5 w-full rounded-xl py-2.5 text-xs font-bold transition ${
                    isCurrent || p.id === 'free'
                      ? 'cursor-default border border-zinc-800 bg-zinc-900 text-zinc-500'
                      : isFounder
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                      : 'bg-cyan-500 text-zinc-950 hover:bg-cyan-400'
                  }`}
                >
                  {p.cta}
                </button>
              </div>
            );
          })}
        </div>

        {selectedTier && (
          <div className="mt-6 rounded-2xl border border-emerald-500/40 bg-zinc-900/90 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                <h3 className="text-sm font-bold uppercase tracking-wide text-emerald-300">
                  Complete Payment for {selectedTier}
                </h3>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                {region === 'ZA' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('MUKURU_BANK_ZERO')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold ${
                        paymentMethod === 'MUKURU_BANK_ZERO'
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border-zinc-700 text-zinc-400'
                      }`}
                    >
                      <Landmark className="h-3.5 w-3.5" />
                      Mukuru / Bank Zero EFT
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('VOUCHER_1V_OTT')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold ${
                        paymentMethod === 'VOUCHER_1V_OTT'
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border-zinc-700 text-zinc-400'
                      }`}
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      1Voucher / OTT Voucher
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CRYPTO_USDT')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400 bg-cyan-500/20 px-3 py-1.5 font-semibold text-cyan-300"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    USDT / USDC (Auto-Verified On-Chain)
                  </button>
                )}
              </div>
            </div>

            {paymentMethod === 'MUKURU_BANK_ZERO' && (
              <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs text-zinc-300">
                <p className="font-semibold text-white">
                  South Africa Instant EFT / Mukuru / Bank Zero Details:
                </p>
                {SA_ACCOUNT_NUMBER ? (
                  <div className="mt-2 space-y-1">
                    <p>
                      Bank: <strong className="text-emerald-300">{SA_BANK_NAME}</strong>
                    </p>
                    {SA_ACCOUNT_HOLDER && (
                      <p>
                        Account Holder: <strong className="text-white">{SA_ACCOUNT_HOLDER}</strong>
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <span>
                        Account Number:{' '}
                        <strong className="font-mono text-white">{SA_ACCOUNT_NUMBER}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(SA_ACCOUNT_NUMBER)}
                        className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedBank ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <p>
                      Branch Code: <strong className="font-mono text-white">{SA_BRANCH_CODE}</strong>
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-zinc-400">
                    Use your registered email as payment reference, or pay with{' '}
                    <strong className="text-white">1Voucher / OTT Voucher</strong>.
                  </p>
                )}
              </div>
            )}

            {paymentMethod === 'VOUCHER_1V_OTT' && (
              <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs text-zinc-300">
                Buy a <strong className="text-white">1Voucher</strong> or{' '}
                <strong className="text-white">OTT Voucher</strong> at any Shoprite, Checkers, PEP,
                Ackermans, or Flash vendor in South Africa, enter the{' '}
                <strong className="text-emerald-300">16-digit Voucher PIN</strong>, and attach a
                photo of your slip for instant AI verification.
              </div>
            )}

            {paymentMethod === 'CRYPTO_USDT' && (
              <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs text-zinc-300">
                {USDT_WALLET ? (
                  <div>
                    <p className="text-zinc-400">
                      Send exact USDT / USDC amount and paste your Transaction Hash (TxID) below for{' '}
                      <strong className="text-cyan-300">instant automatic activation</strong>:
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <code className="break-all rounded bg-zinc-900 px-2 py-1 font-mono text-cyan-300">
                        {USDT_WALLET}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(USDT_WALLET)}
                        className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedBank ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-zinc-400">
                    Global USDT / USDC wallet address is being updated. Enter your email &amp;
                    transaction note below to request an instant payment link.
                  </p>
                )}
              </div>
            )}

            {resultBanner ? (
              <div
                className={`rounded-xl border p-4 text-xs ${
                  resultBanner.autoApproved
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100'
                }`}
              >
                <p className="font-bold">
                  {resultBanner.autoApproved
 ? 'Verified & Unlocked Automatically!'
                    : 'Submitted & Screened by Verification Engine'}
                </p>
                <p className="mt-1">{resultBanner.message}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmitPaymentProof} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="email"
                    required
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="Your AscendAI Account Email"
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    required
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    placeholder={
                      paymentMethod === 'CRYPTO_USDT'
                        ? 'Paste Blockchain Transaction Hash (TxID)'
                        : paymentMethod === 'VOUCHER_1V_OTT'
                        ? 'Enter 16-Digit 1Voucher / OTT PIN'
                        : 'Enter Bank EFT Reference / Proof ID'
                    }
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {submitting ? 'AI Verifying Payment...' : 'Verify & Activate Now'}
                  </button>
                </div>

                {paymentMethod !== 'CRYPTO_USDT' && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200 hover:border-emerald-400">
                      <ImagePlus className="h-4 w-4 text-emerald-400" />
                      <span>
                        {receiptFile
                          ? `Attached: ${receiptFile.name}`
                          : 'Attach Proof of Payment / Voucher Photo (for Instant AI Approval)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleReceiptUpload}
                        className="hidden"
                      />
                    </label>
                    {receiptFile && (
                      <button
                        type="button"
                        onClick={() => setReceiptFile(null)}
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </form>
            )}

            {submitError && <p className="mt-2 text-xs text-red-400">{submitError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

 

 

 
