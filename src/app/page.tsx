
'use client';

import React, { useEffect, useState } from 'react';
import LandingPage from '@/components/LandingPage';
import AuthVault from '@/components/AuthVault';
import BootSplash from '@/components/BootSplash';
import Workspace from '@/components/Workspace';
import {
  getActiveSession,
  getAllVaults,
  hasAnyLocalVault,
  UserVault,
} from '@/lib/cryptoVault';
import { SecurityLogEntry } from '@/lib/securitySentinel';

type AppScreen = 'checking' | 'landing' | 'auth' | 'splash' | 'workspace';

export default function HomePage() {
  const [screen, setScreen] = useState<AppScreen>('checking');
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'signup'>('signin');
  const [activeVault, setActiveVault] = useState<UserVault | null>(null);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityLogEntry[]>([]);

  useEffect(() => {
    const session = getActiveSession();
    const vaults = getAllVaults();

    if (session && vaults[session.email]) {
      setActiveVault(vaults[session.email]);
      setScreen('splash');
      return;
    }

    if (hasAnyLocalVault()) {
      setAuthInitialMode('signin');
      setScreen('auth');
    } else {
      setScreen('landing');
    }
  }, []);

  const handleAuthenticated = (vault: UserVault, alerts: SecurityLogEntry[]) => {
    setActiveVault(vault);
    setSecurityAlerts(alerts);
    setScreen('splash');
  };

  if (screen === 'checking') {
    return <div className="min-h-[100dvh] bg-[#09090B]" />;
  }

  if (screen === 'landing') {
    return (
      <LandingPage
        onOpenAuth={(mode) => {
          setAuthInitialMode(mode);
          setScreen('auth');
        }}
      />
    );
  }

  if (screen === 'auth') {
    return (
      <AuthVault
        initialMode={authInitialMode}
        onAuthenticated={handleAuthenticated}
        onBackToLanding={() => setScreen('landing')}
      />
    );
  }

  if (screen === 'splash' && activeVault) {
    return <BootSplash onComplete={() => setScreen('workspace')} />;
  }

  if (screen === 'workspace' && activeVault) {
    return (
      <Workspace
        vault={activeVault}
        securityAlerts={securityAlerts}
        onVaultChange={(updated) => setActiveVault(updated)}
        onLockVault={() => {
          setActiveVault(null);
          setAuthInitialMode('signin');
          setScreen('auth');
        }}
      />
    );
  }

  return null;
}

 
