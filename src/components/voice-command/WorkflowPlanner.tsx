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
import { speechService } from '@/lib/speech-service';
import { AudioWaveform } from './AudioWaveform';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Input,
  Select,
  StatusIndicator,
  Textarea,
  useToast,
} from '@/components/ui';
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
  Upload,
  Check,
} from 'lucide-react';

// --- Pipeline Stage Indicator ---

export type PipelineStageId =
  | 'voice_input'
  | 'saaras_transcription'
  | 'interpretation_105b'
  | 'entity_resolution'
  | 'operational_analysis'
  | 'proposed_action'
  | 'human_approval'
  | 'state_update';

export interface PipelineStageState {
  activeStage: PipelineStageId | null;
  completedStages: PipelineStageId[];
  sttStatus?: 'idle' | 'live' | 'fallback' | 'unconfigured' | 'skipped';
  llmStatus?: 'idle' | 'live' | 'fallback';
  blockedOnAmbiguity?: boolean;
}

const PIPELINE_STAGES: { id: PipelineStageId; label: string; shortLabel: string }[] = [
  { id: 'voice_input', label: 'Voice input', shortLabel: '1. Input' },
  { id: 'saaras_transcription', label: 'Saaras transcription', shortLabel: '2. Saaras STT' },
  { id: 'interpretation_105b', label: '105B interpretation', shortLabel: '3. 105B Parse' },
  { id: 'entity_resolution', label: 'Entity resolution', shortLabel: '4. Entities' },
  { id: 'operational_analysis', label: 'Operational analysis', shortLabel: '5. Analysis' },
  { id: 'proposed_action', label: 'Proposed action', shortLabel: '6. Proposal' },
  { id: 'human_approval', label: 'Human approval', shortLabel: '7. Approval' },
  { id: 'state_update', label: 'Shared event-state update', shortLabel: '8. State Sync' },
];

