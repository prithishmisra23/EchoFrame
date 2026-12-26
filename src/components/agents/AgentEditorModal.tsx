'use client';

import React, { useState } from 'react';
import { Agent, AgentTool, AutonomyLevel, DomainType, IndicLanguageCode } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import {
  Badge,
  Button,
  Dialog,
  Input,
  Select,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import { BookOpen, Bot, Mic, Plus, Save, Trash2, Wrench } from 'lucide-react';

interface AgentEditorModalProps {
  agent: Agent;
  onClose: () => void;
}

const SARVAM_SPEAKERS = [
  { value: 'shubh_en_narration', label: 'Shubh (en-IN Narration)' },
  { value: 'simran_en_conversation', label: 'Simran (en-IN Conversation)' },
  { value: 'aditi_en_stories', label: 'Aditi (en-IN Stage MC)' },
  { value: 'ashwin_en_sports', label: 'Ashwin (en-IN Authoritative)' },
  { value: 'dev_en_conversational', label: 'Dev (en-IN Conversational)' },
  { value: 'aparna_en_companion', label: 'Aparna (en-IN Companion)' },
  { value: 'ishita_en_customer', label: 'Ishita (en-IN Customer)' },
  { value: 'simran_hi_conversation', label: 'Simran (hi-IN Conversation)' },
  { value: 'shubh_hi_customer', label: 'Shubh (hi-IN Support)' },
  { value: 'gokul_ta_narration', label: 'Gokul (ta-IN Narration)' },
  { value: 'vijay_ta_narration', label: 'Vijay (ta-IN Stage Host)' },
  { value: 'kavitha_te_conversation', label: 'Kavitha (te-IN Conversation)' },
  { value: 'chaitra_kn_conversation', label: 'Chaitra (kn-IN Conversation)' },
  { value: 'roopa_bn_conversational', label: 'Roopa (bn-IN Conversation)' },
  { value: 'ishita_mr_conversational', label: 'Ishita (mr-IN Conversation)' },
];

const INDIC_LANGUAGES: { value: IndicLanguageCode; label: string }[] = [
  { value: 'en-IN', label: 'English (en-IN)' },
  { value: 'hi-IN', label: 'Hindi (hi-IN)' },
  { value: 'ta-IN', label: 'Tamil (ta-IN)' },
  { value: 'te-IN', label: 'Telugu (te-IN)' },
  { value: 'kn-IN', label: 'Kannada (kn-IN)' },
  { value: 'bn-IN', label: 'Bengali (bn-IN)' },
  { value: 'mr-IN', label: 'Marathi (mr-IN)' },
];

export function AgentEditorModal({ agent, onClose }: AgentEditorModalProps) {
  const { updateAgent } = useEchoFrame();
  const { toast } = useToast();

  const [name, setName] = useState(agent.name);
  const [title, setTitle] = useState(agent.title);
  const [domain] = useState<DomainType>(agent.domain);
  const [avatar, setAvatar] = useState(agent.avatar);
  const [systemPrompt, setSystemPrompt] = useState(agent.systemPrompt);
  const [autonomyLevel, setAutonomyLevel] = useState<AutonomyLevel>(agent.autonomyLevel);
  const [voiceProvider, setVoiceProvider] = useState<'sarvam' | 'browser'>(
    agent.voiceConfig.provider === 'browser' ? 'browser' : 'sarvam'
  );
  const [voiceId, setVoiceId] = useState(agent.voiceConfig.voiceId || 'shubh_en_narration');
  const [voiceName, setVoiceName] = useState(agent.voiceConfig.voiceName);
  const [language, setLanguage] = useState<IndicLanguageCode>(agent.voiceConfig.language || 'en-IN');
  const [pitch, setPitch] = useState(agent.voiceConfig.pitch);
  const [speed, setSpeed] = useState(agent.voiceConfig.speed);
  const [tools, setTools] = useState<AgentTool[]>(agent.tools);
  const [activeTab, setActiveTab] = useState<'prompt' | 'voice' | 'tools' | 'knowledge'>('prompt');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [knowledgeDocs, setKnowledgeDocs] = useState(agent.knowledgeDocs);

  const handleToggleToolApproval = (toolId: string) => {
    setTools((prev) =>
      prev.map((t) => (t.id === toolId ? { ...t, requiresApproval: !t.requiresApproval } : t))
    );
  };

  const handleAddKnowledgeDoc = () => {
    if (!newDocTitle.trim()) return;
    setKnowledgeDocs((prev) => [
      ...prev,
      {
        id: `doc-${Date.now()}`,
        title: newDocTitle.trim(),
        size: '1.2 MB',
        type: newDocTitle.trim().endsWith('.pdf') ? 'pdf' : 'doc',
        lastUpdated: 'Just now',
      },
    ]);
    setNewDocTitle('');
  };

  const handleDeleteKnowledgeDoc = (docId: string) => {
    setKnowledgeDocs((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleSave = () => {
    const updated: Agent = {
      ...agent,
      name: name.trim() || agent.name,
      title: title.trim() || agent.title,
      domain,
      avatar: avatar.trim() || agent.avatar,
      systemPrompt,
      autonomyLevel,
      voiceConfig: {
        ...agent.voiceConfig,
        provider: voiceProvider,
        voiceId,
        voiceName: voiceName.trim() || agent.voiceConfig.voiceName,
        language,
        pitch,
        speed,
      },
      tools,
      knowledgeDocs,
    };

    updateAgent(updated);
    toast({
      title: 'Agent profile updated',
      description: `${updated.name} configuration saved.`,
      variant: 'success',
    });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={
        <div className="flex items-center gap-2.5">
          <span>{avatar || '🤖'}</span>
          <span>Configure {name || agent.name}</span>
          <Badge variant="accent" size="sm">
            {domain.toUpperCase()}
          </Badge>
        </div>
      }
      description="Changes persist to local workspace state and connected Supabase backend."
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            leftIcon={<Save className="h-3.5 w-3.5" />}
          >
            Save Configuration
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Identity Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-2">
            <Input
              label="Avatar"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              className="text-center text-base"
            />
          </div>
          <div className="sm:col-span-5">
            <Input
              label="Agent Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="sm:col-span-5">
            <Input
              label="Operational Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        </div>

        {/* Sub-Tabs */}
        <Tabs
          value={activeTab}
          onChange={(id) => setActiveTab(id as typeof activeTab)}
          ariaLabel="Agent configuration sections"
          size="sm"
          items={[
            { id: 'prompt', label: 'Instructions & Persona', icon: <Bot className="h-3.5 w-3.5" /> },
            { id: 'voice', label: 'Voice & Sarvam AI', icon: <Mic className="h-3.5 w-3.5" /> },
            { id: 'tools', label: 'Tools & Governance', icon: <Wrench className="h-3.5 w-3.5" /> },
            {
              id: 'knowledge',
              label: 'Knowledge Base',
              badge: knowledgeDocs.length,
              icon: <BookOpen className="h-3.5 w-3.5" />,
            },
          ]}
        />

        {activeTab === 'prompt' && (
          <div className="space-y-4 pt-1">
            <Textarea
              label="System Prompt / Operational Persona"
              hint="Instructs the agent on how to engage with speakers, attendees, and team leads. Define boundaries and tone."
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={7}
              className="font-mono text-xs"
            />

            <div className="space-y-2">
              <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                Autonomy &amp; Human-in-the-Loop Mode
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAutonomyLevel('full_autonomous')}
                  className="text-left rounded-[10px] p-3.5 transition-default cursor-pointer"
                  style={{
                    background:
                      autonomyLevel === 'full_autonomous'
                        ? 'var(--accent-subtle)'
                        : 'var(--bg-surface-0)',
                    border: `1px solid ${
                      autonomyLevel === 'full_autonomous'
                        ? 'var(--accent-border)'
                        : 'var(--border-default)'
                    }`,
                  }}
                >
                  <div
                    className="font-semibold text-xs flex items-center gap-2"
                    style={{
                      color:
                        autonomyLevel === 'full_autonomous'
                          ? 'var(--accent)'
                          : 'var(--text-primary)',
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: 'var(--accent)' }}
                    />
                    Full Autonomous
                  </div>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Executes Sarvam briefings, knowledge lookups, and internal status updates automatically.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAutonomyLevel('require_approval')}
                  className="text-left rounded-[10px] p-3.5 transition-default cursor-pointer"
                  style={{
                    background:
                      autonomyLevel === 'require_approval'
                        ? 'var(--status-warning-bg)'
                        : 'var(--bg-surface-0)',
                    border: `1px solid ${
                      autonomyLevel === 'require_approval'
                        ? 'var(--status-warning-border)'
                        : 'var(--border-default)'
                    }`,
                  }}
                >
                  <div
                    className="font-semibold text-xs flex items-center gap-2"
                    style={{
                      color:
                        autonomyLevel === 'require_approval'
                          ? 'var(--status-warning)'
                          : 'var(--text-primary)',
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: 'var(--status-warning)' }}
                    />
                    Require Approval (Human-in-Loop)
                  </div>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Schedule shifts and stage announcements require explicit operator approval before execution.
                  </p>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'voice' && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Voice Synthesis Engine"
                value={voiceProvider}
                onChange={(e) => setVoiceProvider(e.target.value as 'sarvam' | 'browser')}
                options={[
                  { value: 'sarvam', label: 'Sarvam AI Multilingual (Bulbul TTS)' },
                  { value: 'browser', label: 'Browser Web Speech API' },
                ]}
              />

              <Select
                label="Primary Indic Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
                options={INDIC_LANGUAGES}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Sarvam Bulbul Speaker ID"
                value={voiceId}
                onChange={(e) => setVoiceId(e.target.value)}
                options={SARVAM_SPEAKERS}
                className="font-mono"
              />

              <Input
                label="Voice Persona Display Name"
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>Pitch</span>
                  <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {pitch}x
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.05"
                  value={pitch}
                  onChange={(e) => setPitch(parseFloat(e.target.value))}
                  aria-label="Voice pitch"
                  className="w-full"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>Speech Pace</span>
                  <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {speed}x
                  </span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.05"
                  value={speed}
                  onChange={(e) => setSpeed(parseFloat(e.target.value))}
                  aria-label="Speech pace"
                  className="w-full"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'tools' && (
          <div className="space-y-3 pt-1">
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Equip the agent with operational tool capabilities and toggle approval gates per tool.
            </p>

            <div className="space-y-2">
              {tools.length === 0 ? (
                <div
                  className="rounded-[10px] p-4 text-center text-xs"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-tertiary)',
                  }}
                >
                  No tools configured for this agent.
                </div>
              ) : (
                tools.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-[10px]"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="font-mono text-xs font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {tool.name}
                        </span>
                        <Badge variant={tool.requiresApproval ? 'warning' : 'neutral'} size="sm">
                          {tool.requiresApproval ? 'Gate: Approval' : 'Gate: Auto'}
                        </Badge>
                      </div>
                      <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                        {tool.description}
                      </p>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleToolApproval(tool.id)}
                      className="self-start sm:self-center flex-shrink-0"
                    >
                      {tool.requiresApproval ? 'Set Auto' : 'Require Review'}
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'knowledge' && (
          <div className="space-y-4 pt-1">
            <div className="flex gap-2">
              <Input
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder="Enter document title (e.g. Speaker_Audio_Specs.pdf)..."
                containerClassName="flex-1"
              />
              <Button
                variant="primary"
                size="md"
                onClick={handleAddKnowledgeDoc}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                disabled={!newDocTitle.trim()}
              >
                Attach Doc
              </Button>
            </div>

            <div
              className="divide-y rounded-[10px] overflow-hidden"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {knowledgeDocs.length === 0 ? (
                <div className="p-4 text-center text-xs" style={{ color: 'var(--text-tertiary)' }}>
                  No knowledge documents currently attached.
                </div>
              ) : (
                knowledgeDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BookOpen
                        className="h-4 w-4 flex-shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                      <div className="min-w-0">
                        <div
                          className="text-xs font-medium truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {doc.title}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {doc.size} · Updated {doc.lastUpdated}
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteKnowledgeDoc(doc.id)}
                      aria-label={`Remove ${doc.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--status-danger)' }} />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
