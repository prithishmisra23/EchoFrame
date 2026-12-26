'use client';

import React, { useMemo, useState } from 'react';
import { Project, EventSpeaker, PodcastGuest, AgendaItem } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { detectEventConflicts } from '@/lib/conflict-engine';
import { deriveEventLifecycleStatus, isDemoProject } from '@/lib/selectors';
import {
  Badge,
  BadgeVariant,
  Button,
  Dialog,
  EmptyState,
  Input,
  Select,
  StatusIndicator,
  Tabs,
  useToast,
} from '@/components/ui';
import {
  Building2,
  Calendar,
  Clock,
  GitBranch,
  Headphones,
  Megaphone,
  Mic,
  Sparkles,
  Users,
} from 'lucide-react';

interface ProjectDetailModalProps {
  project: Project;
  onClose: () => void;
  onOpenVoiceCampaign: (project: Project) => void;
  onTestVoiceAgent: (agentId: string) => void;
}

const SPEAKER_STATUSES: EventSpeaker['status'][] = [
  'confirmed',
  'pending',
  'delayed',
  'unavailable',
  'declined',
];

const AGENDA_STATUSES: AgendaItem['status'][] = [
  'upcoming',
  'live',
  'completed',
  'delayed',
  'cancelled',
];

function getSpeakerVariant(status: EventSpeaker['status']): BadgeVariant {
  switch (status) {
    case 'confirmed':
      return 'success';
    case 'unavailable':
    case 'declined':
      return 'danger';
    default:
      return 'warning';
  }
}

