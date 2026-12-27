'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { EventConflict, EventLifecycleStatus, Incident, Project } from '@/lib/types';
import { AutopilotBriefing } from './AutopilotBriefing';
import {
  computeEventHealth,
  deriveEventLifecycleStatus,
  getActiveTasks,
  getCriticalIncidents,
  getHallBreakdown,
  getOpenIncidents,
  getOverdueTasks,
  getPendingApprovals,
  getSessionBreakdown,
  getVolunteerAvailability,
  isDemoProject,
} from '@/lib/selectors';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  KpiCard,
  Select,
  StatusIndicator,
  useToast,
} from '@/components/ui';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  GitBranch,
  MapPin,
  Mic2,
  QrCode,
  Radio,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

function getLifecycleVariant(status: EventLifecycleStatus): BadgeVariant {
  switch (status) {
    case 'Live':
      return 'success';
    case 'Preparing':
      return 'warning';
    case 'Upcoming':
      return 'info';
    default:
      return 'neutral';
  }
}

function getSeverityRank(severity: string): number {
  switch (severity) {
    case 'critical':
      return 0;
    case 'high':
      return 1;
    case 'warning':
    case 'medium':
      return 2;
    default:
      return 3;
  }
}

function getSeverityVariant(severity: string): BadgeVariant {
  switch (severity) {
    case 'critical':
    case 'high':
      return 'danger';
    case 'warning':
    case 'medium':
      return 'warning';
    default:
      return 'info';
  }
}

function getSessionStatusBadge(status: string): { variant: BadgeVariant; label: string } {
  switch (status) {
    case 'live':
      return { variant: 'success', label: 'Live' };
    case 'delayed':
      return { variant: 'warning', label: 'Delayed' };
    case 'completed':
      return { variant: 'neutral', label: 'Completed' };
    case 'cancelled':
      return { variant: 'danger', label: 'Cancelled' };
    default:
      return { variant: 'info', label: 'Upcoming' };
  }
}

type AttentionItem =
  | {
      kind: 'incident';
      id: string;
      severity: string;
      title: string;
      location: string;
      assignee: string;
      statusLabel: string;
      reportedAt: string;
      recommendation: string;
      targetTab: 'operations';
      incident: Incident;
    }
  | {
      kind: 'conflict';
      id: string;
      severity: string;
      title: string;
      location: string;
      assignee: string;
      statusLabel: string;
      reportedAt: string;
      recommendation: string;
      targetTab: 'schedule' | 'operations';
      conflict: EventConflict;
    };

export interface OverviewScreenProps {
  onOpenQrShare?: (project: Project) => void;
}

