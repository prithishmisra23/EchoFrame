'use client';

import React, { useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { IndicLanguageCode } from '@/lib/types';
import { ECHOFRAME_SUPABASE_SQL_SCHEMA, testSupabaseConnection } from '@/lib/supabase-client';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';

interface IntegrationsModalProps {
  onClose: () => void;
}

const LANGUAGE_OPTIONS: { code: IndicLanguageCode; label: string }[] = [
  { code: 'en-IN', label: 'English (India) — en-IN' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी) — hi-IN' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்) — ta-IN' },
  { code: 'te-IN', label: 'Telugu (తెలుగు) — te-IN' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ) — kn-IN' },
  { code: 'bn-IN', label: 'Bengali (বাংলা) — bn-IN' },
  { code: 'mr-IN', label: 'Marathi (मराठी) — mr-IN' },
];

const VOICE_OPTIONS = [
  { id: 'shubh_en_narration', label: 'Shubh (English Narration)' },
  { id: 'simran_en_conversation', label: 'Simran (English Conversation)' },
  { id: 'aditi_en_stories', label: 'Aditi (English Stage Host)' },
  { id: 'ashwin_en_sports', label: 'Ashwin (English Authoritative)' },
  { id: 'simran_hi_conversation', label: 'Simran (Hindi Conversation)' },
  { id: 'shubh_hi_customer', label: 'Shubh (Hindi Support)' },
  { id: 'gokul_ta_narration', label: 'Gokul (Tamil Narration)' },
  { id: 'vijay_ta_narration', label: 'Vijay (Tamil Stage Host)' },
  { id: 'kavitha_te_conversation', label: 'Kavitha (Telugu Conversation)' },
  { id: 'chaitra_kn_conversation', label: 'Chaitra (Kannada Conversation)' },
  { id: 'roopa_bn_conversational', label: 'Roopa (Bengali Conversation)' },
  { id: 'ishita_mr_conversational', label: 'Ishita (Marathi Conversation)' },
];

