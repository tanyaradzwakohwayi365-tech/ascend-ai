'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, X, Smartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIos(iosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuideModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
        return;
      } catch {
        // Fallback to guide modal if prompt fails
      }
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        title="Install AscendAI to your Home Screen"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/25'
            : 'inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/25'
        }
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-white shadow-2xl">
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400">
                <Smartphone className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold">Install AscendAI</h3>
                <p className="text-xs text-zinc-400">Add to your Home Screen for instant app launch</p>
              </div>
            </div>

            {isIos ? (
              <div className="space-y-3 text-xs text-zinc-300">
                <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[11px] font-bold text-zinc-950">
                    1
                  </span>
                  <p className="flex items-center gap-1.5">
                    Tap the <Share className="inline h-4 w-4 text-cyan-400" />{' '}
                    <strong className="text-white">Share</strong> button in Safari&apos;s bottom bar.
                  </p>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[11px] font-bold text-zinc-950">
                    2
                  </span>
                  <p className="flex items-center gap-1.5">
                    Scroll down and tap <PlusSquare className="inline h-4 w-4 text-cyan-400" />{' '}
                    <strong className="text-white">Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-zinc-300">
                <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[11px] font-bold text-zinc-950">
                    1
                  </span>
                  <p>
                    Open your browser menu (<strong className="text-white">⋮</strong> or{' '}
                    <strong className="text-white">⋯</strong>) or click the{' '}
                    <strong className="text-white">Install App</strong> icon in your address bar.
                  </p>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500 text-[11px] font-bold text-zinc-950">
                    2
                  </span>
                  <p>
                    Select <strong className="text-white">Install AscendAI</strong> or{' '}
                    <strong className="text-white">Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-2.5 text-xs font-extrabold text-zinc-950 transition hover:opacity-90"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}

 