export function ProjectDetailModal({
  project,
  onClose,
  onOpenVoiceCampaign,
  onTestVoiceAgent,
}: ProjectDetailModalProps) {
  const {
    agents,
    tasks,
    incidents,
    createTask,
    updateSpeaker,
    updateAgendaItem,
    setActiveApprovalTask,
    setSelectedProjectId,
    setActiveTab,
    addActivityLog,
  } = useEchoFrame();

  const { toast } = useToast();
  const isEvent = project.type === 'event';
  const [activeTab, setActiveTabLocal] = useState<'roster' | 'agenda' | 'halls' | 'team'>('roster');

  const lifecycleStatus = deriveEventLifecycleStatus(project);
  const isDemo = isDemoProject(project);
  const assignedAgents = agents.filter((a) => project.assignedAgentIds.includes(a.id));
  const projectConflicts = useMemo(
    () => detectEventConflicts(project, tasks, incidents),
    [project, tasks, incidents]
  );

  const halls = useMemo(() => project.halls || [], [project.halls]);
  const stageOptions = useMemo(() => {
    const names = new Set<string>();
    halls.forEach((h) => names.add(h.name));
    (project.agenda || []).forEach((a) => {
      if (a.stage) names.add(a.stage);
    });
    return Array.from(names);
  }, [halls, project.agenda]);

  const handleSpeakerStatusChange = (speaker: EventSpeaker, nextStatus: EventSpeaker['status']) => {
    const updated: EventSpeaker = {
      ...speaker,
      status: nextStatus,
      delayMinutes: nextStatus === 'delayed' ? speaker.delayMinutes || 15 : undefined,
      lastAgentContact: `Status updated to ${nextStatus.toUpperCase()} by Event Director.`,
    };
    updateSpeaker(project.id, updated);
    addActivityLog({
      agentId: 'agent-aria',
      agentName: 'Aria Vance',
      agentRole: 'speaker_coordination',
      domain: 'event',
      projectId: project.id,
      projectTitle: project.title,
      type: 'schedule_updated',
      message: `Speaker ${speaker.name} status updated to ${nextStatus.toUpperCase()}.`,
    });
    toast({
      title: 'Speaker status updated',
      description: `${speaker.name} marked ${nextStatus}.`,
      variant: 'info',
    });
  };

  const handleSpeakerDelayChange = (speaker: EventSpeaker, minutes: number) => {
    updateSpeaker(project.id, {
      ...speaker,
      status: 'delayed',
      delayMinutes: Math.max(5, minutes),
    });
  };

  const handleAgendaStatusChange = (item: AgendaItem, nextStatus: AgendaItem['status']) => {
    updateAgendaItem(project.id, { ...item, status: nextStatus });
    addActivityLog({
      agentId: 'agent-chronos',
      agentName: 'Chronos Webb',
      agentRole: 'scheduling_agenda',
      domain: 'event',
      projectId: project.id,
      projectTitle: project.title,
      type: 'schedule_updated',
      message: `Session "${item.title}" status updated to ${nextStatus.toUpperCase()}.`,
    });
  };

  const handleAgendaHallChange = (item: AgendaItem, stageName: string) => {
    const matchedHall = halls.find((h) => h.name === stageName);
    updateAgendaItem(project.id, {
      ...item,
      stage: stageName,
      hallId: matchedHall?.id || item.hallId,
    });
  };

  const handleStageBriefingTask = (contact: EventSpeaker | PodcastGuest) => {
    const agent =
      assignedAgents.find((a) => a.role.includes(isEvent ? 'speaker' : 'guest')) ||
      assignedAgents[0] ||
      agents[0];

    const task = createTask({
      projectId: project.id,
      projectTitle: project.title,
      assignedAgentId: agent.id,
      title: `Prepare Sarvam Briefing: ${contact.name}`,
      description: `Generate multilingual Sarvam briefing packet and schedule confirmation for ${contact.name}.`,
      priority: 'high',
      status: 'awaiting_approval',
      requiresApproval: true,
      actionPayload: {
        actionType: 'notification_prep',
        recipient: contact.name,
        subject: `${project.title} — Briefing & Schedule Check`,
        messageContent: `Hello ${contact.name}, this is ${agent.name} coordinating on behalf of ${project.title}. Confirming your stage readiness and session timing.`,
      },
    });

    onClose();
    setSelectedProjectId(project.id);
    setActiveTab('operations');
    setActiveApprovalTask(task);
  };

  const tabItems = [
    {
      id: 'roster',
      label: isEvent
        ? `Speakers (${project.speakers?.length || 0})`
        : `Podcast Guests (${project.guests?.length || 0})`,
      icon: <Users className="h-3.5 w-3.5" />,
    },
    ...(isEvent
      ? [
          {
            id: 'agenda',
            label: `Agenda (${project.agenda?.length || 0})`,
            icon: <Clock className="h-3.5 w-3.5" />,
          },
          {
            id: 'halls',
            label: `Halls & Venue (${halls.length})`,
            icon: <Building2 className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    {
      id: 'team',
      label: `Assigned Agents (${assignedAgents.length})`,
      icon: <Sparkles className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={project.title}
      description={project.description}
      footer={
        <div className="flex w-full items-center justify-between gap-2 flex-wrap">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedProjectId(project.id);
              setActiveTab('operations');
              onClose();
            }}
          >
            Open Live Operations →
          </Button>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Status & Metadata Strip */}
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="accent" size="sm">
            {isEvent ? <Calendar className="h-3 w-3" /> : <Headphones className="h-3 w-3" />}
            <span>{isEvent ? 'Event Operation' : 'Podcast Production'}</span>
          </Badge>
          <Badge variant="neutral" size="sm">
            {lifecycleStatus}
          </Badge>
          {isDemo && (
            <Badge variant="info" size="sm">
              Demo
            </Badge>
          )}
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {project.date} · {project.locationOrPlatform}
          </span>
          {projectConflicts.length > 0 && (
            <Badge variant="warning" size="sm">
              {projectConflicts.length} Live Conflict{projectConflicts.length > 1 ? 's' : ''}
            </Badge>
          )}
        </div>

        {/* Metrics Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Completion
            </div>
            <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--accent)' }}>
              {project.metrics.progressPercent}%
            </div>
          </div>
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Tasks Handled
            </div>
            <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {project.metrics.tasksCompleted}/{project.metrics.tasksTotal}
            </div>
          </div>
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              {isEvent ? 'Attendees' : 'Guests'}
            </div>
            <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {isEvent
                ? (project.attendees?.length || project.metrics.registeredAttendeesCount || 0).toLocaleString()
                : project.guests?.length || 0}
            </div>
          </div>
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Live Conflicts
            </div>
            <div
              className="text-sm font-semibold mt-0.5"
              style={{
                color: projectConflicts.length > 0 ? 'var(--status-warning)' : 'var(--status-success)',
              }}
            >
              {projectConflicts.length}
            </div>
          </div>
        </div>

        {/* Live Conflicts Callout */}
        {projectConflicts.length > 0 && (
          <div
            className="rounded-[10px] p-3 space-y-2"
            style={{
              background: 'var(--status-warning-bg)',
              border: '1px solid var(--status-warning-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: 'var(--status-warning)' }}
              >
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Conflicts Affecting {project.title}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedProjectId(project.id);
                  setActiveTab('voice-inbox');
                  onClose();
                }}
              >
                Resolve in Voice Inbox →
              </Button>
            </div>
            <div className="space-y-1">
              {projectConflicts.map((c) => (
                <div key={c.id} className="text-xs flex items-start gap-2">
                  <Badge
                    variant={c.severity === 'critical' ? 'danger' : 'warning'}
                    size="sm"
                    className="flex-shrink-0"
                  >
                    {c.severity.toUpperCase()}
                  </Badge>
                  <div style={{ color: 'var(--text-primary)' }}>
                    <span className="font-semibold">{c.title}:</span>{' '}
                    <span style={{ color: 'var(--text-secondary)' }}>{c.description}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tabs */}
        <Tabs
          items={tabItems}
          value={activeTab}
          onChange={(id) => setActiveTabLocal(id as typeof activeTab)}
          ariaLabel="Event details sections"
        />

        {/* Tab 1: Roster */}
        {activeTab === 'roster' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                {isEvent
                  ? 'Speaker Status, Delay Tracking & Briefing Directory'
                  : 'Talent Guest Roster'}
              </span>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Megaphone className="h-3.5 w-3.5" />}
                onClick={() => onOpenVoiceCampaign(project)}
              >
                Open Briefing Dispatcher
              </Button>
            </div>

            <div
              className="divide-y divide-[var(--border-subtle)] rounded-[10px] overflow-hidden"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {isEvent ? (
                project.speakers?.map((spk) => (
                  <div
                    key={spk.id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {spk.name}
                        </h4>
                        <Badge variant={getSpeakerVariant(spk.status)} size="sm">
                          {spk.status.toUpperCase()}
                          {spk.status === 'delayed' && spk.delayMinutes
                            ? ` (+${spk.delayMinutes}m)`
                            : ''}
                        </Badge>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {spk.title} · {spk.company}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        Session:{' '}
                        <span style={{ color: 'var(--text-primary)' }} className="font-medium">
                          &ldquo;{spk.sessionTitle}&rdquo;
                        </span>{' '}
                        ({spk.stage} · {spk.timeSlot})
                      </p>
                      {spk.lastAgentContact && (
                        <div className="text-[11px] font-mono" style={{ color: 'var(--accent)' }}>
                          {spk.lastAgentContact}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={spk.status}
                        onChange={(e) =>
                          handleSpeakerStatusChange(spk, e.target.value as EventSpeaker['status'])
                        }
                        aria-label={`Status for ${spk.name}`}
                        className="h-8 text-xs"
                      >
                        {SPEAKER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st.toUpperCase()}
                          </option>
                        ))}
                      </Select>

                      {spk.status === 'delayed' && (
                        <Input
                          type="number"
                          min={5}
                          step={5}
                          value={spk.delayMinutes || 15}
                          onChange={(e) =>
                            handleSpeakerDelayChange(spk, Number(e.target.value) || 15)
                          }
                          aria-label={`Delay minutes for ${spk.name}`}
                          className="h-8 w-20 text-xs font-mono"
                          title="Delay in minutes"
                        />
                      )}

                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Megaphone className="h-3 w-3" />}
                        onClick={() => handleStageBriefingTask(spk)}
                      >
                        Stage Briefing
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                project.guests?.map((gst) => (
                  <div
                    key={gst.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {gst.name}
                        </h4>
                        <Badge variant="accent" size="sm">
                          Episode {gst.episodeNumber}
                        </Badge>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {gst.role}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        Topic:{' '}
                        <span style={{ color: 'var(--text-primary)' }} className="font-medium">
                          {gst.topic}
                        </span>
                      </p>
                      <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                        Recording: {gst.recordingDate}
                      </div>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Megaphone className="h-3 w-3" />}
                      onClick={() => handleStageBriefingTask(gst)}
                    >
                      Prep Briefing
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Agenda */}
        {activeTab === 'agenda' && isEvent && (
          <div className="space-y-3">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Auditorium Schedule — Manage Session Status &amp; Hall Assignment
            </div>

            <div
              className="divide-y divide-[var(--border-subtle)] rounded-[10px] overflow-hidden"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {project.agenda?.map((item) => (
                <div
                  key={item.id}
                  className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="font-mono text-xs font-semibold w-20 flex-shrink-0"
                      style={{ color: 'var(--accent)' }}
                    >
                      {item.time}
                      {item.day && (
                        <div className="text-[11px] font-normal" style={{ color: 'var(--text-tertiary)' }}>
                          {item.day}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </h4>
                      <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                        {item.speaker} · {item.durationMinutes} min
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <Select
                      value={item.stage}
                      onChange={(e) => handleAgendaHallChange(item, e.target.value)}
                      aria-label={`Hall for ${item.title}`}
                      className="h-8 text-xs max-w-[180px]"
                    >
                      {stageOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>

                    <Select
                      value={item.status}
                      onChange={(e) =>
                        handleAgendaStatusChange(item, e.target.value as AgendaItem['status'])
                      }
                      aria-label={`Status for ${item.title}`}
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
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Halls */}
        {activeTab === 'halls' && isEvent && (
          <div className="space-y-3">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Venue Halls &amp; A/V Readiness
            </div>

            {halls.length === 0 ? (
              <EmptyState
                title="No halls configured"
                description="No halls have been assigned to this event yet."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {halls.map((hall) => (
                  <div
                    key={hall.id}
                    className="rounded-[10px] p-3.5 space-y-2"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {hall.name}
                      </h4>
                      <StatusIndicator
                        status={
                          hall.status === 'operational'
                            ? 'success'
                            : hall.status === 'issue'
                            ? 'danger'
                            : 'warning'
                        }
                        label={hall.status.toUpperCase()}
                      />
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Zone: {hall.zone} · Capacity: {hall.capacity.toLocaleString()}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {hall.avEquipment.map((eq) => (
                        <Badge key={eq} variant="neutral" size="sm">
                          {eq}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Assigned Agents */}
        {activeTab === 'team' && (
          <div className="space-y-3">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Assigned AI Agent Profiles
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {assignedAgents.map((agent) => (
                <div
                  key={agent.id}
                  className="p-3 rounded-[10px] flex items-center justify-between gap-3"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl flex-shrink-0">{agent.avatar}</span>
                    <div className="min-w-0">
                      <div
                        className="text-xs font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {agent.name}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                        {agent.title} · {agent.voiceConfig.language || 'en-IN'}
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onTestVoiceAgent(agent.id)}
                    aria-label={`Preview voice for ${agent.name}`}
                    leftIcon={<Mic className="h-3.5 w-3.5" />}
                  >
                    Voice
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
