
'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  FileText,
  Target,
  Mic,
  Send,
  Image as ImageIcon,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Check,
  Crown,
  Receipt,
  Globe,
} from 'lucide-react';
import Logo from './Logo';
import InstallAppButton from './InstallAppButton';
import { getLiveAppConfig } from '@/lib/appConfigStore';

interface LandingPageProps {
  onOpenAuth: (mode: 'signin' | 'signup') => void;
}

export default function LandingPage({ onOpenAuth }: LandingPageProps) {
  const cfg = getLiveAppConfig();
  const [demoRole, setDemoRole] = useState('Full-Stack Software Engineer');
  const [demoBullet, setDemoBullet] = useState(
    'Built web apps for clients and helped improve website speed and user signups.'
  );
  const [demoResult, setDemoResult] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleRunLivePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoBullet.trim()) return;
    setDemoLoading(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'landing-demo',
          singleInput: `Target Role: ${demoRole}\nRaw Resume Line: ${demoBullet}`,
          stream: false,
        }),
      });
      const data = await res.json();
      setDemoResult(data.text || 'Preview unavailable.');
    } catch {
      setDemoResult('Unable to reach preview engine right now. Create your free vault to test.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-white">
      {/* Live Announcement Banner if set in Founder Dashboard */}
      {cfg.globalAnnouncement && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-semibold text-amber-200">
          {cfg.globalAnnouncement}
        </div>
      )}

      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Logo size="md" />
          <div className="flex items-center gap-2 sm:gap-3">
            <InstallAppButton />
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 sm:text-sm"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg transition hover:opacity-95 sm:text-sm"
            >
              Create Free Account
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-4 pb-16 pt-14 text-center sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute left-1/2 top-10 h-80 w-80 -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="relative mx-auto max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            13 Built-In AI Engines • Voice, Camera, PDF, Invoices &amp; Multilingual
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">
            Your Unfair Advantage to{' '}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
              Land &amp; Win Every Opportunity
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            AscendAI tailors resumes, generates professional invoices and cover letters, runs 0–100 ATS match scans, conducts strict voice mock interviews, researches companies live, and edits images inside an encrypted vault.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 px-7 py-3.5 text-base font-bold text-white shadow-xl transition hover:opacity-95 sm:w-auto"
            >
              Start Free ({cfg.freeDailyCredits} Credits/Day)
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-7 py-3.5 text-base font-semibold text-zinc-200 transition hover:bg-zinc-800 sm:w-auto"
            >
              Unlock Existing Vault
            </button>
          </div>
        </div>

        {/* Live Interactive AI Preview Box */}
        <div className="mx-auto mt-14 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 text-left shadow-2xl sm:p-7">
          <div className="mb-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
              <Sparkles className="h-4 w-4" />
              Try Live AscendAI Preview Engine (No Sign-In Needed)
            </span>
          </div>

          <form onSubmit={handleRunLivePreview} className="space-y-3">
            <input
              type="text"
              value={demoRole}
              onChange={(e) => setDemoRole(e.target.value)}
              placeholder="Target Role (e.g. Product Manager)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
            />
            <textarea
              rows={2}
              value={demoBullet}
              onChange={(e) => setDemoBullet(e.target.value)}
              placeholder="Paste a weak resume line to see AscendAI upgrade it..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={demoLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white shadow hover:opacity-95 disabled:opacity-50"
            >
              {demoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Upgrade Bullet Now
            </button>
          </form>

          {demoResult && (
            <div className="mt-4 whitespace-pre-wrap rounded-xl border border-cyan-500/30 bg-zinc-900/90 p-4 text-sm leading-relaxed text-zinc-200">
              {demoResult}
            </div>
          )}
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: FileText,
              title: 'Resume & Cover Letter Architect',
              desc: 'Grounds every bullet in your real experience and portfolio projects with zero hallucination.',
            },
            {
              icon: Receipt,
              title: 'Invoices, Proposals & Emails',
              desc: 'Generates itemized client invoices, quotes, and executive emails ready to edit and export as PDF or Word.',
            },
            {
              icon: Target,
              title: '0–100 ATS Match Scorer',
              desc: 'Scans missing keywords against any job description and auto-fixes your resume in 1 click.',
            },
            {
              icon: Mic,
              title: 'Camera, Voice & File Reader',
              desc: 'Snap photos of documents, record voice answers, or upload PDFs and links for instant AI analysis.',
            },
            {
              icon: Globe,
              title: 'Multilingual & General AI',
              desc: 'Understands and responds in English, isiZulu, isiXhosa, Afrikaans, French, Spanish, and 100+ languages.',
            },
            {
              icon: Send,
              title: 'Deep Research & Outreach',
              desc: 'Live web-grounded company research, salary benchmarks, LinkedIn notes, and cold emails.',
            },
            {
              icon: ImageIcon,
              title: 'AI Image Creation Studio',
              desc: 'Generate LinkedIn banners, edit photos with AI, add text overlays, and export PNGs.',
            },
            {
              icon: ShieldCheck,
              title: 'Zero-Trust Vault & Sentinel',
              desc: 'PBKDF2-SHA256 encryption, AES-GCM recovery key locker, and AI threat protection.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-5 transition hover:border-violet-500/40"
            >
              <item.icon className="mb-3 h-6 w-6 text-cyan-400" />
              <h3 className="text-base font-bold">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Pricing Preview */}

Tanyaradzwa Kohwayi <dgod9053@gmail.com>
4:36 PM (0 minutes ago)
to me

'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  FileText,
  Target,
  Mic,
  Send,
  Image as ImageIcon,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Check,
  Crown,
  Receipt,
  Globe,
} from 'lucide-react';
import Logo from './Logo';
import InstallAppButton from './InstallAppButton';
import { getLiveAppConfig } from '@/lib/appConfigStore';

