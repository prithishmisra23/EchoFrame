'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  Mic,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, authMode, isSupabaseConfigured, signIn, signOut, continueAsDemo, isLoading } =
    useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await signIn(email, password);
      if (!result.success) {
        const message = result.error || 'Unable to sign in. Please check your credentials.';
        setError(message);
        toast({ title: 'Sign in failed', description: message, variant: 'danger' });
        return;
      }

      toast({
        title: `Welcome back, ${result.user?.name || 'Organizer'}`,
        description:
          authMode === 'supabase'
            ? 'Authenticated via Supabase Auth.'
            : 'Signed in using Local Development Auth.',
        variant: 'success',
      });
      router.push('/');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoEntry = () => {
    continueAsDemo();
    toast({
      title: 'Demo Workspace Active',
      description: 'Entered as Demo Organizer with seeded Think for Bharat 1.0 & Summit events.',
      variant: 'info',
    });
    router.push('/');
  };

  const handleSignOut = async () => {
    await signOut();
    toast({
      title: 'Signed out',
      description: 'Your session has been cleared.',
      variant: 'info',
    });
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-[10px]"
            style={{
              background: 'var(--accent)',
              color: 'var(--text-inverse)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-sm font-semibold tracking-tight block leading-none">
              EchoFrame
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Sarvam-First AI Event OS
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <Badge variant={isSupabaseConfigured ? 'success' : 'warning'} dot>
            {isSupabaseConfigured ? 'Supabase Auth' : 'Local Dev Mode'}
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            aria-label="Toggle Light/Dark Theme"
            leftIcon={
              resolvedTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )
            }
          >
            {resolvedTheme === 'dark' ? 'Light' : 'Dark'}
          </Button>
        </div>
      </header>

      {/* Main Auth Container */}
      <main className="mx-auto my-8 grid w-full max-w-5xl grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Sign In Card */}
        <div className="lg:col-span-7">
          <Card padding="lg">
            <CardHeader
              title="Sign in to EchoFrame"
              subtitle="Access your organizer workspace, private events, and live stage operations."
              icon={<KeyRound className="h-4 w-4" />}
              action={
                <Badge variant={authMode === 'supabase' ? 'success' : 'info'}>
                  {authMode === 'supabase' ? 'Supabase Connected' : 'Local Dev Auth'}
                </Badge>
              }
            />

            <CardContent className="space-y-4">
              {!isLoading && user && (
                <div
                  className="flex flex-col gap-3 rounded-[10px] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  style={{
                    background: 'var(--status-success-bg)',
                    border: '1px solid var(--status-success-border)',
                  }}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <CheckCircle2
                      className="h-4 w-4 mt-0.5 flex-shrink-0"
                      style={{ color: 'var(--status-success)' }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        Signed in as {user.name} ({user.role.replace('_', ' ')})
                      </p>
                      <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {user.email} • {user.isDemo ? 'Demo Workspace' : user.authMode === 'supabase' ? 'Supabase Auth' : 'Local Dev Mode'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                      onClick={() => router.push('/')}
                    >
                      Open OS
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<LogOut className="h-3.5 w-3.5" />}
                      onClick={handleSignOut}
                    >
                      Sign Out
                    </Button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                <Input
                  label="Work Email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  placeholder="organizer@event.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />

                <Input
                  label="Password"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />

                {error && (
                  <div
                    role="alert"
                    className="rounded-[8px] px-3 py-2.5 text-xs font-medium"
                    style={{
                      background: 'var(--status-danger-bg)',
                      color: 'var(--status-danger)',
                      border: '1px solid var(--status-danger-border)',
                    }}
                  >
                    {error}
                  </div>
                )}

                <div className="pt-1 flex flex-col gap-2.5">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Sign In to Workspace
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    fullWidth
                    onClick={handleDemoEntry}
                    leftIcon={<Sparkles className="h-4 w-4" />}
                  >
                    Continue in Demo Workspace
                  </Button>
                </div>
              </form>

              <div
                className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <span>
                  New to EchoFrame?{' '}
                  <Link
                    href="/signup"
                    className="font-semibold hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    Create an organizer account
                  </Link>
                </span>
                <Link
                  href="/"
                  className="font-medium hover:underline"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  Back to Console
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Auth Mode & Workspace Isolation Info */}
        <div className="lg:col-span-5 space-y-4">
          <Card padding="md">
            <CardHeader
              title={isSupabaseConfigured ? 'Supabase Production Auth' : 'Local Development Auth Mode'}
              subtitle={
                isSupabaseConfigured
                  ? 'Connected to your Supabase project for verified session & RLS isolation.'
                  : 'Running locally with browser-persisted accounts and workspace isolation.'
              }
              icon={<Database className="h-4 w-4" />}
            />
            <CardContent className="space-y-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
              {isSupabaseConfigured ? (
                <p className="leading-relaxed">
                  Your deployment has <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> configured. User
                  sessions are validated by Supabase Auth and scoped by <code className="font-mono">auth.uid()</code>.
                </p>
              ) : (
                <>
                  <p className="leading-relaxed">
                    Supabase environment variables are not set, so EchoFrame automatically runs in{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>Local Development Auth</strong>{' '}
                    mode using <code className="font-mono">echoframe_local_users</code> and{' '}
                    <code className="font-mono">echoframe_local_session</code>.
                  </p>
                  <div
                    className="rounded-[8px] p-3 space-y-1.5"
                    style={{
                      background: 'var(--bg-surface-2)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Enable Supabase Auth for production:
                    </p>
                    <ol className="list-decimal list-inside space-y-1 text-[11px]">
                      <li>
                        Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> &amp;{' '}
                        <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{' '}
                        <code className="font-mono">.env.local</code>.
                      </li>
                      <li>
                        Apply <code className="font-mono">supabase/migrations/003_auth_rls_hardening.sql</code>.
                      </li>
                      <li>Restart the Next.js server to activate Supabase Auth &amp; RLS.</li>
                    </ol>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card padding="md">
            <CardHeader
              title="Workspace & Public Access Model"
              subtitle="How private organizer control and public attendee pages stay separated."
              icon={<ShieldCheck className="h-4 w-4" />}
            />
            <CardContent className="space-y-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div className="flex items-start gap-2">
                <Badge variant="accent" size="sm">
                  Demo
                </Badge>
                <p className="leading-relaxed">
                  <strong>Demo Workspace</strong> (<code className="font-mono">demo-organizer</code>)
                  grants instant access to seeded events like Think for Bharat 1.0.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Badge variant="success" size="sm">
                  Private
                </Badge>
                <p className="leading-relaxed">
                  Events you create are stamped with your <code className="font-mono">ownerId</code>{' '}
                  and isolated from other accounts.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>

      <footer
        className="mx-auto w-full max-w-5xl text-center text-[11px]"
        style={{ color: 'var(--text-tertiary)' }}
      >
        EchoFrame Event Operating System • Public attendee portals remain accessible at{' '}
        <code className="font-mono">/event/[id]</code>
      </footer>
    </div>
  );
}
