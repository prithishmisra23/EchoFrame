'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  WorkflowPlan,
  OperationalProposal,
  IndicLanguageCode,
  ProposedScheduleUpdate,
  Incident,
} from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import {
  Sparkles,
  ShieldAlert,
  Zap,
  Volume2,
  Mic,
  MicOff,
  Square,
  CornerDownLeft,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileJson,
  CalendarClock,
  Megaphone,
  Users,
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Radio,
  ArrowRight,
  Edit3,
} from 'lucide-react';
import { speechService } from '@/lib/speech-service';
import { AudioWaveform } from './AudioWaveform';

// --- 1. WorkflowPlanner (Multi-Agent Workflow Graph Preview) ---

interface WorkflowPlannerProps {
  plan: WorkflowPlan;
  speechFeedback?: string;
  onDeploy: () => void;
  onDiscard: () => void;
}

export function WorkflowPlanner({ plan, speechFeedback, onDeploy, onDiscard }: WorkflowPlannerProps) {
  const { agents, isExecutingWorkflow } = useEchoFrame();

  const handleSpeakSummary = () => {
    if (speechFeedback) {
      speechService.speak(speechFeedback, { pitch: 1.05, rate: 1.0 });
    } else {
      speechService.speak(`Deploying workflow: ${plan.summary}`, { pitch: 1.05, rate: 1.0 });
    }
  };

  return (
    <div
      className="rounded-xl p-6 space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300"
      style={{
        background: 'var(--bg-surface-1)',
        border: '1px solid var(--border-default)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="flex h-5 w-5 items-center justify-center rounded"
              style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}
            >
              <Sparkles className="h-3 w-3" />
            </span>
            <span className="text-caption font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              Coordinated Workflow Plan
            </span>
            <span className="text-caption text-zinc-500">•</span>
            <span className="text-caption text-zinc-400 font-mono uppercase">{plan.domain}</span>
          </div>

          <h3 className="mt-1 text-subheading" style={{ fontSize: '1rem', fontWeight: 600 }}>
            {plan.summary}
          </h3>

          <p className="text-caption mt-1" style={{ color: 'var(--text-tertiary)' }}>
            Target Project: <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{plan.projectTitle}</span>
          </p>
        </div>

        {speechFeedback && (
          <button
            onClick={handleSpeakSummary}
            className="btn-secondary self-start sm:self-auto flex items-center gap-1.5"
            style={{ padding: '6px 12px', fontSize: '11px' }}
            title="Listen to Orchestrator Voice"
          >
            <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>Voice Response</span>
          </button>
        )}
      </div>

      {speechFeedback && (
        <div
          className="rounded-lg p-3 text-xs flex items-start gap-2.5 italic"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="font-serif text-base leading-none" style={{ color: 'var(--accent)' }}>
            &ldquo;
          </span>
          <span>{speechFeedback}</span>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-caption font-medium uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
            Execution Sequence ({plan.steps.length} Steps)
          </span>
          <span className="text-caption text-zinc-500">Autonomous &amp; Human-in-Loop</span>
        </div>

        <div className="space-y-2">
          {plan.steps.map((step, idx) => {
            const agent = agents.find((a) => a.id === step.agentId);

            return (
              <div
                key={step.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg p-3 transition-colors"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold"
                    style={{
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    {idx + 1}
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-medium text-white">{step.title}</h4>
                      {step.requiresHumanApproval && (
                        <span className="badge badge-warning flex items-center gap-1" style={{ fontSize: '10px' }}>
                          <ShieldAlert className="h-3 w-3" />
                          Approval Required
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {step.description}
                    </p>
                  </div>
                </div>

                {agent && (
                  <div
                    className="flex items-center gap-2 self-start sm:self-auto rounded px-2.5 py-1.5 flex-shrink-0"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="text-sm">{agent.avatar}</span>
                    <div className="text-left">
                      <div className="text-[11px] font-medium text-white truncate max-w-[120px]">
                        {agent.name}
                      </div>
                      <div className="text-[9px] text-zinc-500 truncate max-w-[120px]">{agent.title}</div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="flex items-center justify-end gap-3 pt-3"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <button
          onClick={onDiscard}
          className="btn-secondary"
          style={{ padding: '7px 14px', fontSize: '12px' }}
        >
          Discard
        </button>

        <button
          onClick={onDeploy}
          disabled={isExecutingWorkflow}
          className="btn-primary flex items-center gap-2"
          style={{ padding: '8px 18px', fontSize: '12px' }}
        >
          <Zap className="h-3.5 w-3.5 fill-current" />
          <span>{isExecutingWorkflow ? 'Deploying to Agents…' : 'Deploy to Live Operations'}</span>
        </button>
      </div>
    </div>
  );
}

// --- 2. OperationalProposalReview (7.1-7.3 Intelligence Preview & Explicit Approval Gate) ---

export interface EntityCandidate {
  kind: 'speaker' | 'hall' | 'session' | 'volunteer' | 'vendor';
  id: string;
  name: string;
  detail?: string;
  score?: number;
}

interface OperationalProposalReviewProps {
  proposal: OperationalProposal;
  commandAnalysis?: Record<string, any> | null;
  providerLabel?: string;
  isStaged?: boolean;
  isResolvingAmbiguity?: boolean;
  onResolveAmbiguity?: (candidate: EntityCandidate) => void;
  onUpdateDraft?: (updated: OperationalProposal) => void;
  onStage?: (proposalToStage: OperationalProposal) => void;
  onApprove?: (proposalId: string) => void;
  onReject?: (proposalId: string, reason: string) => void;
  onDiscard?: () => void;
  onNavigateTab?: (tab: 'stage-host' | 'operations' | 'attendees') => void;
}

export function OperationalProposalReview({
  proposal,
  commandAnalysis,
  providerLabel,
  isStaged = false,
  isResolvingAmbiguity = false,
  onResolveAmbiguity,
  onUpdateDraft,
  onStage,
  onApprove,
  onReject,
  onDiscard,
  onNavigateTab,
}: OperationalProposalReviewProps) {
  const { projects, conflicts: liveConflicts } = useEchoFrame();
  const [showRawJson, setShowRawJson] = useState(true);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const activeProj = projects.find((p) => p.id === proposal.projectId) || projects[0];
  const volunteers = activeProj?.volunteers || [];

  const isAmbiguous = Boolean(proposal.entityResolution?.ambiguous);
  const isApproved = proposal.status === 'approved';
  const isRejected = proposal.status === 'rejected';
  const isReadOnly = isStaged || isApproved || isRejected;

  const combinedConflicts =
    proposal.detectedConflicts && proposal.detectedConflicts.length > 0
      ? proposal.detectedConflicts
      : liveConflicts;

  const structuredPayload = commandAnalysis || proposal.extractedIntent || {};

  const handleScheduleFieldChange = (
    idx: number,
    field: keyof ProposedScheduleUpdate,
    value: string
  ) => {
    if (!onUpdateDraft || isReadOnly) return;
    const nextUpdates = [...(proposal.proposedScheduleUpdates || [])];
    nextUpdates[idx] = { ...nextUpdates[idx], [field]: value };
    onUpdateDraft({ ...proposal, proposedScheduleUpdates: nextUpdates });
  };

  const handleAnnouncementScriptChange = (script: string) => {
    if (!onUpdateDraft || isReadOnly) return;
    onUpdateDraft({
      ...proposal,
      proposedAnnouncement: {
        ...(proposal.proposedAnnouncement || {
          projectId: proposal.projectId,
          type: 'schedule_change',
          language: 'en-IN',
          voiceId: 'aditi_en_stories',
          status: 'draft',
        }),
        script,
      },
    });
  };

  const handleAnnouncementLangChange = (language: IndicLanguageCode) => {
    if (!onUpdateDraft || isReadOnly || !proposal.proposedAnnouncement) return;
    onUpdateDraft({
      ...proposal,
      proposedAnnouncement: {
        ...proposal.proposedAnnouncement,
        language,
      },
    });
  };

  const handleIncidentFieldChange = (field: keyof Incident, value: string) => {
    if (!onUpdateDraft || isReadOnly || !proposal.proposedIncident) return;
    onUpdateDraft({
      ...proposal,
      proposedIncident: {
        ...proposal.proposedIncident,
        [field]: value,
      },
    });
  };

  const handleIncidentAssigneeChange = (volId: string) => {
    if (!onUpdateDraft || isReadOnly || !proposal.proposedIncident) return;
    const vol = volunteers.find((v) => v.id === volId);
    onUpdateDraft({
      ...proposal,
      proposedIncident: {
        ...proposal.proposedIncident,
        responsiblePersonId: vol?.id,
        responsiblePersonName: vol?.name,
      },
    });
  };

  return (
    <div
      className="rounded-xl p-5 space-y-4 animate-in fade-in slide-in-from-bottom-3 duration-200"
      style={{
        background: 'var(--bg-surface-1)',
        border: `1px solid ${
          isApproved
            ? 'rgba(52, 211, 153, 0.35)'
            : isRejected
            ? 'rgba(239, 68, 68, 0.3)'
            : isAmbiguous
            ? 'rgba(245, 158, 11, 0.4)'
            : 'var(--border-strong)'
        }`,
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {/* Header */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="flex h-6 w-6 items-center justify-center rounded-md"
            style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}
          >
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider text-white">
            Shared Event Intelligence Proposal
          </span>
          {providerLabel && (
            <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
              {providerLabel}
            </span>
          )}
          <span
            className={`badge ${
              isApproved
                ? 'badge-accent'
                : isRejected
                ? 'badge-error'
                : isStaged
                ? 'badge-warning'
                : 'badge-neutral'
            }`}
            style={{ fontSize: '10px' }}
          >
            {isApproved
              ? 'APPROVED & APPLIED'
              : isRejected
              ? 'REJECTED'
              : isStaged
              ? 'STAGED FOR APPROVAL'
              : 'DRAFT PREVIEW'}
          </span>
        </div>

        <span className="text-[11px] font-mono text-zinc-500">ID: {proposal.id}</span>
      </div>

      {/* (a) Original Transcript */}
      <div
        className="rounded-lg p-3.5 space-y-1.5"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            (a) Original Transcript / Instruction
          </span>
          {structuredPayload.language && (
            <span className="badge badge-neutral font-mono" style={{ fontSize: '10px' }}>
              {structuredPayload.language}
            </span>
          )}
        </div>
        <p className="text-xs text-white leading-relaxed">
          &ldquo;{proposal.sourceTranscript || proposal.sourceInstruction}&rdquo;
        </p>
      </div>

      {/* (b) Extracted Structured Interpretation */}
      <div
        className="rounded-lg p-3.5 space-y-2"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileJson className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              (b) Extracted Structured Interpretation
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowRawJson((v) => !v)}
            className="text-[10px] text-zinc-400 hover:text-white flex items-center gap-1"
          >
            <span>{showRawJson ? 'Hide JSON' : 'Show JSON'}</span>
            {showRawJson ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {structuredPayload.intentType && (
            <span className="badge badge-accent font-mono" style={{ fontSize: '10px' }}>
              intent: {structuredPayload.intentType}
            </span>
          )}
          {structuredPayload.severity && (
            <span
              className={`badge ${
                structuredPayload.severity === 'critical' || structuredPayload.severity === 'high'
                  ? 'badge-error'
                  : 'badge-warning'
              } uppercase`}
              style={{ fontSize: '10px' }}
            >
              severity: {structuredPayload.severity}
            </span>
          )}
          {structuredPayload.incidentCategory && (
            <span className="badge badge-neutral font-mono" style={{ fontSize: '10px' }}>
              category: {structuredPayload.incidentCategory}
            </span>
          )}
          {typeof structuredPayload.delayMinutes === 'number' && (
            <span className="badge badge-warning font-mono" style={{ fontSize: '10px' }}>
              +{structuredPayload.delayMinutes}m delay
            </span>
          )}
          {typeof structuredPayload.confidence === 'number' && (
            <span className="badge badge-neutral font-mono" style={{ fontSize: '10px' }}>
              confidence: {Math.round(structuredPayload.confidence * 100)}%
            </span>
          )}
        </div>

        {showRawJson && (
          <pre
            className="text-[10px] font-mono p-2.5 rounded overflow-x-auto max-h-44 leading-relaxed"
            style={{
              background: 'var(--bg-app)',
              border: '1px solid var(--border-subtle)',
              color: '#a7f3d0',
            }}
          >
            {JSON.stringify(structuredPayload, null, 2)}
          </pre>
        )}
      </div>

      {/* (c) Entity Resolution & Ambiguity Picker */}
      <div
        className="rounded-lg p-3.5 space-y-2.5"
        style={{
          background: isAmbiguous ? 'rgba(245, 158, 11, 0.06)' : 'var(--bg-surface-0)',
          border: `1px solid ${isAmbiguous ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-subtle)'}`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users
              className="h-3.5 w-3.5"
              style={{ color: isAmbiguous ? 'var(--status-warning)' : 'var(--accent)' }}
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              (c) Entity Resolution &amp; Disambiguation
            </span>
          </div>
          <span
            className={`badge ${isAmbiguous ? 'badge-warning' : 'badge-accent'}`}
            style={{ fontSize: '10px' }}
          >
            {isAmbiguous ? 'Ambiguity Detected — Selection Required' : 'Entities Resolved'}
          </span>
        </div>

        {proposal.entityResolution?.matchedEntities?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {proposal.entityResolution.matchedEntities.map((ent: EntityCandidate, idx: number) => (
              <span
                key={`${ent.kind}-${ent.id}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px]"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="uppercase text-[9px] font-mono" style={{ color: 'var(--accent)' }}>
                  {ent.kind}
                </span>
                <span className="font-medium">{ent.name}</span>
                {ent.detail && <span className="text-[10px] text-zinc-400">({ent.detail})</span>}
              </span>
            ))}
          </div>
        )}

        {isAmbiguous && (
          <div className="space-y-2 pt-1">
            <p className="text-xs text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {proposal.entityResolution.clarificationNeeded ||
                  'Multiple matching entities found. Select the exact entity below before approving:'}
              </span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(proposal.entityResolution.candidates || []).map((cand: EntityCandidate, idx: number) => (
                <button
                  key={`${cand.kind}-${cand.id}-${idx}`}
                  type="button"
                  disabled={isResolvingAmbiguity || !onResolveAmbiguity || isReadOnly}
                  onClick={() => onResolveAmbiguity?.(cand)}
                  className="text-left rounded-lg p-2.5 transition-all hover:border-emerald-400/50 disabled:opacity-50"
                  style={{
                    background: 'var(--bg-surface-2)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase text-amber-300">{cand.kind}</span>
                    <span className="text-[10px] text-emerald-400 font-medium">Select &amp; Re-Analyze →</span>
                  </div>
                  <div className="text-xs font-semibold text-white mt-0.5">{cand.name}</div>
                  {cand.detail && <div className="text-[10px] text-zinc-400 mt-0.5">{cand.detail}</div>}
                </button>
              ))}
            </div>
          </div>
        )}

        {!isAmbiguous && (!proposal.entityResolution?.matchedEntities || proposal.entityResolution.matchedEntities.length === 0) && (
          <p className="text-[11px] text-zinc-400">
            No specific hall/speaker entity pinned; operational record will apply at project level.
          </p>
        )}
      </div>

      {/* (d) Detected Conflicts */}
      <div
        className="rounded-lg p-3.5 space-y-2"
        style={{
          background:
            combinedConflicts.length > 0 ? 'rgba(239, 68, 68, 0.04)' : 'var(--bg-surface-0)',
          border: `1px solid ${
            combinedConflicts.length > 0 ? 'rgba(239, 68, 68, 0.25)' : 'var(--border-subtle)'
          }`,
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertOctagon
              className="h-3.5 w-3.5"
              style={{ color: combinedConflicts.length > 0 ? '#f87171' : 'var(--accent)' }}
            />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              (d) Detected Schedule &amp; Resource Conflicts ({combinedConflicts.length})
            </span>
          </div>
        </div>

        {combinedConflicts.length === 0 ? (
          <p className="text-[11px] text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Zero speaker overlaps, hall collisions, or dependency blocks detected.</span>
          </p>
        ) : (
          <div className="space-y-2">
            {combinedConflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-md p-2.5 text-xs space-y-1"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: `1px solid ${
                    c.severity === 'critical' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(245, 158, 11, 0.3)'
                  }`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{c.title}</span>
                  <span
                    className={`badge ${c.severity === 'critical' ? 'badge-error' : 'badge-warning'} uppercase`}
                    style={{ fontSize: '9px' }}
                  >
                    {c.severity}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300">{c.description}</p>
                {c.suggestedFix && (
                  <p className="text-[11px]" style={{ color: 'var(--accent)' }}>
                    Suggested Fix: {c.suggestedFix}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* (e) Proposed Schedule Alternatives & Operational Actions */}
      <div
        className="rounded-lg p-3.5 space-y-3"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              (e) Proposed Schedule Updates, Incident &amp; Tasks
            </span>
          </div>
          {!isReadOnly && (
            <span className="text-[10px] text-zinc-500 flex items-center gap-1">
              <Edit3 className="h-3 w-3" /> Editable before staging
            </span>
          )}
        </div>

        {/* Schedule updates */}
        {proposal.proposedScheduleUpdates && proposal.proposedScheduleUpdates.length > 0 ? (
          <div className="space-y-2">
            {proposal.proposedScheduleUpdates.map((upd, idx) => (
              <div
                key={`${upd.sessionId}-${idx}`}
                className="rounded-md p-2.5 space-y-2"
                style={{
                  background: 'var(--bg-surface-2)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">{upd.sessionTitle}</div>
                    <div className="text-[10px] text-zinc-400">{upd.hall}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    <span className="line-through text-zinc-500">{upd.oldTime}</span>
                    <ArrowRight className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400 font-semibold">{upd.newTime}</span>
                  </div>
                </div>

                {!isReadOnly && onUpdateDraft && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <div>
                      <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">New Start Time</label>
                      <input
                        type="text"
                        value={upd.newTime}
                        onChange={(e) => handleScheduleFieldChange(idx, 'newTime', e.target.value)}
                        className="input-field text-xs py-1 px-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">New Status</label>
                      <select
                        value={upd.newStatus}
                        onChange={(e) => handleScheduleFieldChange(idx, 'newStatus', e.target.value)}
                        className="input-field text-xs py-1 px-2"
                      >
                        <option value="upcoming">upcoming</option>
                        <option value="live">live</option>
                        <option value="delayed">delayed</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">Replacement Speaker</label>
                      <input
                        type="text"
                        value={upd.newSpeaker || ''}
                        placeholder="Keep existing"
                        onChange={(e) => handleScheduleFieldChange(idx, 'newSpeaker', e.target.value)}
                        className="input-field text-xs py-1 px-2"
                      />
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-zinc-300">{upd.reason}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-zinc-400">No agenda slot shifts proposed for this instruction.</p>
        )}

        {/* Proposed Incident Preview */}
        {proposal.proposedIncident && (
          <div
            className="rounded-md p-3 space-y-2"
            style={{
              background: 'rgba(245, 158, 11, 0.05)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                Proposed Incident Record
              </span>
              <span className="badge badge-warning uppercase" style={{ fontSize: '9px' }}>
                {proposal.proposedIncident.severity || 'medium'} • {proposal.proposedIncident.category || 'other'}
              </span>
            </div>

            {!isReadOnly && onUpdateDraft ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">Incident Title</label>
                  <input
                    type="text"
                    value={proposal.proposedIncident.title || ''}
                    onChange={(e) => handleIncidentFieldChange('title', e.target.value)}
                    className="input-field text-xs py-1 px-2"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase text-zinc-500 block mb-0.5">Assign Responsible</label>
                  <select
                    value={proposal.proposedIncident.responsiblePersonId || ''}
                    onChange={(e) => handleIncidentAssigneeChange(e.target.value)}
                    className="input-field text-xs py-1 px-2"
                  >
                    <option value="">Unassigned</option>
                    {volunteers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.team})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="text-xs text-white font-medium">
                {proposal.proposedIncident.title}{' '}
                {proposal.proposedIncident.responsiblePersonName && (
                  <span className="text-zinc-400 font-normal">
                    — Assigned to {proposal.proposedIncident.responsiblePersonName}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Proposed Tasks summary */}
        {proposal.proposedTasks && proposal.proposedTasks.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Proposed Follow-up Tasks ({proposal.proposedTasks.length})
            </div>
            {proposal.proposedTasks.map((pt, i) => (
              <div
                key={pt.id || i}
                className="flex items-center justify-between gap-2 rounded px-2.5 py-1.5 text-[11px]"
                style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
              >
                <span className="text-white font-medium truncate">{pt.title}</span>
                <span className="text-zinc-400 shrink-0 font-mono text-[10px]">
                  {pt.assignedPersonName || pt.assignedTeam || 'Ops'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* (f) Drafted Stage Announcement */}
      <div
        className="rounded-lg p-3.5 space-y-2"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Megaphone className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              (f) Drafted Stage Host Announcement
            </span>
          </div>
          {proposal.proposedAnnouncement && (
            <div className="flex items-center gap-2">
              {proposal.proposedAnnouncement.hallName && (
                <span className="badge badge-neutral" style={{ fontSize: '10px' }}>
                  {proposal.proposedAnnouncement.hallName}
                </span>
              )}
              {!isReadOnly && onUpdateDraft ? (
                <select
                  value={proposal.proposedAnnouncement.language || 'en-IN'}
                  onChange={(e) => handleAnnouncementLangChange(e.target.value as IndicLanguageCode)}
                  className="input-field text-[10px] py-0.5 px-2 w-auto"
                >
                  <option value="en-IN">en-IN</option>
                  <option value="hi-IN">hi-IN</option>
                  <option value="ta-IN">ta-IN</option>
                  <option value="te-IN">te-IN</option>
                  <option value="kn-IN">kn-IN</option>
                  <option value="bn-IN">bn-IN</option>
                  <option value="mr-IN">mr-IN</option>
                </select>
              ) : (
                <span className="badge badge-accent font-mono" style={{ fontSize: '10px' }}>
                  {proposal.proposedAnnouncement.language || 'en-IN'}
                </span>
              )}
            </div>
          )}
        </div>

        {proposal.proposedAnnouncement ? (
          <textarea
            rows={3}
            readOnly={isReadOnly}
            value={proposal.proposedAnnouncement.script || ''}
            onChange={(e) => handleAnnouncementScriptChange(e.target.value)}
            className="input-field w-full text-xs leading-relaxed"
          />
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-zinc-400">
              No Stage Host announcement drafted automatically. You can optionally add one below:
            </p>
            {!isReadOnly && onUpdateDraft && (
              <textarea
                rows={2}
                placeholder="Optional: Type a Stage Host announcement to stage upon approval..."
                value=""
                onChange={(e) => handleAnnouncementScriptChange(e.target.value)}
                className="input-field w-full text-xs"
              />
            )}
          </div>
        )}
      </div>

      {/* (g) Explicit Approval Gate */}
      <div
        className="rounded-lg p-3.5 space-y-3"
        style={{
          background: isApproved
            ? 'rgba(52, 211, 153, 0.08)'
            : isRejected
            ? 'rgba(239, 68, 68, 0.08)'
            : 'var(--bg-surface-2)',
          border: `1px solid ${
            isApproved
              ? 'var(--accent-border)'
              : isRejected
              ? 'rgba(239, 68, 68, 0.3)'
              : 'var(--border-strong)'
          }`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" style={{ color: isApproved ? 'var(--accent)' : 'var(--status-warning)' }} />
            <span className="text-xs font-semibold text-white">
              (g) Explicit Human Approval Gate
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">
            {isApproved
              ? 'Committed to Shared Event DB'
              : isStaged
              ? 'Staged — Review & Approve to mutate Event DB'
              : 'Preview only — Event DB untouched until staged & approved'}
          </span>
        </div>

        {isApproved && (
          <div className="space-y-2">
            <p className="text-xs text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Proposal approved! Shared Event DB updated (agenda, speaker status, incident record, follow-up tasks, Stage Host announcement, and audit log).
              </span>
            </p>
            {onNavigateTab && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('stage-host')}
                  className="btn-secondary text-[11px] py-1 px-2.5"
                >
                  Open AI Stage Host →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('attendees')}
                  className="btn-secondary text-[11px] py-1 px-2.5"
                >
                  Verify in Audience Guide →
                </button>
              </div>
            )}
          </div>
        )}

        {isRejected && (
          <p className="text-xs text-red-300 flex items-center gap-1.5">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>Proposal rejected. No changes were committed to the live event schedule or database.</span>
          </p>
        )}

        {!isApproved && !isRejected && (
          <>
            {showRejectBox && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Rejection reason (optional)..."
                  className="input-field text-xs flex-1 py-1.5"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRejectBox(false)}
                    className="btn-secondary text-[11px] py-1.5 px-3"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onReject?.(proposal.id, rejectReason || 'Rejected by operator');
                      setShowRejectBox(false);
                    }}
                    className="px-3 py-1.5 rounded-md text-[11px] font-semibold bg-red-600 hover:bg-red-500 text-white"
                  >
                    Confirm Reject
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {onDiscard && !isStaged && (
                  <button
                    type="button"
                    onClick={onDiscard}
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    Discard Draft
                  </button>
                )}
                {isStaged && onReject && !showRejectBox && (
                  <button
                    type="button"
                    onClick={() => setShowRejectBox(true)}
                    className="btn-secondary text-xs py-1.5 px-3 text-red-400 hover:text-red-300"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Reject Proposal</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!isStaged && onStage && (
                  <button
                    type="button"
                    disabled={isAmbiguous}
                    onClick={() => onStage(proposal)}
                    className="btn-primary text-xs py-2 px-4"
                    title={
                      isAmbiguous
                        ? 'Resolve entity ambiguity in section (c) before staging for approval'
                        : 'Stage proposal into the Explicit Approval Gate'
                    }
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{isAmbiguous ? 'Resolve Ambiguity Above First' : 'Stage Proposal for Approval'}</span>
                  </button>
                )}

                {isStaged && onApprove && (
                  <button
                    type="button"
                    disabled={isAmbiguous}
                    onClick={() => onApprove(proposal.id)}
                    className="btn-primary text-xs py-2 px-4"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Approve &amp; Apply to Event DB</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// --- 3. VoiceIntelligencePanel (Shared Voice Capture + /api/sarvam/stt + /api/intelligence/command) ---

const VOICE_LANGUAGE_OPTIONS: { code: IndicLanguageCode; label: string }[] = [
  { code: 'en-IN', label: 'English (en-IN)' },
  { code: 'hi-IN', label: 'Hindi (hi-IN)' },
  { code: 'ta-IN', label: 'Tamil (ta-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
  { code: 'kn-IN', label: 'Kannada (kn-IN)' },
  { code: 'bn-IN', label: 'Bengali (bn-IN)' },
  { code: 'mr-IN', label: 'Marathi (mr-IN)' },
];

export const OPERATIONS_EXAMPLE_CHIPS = [
  'Hall B ka projector kaam nahi kar raha. Technician 20 minute mein aa raha hai.',
  'The keynote speaker is delayed by 15 minutes. Shift the following sessions if necessary.',
  'Dr. Aravind Sharma is unavailable for his keynote',
];

interface VoiceIntelligencePanelProps {
  compact?: boolean;
  onProposalApproved?: (proposal: OperationalProposal) => void;
}

export function VoiceIntelligencePanel({
  compact = false,
  onProposalApproved,
}: VoiceIntelligencePanelProps) {
  const {
    projects,
    selectedProjectId,
    tasks,
    incidents,
    proposals,
    sarvamSettings,
    stageProposal,
    approveProposal,
    rejectProposal,
    setActiveTab,
  } = useEchoFrame();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const [language, setLanguage] = useState<IndicLanguageCode>(sarvamSettings.defaultLanguage || 'en-IN');
  const [inputText, setInputText] = useState('');
  const [isRecordingSarvam, setIsRecordingSarvam] = useState(false);
  const [isListeningBrowser, setIsListeningBrowser] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [draftProposal, setDraftProposal] = useState<OperationalProposal | null>(null);
  const [commandAnalysis, setCommandAnalysis] = useState<Record<string, any> | null>(null);
  const [providerLabel, setProviderLabel] = useState<string>('Fallback');
  const [stagedProposalId, setStagedProposalId] = useState<string | null>(null);
  const [lastOriginalInstruction, setLastOriginalInstruction] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      speechService.stopListening();
    };
  }, []);

  const stagedProposalFromStore = stagedProposalId
    ? proposals.find((p) => p.id === stagedProposalId) || null
    : null;

  const analyzeInstruction = async (textToAnalyze: string, transcriptOverride?: string) => {
    const clean = textToAnalyze.trim();
    if (!clean) return;

    setIsAnalyzing(true);
    setErrorMessage(null);
    setStagedProposalId(null);

    try {
      const res = await fetch('/api/intelligence/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: clean,
          transcript: transcriptOverride || clean,
          project: activeProject,
          tasks: tasks.filter((t) => !activeProject || t.projectId === activeProject.id),
          incidents: incidents.filter((inc) => !activeProject || inc.projectId === activeProject.id),
          language,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.error || 'Intelligence analysis failed.');
        return;
      }

      setDraftProposal(data.proposal || data.operationalProposal);
      setCommandAnalysis(data.commandAnalysis || null);
      setProviderLabel(data.provider === 'sarvam_ai' ? 'Sarvam 105B + Zod' : 'Deterministic Engine');
      setLastOriginalInstruction(transcriptOverride || clean);
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error calling intelligence engine.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleStartSarvamRecording = async () => {
    if (isRecordingSarvam) {
      mediaRecorderRef.current?.stop();
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage('MediaRecorder unavailable in this browser. Switching to Web Speech API fallback or text input.');
      handleBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        setIsRecordingSarvam(false);
        stream.getTracks().forEach((t) => t.stop());

        const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (audioBlob.size < 200) {
          setErrorMessage('Recording too short. Speak clearly or use an example command below.');
          return;
        }

        setIsTranscribing(true);
        setStatusMessage(`Transcribing audio via Sarvam STT (${language})…`);

        try {
          const form = new FormData();
          form.append('audio', audioBlob, 'voice-report.webm');
          form.append('language_code', language);
          form.append('model', sarvamSettings.sttModel || 'saaras:v3');
          form.append('mode', 'codemix');
          if (sarvamSettings.apiKey) {
            form.append('apiKey', sarvamSettings.apiKey);
          }

          const sttRes = await fetch('/api/sarvam/stt', { method: 'POST', body: form });
          const sttData = await sttRes.json();

          if (sttData.success && sttData.transcript?.trim()) {
            setInputText(sttData.transcript);
            setStatusMessage(`Sarvam STT (${sttData.language_code}) transcribed successfully.`);
            await analyzeInstruction(sttData.transcript, sttData.transcript);
          } else {
            setStatusMessage(null);
            setErrorMessage(
              sttData.error ||
                'Sarvam STT is in simulation/unconfigured mode (no API key). Use Web Speech Fallback or type/click an example below.'
            );
          }
        } catch (err: any) {
          setStatusMessage(null);
          setErrorMessage(`Sarvam STT upload error: ${err.message}. You can use Web Speech fallback or type below.`);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecordingSarvam(true);
      setStatusMessage(`Recording audio for Sarvam STT (${language})… Click Stop when done.`);
    } catch (err: any) {
      setErrorMessage(`Microphone permission denied or unavailable (${err.message}). Use Web Speech fallback or text input.`);
    }
  };

  const handleBrowserSpeechFallback = () => {
    if (isListeningBrowser) {
      speechService.stopListening();
      setIsListeningBrowser(false);
      return;
    }
    setErrorMessage(null);
    setStatusMessage('Listening via Browser Web Speech API fallback…');
    setIsListeningBrowser(true);

    speechService.startListening({
      onStart: () => setIsListeningBrowser(true),
      onResult: (transcript, isFinal) => {
        setInputText(transcript);
        if (isFinal) {
          speechService.stopListening();
          setIsListeningBrowser(false);
          setStatusMessage('Captured via Web Speech API fallback.');
          void analyzeInstruction(transcript, transcript);
        }
      },
      onError: (err) => {
        setIsListeningBrowser(false);
        setStatusMessage(null);
        setErrorMessage(`Web Speech fallback error: ${err}. Type or pick an example chip below.`);
      },
      onEnd: () => setIsListeningBrowser(false),
    });
  };

  const handleResolveAmbiguity = async (candidate: EntityCandidate) => {
    const baseText = lastOriginalInstruction || inputText;
    const clarifiedInstruction = `${baseText} [Clarified ${candidate.kind}: ${candidate.name}]`;
    await analyzeInstruction(clarifiedInstruction, baseText);
  };

  const handleStageProposal = (proposalToStage: OperationalProposal) => {
    const staged = stageProposal({
      projectId: proposalToStage.projectId,
      sourceInstruction: proposalToStage.sourceInstruction,
      sourceTranscript: proposalToStage.sourceTranscript,
      extractedIntent: proposalToStage.extractedIntent,
      entityResolution: proposalToStage.entityResolution,
      detectedConflicts: proposalToStage.detectedConflicts,
      proposedScheduleUpdates: proposalToStage.proposedScheduleUpdates,
      proposedSpeakerUpdate: proposalToStage.proposedSpeakerUpdate,
      proposedIncident: proposalToStage.proposedIncident,
      proposedTasks: proposalToStage.proposedTasks,
      proposedAnnouncement: proposalToStage.proposedAnnouncement,
      requiresApproval: true,
    });
    setStagedProposalId(staged.id);
    setDraftProposal(null);
  };

  const handleApproveStaged = (proposalId: string) => {
    const target = proposals.find((p) => p.id === proposalId);
    approveProposal(proposalId, 'Event Director');
    if (target && onProposalApproved) {
      onProposalApproved(target);
    }
  };

  const activeProposalView = stagedProposalFromStore || draftProposal;

  return (
    <div className="space-y-4">
      <div
        className={`rounded-xl ${compact ? 'p-4' : 'p-6'} space-y-4`}
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-default)',
        }}
      >
        {/* Top Controls: Language + Mic + Fallback */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge badge-accent" style={{ fontSize: '9px' }}>
                MULTILINGUAL SARVAM STT + EVENT INTELLIGENCE
              </span>
              {activeProject && (
                <span className="text-[11px] text-zinc-400">
                  Target: <strong className="text-white">{activeProject.title}</strong>
                </span>
              )}
            </div>
            {!compact && (
              <p className="text-xs text-zinc-400 mt-1">
                Speak in Hindi, Tamil, Telugu, Kannada, Bengali, Marathi, or English. Every command passes through entity disambiguation, conflict detection, and human approval.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
              className="input-field text-xs w-auto py-1.5 px-2.5"
              aria-label="Select speech language"
            >
              {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleStartSarvamRecording}
              disabled={isTranscribing || isAnalyzing}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                isRecordingSarvam
                  ? 'bg-red-600 hover:bg-red-500 text-white'
                  : 'btn-primary'
              }`}
            >
              {isRecordingSarvam ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop &amp; Transcribe</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Record (Sarvam STT)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleBrowserSpeechFallback}
              disabled={isRecordingSarvam || isTranscribing}
              className="btn-secondary flex items-center gap-1.5 text-xs py-1.5 px-3"
              title="Use browser Web Speech API fallback"
            >
              {isListeningBrowser ? (
                <>
                  <MicOff className="h-3.5 w-3.5 text-red-400" />
                  <span>Stop Browser Mic</span>
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Web Speech Fallback</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Waveform */}
        {(isRecordingSarvam || isListeningBrowser || isTranscribing || isAnalyzing) && (
          <div className="py-1">
            <AudioWaveform isActive={isRecordingSarvam || isListeningBrowser || isTranscribing || isAnalyzing} />
          </div>
        )}

        {/* Direct Text Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void analyzeInstruction(inputText);
          }}
          className="relative flex items-center"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Describe an incident, speaker delay, hall issue, or operational command..."
            className="input-field pr-36 text-xs"
          />
          <button
            type="submit"
            disabled={isAnalyzing || isTranscribing || !inputText.trim()}
            className="btn-primary absolute right-1.5 text-xs"
            style={{ padding: '6px 12px', borderRadius: '8px' }}
          >
            <span>{isAnalyzing ? 'Analyzing…' : isTranscribing ? 'Transcribing…' : 'Analyze Command'}</span>
            <CornerDownLeft className="h-3 w-3" />
          </button>
        </form>

        {/* Status / Errors */}
        {statusMessage && (
          <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
            <Sparkles className="h-3 w-3" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div
            className="rounded-lg p-2.5 text-[11px] flex items-start gap-2"
            style={{
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              color: '#fbbf24',
            }}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Example Chips */}
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 block mb-1.5">
            Quick Operations Examples (Hinglish &amp; English)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {OPERATIONS_EXAMPLE_CHIPS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setInputText(chip);
                  void analyzeInstruction(chip, chip);
                }}
                className="text-left text-[11px] px-2.5 py-1.5 rounded-md transition-colors hover:border-emerald-500/40 hover:text-white"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                &ldquo;{chip}&rdquo;
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Proposal Review & Approval Gate */}
      {activeProposalView && (
        <OperationalProposalReview
          proposal={activeProposalView}
          commandAnalysis={commandAnalysis}
          providerLabel={providerLabel}
          isStaged={Boolean(stagedProposalFromStore)}
          isResolvingAmbiguity={isAnalyzing}
          onResolveAmbiguity={handleResolveAmbiguity}
          onUpdateDraft={(updated) => setDraftProposal(updated)}
          onStage={handleStageProposal}
          onApprove={handleApproveStaged}
          onReject={(id, reason) => rejectProposal(id, reason, 'Event Director')}
          onDiscard={() => {
            setDraftProposal(null);
            setCommandAnalysis(null);
            setStagedProposalId(null);
          }}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      )}
    </div>
  );
}