export function OverviewScreen({ onOpenQrShare }: OverviewScreenProps = {}) {
  const {
    selectedProjectId,
    setSelectedProjectId,
    getVisibleProjectsForUser,
    tasks,
    incidents,
    proposals,
    conflicts,
    activityLogs,
    setActiveTab,
    setActiveApprovalTask,
    approveProposal,
    rejectProposal,
    approveTask,
  } = useEchoFrame();

  const auth = useOptionalAuth();
  const visibleProjects = useMemo(
    () => getVisibleProjectsForUser(auth?.user?.id),
    [getVisibleProjectsForUser, auth?.user?.id]
  );

  const { toast } = useToast();
  const [activityFilter, setActivityFilter] = useState<'all' | 'incidents' | 'schedule' | 'approvals'>('all');

  const activeProject = useMemo(
    () => visibleProjects.find((p) => p.id === selectedProjectId) || visibleProjects[0],
    [visibleProjects, selectedProjectId]
  );

  const lifecycleStatus = deriveEventLifecycleStatus(activeProject);
  const isDemo = isDemoProject(activeProject);
  const sessionStats = useMemo(() => getSessionBreakdown(activeProject), [activeProject]);
  const hallStats = useMemo(() => getHallBreakdown(activeProject), [activeProject]);
  const openIncidents = useMemo(
    () => getOpenIncidents(incidents, activeProject?.id),
    [incidents, activeProject?.id]
  );
  const criticalIncidents = useMemo(
    () => getCriticalIncidents(incidents, activeProject?.id),
    [incidents, activeProject?.id]
  );
  const pendingApprovals = useMemo(
    () => getPendingApprovals(tasks, proposals, activeProject?.id),
    [tasks, proposals, activeProject?.id]
  );
  const overdueTasks = useMemo(
    () => getOverdueTasks(tasks, activeProject?.id),
    [tasks, activeProject?.id]
  );
  const activeTasks = useMemo(
    () => getActiveTasks(tasks, activeProject?.id),
    [tasks, activeProject?.id]
  );
  const volunteerStats = useMemo(() => getVolunteerAvailability(activeProject), [activeProject]);
  const eventHealth = useMemo(
    () => computeEventHealth(activeProject, tasks, incidents, conflicts),
    [activeProject, tasks, incidents, conflicts]
  );

  const attentionItems = useMemo<AttentionItem[]>(() => {
    const mappedIncidents: AttentionItem[] = openIncidents.map((inc) => ({
      kind: 'incident',
      id: inc.id,
      severity: inc.severity,
      title: inc.title,
      location: inc.location,
      assignee: inc.responsiblePersonName || 'Unassigned',
      statusLabel: inc.status.replace('_', ' '),
      reportedAt: inc.createdAt,
      recommendation: inc.deadline
        ? `Target resolution by ${inc.deadline}`
        : inc.description,
      targetTab: 'operations',
      incident: inc,
    }));

    const mappedConflicts: AttentionItem[] = conflicts.map((c) => ({
      kind: 'conflict',
      id: c.id,
      severity: c.severity,
      title: c.title,
      location: c.affectedEntityNames.slice(0, 2).join(' · ') || 'Schedule',
      assignee: c.type.replace('_', ' '),
      statusLabel: 'Detected Conflict',
      reportedAt: 'Live check',
      recommendation: c.suggestedFix || c.description,
      targetTab:
        c.type === 'vendor_conflict' || c.type === 'dependency_blocked'
          ? 'operations'
          : 'schedule',
      conflict: c,
    }));

    return [...mappedIncidents, ...mappedConflicts].sort(
      (a, b) => getSeverityRank(a.severity) - getSeverityRank(b.severity)
    );
  }, [openIncidents, conflicts]);

  const conflictBySessionId = useMemo(() => {
    const map = new Map<string, EventConflict[]>();
    for (const c of conflicts) {
      for (const sid of c.affectedSessionIds || []) {
        const list = map.get(sid) || [];
        list.push(c);
        map.set(sid, list);
      }
    }
    return map;
  }, [conflicts]);

  const filteredActivityLogs = useMemo(() => {
    return activityLogs
      .filter((log) => !activeProject || !log.projectId || log.projectId === activeProject.id)
      .filter((log) => {
        if (activityFilter === 'incidents') {
          return log.type === 'incident_updated' || log.type === 'alert';
        }
        if (activityFilter === 'schedule') {
          return log.type === 'schedule_updated' || log.type === 'announcement_played';
        }
        if (activityFilter === 'approvals') {
          return log.type.includes('approval');
        }
        return true;
      })
      .slice(0, 14);
  }, [activityLogs, activeProject, activityFilter]);

  if (!activeProject) {
    return (
      <EmptyState
        title="No events configured"
        description="Create an event or launch the AI Event Operator to set up your workspace."
        action={
          <Button variant="primary" onClick={() => setActiveTab('operator')}>
            Open AI Event Operator
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Section A: Event Header */}
      <Card padding="md">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant={getLifecycleVariant(lifecycleStatus)} size="sm" dot>
                {lifecycleStatus}
              </Badge>
              {isDemo && (
                <Badge variant="info" size="sm">
                  Demo Event
                </Badge>
              )}
              <Badge variant={eventHealth.tone} size="sm">
                {eventHealth.label} ({eventHealth.score}/100)
              </Badge>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
              <h2
                className="text-xl font-semibold tracking-tight leading-snug"
                style={{ color: 'var(--text-primary)' }}
              >
                {activeProject.title}
              </h2>
              <Select
                value={activeProject.id}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                aria-label="Switch active event"
                containerClassName="sm:w-64 flex-shrink-0"
                className="h-8 text-xs"
              >
                {visibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </Select>
            </div>

            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
                {activeProject.date}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
                {activeProject.locationOrPlatform}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Radio className="h-3.5 w-3.5" />}
              onClick={() => setActiveTab('stage-host')}
            >
              Launch AI Host
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<QrCode className="h-3.5 w-3.5" />}
              onClick={() => {
                if (onOpenQrShare) {
                  onOpenQrShare(activeProject);
                } else {
                  window.open(
                    `/event/${encodeURIComponent(activeProject.id)}`,
                    '_blank',
                    'noopener,noreferrer'
                  );
                }
              }}
            >
              Public Link / QR
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Mic2 className="h-3.5 w-3.5" />}
              onClick={() => setActiveTab('voice-inbox')}
            >
              Open Voice Inbox
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<AlertOctagon className="h-3.5 w-3.5" />}
              onClick={() => setActiveTab('operations')}
            >
              Report Incident
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              onClick={() => setActiveTab('operator')}
            >
              AI Operator
            </Button>
          </div>
        </div>
      </Card>

      {/* Section B: Operational Summary (6 compact KpiCards via selectors.ts) */}
      <section aria-label="Operational summary">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <KpiCard
            label="Active Sessions"
            value={sessionStats.live}
            subtitle={`${sessionStats.upcoming} upcoming · ${sessionStats.delayed} delayed`}
            status={sessionStats.live > 0 ? 'success' : 'neutral'}
            icon={<Clock className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('schedule')}
          />
          <KpiCard
            label="Active Halls"
            value={`${hallStats.operational}/${hallStats.total}`}
            subtitle={`${hallStats.totalCapacity.toLocaleString()} capacity`}
            status={hallStats.issue > 0 ? 'danger' : 'success'}
            icon={<Building2 className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('schedule')}
          />
          <KpiCard
            label="Open Incidents"
            value={openIncidents.length}
            subtitle={`${criticalIncidents.length} critical`}
            status={
              criticalIncidents.length > 0
                ? 'danger'
                : openIncidents.length > 0
                ? 'warning'
                : 'success'
            }
            icon={<AlertOctagon className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('operations')}
          />
          <KpiCard
            label="Pending Approvals"
            value={pendingApprovals.total}
            subtitle={`${pendingApprovals.proposals.length} proposals · ${pendingApprovals.tasks.length} tasks`}
            status={pendingApprovals.total > 0 ? 'warning' : 'success'}
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('operations')}
          />
          <KpiCard
            label="Overdue Tasks"
            value={overdueTasks.length}
            subtitle={`${activeTasks.length} active tasks`}
            status={overdueTasks.length > 0 ? 'danger' : 'neutral'}
            icon={<Activity className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('operations')}
          />
          <KpiCard
            label="Team Availability"
            value={`${volunteerStats.available}/${volunteerStats.total}`}
            subtitle={`${volunteerStats.busy} busy · ${volunteerStats.offDuty} off duty`}
            status={volunteerStats.available > 0 ? 'info' : 'warning'}
            icon={<Users className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('team-vendors')}
          />
        </div>
      </section>

      {/* Section B2: Event Autopilot Briefing */}
      <AutopilotBriefing project={activeProject} onNavigateTab={setActiveTab} />

      {/* Section C: Needs Attention (most prominent operational section) */}
      <Card
        padding="md"
        style={{
          borderColor:
            attentionItems.some((item) => item.severity === 'critical')
              ? 'var(--status-danger-border)'
              : attentionItems.length > 0
              ? 'var(--status-warning-border)'
              : 'var(--border-default)',
        }}
      >
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-3"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px]"
              style={{
                background: 'var(--bg-surface-2)',
                color: 'var(--status-warning)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-hidden="true"
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3
                className="text-sm font-semibold leading-snug"
                style={{ color: 'var(--text-primary)' }}
              >
                Needs Attention
              </h3>
              <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Open operational incidents and detected schedule or resource conflicts, prioritized by severity.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <Badge variant={attentionItems.length > 0 ? 'warning' : 'success'} size="sm">
              {attentionItems.length} active item{attentionItems.length === 1 ? '' : 's'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setActiveTab('operations')}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Operations
            </Button>
          </div>
        </div>
        <CardContent>
          {attentionItems.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" style={{ color: 'var(--status-success)' }} />}
              title="No active incidents or conflicts"
              description="All monitored halls, speaker assignments, vendor deliveries, and task dependencies are clear."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {attentionItems.map((item) => (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={getSeverityVariant(item.severity)} size="sm" dot>
                        {item.severity.toUpperCase()}
                      </Badge>
                      <Badge variant="neutral" size="sm">
                        {item.kind === 'incident' ? 'Incident' : 'Conflict'}
                      </Badge>
                      <span
                        className="text-sm font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>Location: {item.location}</span>
                      <span>Owner: {item.assignee}</span>
                      <span>Status: {item.statusLabel}</span>
                      <span>Reported: {item.reportedAt}</span>
                    </div>

                    <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                      Recommended action: {item.recommendation}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveTab(item.targetTab)}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      {item.targetTab === 'schedule' ? 'Open Schedule' : 'Inspect in Operations'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sections D & E: Live Schedule + Approvals */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Section D: Live Schedule */}
        <Card padding="md">
          <CardHeader
            title="Live Schedule"
            subtitle={`${sessionStats.live} live · ${sessionStats.upcoming} upcoming · ${sessionStats.delayed} delayed · ${sessionStats.completed} completed`}
            icon={<Clock className="h-4 w-4" />}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab('schedule')}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Schedule &amp; Halls
              </Button>
            }
          />
          <CardContent>
            {sessionStats.items.length === 0 ? (
              <EmptyState
                title="No sessions scheduled"
                description="Add sessions in Schedule & Halls or launch an event plan from the AI Operator."
                action={
                  <Button variant="secondary" size="sm" onClick={() => setActiveTab('schedule')}>
                    Open Schedule &amp; Halls
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {sessionStats.items.map((session) => {
                  const statusMeta = getSessionStatusBadge(session.status);
                  const sessionConflicts = conflictBySessionId.get(session.id) || [];

                  return (
                    <div
                      key={session.id}
                      className="rounded-[10px] p-3 space-y-1.5"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: `1px solid ${
                          sessionConflicts.length > 0
                            ? 'var(--status-warning-border)'
                            : 'var(--border-subtle)'
                        }`,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="text-xs font-mono font-semibold"
                              style={{ color: 'var(--accent)' }}
                            >
                              {session.time}
                              {session.endTime ? ` – ${session.endTime}` : ''}
                            </span>
                            {session.day && (
                              <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                                {session.day}
                              </span>
                            )}
                          </div>
                          <h4
                            className="text-[13px] font-semibold mt-0.5"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {session.title}
                          </h4>
                        </div>
                        <StatusIndicator
                          status={statusMeta.variant}
                          label={statusMeta.label}
                          pulse={session.status === 'live'}
                          className="flex-shrink-0"
                        />
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>Hall: {session.stage}</span>
                        <span>Speaker: {session.speaker}</span>
                        <span>{session.durationMinutes} min</span>
                      </div>

                      {sessionConflicts.length > 0 && (
                        <div
                          className="mt-1.5 flex items-start gap-2 rounded-[8px] px-2.5 py-2 text-xs"
                          style={{
                            background: 'var(--status-warning-bg)',
                            border: '1px solid var(--status-warning-border)',
                            color: 'var(--status-warning)',
                          }}
                        >
                          <GitBranch className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <span className="font-semibold">{sessionConflicts[0].title}: </span>
                            <span style={{ color: 'var(--text-primary)' }}>
                              {sessionConflicts[0].suggestedFix || sessionConflicts[0].description}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section E: Approvals */}
        <Card padding="md">
          <CardHeader
            title="Approvals Queue"
            subtitle="Human-in-the-loop operational proposals and gated agent actions awaiting sign-off."
            icon={<ShieldAlert className="h-4 w-4" />}
            action={
              <Badge variant={pendingApprovals.total > 0 ? 'warning' : 'success'} size="sm">
                {pendingApprovals.total} pending
              </Badge>
            }
          />
          <CardContent>
            {pendingApprovals.total === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" style={{ color: 'var(--status-success)' }} />}
                title="Approvals queue is clear"
                description="All staged voice proposals and agent action requests have been reviewed."
              />
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {pendingApprovals.proposals.map((proposal) => {
                  const scheduleCount = proposal.proposedScheduleUpdates?.length || 0;
                  const taskCount = proposal.proposedTasks?.length || 0;
                  const hasIncident = Boolean(proposal.proposedIncident?.title);
                  const hasAnnouncement = Boolean(proposal.proposedAnnouncement?.script);

                  return (
                    <div
                      key={proposal.id}
                      className="rounded-[10px] p-3.5 space-y-2.5"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--status-warning-border)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="warning" size="sm">
                              Operational Proposal
                            </Badge>
                            {proposal.detectedConflicts.length > 0 && (
                              <Badge variant="danger" size="sm">
                                {proposal.detectedConflicts.length} conflict
                                {proposal.detectedConflicts.length > 1 ? 's' : ''}
                              </Badge>
                            )}
                          </div>
                          <p
                            className="mt-1 text-[13px] font-semibold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {proposal.sourceInstruction}
                          </p>
                        </div>
                      </div>

                      <div className="text-xs space-y-1" style={{ color: 'var(--text-secondary)' }}>
                        <div>
                          <strong>Expected impact:</strong> {scheduleCount} schedule update(s),{' '}
                          {taskCount} task(s)
                          {hasIncident ? ', 1 incident' : ''}
                          {hasAnnouncement ? ', 1 stage announcement' : ''}.
                        </div>
                        {proposal.proposedScheduleUpdates?.[0]?.reason && (
                          <div>
                            <strong>Reason:</strong> {proposal.proposedScheduleUpdates[0].reason}
                          </div>
                        )}
                        {proposal.sourceTranscript && (
                          <div
                            className="rounded-[6px] px-2.5 py-1.5 text-[11px] font-mono"
                            style={{
                              background: 'var(--bg-surface-1)',
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            Transcript evidence: &ldquo;{proposal.sourceTranscript}&rdquo;
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<Check className="h-3.5 w-3.5" />}
                          onClick={() => {
                            approveProposal(proposal.id);
                            toast({
                              title: 'Proposal approved',
                              description: 'Event schedule, tasks, and stage queue updated.',
                              variant: 'success',
                            });
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<X className="h-3.5 w-3.5" />}
                          onClick={() => {
                            rejectProposal(proposal.id, 'Rejected from Overview');
                            toast({
                              title: 'Proposal rejected',
                              description: 'No changes were applied to the event state.',
                              variant: 'warning',
                            });
                          }}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveTab('voice-inbox')}
                        >
                          Inspect in Voice Inbox
                        </Button>
                      </div>
                    </div>
                  );
                })}

                {pendingApprovals.tasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-[10px] p-3.5 space-y-2.5"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant={
                              task.priority === 'critical' || task.priority === 'high'
                                ? 'danger'
                                : 'warning'
                            }
                            size="sm"
                          >
                            {task.priority.toUpperCase()}
                          </Badge>
                          <Badge variant="neutral" size="sm">
                            Task Approval
                          </Badge>
                          {task.hall && (
                            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                              {task.hall}
                            </span>
                          )}
                        </div>
                        <h4
                          className="mt-1 text-[13px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {task.title}
                        </h4>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {task.description}
                    </p>

                    {task.actionPayload?.messageContent && (
                      <div
                        className="rounded-[6px] px-2.5 py-1.5 text-[11px]"
                        style={{
                          background: 'var(--bg-surface-1)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <strong>Payload:</strong> {task.actionPayload.messageContent}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Check className="h-3.5 w-3.5" />}
                        onClick={() => void approveTask(task.id)}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActiveApprovalTask(task)}
                      >
                        Review &amp; Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section F: Recent Activity */}
      <Card padding="md">
        <CardHeader
          title="Recent Activity"
          subtitle="Chronological operational log of incident updates, schedule changes, approvals, and PA broadcasts."
          icon={<Activity className="h-4 w-4" />}
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'incidents', label: 'Incidents' },
                  { id: 'schedule', label: 'Schedule & PA' },
                  { id: 'approvals', label: 'Approvals' },
                ] as const
              ).map((f) => (
                <Button
                  key={f.id}
                  variant={activityFilter === f.id ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setActivityFilter(f.id)}
                >
                  {f.label}
                </Button>
              ))}
            </div>
          }
        />
        <CardContent>
          {filteredActivityLogs.length === 0 ? (
            <EmptyState
              title="No matching activity logs"
              description="Operational updates for this event will appear here in chronological order."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] max-h-[340px] overflow-y-auto">
              {filteredActivityLogs.map((log) => (
                <div key={log.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {log.agentName}
                      </span>
                      {log.projectTitle && (
                        <Badge variant="neutral" size="sm">
                          {log.projectTitle}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {log.message}
                    </p>
                    {log.details && (
                      <p className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                        {log.details}
                      </p>
                    )}
                  </div>
                  <span
                    className="text-[11px] whitespace-nowrap flex-shrink-0"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    {log.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
