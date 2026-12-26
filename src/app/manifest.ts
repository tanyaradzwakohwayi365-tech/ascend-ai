import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AscendAI — AI Career, Document & Productivity Copilot',
    short_name: 'AscendAI',
    description: 'Your unfair advantage to land your next role. Private encrypted AI career and document workspace.',
    start_url: '/',
    display: 'standalone',
    background_color: '#09090B',
    theme_color: '#7C3AED',
    orientation: 'any',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
      },
    ],
  };
}

 
