import type { Metadata } from 'next';
import './globals.css';
import { EchoFrameProvider } from '@/lib/store';

export const metadata: Metadata = {
  title: 'EchoFrame | Sarvam-First AI Event Operating System',
  description:
    'Multi-agent AI Event Operating System powered by Sarvam AI (Bulbul TTS, Saarika STT, Sarvam 105B) and Supabase. Coordinate live event health, incidents, speaker schedules, AI stage hosting, and multilingual attendee assistance.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body
        className="min-h-full flex flex-col font-sans"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <EchoFrameProvider>{children}</EchoFrameProvider>
      </body>
    </html>
  );
}
