import type { Metadata } from 'next';
import './globals.css';
import { EchoFrameProvider } from '@/lib/store';
import { ThemeProvider } from '@/lib/theme';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/components/ui/Toast';

export const metadata: Metadata = {
  title: 'EchoFrame | Sarvam-First AI Event Operating System',
  description:
    'Multi-agent AI Event Operating System powered by Sarvam AI (Bulbul TTS, Saarika STT, Sarvam 105B) and Supabase. Coordinate live event health, incidents, speaker schedules, AI stage hosting, and multilingual attendee assistance.',
};

const THEME_INIT_SCRIPT = `(function(){try{var k='echoframe_theme';var m=localStorage.getItem(k);if(m!=='light'&&m!=='dark'&&m!=='system'){m='system';}var r=m==='system'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):m;var d=document.documentElement;d.dataset.theme=r;d.classList.toggle('dark',r==='dark');d.style.colorScheme=r;}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className="min-h-full flex flex-col font-sans"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <EchoFrameProvider>{children}</EchoFrameProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
