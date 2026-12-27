'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Mic,
  Moon,
  Sparkles,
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
import { useAuth, UserRole } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'organizer', label: 'Organizer (Full Event & Workspace Control)' },
  { value: 'operations', label: 'Operations Lead (Incidents, Vendors & Proposals)' },
  { value: 'stage_host', label: 'Stage Host (AI MC, Announcements & Q&A)' },
];

export default function SignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { authMode, isSupabaseConfigured, signUp, continueAsDemo } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('organizer');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      const result = await signUp({ name, email, password, role });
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
            ? 'Registered with Supabase Auth.'
            : 'Registered in Local Development Auth mode with private workspace isolation.',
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
      title: 'Entered Demo Workspace',
      description: 'Exploring EchoFrame as Demo Organizer.',
      variant: 'info',
    });
    router.push('/');
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between px-4 py-6 sm:px-6 lg:px-8"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4">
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

      {/* Main Signup Card */}
      <main className="mx-auto my-8 w-full max-w-lg">
        <Card padding="lg">
          <CardHeader
            title="Create your EchoFrame account"
            subtitle="Set up your organizer profile with role-based access and isolated event workspaces."
            icon={<UserPlus className="h-4 w-4" />}
            action={
              <Badge variant={authMode === 'supabase' ? 'success' : 'info'}>
                {authMode === 'supabase' ? 'Supabase Auth' : 'Local Dev Auth'}
              </Badge>
            }
          />

          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <Input
                label="Full Name"
                type="text"
                name="name"
                autoComplete="name"
                required
                placeholder="Priya Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />

              <Input
                label="Work Email"
                type="email"
                name="email"
                autoComplete="email"
                required
                placeholder="priya@summit.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <Input
                label="Password"
                type="password"
                name="password"
                autoComplete="new-password"
                required
                hint="At least 6 characters."
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <Select
                label="Workspace Role"
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                options={ROLE_OPTIONS}
                hint="Determines your default operational focus inside EchoFrame."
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
                  loading={submitting}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Create Account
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

            {!isSupabaseConfigured && (
              <div
                className="rounded-[8px] p-3 text-[11px] leading-relaxed"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>Local Dev Auth Mode:</strong>{' '}
                Your account is stored locally in <code className="font-mono">echoframe_local_users</code>{' '}
                with workspace <code className="font-mono">ownerId</code> isolation. Configure{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> &amp;{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to switch to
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
        EchoFrame Event Operating System • Role-aware organizer workspace
      </footer>
    </div>
  );
}