export function IntegrationsModal({ onClose }: IntegrationsModalProps) {
  const {
    sarvamSettings,
    saveSarvamSettings,
    supabaseSettings,
    saveSupabaseSettings,
    resetToDefaultData,
  } = useEchoFrame();

  const [sarvamApiKey, setSarvamApiKey] = useState(sarvamSettings.apiKey);
  const [defaultLanguage, setDefaultLanguage] = useState<IndicLanguageCode>(
    sarvamSettings.defaultLanguage
  );
  const [defaultVoiceId, setDefaultVoiceId] = useState(sarvamSettings.defaultVoiceId);
  const [sarvamSandbox, setSarvamSandbox] = useState(sarvamSettings.sandboxMode);
  const [sarvamTestResult, setSarvamTestResult] = useState<{
    success: boolean;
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
  const [savedSuccess, setSavedSuccess] = useState(false);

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
          message: `Sarvam Cloud TTS verified (${defaultLanguage})`,
          latency,
        });
      } else if (!data.isConfigured) {
        setSarvamTestResult({
          success: false,
          message: 'No server or override key set — Web Speech fallback active.',
          latency,
        });
      } else {
        setSarvamTestResult({
          success: false,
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

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 500);
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(ECHOFRAME_SUPABASE_SQL_SCHEMA);
    setCopiedSchema(true);
    setTimeout(() => setCopiedSchema(false), 2000);
  };

  const sarvamStatusLabel = sarvamTestResult?.success
    ? 'Live Connected'
    : sarvamApiKey && !sarvamSandbox
    ? 'Override Key Ready'
    : sarvamSandbox
    ? 'Sandbox / Env Ready'
    : 'Server Env Mode';

  const supabaseStatusLabel = supabaseTestResult?.success
    ? 'Connected'
    : supabaseUrl && supabaseKey
    ? 'Test Required'
    : 'Not Configured';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{
            background: 'var(--bg-surface-2)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-subheading" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              Integration Hub — Sarvam AI &amp; Supabase
            </h2>
          </div>

          <button onClick={onClose} className="text-zinc-400 hover:text-white p-1" title="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Section 1: Sarvam AI Engine */}
          <div
            className="rounded-lg p-4 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span className="font-semibold text-xs text-white">Sarvam AI Multilingual Stack</span>
                <span
                  className={`badge ${
                    sarvamTestResult?.success ? 'badge-accent' : 'badge-neutral'
                  }`}
                  style={{ fontSize: '9px' }}
                >
                  {sarvamStatusLabel}
                </span>
              </div>
              <a
                href="https://docs.sarvam.ai"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 transition-colors"
              >
                <span>Sarvam Docs</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <p className="text-caption" style={{ color: 'var(--text-tertiary)' }}>
              Powers Bulbul TTS stage announcements, Saarika STT voice incident reporting, and Sarvam 105B event intelligence &amp; conflict reasoning.
            </p>

            {/* Models summary row */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div
                className="rounded p-2"
                style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-[9px] text-zinc-400">Bulbul TTS</div>
                <div className="text-[11px] font-mono text-white truncate">{sarvamSettings.ttsModel}</div>
              </div>
              <div
                className="rounded p-2"
                style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-[9px] text-zinc-400">Saarika STT</div>
                <div className="text-[11px] font-mono text-white truncate">{sarvamSettings.sttModel}</div>
              </div>
              <div
                className="rounded p-2"
                style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="text-[9px] text-zinc-400">Intelligence LLM</div>
                <div className="text-[11px] font-mono text-white truncate">{sarvamSettings.llmModel}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Default Language
                </label>
                <select
                  value={defaultLanguage}
                  onChange={(e) => setDefaultLanguage(e.target.value as IndicLanguageCode)}
                  className="input-field w-full text-xs"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Default Bulbul Voice Speaker
                </label>
                <select
                  value={defaultVoiceId}
                  onChange={(e) => setDefaultVoiceId(e.target.value)}
                  className="input-field w-full text-xs"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                Sarvam API Key Override (Optional)
              </label>
              <input
                type="password"
                value={sarvamApiKey}
                onChange={(e) => setSarvamApiKey(e.target.value)}
                placeholder="Leave blank to use server SARVAM_API_KEY env"
                className="input-field w-full text-xs font-mono"
              />
              <p className="mt-1 text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                By default EchoFrame uses the server-side <code className="text-zinc-300">SARVAM_API_KEY</code>. Provide an override only for local testing.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <label
                className="flex items-center gap-2 cursor-pointer rounded px-2.5 py-1.5 text-xs"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={sarvamSandbox}
                  onChange={(e) => setSarvamSandbox(e.target.checked)}
                  className="accent-emerald-500 rounded"
                />
                <span>Deterministic Fallback / Sandbox Mode</span>
              </label>

              <button
                type="button"
                onClick={handleTestSarvam}
                disabled={isTestingSarvam}
                className="btn-secondary text-[11px]"
                style={{ padding: '5px 12px' }}
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>{isTestingSarvam ? 'Testing Bulbul TTS…' : 'Test Sarvam TTS'}</span>
              </button>
            </div>

            {sarvamTestResult && (
              <div
                className={`text-xs flex items-center gap-1.5 font-medium ${
                  sarvamTestResult.success ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {sarvamTestResult.success ? (
                  <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                )}
                <span>
                  {sarvamTestResult.latency ? `${sarvamTestResult.latency}ms • ` : ''}
                  {sarvamTestResult.message}
                </span>
              </div>
            )}
          </div>

          {/* Section 2: Supabase Backend */}
          <div
            className="rounded-lg p-4 space-y-3"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-xs text-white">Supabase Postgres Database</span>
                <span
                  className={`badge ${
                    supabaseStatusLabel === 'Connected' ? 'badge-accent' : 'badge-neutral'
                  }`}
                  style={{ fontSize: '9px' }}
                >
                  {supabaseStatusLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopySql}
                className="btn-secondary flex items-center gap-1 text-[11px]"
                style={{ padding: '3px 8px' }}
                title="Copy ready-to-run schema for Supabase SQL Editor"
              >
                {copiedSchema ? (
                  <Check className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedSchema ? 'SQL Copied!' : 'Export SQL Schema'}</span>
              </button>
            </div>

            <p className="text-caption" style={{ color: 'var(--text-tertiary)' }}>
              Persistent storage for events, halls, sessions, incidents, announcements, Q&amp;A moderation, operational proposals, and activity logs (see also <code className="text-zinc-300">supabase/migrations/002_event_os_schema.sql</code>).
            </p>

            <div>
              <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                Project URL
              </label>
              <input
                type="text"
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                placeholder="https://xyzproject.supabase.co"
                className="input-field w-full text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                Anon Public API Key
              </label>
              <input
                type="password"
                value={supabaseKey}
                onChange={(e) => setSupabaseKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="input-field w-full text-xs font-mono"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSupabase}
                className="btn-secondary text-[11px]"
                style={{ padding: '5px 12px' }}
              >
                {isTestingSupabase ? 'Testing…' : 'Verify Supabase Connection'}
              </button>

              {supabaseTestResult && (
                <span
                  className={`text-xs flex items-center gap-1 font-medium ${
                    supabaseTestResult.success ? 'text-emerald-400' : 'text-amber-400'
                  }`}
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
            className="pt-2 flex items-center justify-between text-caption"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <span style={{ color: 'var(--text-tertiary)' }}>
              Reset local state to initial Think for Bharat 1.0 demonstration dataset:
            </span>
            <button
              type="button"
              onClick={() => {
                if (confirm('Reset all tasks, incidents, events, and agents to initial demo state?')) {
                  resetToDefaultData();
                  onClose();
                }
              }}
              className="flex items-center gap-1 text-red-400 hover:text-red-300 transition-colors text-xs font-medium"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reset State</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 px-6 py-3.5"
          style={{
            background: 'var(--bg-surface-2)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <button
            onClick={onClose}
            className="btn-secondary"
            style={{ padding: '6px 14px', fontSize: '12px' }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="btn-primary flex items-center gap-1.5"
            style={{ padding: '7px 18px', fontSize: '12px' }}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{savedSuccess ? 'Saved!' : 'Save Configurations'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
