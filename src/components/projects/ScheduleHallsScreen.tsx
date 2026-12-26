'use client';

import React, { useMemo, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { AgendaItem, EventConflict, EventSpeaker } from '@/lib/types';
import {
  getHallBreakdown,
  getSessionBreakdown,
  getSpeakerBreakdown,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  useToast,
} from '@/components/ui';
import {
  ArrowRight,
  Building2,
  Clock,
  GitBranch,
  List,
  Mic2,
  Users,
} from 'lucide-react';

const AGENDA_STATUSES: AgendaItem['status'][] = [
  'upcoming',
  'live',
  'delayed',
  'completed',
  'cancelled',
];

const SPEAKER_STATUSES: EventSpeaker['status'][] = [
  'confirmed',
  'pending',
  'delayed',
  'unavailable',
  'declined',
];

function getHallStatusMeta(status: string): { variant: BadgeVariant; label: string } {
  switch (status) {
    case 'operational':
      return { variant: 'success', label: 'Operational' };
    case 'issue':
      return { variant: 'danger', label: 'Issue' };
    case 'maintenance':
      return { variant: 'warning', label: 'Maintenance' };
    default:
      return { variant: 'neutral', label: 'Standby' };
  }
}

function getSessionStatusMeta(status: AgendaItem['status']): { variant: BadgeVariant; label: string } {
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

function getSpeakerStatusMeta(status: EventSpeaker['status']): BadgeVariant {
  switch (status) {
    case 'confirmed':
      return 'success';
    case 'delayed':
    case 'pending':
      return 'warning';
    case 'unavailable':
    case 'declined':
      return 'danger';
  }
}

export function ScheduleHallsScreen() {
  const {
    projects,
    selectedProjectId,
    setSelectedProjectId,
    conflicts,
    updateAgendaItem,
    updateSpeaker,
    setActiveTab,
    addActivityLog,
  } = useEchoFrame();

  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [hallFilter, setHallFilter] = useState<string>('all');
  const [dayFilter, setDayFilter] = useState<string>('all');

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0],
    [projects, selectedProjectId]
  );

  const sessionStats = useMemo(() => getSessionBreakdown(activeProject), [activeProject]);
  const hallStats = useMemo(() => getHallBreakdown(activeProject), [activeProject]);
  const speakerStats = useMemo(() => getSpeakerBreakdown(activeProject), [activeProject]);

  const dayOptions = useMemo(() => {
    const set = new Set<string>();
    sessionStats.items.forEach((item) => {
      if (item.day) set.add(item.day);
    });
    return Array.from(set);
  }, [sessionStats.items]);

  const filteredSessions = useMemo(() => {
    return sessionStats.items.filter((item) => {
      if (hallFilter !== 'all' && item.stage !== hallFilter && item.hallId !== hallFilter) {
        return false;
      }
      if (dayFilter !== 'all' && (item.day || 'Day 1') !== dayFilter) {
        return false;
      }
      return true;
    });
  }, [sessionStats.items, hallFilter, dayFilter]);

  const conflictBySessionId = useMemo(() => {
    const map = new Map<string, EventConflict[]>();
    for (const conflict of conflicts) {
      for (const sid of conflict.affectedSessionIds || []) {
        const list = map.get(sid) || [];
        list.push(conflict);
        map.set(sid, list);
      }
    }
    return map;
  }, [conflicts]);

  const handleSessionStatusChange = (item: AgendaItem, nextStatus: AgendaItem['status']) => {
    if (!activeProject) return;
    updateAgendaItem(activeProject.id, { ...item, status: nextStatus });
    addActivityLog({
      agentId: 'agent-chronos',
      agentName: 'Chronos Webb',
      agentRole: 'scheduling_agenda',
      domain: activeProject.type,
      projectId: activeProject.id,
      projectTitle: activeProject.title,
      type: 'schedule_updated',
      message: `Session "${item.title}" changed to ${nextStatus.toUpperCase()}.`,
    });
    toast({
      title: 'Session updated',
      description: `${item.title} is now ${nextStatus}.`,
      variant: 'info',
    });
  };

  const handleSpeakerStatusChange = (
    speaker: EventSpeaker,
    nextStatus: EventSpeaker['status']
  ) => {
    if (!activeProject) return;
    updateSpeaker(activeProject.id, {
      ...speaker,
      status: nextStatus,
      delayMinutes: nextStatus === 'delayed' ? speaker.delayMinutes || 15 : undefined,
      lastAgentContact: `Status updated to ${nextStatus.toUpperCase()} in Schedule & Halls.`,
    });
    toast({
      title: 'Speaker status updated',
      description: `${speaker.name} marked ${nextStatus}.`,
      variant: 'info',
    });
  };

  if (!activeProject) {
    return (
      <EmptyState
        title="No active event"
        description="Select or create an event to manage its schedule, halls, and speakers."
        action={
          <Button variant="primary" size="sm" onClick={() => setActiveTab('events')}>
            Browse Events
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2
            className="text-lg font-semibold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Schedule &amp; Halls
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Run-of-show timeline, hall A/V readiness, speaker confirmations, and live conflict diagnostics for {activeProject.title}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={activeProject.id}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            aria-label="Select event for schedule"
            className="h-8 text-xs"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Mic2 className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('voice-inbox')}
          >
            Voice Inbox
          </Button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Sessions"
          value={sessionStats.total}
          subtitle={`${sessionStats.live} live · ${sessionStats.delayed} delayed`}
          status={sessionStats.delayed > 0 ? 'warning' : 'info'}
          icon={<Clock className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Halls Operational"
          value={`${hallStats.operational}/${hallStats.total}`}
          subtitle={`${hallStats.totalCapacity.toLocaleString()} seats`}
          status={hallStats.issue > 0 ? 'danger' : 'success'}
          icon={<Building2 className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Speakers Confirmed"
          value={`${speakerStats.confirmed}/${speakerStats.total}`}
          subtitle={`${speakerStats.delayed} delayed · ${speakerStats.unavailable + speakerStats.declined} unavailable`}
          status={
            speakerStats.unavailable + speakerStats.declined > 0
              ? 'danger'
              : speakerStats.delayed > 0
              ? 'warning'
              : 'success'
          }
          icon={<Users className="h-3.5 w-3.5" />}
        />
        <KpiCard
          label="Detected Conflicts"
          value={conflicts.length}
          subtitle="From live conflict engine"
          status={conflicts.length > 0 ? 'danger' : 'success'}
          icon={<GitBranch className="h-3.5 w-3.5" />}
          onClick={() => setActiveTab('operations')}
        />
      </div>

      {/* Detected Conflicts Callout */}
      {conflicts.length > 0 && (
        <Card
          padding="md"
          style={{ borderColor: 'var(--status-warning-border)' }}
        >
          <CardHeader
            title={`Schedule & Resource Conflicts (${conflicts.length})`}
            subtitle="Deterministic conflicts detected across sessions, speakers, halls, vendors, and tasks."
            icon={<GitBranch className="h-4 w-4" style={{ color: 'var(--status-warning)' }} />}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveTab('operations')}
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  Open Operations &amp; Proposals
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setActiveTab('voice-inbox')}
                >
                  Propose Fix via Voice Inbox
                </Button>
              </div>
            }
          />
          <CardContent>
            <div className="space-y-2">
              {conflicts.map((conflict) => (
                <div
                  key={conflict.id}
                  className="rounded-[10px] p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        variant={conflict.severity === 'critical' ? 'danger' : 'warning'}
                        size="sm"
                        dot
                      >
                        {conflict.severity.toUpperCase()}
                      </Badge>
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {conflict.title}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {conflict.description}
                    </p>
                    {conflict.suggestedFix && (
                      <p className="text-xs" style={{ color: 'var(--accent)' }}>
                        Suggested fix: {conflict.suggestedFix}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Run-of-Show Section with Timeline / Agenda Table Toggle */}
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 mb-4" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Run-of-Show Schedule ({filteredSessions.length})
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Switch between chronological timeline and compact agenda table.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dayOptions.length > 0 && (
              <Select
                value={dayFilter}
                onChange={(e) => setDayFilter(e.target.value)}
                aria-label="Filter by day"
                className="h-8 text-xs"
              >
                <option value="all">All Days</option>
                {dayOptions.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </Select>
            )}

            <Select
              value={hallFilter}
              onChange={(e) => setHallFilter(e.target.value)}
              aria-label="Filter by hall"
              className="h-8 text-xs"
            >
              <option value="all">All Halls</option>
              {hallStats.items.map((hall) => (
                <option key={hall.id} value={hall.name}>
                  {hall.name}
                </option>
              ))}
            </Select>

            <Tabs
              variant="segmented"
              size="sm"
              ariaLabel="Schedule view mode"
              value={viewMode}
              onChange={(val) => setViewMode(val as 'timeline' | 'table')}
              items={[
                { id: 'timeline', label: 'Timeline', icon: <Clock className="h-3.5 w-3.5" /> },
                { id: 'table', label: 'Agenda Table', icon: <List className="h-3.5 w-3.5" /> },
              ]}
            />
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <EmptyState
            title="No sessions match the selected filters"
            description="Adjust the day or hall filter to view scheduled sessions."
          />
        ) : viewMode === 'timeline' ? (
          <div className="space-y-3">
            {filteredSessions.map((session) => {
              const statusMeta = getSessionStatusMeta(session.status);
              const sessionConflicts = conflictBySessionId.get(session.id) || [];

              return (
                <div
                  key={session.id}
                  className="rounded-[10px] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: `1px solid ${
                      sessionConflicts.length > 0
                        ? 'var(--status-warning-border)'
                        : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-24 flex-shrink-0">
                      <div
                        className="text-xs font-mono font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        {session.time}
                      </div>
                      {session.endTime && (
                        <div className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                          to {session.endTime}
                        </div>
                      )}
                      {session.day && (
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                          {session.day}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4
                          className="text-[13px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {session.title}
                        </h4>
                        <StatusIndicator
                          status={statusMeta.variant}
                          label={statusMeta.label}
                          pulse={session.status === 'live'}
                        />
                        {sessionConflicts.length > 0 && (
                          <Badge variant="warning" size="sm">
                            {sessionConflicts.length} Conflict
                            {sessionConflicts.length > 1 ? 's' : ''}
                          </Badge>
                        )}
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>Hall: {session.stage}</span>
                        <span>Speaker: {session.speaker}</span>
                        <span>Duration: {session.durationMinutes} min</span>
                        {session.track && <span>Track: {session.track}</span>}
                      </div>

                      {sessionConflicts.map((c) => (
                        <p
                          key={c.id}
                          className="text-xs"
                          style={{ color: 'var(--status-warning)' }}
                        >
                          {c.title}: {c.suggestedFix || c.description}
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Select
                      value={session.status}
                      onChange={(e) =>
                        handleSessionStatusChange(
                          session,
                          e.target.value as AgendaItem['status']
                        )
                      }
                      aria-label={`Status for ${session.title}`}
                      className="h-8 text-xs"
                    >
                      {AGENDA_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.toUpperCase()}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Session</TableHead>
                <TableHead>Hall</TableHead>
                <TableHead>Speaker</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSessions.map((session) => {
                const sessionConflicts = conflictBySessionId.get(session.id) || [];
                const statusMeta = getSessionStatusMeta(session.status);

                return (
                  <TableRow key={session.id}>
                    <TableCell className="font-mono text-xs whitespace-nowrap">
                      <div>{session.time}</div>
                      {session.day && (
                        <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {session.day}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-xs" style={{ color: 'var(--text-primary)' }}>
                        {session.title}
                      </div>
                      {sessionConflicts.length > 0 && (
                        <div className="mt-1">
                          <Badge variant="warning" size="sm">
                            {sessionConflicts[0].title}
                          </Badge>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{session.stage}</TableCell>
                    <TableCell className="text-xs">{session.speaker}</TableCell>
                    <TableCell className="text-xs tabular-nums whitespace-nowrap">
                      {session.durationMinutes} min
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <StatusIndicator status={statusMeta.variant} label={statusMeta.label} />
                        <Select
                          value={session.status}
                          onChange={(e) =>
                            handleSessionStatusChange(
                              session,
                              e.target.value as AgendaItem['status']
                            )
                          }
                          aria-label={`Update status for ${session.title}`}
                          className="h-7 text-[11px]"
                        >
                          {AGENDA_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st.toUpperCase()}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* Halls & Speakers Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Halls Cards */}
        <Card padding="md">
          <CardHeader
            title={`Halls & Venues (${hallStats.total})`}
            subtitle="Capacity, venue zone, A/V equipment inventory, and current operational readiness."
            icon={<Building2 className="h-4 w-4" />}
          />
          <CardContent>
            {hallStats.items.length === 0 ? (
              <EmptyState
                title="No halls configured"
                description="Add venue halls to monitor capacity and A/V equipment."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {hallStats.items.map((hall) => {
                  const statusMeta = getHallStatusMeta(hall.status);
                  return (
                    <div
                      key={hall.id}
                      className="rounded-[10px] p-3.5 space-y-2.5"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4
                          className="text-[13px] font-semibold leading-snug"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {hall.name}
                        </h4>
                        <StatusIndicator
                          status={statusMeta.variant}
                          label={statusMeta.label}
                          className="flex-shrink-0"
                        />
                      </div>

                      <div className="text-xs space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                        <div>Zone: {hall.zone}</div>
                        <div>Capacity: {hall.capacity.toLocaleString()} seats</div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {hall.avEquipment.map((eq) => (
                          <Badge key={eq} variant="neutral" size="sm">
                            {eq}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Speaker Assignments & Statuses */}
        <Card padding="md">
          <CardHeader
            title={`Speaker Assignments (${speakerStats.total})`}
            subtitle="Stage slot assignments, confirmation status, and delay tracking."
            icon={<Users className="h-4 w-4" />}
          />
          <CardContent>
            {speakerStats.items.length === 0 ? (
              <EmptyState
                title="No speakers assigned"
                description="Assign speakers to this event to track stage readiness and confirmations."
              />
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {speakerStats.items.map((speaker) => (
                  <div
                    key={speaker.id}
                    className="rounded-[10px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-[13px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {speaker.name}
                        </span>
                        <Badge variant={getSpeakerStatusMeta(speaker.status)} size="sm" dot>
                          {speaker.status.toUpperCase()}
                          {speaker.status === 'delayed' && speaker.delayMinutes
                            ? ` (+${speaker.delayMinutes}m)`
                            : ''}
                        </Badge>
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {speaker.title} · {speaker.company}
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        {speaker.sessionTitle} ({speaker.stage} · {speaker.timeSlot})
                      </div>
                    </div>

                    <Select
                      value={speaker.status}
                      onChange={(e) =>
                        handleSpeakerStatusChange(
                          speaker,
                          e.target.value as EventSpeaker['status']
                        )
                      }
                      aria-label={`Confirmation status for ${speaker.name}`}
                      className="h-8 text-xs sm:w-36"
                    >
                      {SPEAKER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st.toUpperCase()}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
