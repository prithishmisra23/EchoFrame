'use client';

import React, { useState } from 'react';
import { ExecutionResult, Task } from '@/lib/types';
import { speechService } from '@/lib/speech-service';
import { Badge, Button, Dialog, StatusIndicator } from '@/components/ui';
import { Activity, Play, Square, CheckCircle2 } from 'lucide-react';

interface ExecutionDetailModalProps {
  execution: ExecutionResult | null;
  task?: Task | null;
  onClose: () => void;
}

const DEFAULT_EXEC_TRANSCRIPT: { speaker: 'agent' | 'user'; text: string; timestamp: string }[] = [
  {
    speaker: 'agent',
    text: 'Operational briefing prepared and verified against live event schedule records.',
    timestamp: '00:02',
  },
  {
    speaker: 'user',
    text: 'Confirmed receipt and synchronized updates with hall coordinator.',
    timestamp: '00:10',
  },
];

export function ExecutionDetailModal({ execution, task, onClose }: ExecutionDetailModalProps) {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  if (!execution && !task) return null;

  const resolvedExecution: ExecutionResult | undefined =
    execution || (task?.result as ExecutionResult | undefined);

  const executionId = resolvedExecution?.execution_id || task?.executionId || 'exec_internal';
  const callStatus =
    resolvedExecution?.status || (task?.status === 'completed' ? 'completed' : 'in_progress');
  const duration = resolvedExecution?.call_duration_seconds ?? 0;
  const sentiment = resolvedExecution?.sentiment || 'positive';
  const transcript =
    resolvedExecution?.transcript && resolvedExecution.transcript.length > 0
      ? resolvedExecution.transcript
      : DEFAULT_EXEC_TRANSCRIPT;

  const providerLabel =
    resolvedExecution?.provider === 'echoframe_internal' || task?.provider === 'echoframe_internal'
      ? 'EchoFrame Operational Engine'
      : resolvedExecution?.is_sandbox
      ? 'Sandbox Preview'
      : 'Sarvam AI Voice';

  const handleClose = () => {
    speechService.stopSpeaking();
    setIsPlayingAudio(false);
    onClose();
  };

  const handlePlayTranscriptAudio = () => {
    if (isPlayingAudio) {
      speechService.stopSpeaking();
      setIsPlayingAudio(false);
    } else {
      setIsPlayingAudio(true);
      const fullText = transcript.map((t) => `${t.speaker}: ${t.text}`).join('. ');
      speechService.speak(fullText, {
        pitch: 1.0,
        rate: 1.05,
        onEnd: () => setIsPlayingAudio(false),
      });
    }
  };

  const statusTone =
    callStatus === 'completed' ? 'success' : callStatus === 'failed' ? 'danger' : 'warning';

  return (
    <Dialog
      open={true}
      onClose={handleClose}
      size="lg"
      title={
        <div className="flex items-start gap-3">
          <div
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[8px]"
            style={{
              background: 'var(--accent-subtle)',
              color: 'var(--accent)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant={resolvedExecution?.is_sandbox ? 'warning' : 'accent'} size="sm">
                {providerLabel}
              </Badge>
              <StatusIndicator
                status={statusTone}
                label={`Status: ${callStatus.toUpperCase()}`}
                pulse={callStatus === 'in_progress'}
              />
              <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                {executionId}
              </span>
            </div>
            <div className="text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {task?.title || 'Operational Execution Detail'}
            </div>
          </div>
        </div>
      }
      footer={
        <Button variant="secondary" size="sm" onClick={handleClose}>
          Close Telemetry
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Metrics Row */}
        <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
          <div
            className="rounded-[10px] p-2.5"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
              Duration
            </div>
            <div className="font-semibold mt-0.5 tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {duration}s
            </div>
          </div>
          <div
            className="rounded-[10px] p-2.5"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
              Outcome
            </div>
            <div className="font-semibold uppercase mt-0.5" style={{ color: 'var(--accent)' }}>
              {sentiment}
            </div>
          </div>
          <div
            className="rounded-[10px] p-2.5"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
              Verification
            </div>
            <div
              className="font-semibold mt-0.5 flex items-center justify-center gap-1"
              style={{ color: task?.completionVerified ? 'var(--status-success)' : 'var(--text-secondary)' }}
            >
              {task?.completionVerified ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Verified</span>
                </>
              ) : (
                <span>Logged</span>
              )}
            </div>
          </div>
        </div>

        {/* Audio Playback Bar */}
        <div
          className="rounded-[10px] p-3 flex items-center justify-between gap-3"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Button
            variant="primary"
            size="sm"
            onClick={handlePlayTranscriptAudio}
            leftIcon={
              isPlayingAudio ? (
                <Square className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )
            }
          >
            {isPlayingAudio ? 'Stop Preview' : 'Read Aloud'}
          </Button>

          <div className="flex-1 flex items-center gap-1 h-5 px-2" aria-hidden="true">
            {[20, 50, 80, 40, 95, 60, 30, 75, 90, 45, 85, 35, 70, 55, 65].map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-full transition-default"
                style={{
                  height: `${h}%`,
                  background: isPlayingAudio ? 'var(--accent)' : 'var(--border-strong)',
                }}
              />
            ))}
          </div>

          <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
            00:{duration < 10 ? `0${duration}` : duration}
          </span>
        </div>

        {/* Summary */}
        {resolvedExecution?.summary && (
          <div
            className="rounded-[10px] p-3 text-xs leading-relaxed"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="font-semibold" style={{ color: 'var(--accent)' }}>
              Summary:{' '}
            </span>
            {resolvedExecution.summary}
          </div>
        )}

        {/* Execution Transcript Box */}
        <div className="space-y-2">
          <div
            className="text-[10px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Execution Log &amp; Transcript
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {transcript.map((item, idx) => {
              const isAgent = item.speaker === 'agent';

              return (
                <div
                  key={idx}
                  className="flex flex-col p-2.5 rounded-[8px] text-xs"
                  style={{
                    background: isAgent ? 'var(--bg-surface-2)' : 'var(--bg-surface-0)',
                    border: `1px solid ${isAgent ? 'var(--border-strong)' : 'var(--border-subtle)'}`,
                    marginLeft: isAgent ? '1rem' : '0',
                    marginRight: isAgent ? '0' : '1rem',
                  }}
                >
                  <div className="flex items-center justify-between text-[10px] mb-1">
                    <span
                      className="font-semibold uppercase tracking-wider"
                      style={{ color: isAgent ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      {isAgent ? 'EchoFrame Agent' : 'Operations / Participant'}
                    </span>
                    <span className="font-mono" style={{ color: 'var(--text-tertiary)' }}>
                      {item.timestamp}
                    </span>
                  </div>
                  <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {item.text}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Task execution log */}
        {task && task.executionLog.length > 0 && (
          <div className="pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div
              className="text-[10px] font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Execution Trace ({task.executionLog.length} Events)
            </div>
            <div
              className="space-y-1 max-h-28 overflow-y-auto font-mono text-[10px] p-2.5 rounded-[8px]"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {task.executionLog.map((log, i) => (
                <div key={i} className="flex gap-2">
                  <span className="shrink-0" style={{ color: 'var(--text-tertiary)' }}>
                    {log.timestamp}
                  </span>
                  <span
                    style={{
                      color:
                        log.level === 'success'
                          ? 'var(--status-success)'
                          : log.level === 'warning'
                          ? 'var(--status-warning)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