interface LandingPageProps {
  onOpenAuth: (mode: 'signin' | 'signup') => void;
}

export default function LandingPage({ onOpenAuth }: LandingPageProps) {
  const cfg = getLiveAppConfig();
  const [demoRole, setDemoRole] = useState('Full-Stack Software Engineer');
  const [demoBullet, setDemoBullet] = useState(
    'Built web apps for clients and helped improve website speed and user signups.'
  );
  const [demoResult, setDemoResult] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleRunLivePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoBullet.trim()) return;
    setDemoLoading(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'landing-demo',
          singleInput: `Target Role: ${demoRole}\nRaw Resume Line: ${demoBullet}`,
          stream: false,
        }),
      });
      const data = await res.json();
      setDemoResult(data.text || 'Preview unavailable.');
    } catch {
      setDemoResult('Unable to reach preview engine right now. Create your free vault to test.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-white">
      {/* Live Announcement Banner if set in Founder Dashboard */}
      {cfg.globalAnnouncement && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-semibold text-amber-200">
          {cfg.globalAnnouncement}
        </div>
      )}

      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Logo size="md" />
          <div className="flex items-center gap-2 sm:gap-3">
            <InstallAppButton />
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 sm:text-sm"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg transition hover:opacity-95 sm:text-sm"
            >
              Create Free Account
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-4 pb-16 pt-14 text-center sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute left-1/2 top-10 h-80 w-80 -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="relative mx-auto max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            13 Built-In AI Engines • Voice, Camera, PDF, Invoices &amp; Multilingual
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">
            Your Unfair Advantage to{' '}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
              Land &amp; Win Every Opportunity
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            AscendAI tailors resumes, generates professional invoices and cover letters, runs 0–100 ATS match scans, conducts strict voice mock interviews, researches companies live, and edits images inside an encrypted vault.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 px-7 py-3.5 text-base font-bold text-white shadow-xl transition hover:opacity-95 sm:w-auto"
            >
              Start Free ({cfg.freeDailyCredits} Credits/Day)
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-7 py-3.5 text-base font-semibold text-zinc-200 transition hover:bg-zinc-800 sm:w-auto"
            >
              Unlock Existing Vault
            </button>
          </div>
        </div>

        {/* Live Interactive AI Preview Box */}
        <div className="mx-auto mt-14 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 text-left shadow-2xl sm:p-7">
          <div className="mb-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
              <Sparkles className="h-4 w-4" />
              Try Live AscendAI Preview Engine (No Sign-In Needed)
            </span>
          </div>

          <form onSubmit={handleRunLivePreview} className="space-y-3">
            <input
              type="text"
              value={demoRole}
              onChange={(e) => setDemoRole(e.target.value)}
              placeholder="Target Role (e.g. Product Manager)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
            />
            <textarea
              rows={2}
              value={demoBullet}
              onChange={(e) => setDemoBullet(e.target.value)}
              placeholder="Paste a weak resume line to see AscendAI upgrade it..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={demoLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white shadow hover:opacity-95 disabled:opacity-50"
            >
              {demoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Upgrade Bullet Now
            </button>
          </form>

          {demoResult && (
            <div className="mt-4 whitespace-pre-wrap rounded-xl border border-cyan-500/30 bg-zinc-900/90 p-4 text-sm leading-relaxed text-zinc-200">
              {demoResult}
            </div>
          )}
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: FileText,
              title: 'Resume & Cover Letter Architect',
              desc: 'Grounds every bullet in your real experience and portfolio projects with zero hallucination.',
            },
            {
              icon: Receipt,
              title: 'Invoices, Proposals & Emails',
              desc: 'Generates itemized client invoices, quotes, and executive emails ready to edit and export as PDF or Word.',
            },
            {
              icon: Target,
              title: '0–100 ATS Match Scorer',
              desc: 'Scans missing keywords against any job description and auto-fixes your resume in 1 click.',
            },
            {
              icon: Mic,
              title: 'Camera, Voice & File Reader',
              desc: 'Snap photos of documents, record voice answers, or upload PDFs and links for instant AI analysis.',
            },
            {
              icon: Globe,
              title: 'Multilingual & General AI',
              desc: 'Understands and responds in English, isiZulu, isiXhosa, Afrikaans, French, Spanish, and 100+ languages.',
            },
            {
              icon: Send,
              title: 'Deep Research & Outreach',
              desc: 'Live web-grounded company research, salary benchmarks, LinkedIn notes, and cold emails.',
            },
            {
              icon: ImageIcon,
              title: 'AI Image Creation Studio',
              desc: 'Generate LinkedIn banners, edit photos with AI, add text overlays, and export PNGs.',
            },
            {
              icon: ShieldCheck,
              title: 'Zero-Trust Vault & Sentinel',
              desc: 'PBKDF2-SHA256 encryption, AES-GCM recovery key locker, and AI threat protection.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-5 transition hover:border-violet-500/40"
            >
              <item.icon className="mb-3 h-6 w-6 text-cyan-400" />
              <h3 className="text-base font-bold">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Pricing Preview */}

Tanyaradzwa Kohwayi <dgod9053@gmail.com>
4:36 PM (0 minutes ago)
to me

'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  FileText,
  Target,
  Mic,
  Send,
  Image as ImageIcon,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Check,
  Crown,
  Receipt,
  Globe,
} from 'lucide-react';
import Logo from './Logo';
import InstallAppButton from './InstallAppButton';
import { getLiveAppConfig } from '@/lib/appConfigStore';

