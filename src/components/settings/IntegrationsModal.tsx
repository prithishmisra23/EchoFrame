'use client';

import React, { useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { IndicLanguageCode } from '@/lib/types';
import { ECHOFRAME_SUPABASE_SQL_SCHEMA, testSupabaseConnection } from '@/lib/supabase-client';
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  Input,
  Select,
  useToast,
} from '@/components/ui';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  RefreshCw,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';

interface IntegrationsModalProps {
  onClose: () => void;
}

const LANGUAGE_OPTIONS: { value: IndicLanguageCode; label: string }[] = [
  { value: 'en-IN', label: 'English (India) — en-IN' },
  { value: 'hi-IN', label: 'Hindi (हिन्दी) — hi-IN' },
  { value: 'ta-IN', label: 'Tamil (தமிழ்) — ta-IN' },
  { value: 'te-IN', label: 'Telugu (తెలుగు) — te-IN' },
  { value: 'kn-IN', label: 'Kannada (ಕನ್ನಡ) — kn-IN' },
  { value: 'bn-IN', label: 'Bengali (বাংলা) — bn-IN' },
  { value: 'mr-IN', label: 'Marathi (मराठी) — mr-IN' },
];

const VOICE_OPTIONS = [
  { value: 'shubh_en_narration', label: 'Shubh (English Narration)' },
  { value: 'simran_en_conversation', label: 'Simran (English Conversation)' },
  { value: 'aditi_en_stories', label: 'Aditi (English Stage Host)' },
  { value: 'ashwin_en_sports', label: 'Ashwin (English Authoritative)' },
  { value: 'simran_hi_conversation', label: 'Simran (Hindi Conversation)' },
  { value: 'shubh_hi_customer', label: 'Shubh (Hindi Support)' },
  { value: 'gokul_ta_narration', label: 'Gokul (Tamil Narration)' },
  { value: 'vijay_ta_narration', label: 'Vijay (Tamil Stage Host)' },
  { value: 'kavitha_te_conversation', label: 'Kavitha (Telugu Conversation)' },
  { value: 'chaitra_kn_conversation', label: 'Chaitra (Kannada Conversation)' },
  { value: 'roopa_bn_conversational', label: 'Roopa (Bengali Conversation)' },
  { value: 'ishita_mr_conversational', label: 'Ishita (Marathi Conversation)' },
];

