'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  Mic,
  Moon,
  PartyPopper,
  ShieldAlert,
  ShieldCheck,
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
  const {
    user,
    authMode,
    signIn,
    signOut,
    continueAsDemo,
    switchWorkspace,
    isLoading,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDemoMode, setPendingDemoMode] = useState<'personal' | 'business' | null>(null);
  const demoNavHandledRef = useRef(false);

  const isProductionBlocked = authMode === 'supabase_required';
  const showDemoEntries = authMode !== 'supabase_required';

  useEffect(() => {
    if (!pendingDemoMode || !user?.isDemo || demoNavHandledRef.current) return;
    const targetWorkspace = user.workspaces.find(
      (ws) => ws.accountType === pendingDemoMode
    );
    if (targetWorkspace && user.workspaceId !== targetWorkspace.id) {
      switchWorkspace(targetWorkspace.id);
      return;
    }
    demoNavHandledRef.current = true;
    const modeLabel = pendingDemoMode === 'personal' ? 'Personal Event' : 'Business Agency';
    toast({
      title: `Demo ${modeLabel} Workspace Active`,
      description:
        pendingDemoMode === 'personal'
          ? 'Previewing streamlined Personal Event Studio & Host Without Speaking.'
          : 'Previewing full Business Agency Workspace with Clients, Budgets & Operations.',
      variant: 'info',
    });
    router.push('/');
  }, [pendingDemoMode, user, switchWorkspace, router, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isProductionBlocked) {
      const msg =
        'Production authentication requires Supabase configuration (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY).';
      setError(msg);
      toast({ title: 'Supabase required in production', description: msg, variant: 'danger' });
      return;
    }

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
            : 'Signed in using Local Development Mode.',
        variant: 'success',
      });
      router.push('/');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoEntry = (mode: 'personal' | 'business') => {
    if (isProductionBlocked) return;
    demoNavHandledRef.current = false;
    continueAsDemo();
    setPendingDemoMode(mode);
  };

  const handleSignOut = async () => {
    await signOut();
    toast({
      title: 'Signed out',
      description: 'Your session has been cleared.',
      variant: 'info',
    });
  };

  const authBadge =
    authMode === 'supabase'
      ? { variant: 'success' as const, label: 'Supabase Auth' }
      : authMode === 'supabase_required'
      ? { variant: 'danger' as const, label: 'Supabase Required (Production)' }
      : { variant: 'warning' as const, label: 'Local Development Mode — Not for Production' };

  return (
    <div
      className="min-h-screen flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 flex-wrap">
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
              Universal Personal &amp; Business AI Event OS
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant={authBadge.variant} dot>
            {authBadge.label}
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
              subtitle="Access your personal celebration studio or business event agency workspace."
              icon={<KeyRound className="h-4 w-4" />}
              action={
                <Badge variant={authBadge.variant}>
                  {authMode === 'supabase'
                    ? 'Supabase Connected'
                    : authMode === 'supabase_required'
                    ? 'Fail-Closed'
                    : 'Local Dev Mode'}
                </Badge>
              }
            />

            <CardContent className="space-y-4">
              {isProductionBlocked && (
                <div
                  role="alert"
                  className="rounded-[10px] p-3.5 flex items-start gap-2.5 text-xs"
                  style={{
                    background: 'var(--status-danger-bg)',
                    border: '1px solid var(--status-danger-border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ShieldAlert
                    className="h-4 w-4 mt-0.5 flex-shrink-0"
                    style={{ color: 'var(--status-danger)' }}
                  />
                  <div className="space-y-1">
                    <p className="font-semibold" style={{ color: 'var(--status-danger)' }}>
                      Fail-Closed Production Notice: Supabase Auth Required
                    </p>
                    <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      EchoFrame is running in production without{' '}
                      <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                      <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>. Local
                      development accounts and demo previews are disabled in production.
                    </p>
                  </div>
                </div>
              )}

              {authMode === 'local_dev' && (
                <div
                  className="rounded-[10px] p-3 flex items-start gap-2.5 text-xs"
                  style={{
                    background: 'var(--status-warning-bg)',
                    border: '1px solid var(--status-warning-border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <AlertTriangle
                    className="h-4 w-4 mt-0.5 flex-shrink-0"
                    style={{ color: 'var(--status-warning)' }}
                  />
                  <div>
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Local Development Mode — Not for Production:
                    </span>{' '}
                    Browser-local accounts and Demo Personal/Business previews are active for local
                    testing.
                  </div>
                </div>
              )}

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
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          Signed in as {user.name} ({user.role.replace('_', ' ')})
                        </p>
                        <Badge variant={user.accountType === 'business' ? 'accent' : 'info'} size="sm">
                          {user.accountType === 'business' ? 'Business' : 'Personal'}
                        </Badge>
                      </div>
                      <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {user.email} •{' '}
                        {user.isDemo
                          ? 'Demo Workspace'
                          : user.authMode === 'supabase'
                          ? 'Supabase Auth'
                          : 'Local Development Mode'}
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
                  label="Email Address"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  disabled={isProductionBlocked}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />

                <Input
                  label="Password"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  disabled={isProductionBlocked}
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
                    disabled={isProductionBlocked}
                    loading={submitting}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Sign In to Workspace
                  </Button>

                  {showDemoEntries && (
                    <div className="pt-1 space-y-2">
                      <div
                        className="text-[11px] font-medium text-center"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        Quick Non-Production Demo Previews
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          fullWidth
                          onClick={() => handleDemoEntry('personal')}
                          leftIcon={<PartyPopper className="h-4 w-4" />}
                        >
                          Demo Personal Host
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          fullWidth
                          onClick={() => handleDemoEntry('business')}
                          leftIcon={<Building2 className="h-4 w-4" />}
                        >
                          Demo Business Agency
                        </Button>
                      </div>
                    </div>
                  )}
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
                    Create Personal or Business account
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
              title={
                authMode === 'supabase'
                  ? 'Supabase Production Auth'
                  : authMode === 'supabase_required'
                  ? 'Supabase Auth Required'
                  : 'Local Development Mode — Not for Production'
              }
              subtitle={
                authMode === 'supabase'
                  ? 'Connected to your Supabase project for verified session & RLS isolation.'
                  : authMode === 'supabase_required'
                  ? 'Production deployment blocked until Supabase Auth keys are configured.'
                  : 'Running locally with browser-persisted accounts and workspace isolation.'
              }
              icon={<Database className="h-4 w-4" />}
            />
            <CardContent className="space-y-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
              {authMode === 'supabase' ? (
                <p className="leading-relaxed">
                  Your deployment has <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> configured. User
                  sessions are validated by Supabase Auth and scoped by <code className="font-mono">auth.uid()</code>.
                </p>
              ) : (
                <>
                  <p className="leading-relaxed">
                    {authMode === 'supabase_required'
                      ? 'In production, EchoFrame enforces fail-closed authentication and refuses unverified local or demo sessions.'
                      : 'Supabase environment variables are not set, so EchoFrame runs in Local Development Mode using browser-local credentials.'}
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
                        Configure <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> &amp;{' '}
                        <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
                      </li>
                      <li>
                        Apply <code className="font-mono">supabase/migrations/004_universal_event_platform.sql</code>.
                      </li>
                      <li>Restart or redeploy the server to activate Supabase Auth &amp; RLS.</li>
                    </ol>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card padding="md">
            <CardHeader
              title="Personal vs Business Workspaces"
              subtitle="Choose the workspace experience built for your event."
              icon={<ShieldCheck className="h-4 w-4" />}
            />
            <CardContent className="space-y-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div className="flex items-start gap-2">
                <Badge variant="info" size="sm">
                  Personal
                </Badge>
                <p className="leading-relaxed">
                  Warm Event Creation Studio, AI Hosting Without Speaking (Introvert Mode), and a
                  simple Guest Portal for birthdays, weddings, and family gatherings.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Badge variant="accent" size="sm">
                  Business
                </Badge>
                <p className="leading-relaxed">
                  Full agency workspace with Client CRM, Decoration Reference Boards, Vendor &amp;
                  Budget tracking, and multi-hall Operations Control Tower.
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
        EchoFrame Event Operating System • Public guest portals remain accessible at{' '}
        <code className="font-mono">/event/[id]</code>
      </footer>
    </div>
  );
}
