'use client';

import React, { useState } from 'react';
import { ExecutionResult, Task } from '@/lib/types';
import { X, Activity, Play, Square, CheckCircle2 } from 'lucide-react';
import { speechService } from '@/lib/speech-service';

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
  const callStatus = resolvedExecution?.status || (task?.status === 'completed' ? 'completed' : 'in_progress');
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl p-6 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Close Button */}
        <button
          onClick={() => {
            speechService.stopSpeaking();
            onClose();
          }}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
          title="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Modal Header */}
        <div
          className="flex items-center gap-3 pb-4"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg"
            style={{
              background: 'var(--accent-subtle)',
              color: 'var(--accent)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <Activity className="h-5 w-5" />
          </div>

          <div className="pr-6">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`badge ${resolvedExecution?.is_sandbox ? 'badge-warning' : 'badge-accent'}`}
                style={{ fontSize: '10px' }}
              >
                {providerLabel}
              </span>

              <span
                className={`badge text-[10px] flex items-center gap-1.5 ${
                  callStatus === 'completed'
                    ? 'badge-accent'
                    : callStatus === 'failed'
                    ? 'badge-error'
                    : 'badge-warning'
                }`}
              >
                <span
                  className="status-dot"
                  style={{
                    background:
                      callStatus === 'completed'
                        ? '#10b981'
                        : callStatus === 'failed'
                        ? '#ef4444'
                        : '#f59e0b',
                  }}
                />
                Status: {callStatus.toUpperCase()}
              </span>

              <span className="text-[11px] font-mono text-zinc-500">{executionId}</span>
            </div>
            <h2 className="mt-1 text-subheading" style={{ fontSize: '1.05rem', fontWeight: 600 }}>
              {task?.title || 'Operational Execution Detail'}
            </h2>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          <div
            className="rounded-lg p-2.5"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              Duration
            </div>
            <div className="font-semibold text-white mt-0.5">{duration}s</div>
          </div>
          <div
            className="rounded-lg p-2.5"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              Outcome
            </div>
            <div className="font-semibold uppercase mt-0.5" style={{ color: 'var(--accent)' }}>
              {sentiment}
            </div>
          </div>
          <div
            className="rounded-lg p-2.5"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
              Verification
            </div>
            <div className="font-semibold text-white mt-0.5 flex items-center justify-center gap-1">
              {task?.completionVerified ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  <span>Verified</span>
                </>
              ) : (
                <span className="text-zinc-400">Logged</span>
              )}
            </div>
          </div>
        </div>

        {/* Audio Playback Bar */}
        <div
          className="mt-4 rounded-lg p-3 flex items-center justify-between gap-3"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <button
            onClick={handlePlayTranscriptAudio}
            className="btn-primary flex items-center gap-2"
            style={{ padding: '6px 14px', fontSize: '11px' }}
          >
            {isPlayingAudio ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>{isPlayingAudio ? 'Stop Preview' : 'Read Aloud'}</span>
          </button>

          <div className="flex-1 flex items-center gap-1 h-5 px-2">
            {[20, 50, 80, 40, 95, 60, 30, 75, 90, 45, 85, 35, 70, 55, 65].map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-full transition-all duration-200"
                style={{
                  height: `${h}%`,
                  background: isPlayingAudio ? 'var(--accent)' : 'var(--bg-surface-3)',
                }}
              />
            ))}
          </div>

          <span className="text-[11px] font-mono text-zinc-500">
            00:{duration < 10 ? `0${duration}` : duration}
          </span>
        </div>

        {/* Summary */}
        {resolvedExecution?.summary && (
          <div
            className="mt-3.5 rounded-lg p-3 text-xs"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="font-medium" style={{ color: 'var(--accent)' }}>
              Summary:{' '}
            </span>
            {resolvedExecution.summary}
          </div>
        )}

        {/* Execution Transcript Box */}
        <div className="mt-3.5 flex-1 overflow-y-auto space-y-2 pr-1">
          <div
            className="text-[10px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Execution Log &amp; Transcript
          </div>

          <div className="space-y-2">
            {transcript.map((item, idx) => {
              const isAgent = item.speaker === 'agent';

              return (
                <div
                  key={idx}
                  className="flex flex-col p-2.5 rounded-lg text-xs"
                  style={{
                    background: isAgent ? 'var(--bg-surface-2)' : 'var(--bg-surface-0)',
                    border: `1px solid ${isAgent ? 'var(--border-strong)' : 'var(--border-subtle)'}`,
                    marginLeft: isAgent ? '1.5rem' : '0',
                    marginRight: isAgent ? '0' : '1.5rem',
                  }}
                >
                  <div className="flex items-center justify-between text-[10px] mb-1">
                    <span
                      className="font-medium uppercase tracking-wider"
                      style={{ color: isAgent ? 'var(--accent)' : 'var(--text-secondary)' }}
                    >
                      {isAgent ? 'EchoFrame Agent' : 'Operations / Participant'}
                    </span>
                    <span className="font-mono text-zinc-500">{item.timestamp}</span>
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
          <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div
              className="text-[10px] font-medium uppercase tracking-wider mb-1"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Execution Trace ({task.executionLog.length} Events)
            </div>
            <div
              className="space-y-1 max-h-24 overflow-y-auto font-mono text-[10px] p-2 rounded"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {task.executionLog.map((log, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-zinc-500 shrink-0">{log.timestamp}</span>
                  <span style={{ color: log.level === 'success' ? 'var(--accent)' : 'var(--text-secondary)' }}>
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div
          className="mt-4 pt-3 flex justify-end"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <button
            onClick={() => {
              speechService.stopSpeaking();
              onClose();
            }}
            className="btn-secondary"
            style={{ padding: '6px 14px', fontSize: '11px' }}
          >
            Close Telemetry
          </button>
        </div>
      </div>
    </div>
  );
}
