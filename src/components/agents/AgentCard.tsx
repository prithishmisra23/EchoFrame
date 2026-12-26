'use client';

import React from 'react';
import { Agent } from '@/lib/types';
import { Badge, Button, Card, StatusIndicator } from '@/components/ui';
import { Mic, Settings, ShieldAlert, ShieldCheck } from 'lucide-react';

interface AgentCardProps {
  agent: Agent;
  onEdit: (agent: Agent) => void;
  onTestVoice: (agent: Agent) => void;
}

export function AgentCard({ agent, onEdit, onTestVoice }: AgentCardProps) {
  const isEvent = agent.domain === 'event';
  const isAutonomous = agent.autonomyLevel === 'full_autonomous';
  const isBusy = agent.status === 'in_call' || agent.status === 'processing';

  return (
    <Card padding="sm" className="flex flex-col justify-between h-full">
      <div>
        {/* Top Header: Avatar, Status & Domain */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[8px] text-lg"
              style={{
                background: 'var(--bg-surface-2)',
                border: '1px solid var(--border-default)',
              }}
              aria-hidden="true"
            >
              <span>{agent.avatar}</span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  className="text-sm font-semibold truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {agent.name}
                </h3>
                {isBusy && <StatusIndicator status="success" label="Active" pulse />}
              </div>
              <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {agent.title}
              </p>
            </div>
          </div>

          <Badge variant={isEvent ? 'accent' : 'info'} size="sm">
            {isEvent ? 'Event' : agent.domain === 'podcast' ? 'Podcast' : 'Shared'}
          </Badge>
        </div>

        {/* System Prompt snippet */}
        <p
          className="mt-3 text-xs line-clamp-2 leading-relaxed"
          style={{ color: 'var(--text-secondary)' }}
        >
          {agent.systemPrompt}
        </p>

        {/* Voice Persona & Provider row */}
        <div
          className="mt-3 flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-xs"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Mic className="h-3.5 w-3.5 flex-shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
              {agent.voiceConfig.voiceName}
            </span>
          </div>
          <Badge
            variant={agent.voiceConfig.provider === 'sarvam' ? 'accent' : 'neutral'}
            size="sm"
          >
            {agent.voiceConfig.provider === 'sarvam' ? 'Sarvam' : 'Browser'}
            {agent.voiceConfig.language ? ` · ${agent.voiceConfig.language}` : ''}
          </Badge>
        </div>

        {/* Governance & Autonomy badge */}
        <div className="mt-2.5 flex items-center gap-2">
          {isAutonomous ? (
            <Badge variant="success" size="sm">
              <ShieldCheck className="h-3 w-3" />
              <span>Full Autonomy</span>
            </Badge>
          ) : (
            <Badge variant="warning" size="sm">
              <ShieldAlert className="h-3 w-3" />
              <span>Approval Required</span>
            </Badge>
          )}
        </div>

        {/* Operational Telemetry Row */}
        <div
          className="mt-3 grid grid-cols-3 gap-1 rounded-[8px] p-2 text-center"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div>
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              Briefings
            </div>
            <div
              className="text-xs font-semibold tabular-nums mt-0.5"
              style={{ color: 'var(--text-primary)' }}
            >
              {agent.totalCallsCompleted}
            </div>
          </div>
          <div>
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              Tasks
            </div>
            <div
              className="text-xs font-semibold tabular-nums mt-0.5"
              style={{ color: 'var(--text-primary)' }}
            >
              {agent.totalTasksResolved}
            </div>
          </div>
          <div>
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              RAG Docs
            </div>
            <div
              className="text-xs font-semibold tabular-nums mt-0.5"
              style={{ color: 'var(--accent)' }}
            >
              {agent.knowledgeDocs.length}
            </div>
          </div>
        </div>
      </div>

      {/* Footer buttons */}
      <div
        className="mt-3.5 pt-3 flex items-center justify-between gap-2"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onTestVoice(agent)}
          leftIcon={<Mic className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
          className="flex-1"
        >
          Test Voice
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => onEdit(agent)}
          leftIcon={<Settings className="h-3.5 w-3.5" />}
          title="Configure System Prompt & Governance"
        >
          Configure
        </Button>
      </div>
    </Card>
  );
}