interface LandingPageProps {
  onOpenAuth: (mode: 'signin' | 'signup') => void;
}

export default function LandingPage({ onOpenAuth }: LandingPageProps) {
  const cfg = getLiveAppConfig();
  const [demoRole, setDemoRole] = useState('Full-Stack Software Engineer');
  const [demoBullet, setDemoBullet] = useState(
    'Built web apps for clients and helped improve website speed and user signups.'
  );
  const [demoResult, setDemoResult] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleRunLivePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoBullet.trim()) return;
    setDemoLoading(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engineId: 'landing-demo',
          singleInput: `Target Role: ${demoRole}\nRaw Resume Line: ${demoBullet}`,
          stream: false,
        }),
      });
      const data = await res.json();
      setDemoResult(data.text || 'Preview unavailable.');
    } catch {
      setDemoResult('Unable to reach preview engine right now. Create your free vault to test.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-white">
      {/* Live Announcement Banner if set in Founder Dashboard */}
      {cfg.globalAnnouncement && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-semibold text-amber-200">
          {cfg.globalAnnouncement}
        </div>
      )}

      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Logo size="md" />
          <div className="flex items-center gap-2 sm:gap-3">
            <InstallAppButton />
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 sm:text-sm"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg transition hover:opacity-95 sm:text-sm"
            >
              Create Free Account
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-4 pb-16 pt-14 text-center sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute left-1/2 top-10 h-80 w-80 -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="relative mx-auto max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            13 Built-In AI Engines • Voice, Camera, PDF, Invoices &amp; Multilingual
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">
            Your Unfair Advantage to{' '}
            <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
              Land &amp; Win Every Opportunity
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            AscendAI tailors resumes, generates professional invoices and cover letters, runs 0–100 ATS match scans, conducts strict voice mock interviews, researches companies live, and edits images inside an encrypted vault.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 px-7 py-3.5 text-base font-bold text-white shadow-xl transition hover:opacity-95 sm:w-auto"
            >
              Start Free ({cfg.freeDailyCredits} Credits/Day)
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signin')}
              className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-7 py-3.5 text-base font-semibold text-zinc-200 transition hover:bg-zinc-800 sm:w-auto"
            >
              Unlock Existing Vault
            </button>
          </div>
        </div>

        {/* Live Interactive AI Preview Box */}
        <div className="mx-auto mt-14 max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-950/90 p-5 text-left shadow-2xl sm:p-7">
          <div className="mb-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-400">
              <Sparkles className="h-4 w-4" />
              Try Live AscendAI Preview Engine (No Sign-In Needed)
            </span>
          </div>

          <form onSubmit={handleRunLivePreview} className="space-y-3">
            <input
              type="text"
              value={demoRole}
              onChange={(e) => setDemoRole(e.target.value)}
              placeholder="Target Role (e.g. Product Manager)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
            />
            <textarea
              rows={2}
              value={demoBullet}
              onChange={(e) => setDemoBullet(e.target.value)}
              placeholder="Paste a weak resume line to see AscendAI upgrade it..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-base text-white focus:border-cyan-500 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={demoLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white shadow hover:opacity-95 disabled:opacity-50"
            >
              {demoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Upgrade Bullet Now
            </button>
          </form>

          {demoResult && (
            <div className="mt-4 whitespace-pre-wrap rounded-xl border border-cyan-500/30 bg-zinc-900/90 p-4 text-sm leading-relaxed text-zinc-200">
              {demoResult}
            </div>
          )}
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: FileText,
              title: 'Resume & Cover Letter Architect',
              desc: 'Grounds every bullet in your real experience and portfolio projects with zero hallucination.',
            },
            {
              icon: Receipt,
              title: 'Invoices, Proposals & Emails',
              desc: 'Generates itemized client invoices, quotes, and executive emails ready to edit and export as PDF or Word.',
            },
            {
              icon: Target,
              title: '0–100 ATS Match Scorer',
              desc: 'Scans missing keywords against any job description and auto-fixes your resume in 1 click.',
            },
            {
              icon: Mic,
              title: 'Camera, Voice & File Reader',
              desc: 'Snap photos of documents, record voice answers, or upload PDFs and links for instant AI analysis.',
            },
            {
              icon: Globe,
              title: 'Multilingual & General AI',
              desc: 'Understands and responds in English, isiZulu, isiXhosa, Afrikaans, French, Spanish, and 100+ languages.',
            },
            {
              icon: Send,
              title: 'Deep Research & Outreach',
              desc: 'Live web-grounded company research, salary benchmarks, LinkedIn notes, and cold emails.',
            },
            {
              icon: ImageIcon,
              title: 'AI Image Creation Studio',
              desc: 'Generate LinkedIn banners, edit photos with AI, add text overlays, and export PNGs.',
            },
            {
              icon: ShieldCheck,
              title: 'Zero-Trust Vault & Sentinel',
              desc: 'PBKDF2-SHA256 encryption, AES-GCM recovery key locker, and AI threat protection.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-zinc-800/90 bg-zinc-950 p-5 transition hover:border-violet-500/40"
            >
              <item.icon className="mb-3 h-6 w-6 text-cyan-400" />
              <h3 className="text-base font-bold">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Pricing Preview */}
<section className="mx-auto max-w-6xl border-t border-zinc-800/80 px-4 py-14 sm:px-6">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Transparent Global Pricing</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Start free today. Upgrade inside your workspace anytime with Monthly, Yearly, or Lifetime access.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              name: 'Starter Free',
              price: '$0',
              sub: `${cfg.freeDailyCredits} AI runs / day`,
              features: ['All 13 AI engines', 'Voice, Camera & PDF reader', 'Editable Document Canvas'],
            },
            {
              name: 'Pro Monthly',
              price: `$${cfg.prices.monthly}/mo`,
              sub: 'Unlimited access',
              features: ['Unlimited AI generations', 'Unlimited ATS Match Scans', 'Unlimited Image Studio'],
            },
            {
              name: 'Pro Yearly',
              price: `$${cfg.prices.yearly}/yr`,
              sub: 'Save 45% • Most Popular',
              features: ['Everything in Monthly', 'Priority Gemini 3.5 Flash-Lite', 'Long-Term AI Memory'],
              highlight: true,
            },
            {
              name: "Founder's Lifetime",
              price: `$${cfg.prices.lifetime}`,
              sub: 'One-time payment',
              features: ['Pay once, own forever', 'VIP Founder Badge', 'Zero recurring bills'],
              crown: true,
            },
          ].map((tier) => (
            <div
              key={tier.name}
              className={`flex flex-col justify-between rounded-2xl border p-5 ${
                tier.highlight
                  ? 'border-violet-500/60 bg-violet-950/20'
                  : 'border-zinc-800 bg-zinc-950'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">{tier.name}</h3>
                  {tier.crown && <Crown className="h-4 w-4 text-amber-400" />}
                </div>
                <div className="mt-2 text-2xl font-extrabold">{tier.price}</div>
                <p className="text-xs text-zinc-400">{tier.sub}</p>
                <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-3 text-xs text-zinc-300">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-cyan-400" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="mt-5 w-full rounded-xl bg-zinc-800 py-2 text-xs font-bold text-white transition hover:bg-violet-600"
              >
                Get Started
              </button>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-zinc-900 py-6 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} AscendAI • Built with Zero-Trust Local Encryption &amp; Gemini 3.5 Flash-Lite
      </footer>
    </div>
  );
}

 

 

 

 
