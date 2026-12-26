
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AscendAI — Your Unfair Advantage to Land Your Next Role',
  description:
    'Multimodal AI Career, Document & Productivity Copilot powered by Gemini 3.5 Flash-Lite. Tailor resumes, generate invoices & cover letters, run 0–100 ATS scans, practice mock interviews, research companies, and create visuals inside an encrypted vault.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'AscendAI',
  },
};

export const viewport: Viewport = {
  themeColor: '#09090B',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#09090B] text-white antialiased selection:bg-violet-600 selection:text-white">
        {children}
      </body>
    </html>
  );
}

 
