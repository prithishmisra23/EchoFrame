'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Mic,
  Moon,
  PartyPopper,
  ShieldAlert,
  Sun,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Select,
  useToast,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';
import type { AccountType, WorkspaceRole } from '@/lib/types';

const ROLE_OPTIONS: Array<{ value: WorkspaceRole; label: string }> = [
  { value: 'owner', label: 'Owner (Full Workspace & Event Control)' },
  { value: 'admin', label: 'Admin (Manage Events, Team & Settings)' },
  { value: 'coordinator', label: 'Coordinator (Operations, Vendors & Schedules)' },
  { value: 'stage_manager', label: 'Stage Manager (AI Host, Announcements & Q&A)' },
];

export default function SignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, authMode, signUp, continueAsDemo, switchWorkspace } = useAuth();

  const [accountType, setAccountType] = useState<AccountType>('personal');
  const [organizationName, setOrganizationName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('owner');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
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
    toast({
      title: `Demo ${pendingDemoMode === 'personal' ? 'Personal' : 'Business'} Workspace`,
      description: `Exploring EchoFrame in ${pendingDemoMode} mode.`,
      variant: 'info',
    });
    router.push('/');
  }, [pendingDemoMode, user, switchWorkspace, router, toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (isProductionBlocked) {
      const msg =
        'Production authentication requires Supabase configuration (NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY).';
      setError(msg);
      toast({ title: 'Supabase required in production', description: msg, variant: 'danger' });
      return;
    }

    if (accountType === 'business' && organizationName.trim().length < 2) {
      const msg = 'Please enter your Organization / Agency Name (at least 2 characters).';
      setError(msg);
      toast({ title: 'Organization name required', description: msg, variant: 'warning' });
      return;
    }

    setSubmitting(true);

    try {
      const result = await signUp({
        name,
        email,
        password,
        role,
        accountType,
        organizationName: accountType === 'business' ? organizationName.trim() : undefined,
      });
      if (!result.success) {
        const message = result.error || 'Could not create account.';
        setError(message);
        toast({ title: 'Signup failed', description: message, variant: 'danger' });
        return;
      }

      if (result.requiresEmailConfirmation) {
        const msg =
          result.message || 'Check your email inbox to confirm your account before signing in.';
        setInfoMessage(msg);
        toast({ title: 'Confirm your email', description: msg, variant: 'info' });
        return;
      }

      toast({
        title: `Account created for ${result.user?.name || name}`,
        description:
          authMode === 'supabase'
            ? `Registered ${accountType} workspace with Supabase Auth.`
            : `Registered ${accountType} workspace in Local Development Mode.`,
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
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 flex-wrap">
        <Link href="/" className="flex items-center gap-2.5">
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

      {/* Main Signup Card */}
      <main className="mx-auto my-8 w-full max-w-2xl">
        <Card padding="lg">
          <CardHeader
            title="Create your EchoFrame account"
            subtitle="Choose whether you are planning a personal celebration or running a professional event agency."
            icon={<UserPlus className="h-4 w-4" />}
            action={
              <Badge variant={authBadge.variant}>
                {authMode === 'supabase'
                  ? 'Supabase Auth'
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
                <div>
                  <p className="font-semibold" style={{ color: 'var(--status-danger)' }}>
                    Supabase Auth Required in Production
                  </p>
                  <p className="mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Signup is disabled in production until{' '}
                    <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                    <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> are configured.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Account Type Onboarding Selector */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  Account Type <span style={{ color: 'var(--status-danger)' }}>*</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={isProductionBlocked}
                    onClick={() => setAccountType('personal')}
                    aria-pressed={accountType === 'personal'}
                    className="rounded-[10px] p-3.5 text-left transition-default cursor-pointer"
                    style={{
                      background:
                        accountType === 'personal' ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                      border: `1.5px solid ${
                        accountType === 'personal' ? 'var(--accent)' : 'var(--border-default)'
                      }`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <PartyPopper className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                        Personal
                      </span>
                      {accountType === 'personal' && (
                        <Badge variant="accent" size="sm">
                          Selected
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Host &amp; plan a birthday, wedding, party, or family gathering
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={isProductionBlocked}
                    onClick={() => setAccountType('business')}
                    aria-pressed={accountType === 'business'}
                    className="rounded-[10px] p-3.5 text-left transition-default cursor-pointer"
                    style={{
                      background:
                        accountType === 'business' ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                      border: `1.5px solid ${
                        accountType === 'business' ? 'var(--accent)' : 'var(--border-default)'
                      }`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Building2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                        Business
                      </span>
                      {accountType === 'business' && (
                        <Badge variant="accent" size="sm">
                          Selected
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Agency workspace for clients, vendors, decorations &amp; budgets
                    </p>
                  </button>
                </div>
              </div>

              {accountType === 'business' && (
                <Input
                  label="Organization / Agency Name"
                  type="text"
                  name="organizationName"
                  required
                  disabled={isProductionBlocked}
                  placeholder="Aarav Celebrations & Events Pvt Ltd"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  hint="Displayed in your Business Agency workspace switcher and client records."
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Full Name"
                  type="text"
                  name="name"
                  autoComplete="name"
                  required
                  disabled={isProductionBlocked}
                  placeholder="Priya Sharma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />

                <Input
                  label={accountType === 'business' ? 'Work Email' : 'Email Address'}
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  disabled={isProductionBlocked}
                  placeholder={accountType === 'business' ? 'priya@agency.in' : 'priya@example.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Password"
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  disabled={isProductionBlocked}
                  hint="At least 6 characters."
                  placeholder="Create a password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />

                <Select
                  label="Workspace Role"
                  name="role"
                  disabled={isProductionBlocked}
                  value={role}
                  onChange={(e) => setRole(e.target.value as WorkspaceRole)}
                  options={ROLE_OPTIONS}
                  hint="Sets your RBAC permissions inside the workspace."
                />
              </div>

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

              {infoMessage && (
                <div
                  role="status"
                  className="rounded-[8px] px-3 py-2.5 text-xs font-medium"
                  style={{
                    background: 'var(--status-info-bg)',
                    color: 'var(--status-info)',
                    border: '1px solid var(--status-info-border)',
                  }}
                >
                  {infoMessage}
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
                  Create {accountType === 'business' ? 'Business' : 'Personal'} Account
                </Button>

                {showDemoEntries && (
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
                )}
              </div>
            </form>

            {authMode === 'local_dev' && (
              <div
                className="rounded-[8px] p-3 text-[11px] leading-relaxed"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>
                  Local Development Mode — Not for Production:
                </strong>{' '}
                Your account is stored locally in <code className="font-mono">echoframe_local_users</code>{' '}
                with workspace <code className="font-mono">ownerId</code> isolation. Configure{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> &amp;{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> for production
                Supabase Auth.
              </div>
            )}

            <div
              className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <span>
                Already have an account?{' '}
                <Link
                  href="/login"
                  className="font-semibold hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Sign in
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
      </main>

      <footer
        className="mx-auto w-full max-w-4xl text-center text-[11px]"
        style={{ color: 'var(--text-tertiary)' }}
      >
        EchoFrame Event Operating System • Role-aware Personal &amp; Business workspaces
      </footer>
    </div>
  );
}
