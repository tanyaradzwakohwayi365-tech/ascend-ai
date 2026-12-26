
'use client';

import React, { useEffect } from 'react';
import Logo from './Logo';

interface BootSplashProps {
  onComplete: () => void;
}

export default function BootSplash({ onComplete }: BootSplashProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete();
    }, 1250);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090B] text-white">
      <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
      <div className="relative flex flex-col items-center">
        <Logo size="lg" />
        <div className="mt-7 flex items-center gap-2.5" aria-label="Loading workspace">
          <span className="h-3 w-3 animate-bounce rounded-full bg-violet-500 [animation-delay:-0.3s]" />
          <span className="h-3 w-3 animate-bounce rounded-full bg-indigo-400 [animation-delay:-0.15s]" />
          <span className="h-3 w-3 animate-bounce rounded-full bg-cyan-400" />
        </div>
      </div>
    </div>
  );
}

 