function maskSecret(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return 'Not set';
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

export function IntegrationsModal({ onClose }: IntegrationsModalProps) {
  const {
    sarvamSettings,
    saveSarvamSettings,
    supabaseSettings,
    saveSupabaseSettings,
    resetToDefaultData,
  } = useEchoFrame();
  const { toast } = useToast();

  const [sarvamApiKey, setSarvamApiKey] = useState(sarvamSettings.apiKey);
  const [defaultLanguage, setDefaultLanguage] = useState<IndicLanguageCode>(
    sarvamSettings.defaultLanguage
  );
  const [defaultVoiceId, setDefaultVoiceId] = useState(sarvamSettings.defaultVoiceId);
  const [sarvamSandbox, setSarvamSandbox] = useState(sarvamSettings.sandboxMode);
  const [sarvamTestResult, setSarvamTestResult] = useState<{
    success: boolean;
    isConfigured?: boolean;
    message: string;
    latency?: number;
  } | null>(null);
  const [isTestingSarvam, setIsTestingSarvam] = useState(false);

  const [supabaseUrl, setSupabaseUrl] = useState(supabaseSettings.url);
  const [supabaseKey, setSupabaseKey] = useState(supabaseSettings.anonKey);
  const [supabaseTestResult, setSupabaseTestResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);

  const [copiedSchema, setCopiedSchema] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleTestSarvam = async () => {
    setIsTestingSarvam(true);
    setSarvamTestResult(null);
    const start = Date.now();

    try {
      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'EchoFrame Sarvam AI engine verification check.',
          language_code: defaultLanguage,
          speaker: defaultVoiceId,
          model: sarvamSettings.ttsModel || 'bulbul:v4-flash',
          apiKey: sarvamApiKey || undefined,
        }),
      });

      const latency = Date.now() - start;
      const data = await res.json();

      if (data.success && data.audioDataUri) {
        setSarvamTestResult({
          success: true,
          isConfigured: true,
          message: `Sarvam Cloud TTS verified (${defaultLanguage})`,
          latency,
        });
      } else if (!data.isConfigured) {
        setSarvamTestResult({
          success: false,
          isConfigured: false,
          message: 'Unconfigured — no server SARVAM_API_KEY or override key set. Web Speech fallback active.',
          latency,
        });
      } else {
        setSarvamTestResult({
          success: false,
          isConfigured: true,
          message: data.error || 'Sarvam TTS check returned an error.',
          latency,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setSarvamTestResult({
        success: false,
        message: `Network error: ${msg}`,
      });
    } finally {
      setIsTestingSarvam(false);
    }
  };

  const handleTestSupabase = async () => {
    setIsTestingSupabase(true);
    setSupabaseTestResult(null);
    const res = await testSupabaseConnection(supabaseUrl, supabaseKey);
    setSupabaseTestResult(res);
    setIsTestingSupabase(false);
  };

  const handleSave = () => {
    saveSarvamSettings({
      apiKey: sarvamApiKey.trim(),
      defaultLanguage,
      defaultVoiceId,
      sandboxMode: sarvamSandbox,
    });

    saveSupabaseSettings({
      url: supabaseUrl.trim(),
      anonKey: supabaseKey.trim(),
      enabled: Boolean(supabaseUrl.trim() && supabaseKey.trim()),
    });

    toast({
      title: 'Integrations saved',
      description: 'Sarvam AI and Supabase configuration updated.',
      variant: 'success',
    });
    onClose();
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(ECHOFRAME_SUPABASE_SQL_SCHEMA);
      setCopiedSchema(true);
      toast({
        title: 'SQL schema copied',
        description: 'Ready to paste into the Supabase SQL Editor.',
        variant: 'success',
      });
      setTimeout(() => setCopiedSchema(false), 2000);
    } catch {
      toast({
        title: 'Clipboard unavailable',
        description: 'Could not copy SQL schema automatically.',
        variant: 'warning',
      });
    }
  };

  const sarvamBadge = sarvamTestResult?.success
    ? { variant: 'success' as const, label: 'Connected' }
    : sarvamTestResult && sarvamTestResult.isConfigured === false
    ? { variant: 'warning' as const, label: 'Unconfigured' }
    : sarvamApiKey.trim()
    ? { variant: 'info' as const, label: `Override (${maskSecret(sarvamApiKey)})` }
    : { variant: 'neutral' as const, label: 'Server Env / Unverified' };

  const supabaseBadge = supabaseTestResult?.success
    ? { variant: 'success' as const, label: 'Connected' }
    : supabaseUrl.trim() && supabaseKey.trim()
    ? { variant: 'warning' as const, label: 'Test Required' }
    : { variant: 'neutral' as const, label: 'Not Configured' };

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        size="lg"
        title={
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Integration Hub — Sarvam AI &amp; Supabase</span>
          </div>
        }
        description="Configure voice/LLM endpoints, persistence credentials, and demo workspace reset."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
            >
              Save Configurations
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Section 1: Sarvam AI Engine */}
          <div
            className="rounded-[10px] p-4 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                  Sarvam AI Multilingual Stack
                </span>
                <Badge variant={sarvamBadge.variant} size="sm">
                  {sarvamBadge.label}
                </Badge>
              </div>
              <a
                href="https://docs.sarvam.ai"
                target="_blank"
                rel="noreferrer"
                className="text-xs flex items-center gap-1 hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>Sarvam Docs</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Powers Bulbul TTS stage announcements, Saarika STT voice reporting, and Sarvam 105B event intelligence.
            </p>

            {/* Models summary row */}
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: 'Bulbul TTS', value: sarvamSettings.ttsModel },
                { label: 'Saarika STT', value: sarvamSettings.sttModel },
                { label: 'Intelligence LLM', value: sarvamSettings.llmModel },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-[8px] p-2"
                  style={{
                    background: 'var(--bg-surface-1)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                    {m.label}
                  </div>
                  <div
                    className="text-xs font-mono truncate mt-0.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Default Language"
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as IndicLanguageCode)}
                options={LANGUAGE_OPTIONS}
              />

              <Select
                label="Default Bulbul Voice Speaker"
                value={defaultVoiceId}
                onChange={(e) => setDefaultVoiceId(e.target.value)}
                options={VOICE_OPTIONS}
              />
            </div>

            <Input
              type="password"
              label="Sarvam API Key Override (Optional)"
              hint="Uses server SARVAM_API_KEY env by default. Keys are never displayed in plain text."
              value={sarvamApiKey}
              onChange={(e) => setSarvamApiKey(e.target.value)}
              placeholder="Leave blank to use server SARVAM_API_KEY env"
              className="font-mono"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <label
                className="flex items-center gap-2 cursor-pointer rounded-[8px] px-3 py-1.5 text-xs"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={sarvamSandbox}
                  onChange={(e) => setSarvamSandbox(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span>Deterministic Fallback / Sandbox Mode</span>
              </label>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleTestSarvam()}
                loading={isTestingSarvam}
                leftIcon={<Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
              >
                {isTestingSarvam ? 'Testing Bulbul TTS…' : 'Test Sarvam TTS'}
              </Button>
            </div>

            {sarvamTestResult && (
              <div
                className="rounded-[8px] px-3 py-2 text-xs flex items-center gap-2 font-medium"
                style={{
                  background: sarvamTestResult.success
                    ? 'var(--status-success-bg)'
                    : 'var(--status-warning-bg)',
                  border: `1px solid ${
                    sarvamTestResult.success
                      ? 'var(--status-success-border)'
                      : 'var(--status-warning-border)'
                  }`,
                  color: sarvamTestResult.success
                    ? 'var(--status-success)'
                    : 'var(--status-warning)',
                }}
              >
                {sarvamTestResult.success ? (
                  <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                )}
                <span>
                  {sarvamTestResult.latency ? `${sarvamTestResult.latency}ms · ` : ''}
                  {sarvamTestResult.message}
                </span>
              </div>
            )}
          </div>

          {/* Section 2: Supabase Backend */}
          <div
            className="rounded-[10px] p-4 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <Database className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                  Supabase Postgres Database
                </span>
                <Badge variant={supabaseBadge.variant} size="sm">
                  {supabaseBadge.label}
                </Badge>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopySql()}
                leftIcon={
                  copiedSchema ? (
                    <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
              >
                {copiedSchema ? 'SQL Copied' : 'Export SQL Schema'}
              </Button>
            </div>

            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Persistent storage for events, halls, sessions, incidents, announcements, Q&amp;A moderation, proposals, and activity logs.
            </p>

            <Input
              label="Project URL"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://xyzproject.supabase.co"
              className="font-mono"
            />

            <Input
              type="password"
              label="Anon Public API Key"
              hint={supabaseKey ? `Masked status: ${maskSecret(supabaseKey)}` : 'Not configured'}
              value={supabaseKey}
              onChange={(e) => setSupabaseKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              className="font-mono"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleTestSupabase()}
                loading={isTestingSupabase}
              >
                {isTestingSupabase ? 'Testing…' : 'Verify Supabase Connection'}
              </Button>

              {supabaseTestResult && (
                <span
                  className="text-xs flex items-center gap-1.5 font-medium"
                  style={{
                    color: supabaseTestResult.success
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                >
                  {supabaseTestResult.success ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5" />
                  )}
                  <span>{supabaseTestResult.message}</span>
                </span>
              )}
            </div>
          </div>

          {/* Section 3: Data Management */}
          <div
            className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <span style={{ color: 'var(--text-secondary)' }}>
              Reset local workspace state to the initial Think for Bharat 1.0 demo dataset:
            </span>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Reset Demo Data
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetToDefaultData();
          setConfirmResetOpen(false);
          toast({
            title: 'Demo data restored',
            description: 'Workspace state reset to initial Think for Bharat 1.0 dataset.',
            variant: 'info',
          });
          onClose();
        }}
        title="Reset workspace demo data?"
        description="This will overwrite local edits to events, tasks, incidents, announcements, and Q&A with the initial Think for Bharat 1.0 dataset."
        confirmLabel="Reset Demo Data"
        variant="danger"
      />
    </>
  );
}
