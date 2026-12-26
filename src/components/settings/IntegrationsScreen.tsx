'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { ECHOFRAME_SUPABASE_SQL_SCHEMA, testSupabaseConnection } from '@/lib/supabase-client';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  StatusIndicator,
  useToast,
} from '@/components/ui';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  Mic,
  Plug,
  RefreshCw,
  Settings,
  Sparkles,
  Volume2,
} from 'lucide-react';

function maskSecret(val?: string | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return 'None';
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

export function IntegrationsScreen() {
  const {
    sarvamSettings,
    saveSarvamSettings,
    supabaseSettings,
    saveSupabaseSettings,
    setActiveTab,
  } = useEchoFrame();
  const { toast } = useToast();

  // Sarvam live probe state
  const [sarvamStatus, setSarvamStatus] = useState<{
    checked: boolean;
    loading: boolean;
    connected: boolean;
    isConfigured: boolean | null;
    message: string;
    latencyMs?: number;
  }>({
    checked: false,
    loading: false,
    connected: false,
    isConfigured: null,
    message: 'Checking Sarvam endpoint configuration...',
  });

  const [overrideKeyDraft, setOverrideKeyDraft] = useState('');
  const [showKeyEditor, setShowKeyEditor] = useState(false);

  // Supabase state
  const [supabaseUrlDraft, setSupabaseUrlDraft] = useState(supabaseSettings.url);
  const [supabaseKeyDraft, setSupabaseKeyDraft] = useState(supabaseSettings.anonKey);
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);
  const [supabaseResult, setSupabaseResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSchemaPreview, setShowSchemaPreview] = useState(false);

  const testSarvamLive = useCallback(
    async (explicitKey?: string) => {
      setSarvamStatus((prev) => ({ ...prev, loading: true }));
      const start = Date.now();
      try {
        const res = await fetch('/api/sarvam/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: 'EchoFrame connectivity verification.',
            language_code: sarvamSettings.defaultLanguage || 'en-IN',
            speaker: sarvamSettings.defaultVoiceId || 'shubh_en_narration',
            model: sarvamSettings.ttsModel || 'bulbul:v4-flash',
            apiKey: explicitKey !== undefined ? explicitKey || undefined : sarvamSettings.apiKey || undefined,
          }),
        });
        const latencyMs = Date.now() - start;
        const data = await res.json();

        if (data.success && data.audioDataUri) {
          setSarvamStatus({
            checked: true,
            loading: false,
            connected: true,
            isConfigured: true,
            latencyMs,
            message: `Bulbul TTS live and verified (${sarvamSettings.defaultLanguage})`,
          });
        } else if (data.isConfigured === false) {
          setSarvamStatus({
            checked: true,
            loading: false,
            connected: false,
            isConfigured: false,
            latencyMs,
            message:
              'Unconfigured — SARVAM_API_KEY not set on server and no client override configured. Deterministic template & Web Speech fallback active.',
          });
        } else {
          setSarvamStatus({
            checked: true,
            loading: false,
            connected: false,
            isConfigured: Boolean(data.isConfigured),
            latencyMs,
            message: data.error || 'Sarvam API key is configured, but the test call returned an error.',
          });
        }
      } catch (err: unknown) {
        setSarvamStatus({
          checked: true,
          loading: false,
          connected: false,
          isConfigured: null,
          message: err instanceof Error ? err.message : 'Unable to reach /api/sarvam/tts',
        });
      }
    },
    [sarvamSettings.apiKey, sarvamSettings.defaultLanguage, sarvamSettings.defaultVoiceId, sarvamSettings.ttsModel]
  );

  useEffect(() => {
    let cancelled = false;
    const start = Date.now();
    fetch('/api/sarvam/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'EchoFrame connectivity verification.',
        language_code: sarvamSettings.defaultLanguage || 'en-IN',
        speaker: sarvamSettings.defaultVoiceId || 'shubh_en_narration',
        model: sarvamSettings.ttsModel || 'bulbul:v4-flash',
        apiKey: sarvamSettings.apiKey || undefined,
      }),
    })
      .then(async (res) => {
        const latencyMs = Date.now() - start;
        const data = await res.json();
        if (cancelled) return;
        if (data.success && data.audioDataUri) {
          setSarvamStatus({
            checked: true,
            loading: false,
            connected: true,
            isConfigured: true,
            latencyMs,
            message: `Bulbul TTS live and verified (${sarvamSettings.defaultLanguage})`,
          });
        } else if (data.isConfigured === false) {
          setSarvamStatus({
            checked: true,
            loading: false,
            connected: false,
            isConfigured: false,
            latencyMs,
            message:
              'Unconfigured — SARVAM_API_KEY not set on server and no client override configured. Deterministic template & Web Speech fallback active.',
          });
        } else {
          setSarvamStatus({
            checked: true,
            loading: false,
            connected: false,
            isConfigured: Boolean(data.isConfigured),
            latencyMs,
            message:
              data.error || 'Sarvam API key is configured, but the test call returned an error.',
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSarvamStatus({
          checked: true,
          loading: false,
          connected: false,
          isConfigured: null,
          message: err instanceof Error ? err.message : 'Unable to reach /api/sarvam/tts',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    sarvamSettings.apiKey,
    sarvamSettings.defaultLanguage,
    sarvamSettings.defaultVoiceId,
    sarvamSettings.ttsModel,
  ]);

  const handleSaveOverrideKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = overrideKeyDraft.trim();
    saveSarvamSettings({ apiKey: cleaned });
    setOverrideKeyDraft('');
    setShowKeyEditor(false);
    toast({
      title: cleaned ? 'Sarvam override key saved' : 'Sarvam override key cleared',
      description: cleaned
        ? `Stored masked key (${maskSecret(cleaned)}) in local workspace.`
        : 'Reverted to server SARVAM_API_KEY environment variable.',
      variant: 'success',
    });
    void testSarvamLive(cleaned);
  };

  const handleClearOverrideKey = () => {
    saveSarvamSettings({ apiKey: '' });
    setOverrideKeyDraft('');
    setShowKeyEditor(false);
    toast({
      title: 'Override key removed',
      description: 'Using server environment configuration if available.',
      variant: 'info',
    });
    void testSarvamLive('');
  };

  const handleTestSupabase = async () => {
    setIsTestingSupabase(true);
    setSupabaseResult(null);
    const res = await testSupabaseConnection(supabaseUrlDraft.trim(), supabaseKeyDraft.trim());
    setSupabaseResult(res);
    setIsTestingSupabase(false);
    toast({
      title: res.success ? 'Supabase connected' : 'Supabase connection issue',
      description: res.message,
      variant: res.success ? 'success' : 'warning',
    });
  };

  const handleSaveSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    const url = supabaseUrlDraft.trim();
    const anonKey = supabaseKeyDraft.trim();
    saveSupabaseSettings({
      url,
      anonKey,
      enabled: Boolean(url && anonKey),
    });
    toast({
      title: 'Supabase settings saved',
      description:
        url && anonKey
          ? 'Cloud sync enabled for events, incidents, proposals, and logs.'
          : 'Supabase credentials cleared; running in local workspace mode.',
      variant: 'success',
    });
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(ECHOFRAME_SUPABASE_SQL_SCHEMA);
      setCopiedSql(true);
      toast({
        title: 'SQL schema copied',
        description: 'Run it in your Supabase SQL Editor to create EchoFrame tables.',
        variant: 'success',
      });
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Open the schema preview below to copy manually.',
        variant: 'warning',
      });
    }
  };

  const sarvamOverallBadge = sarvamStatus.loading
    ? { variant: 'info' as const, label: 'Checking...' }
    : sarvamStatus.connected
    ? { variant: 'success' as const, label: 'Live Connected' }
    : sarvamStatus.isConfigured === false
    ? { variant: 'warning' as const, label: 'Unconfigured (Fallback Active)' }
    : { variant: 'danger' as const, label: 'Error / Unreachable' };

  const supabaseOverallBadge = supabaseResult?.success
    ? { variant: 'success' as const, label: 'Connected' }
    : supabaseSettings.enabled
    ? { variant: 'info' as const, label: 'Configured (Verify)' }
    : { variant: 'neutral' as const, label: 'Unconfigured (Local Only)' };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-heading flex items-center gap-2">
              <Plug className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Integrations</span>
            </h1>
            <Badge variant="neutral" size="sm">
              External Services &amp; Storage
            </Badge>
          </div>
          <p className="text-body mt-1 max-w-2xl">
            Live connection health for the Sarvam AI multilingual voice/LLM stack and Supabase Postgres persistence. API secrets are masked and never displayed in plain text.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setActiveTab('settings')}
          leftIcon={<Settings className="h-3.5 w-3.5" />}
          className="self-start sm:self-auto"
        >
          Open Settings
        </Button>
      </div>

      {/* Main Integration Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Sarvam AI Integration */}
        <Card padding="md">
          <CardHeader
            icon={<Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
            title="Sarvam AI Stack"
            subtitle="105B Intelligence LLM · Saaras STT · Bulbul TTS"
            action={
              <Badge variant={sarvamOverallBadge.variant} size="sm" dot>
                {sarvamOverallBadge.label}
              </Badge>
            }
          />

          <CardContent>
            {/* Three Service Capabilities */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  name: 'Sarvam 105B LLM',
                  model: sarvamSettings.llmModel || 'sarvam-105b',
                  icon: <Sparkles className="h-3.5 w-3.5" />,
                  desc: 'Announcements, Q&A & conflict triage',
                },
                {
                  name: 'Saaras / Saarika STT',
                  model: sarvamSettings.sttModel || 'saarika:v2.5',
                  icon: <Mic className="h-3.5 w-3.5" />,
                  desc: 'Multilingual voice command transcription',
                },
                {
                  name: 'Bulbul TTS',
                  model: sarvamSettings.ttsModel || 'bulbul:v4-flash',
                  icon: <Volume2 className="h-3.5 w-3.5" />,
                  desc: 'Stage announcements & concierge voice',
                },
              ].map((svc) => (
                <div
                  key={svc.name}
                  className="rounded-[8px] p-3 space-y-1.5"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span style={{ color: 'var(--accent)' }} aria-hidden="true">
                      {svc.icon}
                    </span>
                    <StatusIndicator
                      status={
                        sarvamStatus.connected
                          ? 'success'
                          : sarvamStatus.isConfigured === false
                          ? 'warning'
                          : 'neutral'
                      }
                      label={
                        sarvamStatus.connected
                          ? 'Ready'
                          : sarvamStatus.isConfigured === false
                          ? 'Fallback'
                          : 'Pending'
                      }
                    />
                  </div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {svc.name}
                  </div>
                  <div className="text-[11px] font-mono truncate" style={{ color: 'var(--text-tertiary)' }}>
                    {svc.model}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {svc.desc}
                  </div>
                </div>
              ))}
            </div>

            {/* Live Status Banner */}
            <div
              className="rounded-[8px] p-3 flex items-start gap-2.5 text-xs"
              style={{
                background: sarvamStatus.connected
                  ? 'var(--status-success-bg)'
                  : sarvamStatus.isConfigured === false
                  ? 'var(--status-warning-bg)'
                  : 'var(--bg-surface-0)',
                border: `1px solid ${
                  sarvamStatus.connected
                    ? 'var(--status-success-border)'
                    : sarvamStatus.isConfigured === false
                    ? 'var(--status-warning-border)'
                    : 'var(--border-subtle)'
                }`,
              }}
            >
              {sarvamStatus.connected ? (
                <CheckCircle2
                  className="h-4 w-4 flex-shrink-0 mt-0.5"
                  style={{ color: 'var(--status-success)' }}
                />
              ) : (
                <AlertCircle
                  className="h-4 w-4 flex-shrink-0 mt-0.5"
                  style={{ color: 'var(--status-warning)' }}
                />
              )}
              <div className="space-y-1 min-w-0">
                <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                  {sarvamStatus.message}
                </div>
                <div className="text-[11px] flex flex-wrap gap-3" style={{ color: 'var(--text-secondary)' }}>
                  <span>
                    Key Source:{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {sarvamSettings.apiKey
                        ? `Client Override (${maskSecret(sarvamSettings.apiKey)})`
                        : 'Server Environment (SARVAM_API_KEY)'}
                    </strong>
                  </span>
                  {sarvamStatus.latencyMs !== undefined && (
                    <span className="font-mono">Latency: {sarvamStatus.latencyMs}ms</span>
                  )}
                </div>
              </div>
            </div>

            {/* Optional Key Override Editor (Masked) */}
            {showKeyEditor && (
              <form
                onSubmit={handleSaveOverrideKey}
                className="rounded-[8px] p-3 space-y-2.5"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-default)',
                }}
              >
                <Input
                  type="password"
                  label="Local Sarvam API Key Override"
                  hint="Stored only in browser localStorage for local testing. Never exposed in plain text."
                  value={overrideKeyDraft}
                  onChange={(e) => setOverrideKeyDraft(e.target.value)}
                  placeholder="Enter new Sarvam API key..."
                  className="font-mono"
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {sarvamSettings.apiKey && (
                    <Button variant="ghost" size="sm" onClick={handleClearOverrideKey}>
                      Clear Saved Override
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setShowKeyEditor(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save &amp; Test Key
                  </Button>
                </div>
              </form>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void testSarvamLive()}
                  loading={sarvamStatus.loading}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Test Live /api/sarvam/tts
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowKeyEditor((v) => !v)}
                  leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                >
                  {sarvamSettings.apiKey ? 'Update Override Key' : 'Set Override Key'}
                </Button>
              </div>

              <a
                href="https://docs.sarvam.ai"
                target="_blank"
                rel="noreferrer"
                className="text-xs inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>API Docs</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </CardContent>
        </Card>

        {/* Supabase Postgres Integration */}
        <Card padding="md">
          <CardHeader
            icon={<Database className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
            title="Supabase Postgres"
            subtitle="Cloud persistence for events, incidents, proposals & activity logs"
            action={
              <Badge variant={supabaseOverallBadge.variant} size="sm" dot>
                {supabaseOverallBadge.label}
              </Badge>
            }
          />

          <CardContent>
            <form onSubmit={handleSaveSupabase} className="space-y-3">
              <Input
                label="Supabase Project URL"
                value={supabaseUrlDraft}
                onChange={(e) => setSupabaseUrlDraft(e.target.value)}
                placeholder="https://xyzproject.supabase.co"
                className="font-mono"
              />

              <Input
                type="password"
                label="Anon Public Key"
                hint={
                  supabaseSettings.anonKey
                    ? `Active key masked: ${maskSecret(supabaseSettings.anonKey)}`
                    : 'Not configured — changes stay in browser localStorage'
                }
                value={supabaseKeyDraft}
                onChange={(e) => setSupabaseKeyDraft(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="font-mono"
              />

              {supabaseResult && (
                <div
                  className="rounded-[8px] px-3 py-2 text-xs flex items-center gap-2 font-medium"
                  style={{
                    background: supabaseResult.success
                      ? 'var(--status-success-bg)'
                      : 'var(--status-warning-bg)',
                    border: `1px solid ${
                      supabaseResult.success
                        ? 'var(--status-success-border)'
                        : 'var(--status-warning-border)'
                    }`,
                    color: supabaseResult.success
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                >
                  {supabaseResult.success ? (
                    <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                  )}
                  <span>{supabaseResult.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleTestSupabase()}
                    loading={isTestingSupabase}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  >
                    Test Connection
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save Credentials
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowSchemaPreview((v) => !v)}
                  >
                    {showSchemaPreview ? 'Hide SQL' : 'View SQL'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopySql()}
                    leftIcon={
                      copiedSql ? (
                        <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )
                    }
                  >
                    {copiedSql ? 'Copied SQL' : 'Copy SQL Schema'}
                  </Button>
                </div>
              </div>
            </form>

            {showSchemaPreview && (
              <div
                className="rounded-[8px] p-3 overflow-x-auto max-h-56 overflow-y-auto"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <pre
                  className="text-[11px] font-mono leading-relaxed whitespace-pre"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {ECHOFRAME_SUPABASE_SQL_SCHEMA}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
