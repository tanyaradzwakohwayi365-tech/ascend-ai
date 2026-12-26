
'use client';

import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  iconOnly?: boolean;
}

export default function Logo({ size = 'md', iconOnly = false }: LogoProps) {
  const dimensions = {
    sm: { width: iconOnly ? 32 : 150, height: 32 },
    md: { width: iconOnly ? 40 : 195, height: 40 },
    lg: { width: iconOnly ? 64 : 260, height: 64 },
  }[size];

  if (iconOnly) {
    return (
      <svg
        width={dimensions.width}
        height={dimensions.height}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://w3.org"
        aria-label="AscendAI"
      >
        <defs>
          <linearGradient id="ascendGradIcon" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="40" height="40" rx="11" fill="url(#ascendGradIcon)" />
        <path d="M24 11L34 35H28.5L24 23.5L19.5 35H14L24 11Z" fill="#FFFFFF" />
        <path
          d="M19.5 29L24 25.5L28.5 29"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="9.5" r="1.5" fill="#38BDF8" />
      </svg>
    );
  }

  return (
    <svg
      width={dimensions.width}
      height={dimensions.height}
      viewBox="0 0 210 48"
      fill="none"
      xmlns="http://w3.org"
      aria-label="AscendAI"
    >
      <defs>
        <linearGradient id="ascendGradFull" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="40" height="40" rx="11" fill="url(#ascendGradFull)" />
      <path d="M24 11L34 35H28.5L24 23.5L19.5 35H14L24 11Z" fill="#FFFFFF" />
      <path
        d="M19.5 29L24 25.5L28.5 29"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="9.5" r="1.5" fill="#38BDF8" />
      <text
        x="56"
        y="31"
        fill="#FFFFFF"
        fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
        fontWeight="700"
        fontSize="22"
        letterSpacing="-0.6"
      >
        Ascend<tspan fill="#38BDF8" fontWeight="800">AI</tspan>
      </text>
    </svg>
  );
}

 