export function OperationalPipelineBar({ state }: { state: PipelineStageState }) {
  return (
    <div
      className="rounded-[12px] p-3.5 space-y-2.5"
      style={{
        background: 'var(--bg-surface-0)',
        border: '1px solid var(--border-default)',
      }}
      aria-label="Operational voice command pipeline"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--text-tertiary)' }}
        >
          Operational Processing Pipeline
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          {state.sttStatus === 'unconfigured' && (
            <Badge variant="warning" size="sm">
              Saaras STT Unconfigured
            </Badge>
          )}
          {state.sttStatus === 'fallback' && (
            <Badge variant="info" size="sm">
              Web Speech Fallback
            </Badge>
          )}
          {state.llmStatus === 'fallback' && (
            <Badge variant="warning" size="sm">
              105B Unconfigured (Deterministic Fallback)
            </Badge>
          )}
          {state.llmStatus === 'live' && (
            <Badge variant="success" size="sm">
              Sarvam 105B Active
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PIPELINE_STAGES.map((stage) => {
          const isCompleted = state.completedStages.includes(stage.id);
          const isActive = state.activeStage === stage.id;
          const isBlocked =
            stage.id === 'entity_resolution' && state.blockedOnAmbiguity;

          return (
            <div
              key={stage.id}
              className="rounded-[8px] px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap"
              style={{
                background: isBlocked
                  ? 'var(--status-warning-bg)'
                  : isCompleted
                  ? 'var(--status-success-bg)'
                  : isActive
                  ? 'var(--accent-subtle)'
                  : 'var(--bg-surface-1)',
                border: `1px solid ${
                  isBlocked
                    ? 'var(--status-warning-border)'
                    : isCompleted
                    ? 'var(--status-success-border)'
                    : isActive
                    ? 'var(--accent-border)'
                    : 'var(--border-subtle)'
                }`,
                color: isBlocked
                  ? 'var(--status-warning)'
                  : isCompleted
                  ? 'var(--status-success)'
                  : isActive
                  ? 'var(--accent)'
                  : 'var(--text-tertiary)',
              }}
              title={stage.label}
            >
              {isCompleted ? (
                <Check className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
              ) : isBlocked ? (
                <AlertTriangle className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
              ) : (
                <span
                  className="h-1.5 w-1.5 rounded-full flex-shrink-0"
                  style={{
                    background: isActive ? 'var(--accent)' : 'var(--border-strong)',
                  }}
                  aria-hidden="true"
                />
              )}
              <span className="whitespace-nowrap">{stage.shortLabel}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// --- 1. WorkflowPlanner (Multi-Agent Workflow Graph Preview) ---

interface WorkflowPlannerProps {
  plan: WorkflowPlan;
  speechFeedback?: string;
  onDeploy: () => void;
  onDiscard: () => void;
}

export function WorkflowPlanner({
  plan,
  speechFeedback,
  onDeploy,
  onDiscard,
}: WorkflowPlannerProps) {
  const { agents, isExecutingWorkflow } = useEchoFrame();

  const handleSpeakSummary = () => {
    if (speechFeedback) {
      speechService.speak(speechFeedback, { pitch: 1.05, rate: 1.0 });
    } else {
      speechService.speak(`Deploying workflow: ${plan.summary}`, { pitch: 1.05, rate: 1.0 });
    }
  };

  return (
    <Card className="space-y-5">
      <CardHeader
        title={plan.summary}
        subtitle={`Target Event: ${plan.projectTitle} • Domain: ${plan.domain.toUpperCase()}`}
        icon={<Sparkles className="h-4 w-4" />}
        action={
          speechFeedback ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSpeakSummary}
              leftIcon={<Volume2 className="h-3.5 w-3.5" />}
            >
              Voice Response
            </Button>
          ) : undefined
        }
      />

      {speechFeedback && (
        <div
          className="rounded-[8px] p-3 text-xs italic"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          &ldquo;{speechFeedback}&rdquo;
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Execution Sequence ({plan.steps.length} Steps)
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Autonomous &amp; Human-in-Loop
          </span>
        </div>

        <div className="space-y-2">
          {plan.steps.map((step, idx) => {
            const agent = agents.find((a) => a.id === step.agentId);

            return (
              <div
                key={step.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[10px] p-3"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[6px] font-mono text-xs font-semibold"
                    style={{
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    {idx + 1}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {step.title}
                      </h4>
                      {step.requiresHumanApproval && (
                        <Badge variant="warning" size="sm">
                          <ShieldAlert className="h-3 w-3" />
                          <span>Approval Required</span>
                        </Badge>
                      )}
                    </div>
                    <p
                      className="mt-1 text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {step.description}
                    </p>
                  </div>
                </div>

                {agent && (
                  <div
                    className="flex items-center gap-2 self-start sm:self-auto rounded-[8px] px-2.5 py-1.5 flex-shrink-0"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="text-sm">{agent.avatar}</span>
                    <div className="text-left">
                      <div
                        className="text-[11px] font-semibold truncate max-w-[120px]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {agent.name}
                      </div>
                      <div
                        className="text-[10px] truncate max-w-[120px]"
                        style={{ color: 'var(--text-tertiary)' }}
                      >
                        {agent.title}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="flex items-center justify-end gap-2.5 pt-3"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <Button variant="secondary" size="sm" onClick={onDiscard}>
          Discard
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={onDeploy}
          loading={isExecutingWorkflow}
          leftIcon={<Zap className="h-3.5 w-3.5" />}
        >
          {isExecutingWorkflow ? 'Deploying to Agents...' : 'Deploy to Live Operations'}
        </Button>
      </div>
    </Card>
  );
}

// --- 2. OperationalProposalReview ---

export interface EntityCandidate {
  kind: 'speaker' | 'hall' | 'session' | 'volunteer' | 'vendor';
  id: string;
  name: string;
  detail?: string;
  score?: number;
}

interface OperationalProposalReviewProps {
  proposal: OperationalProposal;
  commandAnalysis?: Record<string, unknown> | null;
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
  const [showRawJson, setShowRawJson] = useState(false);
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

  interface StructuredInterpretationView {
    language?: string;
    intentType?: string;
    severity?: string;
    incidentCategory?: string;
    delayMinutes?: number | null;
    reasoning?: string;
    [key: string]: unknown;
  }

  const structuredPayload = (commandAnalysis ||
    proposal.extractedIntent ||
    {}) as StructuredInterpretationView;

  // Strip any synthetic confidence number before displaying raw JSON so no fabricated percentage appears
  const sanitizedStructuredPayload = Object.fromEntries(
    Object.entries(structuredPayload).filter(([k]) => k !== 'confidence')
  );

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
    <Card
      className="space-y-4"
      style={{
        borderColor: isApproved
          ? 'var(--status-success-border)'
          : isRejected
          ? 'var(--status-danger-border)'
          : isAmbiguous
          ? 'var(--status-warning-border)'
          : 'var(--border-strong)',
      }}
    >
      {/* Header */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="flex h-6 w-6 items-center justify-center rounded-[6px]"
            style={{ background: 'var(--accent-subtle)', color: 'var(--accent)' }}
          >
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-primary)' }}
          >
            Operational Intelligence Proposal
          </span>
          {providerLabel && (
            <Badge variant="neutral" size="sm">
              {providerLabel}
            </Badge>
          )}
          <Badge
            variant={
              isApproved
                ? 'success'
                : isRejected
                ? 'danger'
                : isStaged
                ? 'warning'
                : 'info'
            }
            size="sm"
          >
            {isApproved
              ? 'Approved & Applied'
              : isRejected
              ? 'Rejected'
              : isStaged
              ? 'Staged for Approval'
              : 'Draft Review'}
          </Badge>
        </div>

        <span
          className="text-[11px] font-mono whitespace-nowrap flex-shrink-0"
          style={{ color: 'var(--text-tertiary)' }}
        >
          ID: {proposal.id}
        </span>
      </div>

      {/* (a) Transcript & Detected Language */}
      <div
        className="rounded-[10px] p-3.5 space-y-1.5"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}
          >
            (a) Transcript / Reported Instruction
          </span>
          {structuredPayload.language && (
            <Badge variant="info" size="sm" className="font-mono">
              Detected language: {structuredPayload.language}
            </Badge>
          )}
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
          &ldquo;{proposal.sourceTranscript || proposal.sourceInstruction}&rdquo;
        </p>
      </div>

      {/* (b) Extracted Structured Interpretation */}
      <div
        className="rounded-[10px] p-3.5 space-y-2.5"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <FileJson className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              (b) Extracted Structured Interpretation
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowRawJson((v) => !v)}
            rightIcon={
              showRawJson ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
            }
          >
            {showRawJson ? 'Hide JSON' : 'Inspect JSON'}
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {structuredPayload.intentType && (
            <Badge variant="accent" size="sm" className="font-mono">
              intent: {structuredPayload.intentType}
            </Badge>
          )}
          {structuredPayload.severity && (
            <Badge
              variant={
                structuredPayload.severity === 'critical'
                  ? 'danger'
                  : structuredPayload.severity === 'high'
                  ? 'warning'
                  : 'info'
              }
              size="sm"
              className="uppercase"
            >
              severity: {structuredPayload.severity}
            </Badge>
          )}
          {structuredPayload.incidentCategory && (
            <Badge variant="neutral" size="sm" className="font-mono">
              category: {structuredPayload.incidentCategory}
            </Badge>
          )}
          {typeof structuredPayload.delayMinutes === 'number' && (
            <Badge variant="warning" size="sm" className="font-mono">
              +{structuredPayload.delayMinutes}m delay
            </Badge>
          )}
        </div>

        {structuredPayload.reasoning && (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {structuredPayload.reasoning}
          </p>
        )}

        {showRawJson && (
          <pre
            className="text-[11px] font-mono p-3 rounded-[8px] overflow-x-auto max-h-48 leading-relaxed"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {JSON.stringify(sanitizedStructuredPayload, null, 2)}
          </pre>
        )}
      </div>

      {/* (c) Entity Resolution & Disambiguation Picker */}
      <div
        className="rounded-[10px] p-3.5 space-y-2.5"
        style={{
          background: isAmbiguous ? 'var(--status-warning-bg)' : 'var(--bg-surface-0)',
          border: `1px solid ${
            isAmbiguous ? 'var(--status-warning-border)' : 'var(--border-subtle)'
          }`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users
              className="h-3.5 w-3.5"
              style={{ color: isAmbiguous ? 'var(--status-warning)' : 'var(--accent)' }}
            />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              (c) Entity Resolution &amp; Disambiguation
            </span>
          </div>
          <StatusIndicator
            status={isAmbiguous ? 'warning' : 'success'}
            label={isAmbiguous ? 'Ambiguity Detected — Approval Blocked' : 'Entities Resolved'}
          />
        </div>

        {proposal.entityResolution?.matchedEntities?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {proposal.entityResolution.matchedEntities.map((ent: EntityCandidate, idx: number) => (
              <span
                key={`${ent.kind}-${ent.id}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--accent-border)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  className="uppercase text-[10px] font-mono font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  {ent.kind}
                </span>
                <span className="font-medium">{ent.name}</span>
                {ent.detail && (
                  <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                    ({ent.detail})
                  </span>
                )}
              </span>
            ))}
          </div>
        )}

        {isAmbiguous && (
          <div className="space-y-2.5 pt-1">
            <p
              className="text-xs font-medium flex items-start gap-1.5"
              style={{ color: 'var(--status-warning)' }}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                {proposal.entityResolution.clarificationNeeded ||
                  'Multiple matching entities found. Select the exact entity below to unblock staging and approval:'}
              </span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(proposal.entityResolution.candidates || []).map(
                (cand: EntityCandidate, idx: number) => (
                  <button
                    key={`${cand.kind}-${cand.id}-${idx}`}
                    type="button"
                    disabled={isResolvingAmbiguity || !onResolveAmbiguity || isReadOnly}
                    onClick={() => onResolveAmbiguity?.(cand)}
                    className="text-left rounded-[8px] p-3 transition-default cursor-pointer hover:bg-[var(--bg-surface-2)] disabled:opacity-50"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--status-warning-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="warning" size="sm" className="uppercase font-mono">
                        {cand.kind}
                      </Badge>
                      <span
                        className="text-[11px] font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        Select &amp; Re-Analyze →
                      </span>
                    </div>
                    <div
                      className="text-xs font-semibold mt-1"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {cand.name}
                    </div>
                    {cand.detail && (
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {cand.detail}
                      </div>
                    )}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {!isAmbiguous &&
          (!proposal.entityResolution?.matchedEntities ||
            proposal.entityResolution.matchedEntities.length === 0) && (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              No specific hall or speaker entity pinned; operational record will apply at event level.
            </p>
          )}
      </div>

      {/* (d) Detected Conflicts */}
      <div
        className="rounded-[10px] p-3.5 space-y-2.5"
        style={{
          background:
            combinedConflicts.length > 0 ? 'var(--status-danger-bg)' : 'var(--bg-surface-0)',
          border: `1px solid ${
            combinedConflicts.length > 0 ? 'var(--status-danger-border)' : 'var(--border-subtle)'
          }`,
        }}
      >
        <div className="flex items-center gap-2">
          <AlertOctagon
            className="h-3.5 w-3.5"
            style={{
              color:
                combinedConflicts.length > 0 ? 'var(--status-danger)' : 'var(--status-success)',
            }}
          />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-tertiary)' }}
          >
            (d) Operational Analysis &amp; Detected Conflicts ({combinedConflicts.length})
          </span>
        </div>

        {combinedConflicts.length === 0 ? (
          <StatusIndicator
            status="success"
            label="Zero speaker overlaps, hall collisions, or dependency blocks detected."
          />
        ) : (
          <div className="space-y-2">
            {combinedConflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-[8px] p-3 text-xs space-y-1"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: `1px solid ${
                    c.severity === 'critical'
                      ? 'var(--status-danger-border)'
                      : 'var(--status-warning-border)'
                  }`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {c.title}
                  </span>
                  <Badge
                    variant={c.severity === 'critical' ? 'danger' : 'warning'}
                    size="sm"
                    className="uppercase"
                  >
                    {c.severity}
                  </Badge>
                </div>
                <p style={{ color: 'var(--text-secondary)' }}>{c.description}</p>
                {c.suggestedFix && (
                  <p className="font-medium" style={{ color: 'var(--accent)' }}>
                    Suggested Fix: {c.suggestedFix}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* (e) Proposed Schedule, Incident & Tasks */}
      <div
        className="rounded-[10px] p-3.5 space-y-3"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              (e) Proposed Schedule Updates, Incident &amp; Tasks
            </span>
          </div>
          {!isReadOnly && (
            <span
              className="text-[11px] flex items-center gap-1"
              style={{ color: 'var(--text-tertiary)' }}
            >
              <Edit3 className="h-3 w-3" /> Editable before staging
            </span>
          )}
        </div>

        {/* Schedule updates */}
        {proposal.proposedScheduleUpdates && proposal.proposedScheduleUpdates.length > 0 ? (
          <div className="space-y-2.5">
            {proposal.proposedScheduleUpdates.map((upd, idx) => (
              <div
                key={`${upd.sessionId}-${idx}`}
                className="rounded-[8px] p-3 space-y-2.5"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {upd.sessionTitle}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {upd.hall}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span className="line-through" style={{ color: 'var(--text-tertiary)' }}>
                      {upd.oldTime}
                    </span>
                    <ArrowRight className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                    <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                      {upd.newTime}
                    </span>
                  </div>
                </div>

                {!isReadOnly && onUpdateDraft && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      label="New Start Time"
                      value={upd.newTime}
                      onChange={(e) => handleScheduleFieldChange(idx, 'newTime', e.target.value)}
                      className="font-mono text-xs h-8"
                    />
                    <Select
                      label="New Status"
                      value={upd.newStatus}
                      onChange={(e) => handleScheduleFieldChange(idx, 'newStatus', e.target.value)}
                      className="text-xs h-8"
                    >
                      <option value="upcoming">upcoming</option>
                      <option value="live">live</option>
                      <option value="delayed">delayed</option>
                      <option value="cancelled">cancelled</option>
                    </Select>
                    <Input
                      label="Replacement Speaker"
                      value={upd.newSpeaker || ''}
                      placeholder="Keep existing"
                      onChange={(e) => handleScheduleFieldChange(idx, 'newSpeaker', e.target.value)}
                      className="text-xs h-8"
                    />
                  </div>
                )}

                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {upd.reason}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            No agenda slot shifts proposed for this instruction.
          </p>
        )}

        {/* Proposed Incident Preview */}
        {proposal.proposedIncident && (
          <div
            className="rounded-[8px] p-3 space-y-2.5"
            style={{
              background: 'var(--status-warning-bg)',
              border: '1px solid var(--status-warning-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--status-warning)' }}
              >
                Proposed Incident Record
              </span>
              <Badge variant="warning" size="sm" className="uppercase">
                {proposal.proposedIncident.severity || 'medium'} •{' '}
                {proposal.proposedIncident.category || 'other'}
              </Badge>
            </div>

            {!isReadOnly && onUpdateDraft ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <Input
                    label="Incident Title"
                    value={proposal.proposedIncident.title || ''}
                    onChange={(e) => handleIncidentFieldChange('title', e.target.value)}
                    className="text-xs h-8"
                  />
                </div>
                <Select
                  label="Assign Responsible"
                  value={proposal.proposedIncident.responsiblePersonId || ''}
                  onChange={(e) => handleIncidentAssigneeChange(e.target.value)}
                  className="text-xs h-8"
                >
                  <option value="">Unassigned</option>
                  {volunteers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.team})
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                {proposal.proposedIncident.title}{' '}
                {proposal.proposedIncident.responsiblePersonName && (
                  <span className="font-normal" style={{ color: 'var(--text-secondary)' }}>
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
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Proposed Follow-up Tasks ({proposal.proposedTasks.length})
            </div>
            {proposal.proposedTasks.map((pt, i) => (
              <div
                key={pt.id || i}
                className="flex items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-xs"
                style={{
                  background: 'var(--bg-surface-1)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                  {pt.title}
                </span>
                <span
                  className="shrink-0 font-mono text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {pt.assignedPersonName || pt.assignedTeam || 'Ops'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* (f) Drafted Stage Host Announcement */}
      <div
        className="rounded-[10px] p-3.5 space-y-2.5"
        style={{
          background: 'var(--bg-surface-0)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Megaphone className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              (f) Drafted Stage Host Announcement
            </span>
          </div>
          {proposal.proposedAnnouncement && (
            <div className="flex items-center gap-2">
              {proposal.proposedAnnouncement.hallName && (
                <Badge variant="neutral" size="sm">
                  {proposal.proposedAnnouncement.hallName}
                </Badge>
              )}
              {!isReadOnly && onUpdateDraft ? (
                <Select
                  aria-label="Announcement language"
                  value={proposal.proposedAnnouncement.language || 'en-IN'}
                  onChange={(e) =>
                    handleAnnouncementLangChange(e.target.value as IndicLanguageCode)
                  }
                  containerClassName="w-28"
                  className="h-7 text-xs"
                >
                  <option value="en-IN">en-IN</option>
                  <option value="hi-IN">hi-IN</option>
                  <option value="ta-IN">ta-IN</option>
                  <option value="te-IN">te-IN</option>
                  <option value="kn-IN">kn-IN</option>
                  <option value="bn-IN">bn-IN</option>
                  <option value="mr-IN">mr-IN</option>
                </Select>
              ) : (
                <Badge variant="accent" size="sm" className="font-mono">
                  {proposal.proposedAnnouncement.language || 'en-IN'}
                </Badge>
              )}
            </div>
          )}
        </div>

        {proposal.proposedAnnouncement ? (
          <Textarea
            rows={3}
            readOnly={isReadOnly}
            value={proposal.proposedAnnouncement.script || ''}
            onChange={(e) => handleAnnouncementScriptChange(e.target.value)}
          />
        ) : (
          <div className="space-y-2">
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              No Stage Host announcement drafted automatically. Optionally add one below:
            </p>
            {!isReadOnly && onUpdateDraft && (
              <Textarea
                rows={2}
                placeholder="Optional: Type a Stage Host announcement to stage upon approval..."
                value=""
                onChange={(e) => handleAnnouncementScriptChange(e.target.value)}
              />
            )}
          </div>
        )}
      </div>

      {/* (g) Explicit Human Approval Gate */}
      <div
        className="rounded-[10px] p-4 space-y-3"
        style={{
          background: isApproved
            ? 'var(--status-success-bg)'
            : isRejected
            ? 'var(--status-danger-bg)'
            : 'var(--bg-surface-2)',
          border: `1px solid ${
            isApproved
              ? 'var(--status-success-border)'
              : isRejected
              ? 'var(--status-danger-border)'
              : 'var(--border-strong)'
          }`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="h-4 w-4"
              style={{ color: isApproved ? 'var(--status-success)' : 'var(--status-warning)' }}
            />
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              (g) Explicit Human Approval Gate
            </span>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {isApproved
              ? 'Committed to Shared Event State'
              : isStaged
              ? 'Staged — Review & Approve to update shared state'
              : 'Preview only — Shared Event State untouched until approved'}
          </span>
        </div>

        {isApproved && (
          <div className="space-y-2.5">
            <p
              className="text-xs flex items-center gap-1.5 font-medium"
              style={{ color: 'var(--status-success)' }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Proposal approved! Shared Event State updated (agenda, speaker status, incident record, follow-up tasks, Stage Host announcement, and audit log).
              </span>
            </p>
            {onNavigateTab && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigateTab('stage-host')}
                >
                  Open Stage &amp; Announcements →
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigateTab('operations')}
                >
                  View in Operations →
                </Button>
              </div>
            )}
          </div>
        )}

        {isRejected && (
          <p
            className="text-xs flex items-center gap-1.5 font-medium"
            style={{ color: 'var(--status-danger)' }}
          >
            <XCircle className="h-4 w-4 shrink-0" />
            <span>
              Proposal rejected. No changes were committed to the live event schedule or shared state.
            </span>
          </p>
        )}

        {!isApproved && !isRejected && (
          <>
            {showRejectBox && (
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Rejection reason (optional)..."
                  containerClassName="flex-1"
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowRejectBox(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      onReject?.(proposal.id, rejectReason || 'Rejected by operator');
                      setShowRejectBox(false);
                    }}
                  >
                    Confirm Reject
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {onDiscard && !isStaged && (
                  <Button variant="secondary" size="sm" onClick={onDiscard}>
                    Discard Draft
                  </Button>
                )}
                {isStaged && onReject && !showRejectBox && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setShowRejectBox(true)}
                    leftIcon={<XCircle className="h-3.5 w-3.5" />}
                  >
                    Reject Proposal
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {!isStaged && onStage && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isAmbiguous}
                    onClick={() => onStage(proposal)}
                    leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                    title={
                      isAmbiguous
                        ? 'Resolve entity ambiguity in section (c) before staging'
                        : 'Stage proposal into Approval Queue'
                    }
                  >
                    {isAmbiguous ? 'Resolve Ambiguity First' : 'Stage for Approval'}
                  </Button>
                )}

                {!isStaged && onApprove && onStage && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isAmbiguous}
                    onClick={() => {
                      onStage(proposal);
                    }}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    style={{ display: 'none' }}
                  >
                    Stage
                  </Button>
                )}

                {isStaged && onApprove && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isAmbiguous}
                    onClick={() => onApprove(proposal.id)}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Approve &amp; Update Shared State
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

// --- 3. VoiceIntelligencePanel (Shared Voice Capture + Audio File Upload + /api/sarvam/stt + /api/intelligence/command) ---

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
  'Catering lunch delivery is delayed by 25 minutes at Dining Pavilion.',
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
  const { toast } = useToast();

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const [language, setLanguage] = useState<IndicLanguageCode>(
    sarvamSettings.defaultLanguage || 'en-IN'
  );
  const [inputText, setInputText] = useState('');
  const [isRecordingSarvam, setIsRecordingSarvam] = useState(false);
  const [isListeningBrowser, setIsListeningBrowser] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [draftProposal, setDraftProposal] = useState<OperationalProposal | null>(null);
  const [commandAnalysis, setCommandAnalysis] = useState<Record<string, unknown> | null>(null);
  const [providerLabel, setProviderLabel] = useState<string>('Deterministic Fallback');
  const [stagedProposalId, setStagedProposalId] = useState<string | null>(null);
  const [lastOriginalInstruction, setLastOriginalInstruction] = useState<string>('');

  const [pipelineState, setPipelineState] = useState<PipelineStageState>({
    activeStage: null,
    completedStages: [],
    sttStatus: 'idle',
    llmStatus: 'idle',
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const analyzeInstruction = async (
    textToAnalyze: string,
    transcriptOverride?: string,
    selectedEntities?: {
      speakerId?: string;
      hallId?: string;
      sessionId?: string;
      volunteerId?: string;
      vendorId?: string;
    },
    sttModeUsed?: PipelineStageState['sttStatus']
  ) => {
    const clean = textToAnalyze.trim();
    if (!clean) return;

    setIsAnalyzing(true);
    setErrorMessage(null);
    setStagedProposalId(null);

    const effectiveSttStatus = sttModeUsed || pipelineState.sttStatus || 'skipped';
    setPipelineState({
      activeStage: 'interpretation_105b',
      completedStages: ['voice_input', 'saaras_transcription'],
      sttStatus: effectiveSttStatus,
      llmStatus: 'idle',
    });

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
          selectedEntities,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.error || 'Intelligence analysis failed.');
        setPipelineState((prev) => ({ ...prev, activeStage: null }));
        return;
      }

      const proposalObj: OperationalProposal = data.proposal || data.operationalProposal;
      const isLiveLlm = data.provider === 'sarvam_ai';

      setDraftProposal(proposalObj);
      setCommandAnalysis(data.commandAnalysis || null);
      setProviderLabel(
        isLiveLlm ? 'Sarvam 105B + Zod' : 'Deterministic Engine (Sarvam 105B Unconfigured)'
      );
      setLastOriginalInstruction(transcriptOverride || clean);

      const isAmbiguous = Boolean(proposalObj?.entityResolution?.ambiguous);
      setPipelineState({
        activeStage: 'human_approval',
        completedStages: isAmbiguous
          ? ['voice_input', 'saaras_transcription', 'interpretation_105b']
          : [
              'voice_input',
              'saaras_transcription',
              'interpretation_105b',
              'entity_resolution',
              'operational_analysis',
              'proposed_action',
            ],
        sttStatus: effectiveSttStatus,
        llmStatus: isLiveLlm ? 'live' : 'fallback',
        blockedOnAmbiguity: isAmbiguous,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Network error calling intelligence engine.';
      setErrorMessage(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const submitAudioToSarvamStt = async (audioBlob: Blob, filename: string) => {
    setIsTranscribing(true);
    setErrorMessage(null);
    setStatusMessage(`Sending audio (${filename}) to Sarvam Saaras STT (${language})...`);
    setPipelineState({
      activeStage: 'saaras_transcription',
      completedStages: ['voice_input'],
      sttStatus: 'idle',
      llmStatus: 'idle',
    });

    try {
      const form = new FormData();
      form.append('audio', audioBlob, filename);
      form.append('language_code', language);
      form.append('model', sarvamSettings.sttModel || 'saaras:v3');
      form.append('mode', 'codemix');
      if (sarvamSettings.apiKey) {
        form.append('apiKey', sarvamSettings.apiKey);
      }

      const sttRes = await fetch('/api/sarvam/stt', { method: 'POST', body: form });
      const sttData = await sttRes.json();

      if (sttData.success && sttData.transcript?.trim() && sttData.provider !== 'simulation') {
        setInputText(sttData.transcript);
        setStatusMessage(`Sarvam STT (${sttData.language_code || language}) transcribed successfully.`);
        await analyzeInstruction(sttData.transcript, sttData.transcript, undefined, 'live');
      } else {
        setStatusMessage(null);
        setPipelineState({
          activeStage: 'saaras_transcription',
          completedStages: ['voice_input'],
          sttStatus: 'unconfigured',
          llmStatus: 'idle',
        });
        setErrorMessage(
          sttData.error ||
            'Sarvam Saaras STT is unconfigured (no API key) or unavailable. Configure Sarvam API in Integrations, or use Browser Web Speech fallback / direct text entry below.'
        );
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      setStatusMessage(null);
      setPipelineState({
        activeStage: 'saaras_transcription',
        completedStages: ['voice_input'],
        sttStatus: 'unconfigured',
        llmStatus: 'idle',
      });
      setErrorMessage(
        `Sarvam STT upload error: ${message}. Use Web Speech fallback or type instructions directly.`
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await submitAudioToSarvamStt(file, file.name);
  };

  const handleStartSarvamRecording = async () => {
    if (isRecordingSarvam) {
      mediaRecorderRef.current?.stop();
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMessage(
        'MediaRecorder unavailable in this browser. Using Browser Web Speech fallback or direct text.'
      );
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

        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (audioBlob.size < 200) {
          setErrorMessage('Recording too short. Speak clearly or enter an instruction below.');
          return;
        }
        await submitAudioToSarvamStt(audioBlob, 'voice-report.webm');
      };

      recorder.start();
      setIsRecordingSarvam(true);
      setPipelineState({
        activeStage: 'voice_input',
        completedStages: [],
        sttStatus: 'idle',
        llmStatus: 'idle',
      });
      setStatusMessage(`Recording audio for Sarvam STT (${language})... Click Stop when done.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Microphone unavailable';
      setErrorMessage(
        `Microphone access unavailable (${msg}). Use audio file upload, Web Speech fallback, or text input.`
      );
    }
  };

  const handleBrowserSpeechFallback = () => {
    if (isListeningBrowser) {
      speechService.stopListening();
      setIsListeningBrowser(false);
      return;
    }
    setErrorMessage(null);
    setStatusMessage('Listening via Browser Web Speech API fallback...');
    setIsListeningBrowser(true);
    setPipelineState({
      activeStage: 'voice_input',
      completedStages: [],
      sttStatus: 'fallback',
      llmStatus: 'idle',
    });

    speechService.startListening({
      onStart: () => setIsListeningBrowser(true),
      onResult: (transcript, isFinal) => {
        setInputText(transcript);
        if (isFinal) {
          speechService.stopListening();
          setIsListeningBrowser(false);
          setStatusMessage('Captured via Browser Web Speech API fallback.');
          void analyzeInstruction(transcript, transcript, undefined, 'fallback');
        }
      },
      onError: (err) => {
        setIsListeningBrowser(false);
        setStatusMessage(null);
        setErrorMessage(`Web Speech fallback error: ${err}. Type or pick an example below.`);
      },
      onEnd: () => setIsListeningBrowser(false),
    });
  };

  const handleResolveAmbiguity = async (candidate: EntityCandidate) => {
    const baseText = lastOriginalInstruction || inputText;
    const selectedEntities: {
      speakerId?: string;
      hallId?: string;
      sessionId?: string;
      volunteerId?: string;
      vendorId?: string;
    } = {};

    if (candidate.kind === 'speaker') selectedEntities.speakerId = candidate.id;
    if (candidate.kind === 'hall') selectedEntities.hallId = candidate.id;
    if (candidate.kind === 'session') selectedEntities.sessionId = candidate.id;
    if (candidate.kind === 'volunteer') selectedEntities.volunteerId = candidate.id;
    if (candidate.kind === 'vendor') selectedEntities.vendorId = candidate.id;

    await analyzeInstruction(baseText, baseText, selectedEntities);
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
    setPipelineState((prev) => ({
      ...prev,
      activeStage: 'human_approval',
      completedStages: [
        'voice_input',
        'saaras_transcription',
        'interpretation_105b',
        'entity_resolution',
        'operational_analysis',
        'proposed_action',
      ],
    }));
    toast({
      title: 'Proposal staged',
      description: 'Review and approve in the gate below to update shared event state.',
      variant: 'info',
    });
  };

  const handleApproveStaged = (proposalId: string) => {
    const target = proposals.find((p) => p.id === proposalId);
    approveProposal(proposalId, 'Event Director');
    setPipelineState((prev) => ({
      ...prev,
      activeStage: 'state_update',
      completedStages: PIPELINE_STAGES.map((s) => s.id),
    }));
    toast({
      title: 'Proposal approved',
      description: 'Shared event state updated across agenda, incidents, tasks, and stage host.',
      variant: 'success',
    });
    if (target && onProposalApproved) {
      onProposalApproved(target);
    }
  };

  const activeProposalView = stagedProposalFromStore || draftProposal;

  return (
    <div className="space-y-4">
      {/* 8-Stage Pipeline Indicator */}
      {!compact && <OperationalPipelineBar state={pipelineState} />}

      <Card padding={compact ? 'sm' : 'md'} className="space-y-4">
        {/* Top Controls: Language + Mic + Audio Upload + Fallback */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="accent" size="sm">
                SARVAM SAARAS STT + 105B INTELLIGENCE
              </Badge>
              {activeProject && (
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Event: <strong style={{ color: 'var(--text-primary)' }}>{activeProject.title}</strong>
                </span>
              )}
            </div>
            {!compact && (
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                Capture microphone audio, upload a recording, or submit text in Hindi, Tamil, Telugu, Kannada, Bengali, Marathi, or English.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Select
              aria-label="Select speech language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
              containerClassName="w-40"
            >
              {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <Button
              variant={isRecordingSarvam ? 'danger' : 'primary'}
              size="sm"
              onClick={() => void handleStartSarvamRecording()}
              disabled={isTranscribing || isAnalyzing}
              leftIcon={
                isRecordingSarvam ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )
              }
            >
              {isRecordingSarvam ? 'Stop & Transcribe' : 'Record Mic'}
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".wav,.mp3,.webm,.m4a,.ogg,audio/*"
              onChange={(e) => void handleAudioFileUpload(e)}
              className="hidden"
              aria-label="Upload audio recording"
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={isRecordingSarvam || isTranscribing || isAnalyzing}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Upload Audio
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleBrowserSpeechFallback}
              disabled={isRecordingSarvam || isTranscribing}
              leftIcon={
                isListeningBrowser ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Radio className="h-3.5 w-3.5" />
                )
              }
              title="Browser Web Speech API fallback"
            >
              {isListeningBrowser ? 'Stop Browser Mic' : 'Web Speech'}
            </Button>
          </div>
        </div>

        {/* Waveform */}
        {(isRecordingSarvam || isListeningBrowser || isTranscribing || isAnalyzing) && (
          <AudioWaveform
            isActive={isRecordingSarvam || isListeningBrowser || isTranscribing || isAnalyzing}
          />
        )}

        {/* Direct Text Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void analyzeInstruction(inputText, undefined, undefined, 'skipped');
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <Input
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Describe an incident, speaker delay, hall issue, or operational command..."
            aria-label="Operational instruction text"
            containerClassName="flex-1"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isAnalyzing || isTranscribing || !inputText.trim()}
            loading={isAnalyzing || isTranscribing}
            rightIcon={<CornerDownLeft className="h-3.5 w-3.5" />}
          >
            {isAnalyzing ? 'Analyzing...' : isTranscribing ? 'Transcribing...' : 'Analyze Command'}
          </Button>
        </form>

        {/* Status / Errors */}
        {statusMessage && <StatusIndicator status="info" label={statusMessage} />}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-[8px] p-3 text-xs flex items-start gap-2"
            style={{
              background: 'var(--status-warning-bg)',
              border: '1px solid var(--status-warning-border)',
              color: 'var(--status-warning)',
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Sample Operational Instructions */}
        <div className="space-y-1.5">
          <span
            className="text-[10px] font-semibold uppercase tracking-wider block"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Sample Operational Instructions (Hinglish &amp; English)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {OPERATIONS_EXAMPLE_CHIPS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setInputText(chip);
                  void analyzeInstruction(chip, chip, undefined, 'skipped');
                }}
                className="text-left text-xs px-2.5 py-1.5 rounded-[8px] transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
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
      </Card>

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
          onReject={(id, reason) => {
            rejectProposal(id, reason, 'Event Director');
            toast({
              title: 'Proposal rejected',
              description: reason,
              variant: 'warning',
            });
          }}
          onDiscard={() => {
            setDraftProposal(null);
            setCommandAnalysis(null);
            setStagedProposalId(null);
            setPipelineState({
              activeStage: null,
              completedStages: [],
              sttStatus: 'idle',
              llmStatus: 'idle',
            });
          }}
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      )}
    </div>
  );
}
