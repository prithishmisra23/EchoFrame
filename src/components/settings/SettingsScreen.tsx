'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { isDemoProject } from '@/lib/selectors';
import { ThemeMode, useTheme } from '@/lib/theme';
import { IndicLanguageCode } from '@/lib/types';
import { ECHOFRAME_SUPABASE_SQL_SCHEMA, testSupabaseConnection } from '@/lib/supabase-client';
import { AgentStudio } from '@/components/agents/AgentStudio';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmDialog,
  Input,
  Select,
  TabPanel,
  Tabs,
  useToast,
} from '@/components/ui';
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Home,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Settings,
  Sliders,
  Sparkles,
  Sun,
  Volume2,
} from 'lucide-react';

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
  { value: 'simran_en_narration', label: 'Simran (English Stage Host)' },
  { value: 'aditi_en_stories', label: 'Aditi (English Clear Narration)' },
  { value: 'simran_hi_conversation', label: 'Simran (Hindi Conversation)' },
  { value: 'shubh_hi_customer', label: 'Shubh (Hindi Formal)' },
  { value: 'gokul_ta_narration', label: 'Gokul (Tamil Narration)' },
  { value: 'kavitha_te_conversation', label: 'Kavitha (Telugu Host)' },
  { value: 'chaitra_kn_conversation', label: 'Chaitra (Kannada Host)' },
  { value: 'roopa_bn_conversational', label: 'Roopa (Bengali Host)' },
  { value: 'ishita_mr_conversational', label: 'Ishita (Marathi Host)' },
];

function maskKey(val?: string | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return 'Not configured';
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

export function SettingsScreen() {
  const auth = useOptionalAuth();
  const {
    projects,
    agents,
    sarvamSettings,
    saveSarvamSettings,
    supabaseSettings,
    saveSupabaseSettings,
    resetToDefaultData,
  } = useEchoFrame();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();

  // Workspace & Account Type upgrade state
  const [orgNameInput, setOrgNameInput] = useState(
    auth?.user?.organizationName || ''
  );
  const [isUpgradingWorkspace, setIsUpgradingWorkspace] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'general' | 'appearance' | 'sarvam' | 'database' | 'agents'
  >('general');

  // General & Sarvam state
  const [defaultLanguage, setDefaultLanguage] = useState<IndicLanguageCode>(
    sarvamSettings.defaultLanguage
  );
  const [defaultVoiceId, setDefaultVoiceId] = useState(sarvamSettings.defaultVoiceId);
  const [llmModel, setLlmModel] = useState(sarvamSettings.llmModel || 'sarvam-105b');
  const [sttModel, setSttModel] = useState(sarvamSettings.sttModel || 'saarika:v2.5');
  const [ttsModel, setTtsModel] = useState(sarvamSettings.ttsModel || 'bulbul:v4-flash');
  const [sandboxMode, setSandboxMode] = useState(sarvamSettings.sandboxMode);
  const [sarvamKeyInput, setSarvamKeyInput] = useState('');
  const [isTestingTts, setIsTestingTts] = useState(false);
  const [ttsCheckResult, setTtsCheckResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  // Database state
  const [supabaseUrl, setSupabaseUrl] = useState(supabaseSettings.url);
  const [supabaseKeyInput, setSupabaseKeyInput] = useState('');
  const [isTestingDb, setIsTestingDb] = useState(false);
  const [dbCheckResult, setDbCheckResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  // Reset confirmation
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const hasDemoWorkspace = useMemo(
    () => projects.some((p) => isDemoProject(p)),
    [projects]
  );

  const handleUpgradeWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth?.upgradeToBusinessWorkspace) return;
    setIsUpgradingWorkspace(true);
    try {
      const res = await auth.upgradeToBusinessWorkspace(orgNameInput);
      if (res.success) {
        toast({
          title: 'Business Workspace Activated',
          description: res.message || 'Clients, Decorations, Budgets, and Agency Operations unlocked.',
          variant: 'success',
        });
      } else {
        toast({
          title: 'Upgrade failed',
          description: res.error || 'Please enter a valid agency or organization name.',
          variant: 'danger',
        });
      }
    } finally {
      setIsUpgradingWorkspace(false);
    }
  };

  const handleSaveGeneralDefaults = () => {
    saveSarvamSettings({
      defaultLanguage,
      defaultVoiceId,
    });
    toast({
      title: 'Workspace defaults saved',
      description: `Default language set to ${defaultLanguage} and voice to ${defaultVoiceId}.`,
      variant: 'success',
    });
  };

  const handleSaveSarvamConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveSarvamSettings({
      llmModel: llmModel.trim() || 'sarvam-105b',
      sttModel: sttModel.trim() || 'saarika:v2.5',
      ttsModel: ttsModel.trim() || 'bulbul:v4-flash',
      defaultLanguage,
      defaultVoiceId,
      sandboxMode,
      ...(sarvamKeyInput.trim() ? { apiKey: sarvamKeyInput.trim() } : {}),
    });
    setSarvamKeyInput('');
    toast({
      title: 'Sarvam AI settings saved',
      description: 'Model pipeline and voice defaults updated.',
      variant: 'success',
    });
  };

  const handleClearSarvamKey = () => {
    saveSarvamSettings({ apiKey: '' });
    setSarvamKeyInput('');
    toast({
      title: 'Client override key cleared',
      description: 'EchoFrame will use the server SARVAM_API_KEY environment variable if configured.',
      variant: 'info',
    });
  };

  const handleTestSarvamTts = async () => {
    setIsTestingTts(true);
    setTtsCheckResult(null);
    try {
      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'EchoFrame settings verification check.',
          language_code: defaultLanguage,
          speaker: defaultVoiceId,
          model: ttsModel,
          apiKey: sarvamKeyInput.trim() || sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();
      if (data.success && data.audioDataUri) {
        setTtsCheckResult({
          success: true,
          message: `Connected (${ttsModel} · ${defaultLanguage})`,
        });
      } else if (data.isConfigured === false) {
        setTtsCheckResult({
          success: false,
          message: 'Unconfigured — no server SARVAM_API_KEY or override key set.',
        });
      } else {
        setTtsCheckResult({
          success: false,
          message: data.error || 'Sarvam TTS test failed.',
        });
      }
    } catch (err: unknown) {
      setTtsCheckResult({
        success: false,
        message: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setIsTestingTts(false);
    }
  };

  const handleSaveDatabase = (e: React.FormEvent) => {
    e.preventDefault();
    const nextUrl = supabaseUrl.trim();
    const nextKey = supabaseKeyInput.trim() || supabaseSettings.anonKey;
    saveSupabaseSettings({
      url: nextUrl,
      anonKey: nextKey,
      enabled: Boolean(nextUrl && nextKey),
    });
    setSupabaseKeyInput('');
    toast({
      title: 'Database configuration saved',
      description:
        nextUrl && nextKey
          ? 'Supabase sync configuration stored.'
          : 'Supabase URL or key missing — running locally.',
      variant: 'success',
    });
  };

  const handleTestDatabase = async () => {
    setIsTestingDb(true);
    setDbCheckResult(null);
    const keyToTest = supabaseKeyInput.trim() || supabaseSettings.anonKey;
    const res = await testSupabaseConnection(supabaseUrl.trim(), keyToTest);
    setDbCheckResult(res);
    setIsTestingDb(false);
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(ECHOFRAME_SUPABASE_SQL_SCHEMA);
      setCopiedSql(true);
      toast({
        title: 'SQL schema copied',
        description: 'Schema copied to clipboard.',
        variant: 'success',
      });
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Unable to access clipboard.',
        variant: 'warning',
      });
    }
  };

  const themeChoices: {
    mode: ThemeMode;
    title: string;
    subtitle: string;
    description: string;
    icon: React.ReactNode;
  }[] = [
    {
      mode: 'light',
      title: 'Light (Planning)',
      subtitle: 'Daytime preparation & review',
      description:
        'Crisp alabaster surfaces and high-contrast slate typography tuned for pre-event planning, run-of-show editing, and daytime coordination.',
      icon: <Sun className="h-4 w-4" />,
    },
    {
      mode: 'dark',
      title: 'Dark (Live Control)',
      subtitle: 'Low-light backstage & control room',
      description:
        'Low-glare charcoal workspace built for dark auditoriums, production booths, and live stage cue execution without eye strain.',
      icon: <Moon className="h-4 w-4" />,
    },
    {
      mode: 'system',
      title: 'System (Auto)',
      subtitle: `Matches OS (${resolvedTheme === 'dark' ? 'Dark' : 'Light'} active)`,
      description:
        'Automatically switches between Planning (Light) and Live Control (Dark) based on your operating system appearance preference.',
      icon: <Monitor className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-heading flex items-center gap-2">
            <Settings className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <span>Settings</span>
          </h1>
          <p className="text-body mt-1">
            Manage workspace preferences, Light/Dark control themes, Sarvam AI models, database sync, and AI agent profiles.
          </p>
        </div>
        <Badge variant="neutral" size="sm">
          Theme: {theme.toUpperCase()} ({resolvedTheme})
        </Badge>
      </div>

      {/* Navigation Tabs */}
      <Tabs
        value={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
        ariaLabel="Settings sections"
        items={[
          { id: 'general', label: 'General', icon: <Sliders className="h-3.5 w-3.5" /> },
          { id: 'appearance', label: 'Appearance', icon: <Palette className="h-3.5 w-3.5" /> },
          { id: 'sarvam', label: 'Sarvam AI', icon: <Sparkles className="h-3.5 w-3.5" /> },
          { id: 'database', label: 'Database', icon: <Database className="h-3.5 w-3.5" /> },
          {
            id: 'agents',
            label: 'AI Agent Profiles',
            badge: agents.length,
            icon: <Bot className="h-3.5 w-3.5" />,
          },
        ]}
      />

      {/* TAB 1: GENERAL */}
      <TabPanel id="general" activeValue={activeTab} className="space-y-5">
        {/* Workspace & Account Type Section */}
        {auth?.user && (
          <Card padding="md">
            <CardHeader
              title="Workspace &amp; Account Type"
              subtitle="Switch between Personal Home Events and Business Event Agency workspaces, or upgrade to Business mode."
              icon={
                auth.user.accountType === 'business' ? (
                  <Building2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Home className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                )
              }
              action={
                <Badge
                  variant={auth.user.accountType === 'business' ? 'accent' : 'info'}
                  size="sm"
                  dot
                >
                  {auth.user.accountType === 'business' ? 'Business Workspace' : 'Personal Workspace'}
                </Badge>
              }
            />
            <CardContent className="space-y-4">
              <div
                className="rounded-[10px] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ color: 'var(--text-tertiary)' }}>Account Mode</div>
                  <div className="font-semibold mt-0.5 capitalize" style={{ color: 'var(--text-primary)' }}>
                    {auth.user.accountType}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-tertiary)' }}>Organization / Agency</div>
                  <div className="font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {auth.user.organizationName || 'Personal Account'}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-tertiary)' }}>Workspace Role</div>
                  <div className="font-semibold mt-0.5 capitalize" style={{ color: 'var(--text-primary)' }}>
                    {auth.user.role.replace('_', ' ')}
                  </div>
                </div>
              </div>

              {auth.user.workspaces.length > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Active Workspace Switcher ({auth.user.workspaces.length} workspaces available)
                  </div>
                  <Select
                    aria-label="Switch active workspace"
                    value={auth.user.workspaceId}
                    onChange={(e) => {
                      auth.switchWorkspace(e.target.value);
                      toast({
                        title: 'Workspace switched',
                        description: 'Navigation and dashboard adapted to the selected workspace.',
                        variant: 'info',
                      });
                    }}
                    containerClassName="sm:w-72"
                  >
                    {auth.user.workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} ({ws.accountType === 'business' ? 'Business' : 'Personal'})
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {auth.user.accountType === 'personal' ? (
                <form
                  onSubmit={(e) => void handleUpgradeWorkspace(e)}
                  className="rounded-[10px] p-3.5 space-y-3"
                  style={{
                    background: 'var(--accent-subtle)',
                    border: '1px solid var(--accent-border)',
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <Briefcase className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Need Client Management, Decoration Planning, Vendor Contracts &amp; Budgets?
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Upgrade to a Business Workspace while keeping your existing Personal workspace available to switch back anytime.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                    <Input
                      label="Agency / Organization Name"
                      required
                      value={orgNameInput}
                      onChange={(e) => setOrgNameInput(e.target.value)}
                      placeholder="e.g. Utsav Events & Productions"
                      containerClassName="flex-1"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={isUpgradingWorkspace}
                      rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                    >
                      Upgrade to Business Workspace
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Full Business Agency capabilities active (Clients, Decorations, Budgets, Operations, Vendors).
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {hasDemoWorkspace && (
          <Card padding="md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="info" size="sm" dot>
                    Demo Workspace Active
                  </Badge>
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Seeded Think for Bharat 1.0 dataset loaded
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Changes made to events, tasks, incidents, announcements, and Q&amp;A are stored locally in your browser. You can reset to the clean demonstration dataset at any time.
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmResetOpen(true)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                className="self-start sm:self-center flex-shrink-0"
              >
                Reset Demo Data
              </Button>
            </div>
          </Card>
        )}

        <Card padding="md">
          <CardHeader
            title="Default Voice & Language Preferences"
            subtitle="Applied across new stage announcements, agent briefings, and audience assistant previews."
          />
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Default Indic Language"
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as IndicLanguageCode)}
                options={LANGUAGE_OPTIONS}
              />
              <Select
                label="Default Bulbul Speaker"
                value={defaultVoiceId}
                onChange={(e) => setDefaultVoiceId(e.target.value)}
                options={VOICE_OPTIONS}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" onClick={handleSaveGeneralDefaults}>
                Save Preferences
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabPanel>

      {/* TAB 2: APPEARANCE */}
      <TabPanel id="appearance" activeValue={activeTab} className="space-y-5">
        <Card padding="md">
          <CardHeader
            title="Workspace Appearance"
            subtitle="Switch effortlessly between Planning (Light) for daytime preparation and Live Control (Dark) for backstage operations."
          />
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {themeChoices.map((choice) => {
                const isSelected = theme === choice.mode;
                return (
                  <button
                    key={choice.mode}
                    type="button"
                    onClick={() => {
                      setTheme(choice.mode);
                      toast({
                        title: `Theme set to ${choice.title}`,
                        variant: 'info',
                        durationMs: 2500,
                      });
                    }}
                    className="text-left rounded-[12px] p-4 transition-default cursor-pointer flex flex-col justify-between gap-3"
                    style={{
                      background: isSelected ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                      border: `1px solid ${
                        isSelected ? 'var(--accent)' : 'var(--border-default)'
                      }`,
                    }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-[8px]"
                          style={{
                            background: 'var(--bg-surface-1)',
                            color: isSelected ? 'var(--accent)' : 'var(--text-secondary)',
                            border: '1px solid var(--border-default)',
                          }}
                        >
                          {choice.icon}
                        </span>
                        {isSelected && (
                          <Badge variant="accent" size="sm">
                            Active
                          </Badge>
                        )}
                      </div>

                      <div>
                        <div
                          className="text-sm font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {choice.title}
                        </div>
                        <div className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                          {choice.subtitle}
                        </div>
                      </div>

                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {choice.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </TabPanel>

      {/* TAB 3: SARVAM AI */}
      <TabPanel id="sarvam" activeValue={activeTab} className="space-y-5">
        <Card padding="md">
          <CardHeader
            title="Sarvam AI Model & Voice Configuration"
            subtitle="Configure LLM, STT, and TTS model identifiers, sandbox behavior, and optional local API key override."
            action={
              <Badge variant={sarvamSettings.apiKey ? 'info' : 'neutral'} size="sm">
                Key: {sarvamSettings.apiKey ? maskKey(sarvamSettings.apiKey) : 'Server Env'}
              </Badge>
            }
          />
          <CardContent>
            <form onSubmit={handleSaveSarvamConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Intelligence LLM Model"
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  className="font-mono"
                />
                <Input
                  label="Speech-to-Text (STT) Model"
                  value={sttModel}
                  onChange={(e) => setSttModel(e.target.value)}
                  className="font-mono"
                />
                <Input
                  label="Text-to-Speech (TTS) Model"
                  value={ttsModel}
                  onChange={(e) => setTtsModel(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Default Language"
                  value={defaultLanguage}
                  onChange={(e) => setDefaultLanguage(e.target.value as IndicLanguageCode)}
                  options={LANGUAGE_OPTIONS}
                />
                <Select
                  label="Default Bulbul Voice"
                  value={defaultVoiceId}
                  onChange={(e) => setDefaultVoiceId(e.target.value)}
                  options={VOICE_OPTIONS}
                />
              </div>

              <div
                className="rounded-[10px] p-3.5 space-y-3"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      API Key Status (Masked)
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {sarvamSettings.apiKey
                        ? `Local override stored: ${maskKey(sarvamSettings.apiKey)}`
                        : 'No client override set — server SARVAM_API_KEY env is used when configured.'}
                    </div>
                  </div>
                  {sarvamSettings.apiKey && (
                    <Button variant="ghost" size="sm" onClick={handleClearSarvamKey}>
                      Clear Override
                    </Button>
                  )}
                </div>

                <Input
                  type="password"
                  label="Set / Replace Override Key (Optional)"
                  hint="Stored masked; plain text is never shown after saving."
                  value={sarvamKeyInput}
                  onChange={(e) => setSarvamKeyInput(e.target.value)}
                  placeholder="Enter new override key to update..."
                  className="font-mono"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label
                  className="flex items-center gap-2 cursor-pointer rounded-[8px] px-3 py-2 text-xs"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={sandboxMode}
                    onChange={(e) => setSandboxMode(e.target.checked)}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <span>Enable Deterministic Fallback / Sandbox Mode</span>
                </label>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleTestSarvamTts()}
                    loading={isTestingTts}
                    leftIcon={<Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                  >
                    Test TTS
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save Sarvam Config
                  </Button>
                </div>
              </div>

              {ttsCheckResult && (
                <div
                  className="rounded-[8px] px-3 py-2 text-xs flex items-center gap-2 font-medium"
                  style={{
                    background: ttsCheckResult.success
                      ? 'var(--status-success-bg)'
                      : 'var(--status-warning-bg)',
                    border: `1px solid ${
                      ttsCheckResult.success
                        ? 'var(--status-success-border)'
                        : 'var(--status-warning-border)'
                    }`,
                    color: ttsCheckResult.success
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                >
                  {ttsCheckResult.success ? (
                    <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                  )}
                  <span>{ttsCheckResult.message}</span>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </TabPanel>

      {/* TAB 4: DATABASE */}
      <TabPanel id="database" activeValue={activeTab} className="space-y-5">
        <Card padding="md">
          <CardHeader
            title="Supabase Postgres Persistence"
            subtitle="Configure optional Supabase synchronization and export the full Event OS SQL schema."
            action={
              <Badge variant={supabaseSettings.enabled ? 'success' : 'neutral'} size="sm" dot>
                {supabaseSettings.enabled ? 'Sync Enabled' : 'Local Workspace'}
              </Badge>
            }
          />
          <CardContent>
            <form onSubmit={handleSaveDatabase} className="space-y-4">
              <Input
                label="Supabase Project URL"
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                placeholder="https://xyzproject.supabase.co"
                className="font-mono"
              />

              <Input
                type="password"
                label="Anon Public Key"
                hint={`Current key status: ${maskKey(supabaseSettings.anonKey)} (leave blank to keep existing key)`}
                value={supabaseKeyInput}
                onChange={(e) => setSupabaseKeyInput(e.target.value)}
                placeholder="Enter new anon public key to update..."
                className="font-mono"
              />

              {dbCheckResult && (
                <div
                  className="rounded-[8px] px-3 py-2 text-xs flex items-center gap-2 font-medium"
                  style={{
                    background: dbCheckResult.success
                      ? 'var(--status-success-bg)'
                      : 'var(--status-warning-bg)',
                    border: `1px solid ${
                      dbCheckResult.success
                        ? 'var(--status-success-border)'
                        : 'var(--status-warning-border)'
                    }`,
                    color: dbCheckResult.success
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                >
                  {dbCheckResult.success ? (
                    <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                  )}
                  <span>{dbCheckResult.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
                  {copiedSql ? 'Copied SQL Schema' : 'Export SQL Schema'}
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleTestDatabase()}
                    loading={isTestingDb}
                  >
                    Test Connection
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save Database Settings
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      </TabPanel>

      {/* TAB 5: AI AGENT PROFILES */}
      <TabPanel id="agents" activeValue={activeTab}>
        <AgentStudio />
      </TabPanel>

      {/* Reset Demo Data Confirmation Dialog */}
      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          resetToDefaultData();
          setConfirmResetOpen(false);
          toast({
            title: 'Demo dataset restored',
            description: 'All local changes were reset to the Think for Bharat 1.0 demonstration dataset.',
            variant: 'info',
          });
        }}
        title="Reset Demo Data?"
        description="This replaces local modifications across events, tasks, incidents, announcements, Q&A, and agent profiles with the seeded Think for Bharat 1.0 defaults."
        confirmLabel="Reset Demo Data"
        variant="danger"
      />
    </div>
  );
}
