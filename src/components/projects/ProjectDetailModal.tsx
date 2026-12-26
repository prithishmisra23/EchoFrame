'use client';

import React, { useMemo, useState } from 'react';
import { Project, EventSpeaker, PodcastGuest, AgendaItem } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { detectEventConflicts } from '@/lib/conflict-engine';
import {
  X,
  Calendar,
  Headphones,
  Clock,
  Users,
  Sparkles,
  Megaphone,
  Mic,
  AlertTriangle,
  Building2,
  GitBranch,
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

  const isEvent = project.type === 'event';
  const [activeTab, setActiveTabLocal] = useState<'roster' | 'agenda' | 'halls' | 'team'>('roster');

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors p-1"
          title="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Modal Header */}
        <div
          className="p-6"
          style={{
            background: 'var(--bg-surface-2)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span
              className="badge"
              style={{
                fontSize: '10px',
                background: isEvent ? 'var(--accent-subtle)' : 'rgba(168, 85, 247, 0.1)',
                borderColor: isEvent ? 'var(--accent-border)' : 'rgba(168, 85, 247, 0.25)',
                color: isEvent ? 'var(--accent)' : '#d8b4fe',
              }}
            >
              {isEvent ? <Calendar className="h-3 w-3 mr-1 inline" /> : <Headphones className="h-3 w-3 mr-1 inline" />}
              {isEvent ? 'Event Operation' : 'Podcast Production'}
            </span>
            <span className="text-caption font-mono text-zinc-400">• {project.date}</span>
            {projectConflicts.length > 0 && (
              <span className="badge badge-warning" style={{ fontSize: '9px' }}>
                <AlertTriangle className="h-2.5 w-2.5" />
                {projectConflicts.length} Live Conflict{projectConflicts.length > 1 ? 's' : ''}
              </span>
            )}
          </div>

          <h2 className="text-subheading" style={{ fontSize: '1.25rem', fontWeight: 600 }}>
            {project.title}
          </h2>
          <p className="mt-1 text-caption max-w-2xl leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {project.description}
          </p>

          {/* Quick Metrics Bar */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            <div
              className="rounded-lg p-2"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Completion</div>
              <div className="font-semibold mt-0.5" style={{ color: 'var(--accent)' }}>
                {project.metrics.progressPercent}%
              </div>
            </div>
            <div
              className="rounded-lg p-2"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Tasks Handled</div>
              <div className="font-semibold text-white mt-0.5">
                {project.metrics.tasksCompleted}/{project.metrics.tasksTotal}
              </div>
            </div>
            <div
              className="rounded-lg p-2"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                {isEvent ? 'Attendees' : 'Guests'}
              </div>
              <div className="font-semibold text-white mt-0.5">
                {isEvent
                  ? (project.attendees?.length || project.metrics.registeredAttendeesCount || 0).toLocaleString()
                  : project.guests?.length || 0}
              </div>
            </div>
            <div
              className="rounded-lg p-2"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Live Conflicts</div>
              <div
                className="font-semibold mt-0.5"
                style={{ color: projectConflicts.length > 0 ? '#fbbf24' : 'var(--accent)' }}
              >
                {projectConflicts.length}
              </div>
            </div>
          </div>

          {/* Live Conflicts Banner for this Project */}
          {projectConflicts.length > 0 && (
            <div
              className="mt-4 rounded-lg p-3 space-y-2"
              style={{
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.28)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Live Conflicts Affecting {project.title}</span>
                </div>
                <button
                  onClick={() => {
                    setSelectedProjectId(project.id);
                    setActiveTab('command');
                    onClose();
                  }}
                  className="text-[11px] font-medium hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Resolve in Voice Command →
                </button>
              </div>
              <div className="space-y-1">
                {projectConflicts.map((c) => (
                  <div key={c.id} className="text-[11px] text-zinc-200 flex items-start gap-2">
                    <span
                      className={`badge flex-shrink-0 ${c.severity === 'critical' ? 'badge-error' : 'badge-warning'}`}
                      style={{ fontSize: '9px' }}
                    >
                      {c.severity.toUpperCase()}
                    </span>
                    <div>
                      <span className="font-semibold">{c.title}:</span>{' '}
                      <span className="text-zinc-300">{c.description}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Tab Navigation */}
        <div
          className="flex px-6 gap-2 text-xs overflow-x-auto"
          style={{
            background: 'var(--bg-surface-0)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <button
            onClick={() => setActiveTabLocal('roster')}
            className="py-2.5 px-3 font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            style={{
              borderColor: activeTab === 'roster' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'roster' ? 'var(--accent)' : 'var(--text-tertiary)',
            }}
          >
            <Users className="h-3.5 w-3.5" />
            <span>
              {isEvent
                ? `Speakers (${project.speakers?.length || 0})`
                : `Podcast Guests (${project.guests?.length || 0})`}
            </span>
          </button>

          {isEvent && (
            <button
              onClick={() => setActiveTabLocal('agenda')}
              className="py-2.5 px-3 font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              style={{
                borderColor: activeTab === 'agenda' ? 'var(--accent)' : 'transparent',
                color: activeTab === 'agenda' ? 'var(--accent)' : 'var(--text-tertiary)',
              }}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Run-of-Show Agenda ({project.agenda?.length || 0})</span>
            </button>
          )}

          {isEvent && (
            <button
              onClick={() => setActiveTabLocal('halls')}
              className="py-2.5 px-3 font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              style={{
                borderColor: activeTab === 'halls' ? 'var(--accent)' : 'transparent',
                color: activeTab === 'halls' ? 'var(--accent)' : 'var(--text-tertiary)',
              }}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Halls &amp; Venue ({halls.length})</span>
            </button>
          )}

          <button
            onClick={() => setActiveTabLocal('team')}
            className="py-2.5 px-3 font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            style={{
              borderColor: activeTab === 'team' ? 'var(--accent)' : 'transparent',
              color: activeTab === 'team' ? 'var(--accent)' : 'var(--text-tertiary)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Assigned Agents ({assignedAgents.length})</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Tab 1: Speakers or Guests Roster */}
          {activeTab === 'roster' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                  {isEvent
                    ? 'Speaker Status, Delay Tracking & Briefing Directory'
                    : 'Talent Guest Roster'}
                </span>

                <button
                  onClick={() => onOpenVoiceCampaign(project)}
                  className="btn-secondary flex items-center gap-1.5 text-xs"
                  style={{ padding: '5px 12px' }}
                >
                  <Megaphone className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Open Briefing Dispatcher</span>
                </button>
              </div>

              <div
                className="divide-y rounded-lg overflow-hidden"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {isEvent ? (
                  project.speakers?.map((spk) => (
                    <div
                      key={spk.id}
                      className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-semibold text-white">{spk.name}</h4>
                          <span
                            className={`badge ${
                              spk.status === 'confirmed'
                                ? 'badge-accent'
                                : spk.status === 'unavailable' || spk.status === 'declined'
                                ? 'badge-error'
                                : 'badge-warning'
                            }`}
                            style={{ fontSize: '9px' }}
                          >
                            {spk.status.toUpperCase()}
                            {spk.status === 'delayed' && spk.delayMinutes ? ` (+${spk.delayMinutes}m)` : ''}
                          </span>
                        </div>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {spk.title} • {spk.company}
                        </p>
                        <p className="text-[11px] mt-1" style={{ color: 'var(--text-tertiary)' }}>
                          Session: <span className="text-zinc-200 font-medium">&ldquo;{spk.sessionTitle}&rdquo;</span> ({spk.stage} • {spk.timeSlot})
                        </p>
                        {spk.lastAgentContact && (
                          <div className="mt-1 text-[10px] font-mono" style={{ color: 'var(--accent)' }}>
                            {spk.lastAgentContact}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={spk.status}
                          onChange={(e) =>
                            handleSpeakerStatusChange(spk, e.target.value as EventSpeaker['status'])
                          }
                          aria-label={`Status for ${spk.name}`}
                          className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-100 focus:outline-none"
                          style={{
                            background: 'var(--bg-surface-2)',
                            border: '1px solid var(--border-default)',
                          }}
                        >
                          {SPEAKER_STATUSES.map((st) => (
                            <option key={st} value={st} className="bg-zinc-900">
                              {st.toUpperCase()}
                            </option>
                          ))}
                        </select>

                        {spk.status === 'delayed' && (
                          <input
                            type="number"
                            min={5}
                            step={5}
                            value={spk.delayMinutes || 15}
                            onChange={(e) =>
                              handleSpeakerDelayChange(spk, Number(e.target.value) || 15)
                            }
                            aria-label={`Delay minutes for ${spk.name}`}
                            className="w-16 rounded-md px-2 py-1 text-[11px] font-mono text-amber-300 focus:outline-none"
                            style={{
                              background: 'var(--bg-surface-2)',
                              border: '1px solid rgba(245, 158, 11, 0.35)',
                            }}
                            title="Delay in minutes"
                          />
                        )}

                        <button
                          onClick={() => handleStageBriefingTask(spk)}
                          className="btn-secondary flex items-center gap-1.5"
                          style={{ padding: '5px 10px', fontSize: '11px' }}
                        >
                          <Megaphone className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                          <span>Stage Briefing</span>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  project.guests?.map((gst) => (
                    <div
                      key={gst.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-semibold text-white">{gst.name}</h4>
                          <span
                            className="badge"
                            style={{
                              fontSize: '9px',
                              background: 'rgba(168, 85, 247, 0.1)',
                              borderColor: 'rgba(168, 85, 247, 0.25)',
                              color: '#d8b4fe',
                            }}
                          >
                            Episode {gst.episodeNumber}
                          </span>
                        </div>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {gst.role}
                        </p>
                        <p className="text-[11px] mt-1" style={{ color: 'var(--text-tertiary)' }}>
                          Topic: <span className="text-white font-medium">{gst.topic}</span>
                        </p>
                        <div className="text-[10px] text-zinc-500 mt-0.5">
                          Recording: {gst.recordingDate}
                        </div>
                      </div>

                      <button
                        onClick={() => handleStageBriefingTask(gst)}
                        className="btn-secondary self-start sm:self-auto flex items-center gap-1.5"
                        style={{ padding: '5px 12px', fontSize: '11px' }}
                      >
                        <Megaphone className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                        <span>Prep Briefing</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Agenda Run of Show */}
          {activeTab === 'agenda' && isEvent && (
            <div className="space-y-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                Auditorium Schedule — Manage Session Status &amp; Hall Assignment
              </div>

              <div
                className="divide-y rounded-lg overflow-hidden"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {project.agenda?.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="font-mono text-xs font-semibold w-20 flex-shrink-0" style={{ color: 'var(--accent)' }}>
                        {item.time}
                        {item.day && (
                          <div className="text-[9px] text-zinc-500 font-normal">{item.day}</div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <h4 className="text-xs font-medium text-white">{item.title}</h4>
                        <p className="text-caption mt-0.5 truncate">
                          {item.speaker} • {item.durationMinutes} min
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      <select
                        value={item.stage}
                        onChange={(e) => handleAgendaHallChange(item, e.target.value)}
                        aria-label={`Hall for ${item.title}`}
                        className="rounded-md px-2 py-1 text-[11px] text-zinc-200 focus:outline-none max-w-[170px]"
                        style={{
                          background: 'var(--bg-surface-2)',
                          border: '1px solid var(--border-default)',
                        }}
                      >
                        {stageOptions.map((st) => (
                          <option key={st} value={st} className="bg-zinc-900">
                            {st}
                          </option>
                        ))}
                      </select>

                      <select
                        value={item.status}
                        onChange={(e) =>
                          handleAgendaStatusChange(item, e.target.value as AgendaItem['status'])
                        }
                        aria-label={`Status for ${item.title}`}
                        className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-100 focus:outline-none"
                        style={{
                          background: 'var(--bg-surface-2)',
                          border: '1px solid var(--border-default)',
                        }}
                      >
                        {AGENDA_STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-zinc-900">
                            {st.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 3: Halls & Venue */}
          {activeTab === 'halls' && isEvent && (
            <div className="space-y-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                Venue Halls &amp; A/V Readiness
              </div>

              {halls.length === 0 ? (
                <div className="p-6 text-center text-caption rounded-lg" style={{ background: 'var(--bg-surface-0)', border: '1px solid var(--border-subtle)' }}>
                  No halls configured for this event yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {halls.map((hall) => (
                    <div
                      key={hall.id}
                      className="rounded-lg p-3.5 space-y-2"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-white">{hall.name}</h4>
                        <span
                          className={`badge ${
                            hall.status === 'operational'
                              ? 'badge-accent'
                              : hall.status === 'issue'
                              ? 'badge-error'
                              : 'badge-warning'
                          }`}
                          style={{ fontSize: '9px' }}
                        >
                          {hall.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Zone: {hall.zone} • Capacity: {hall.capacity.toLocaleString()}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {hall.avEquipment.map((eq) => (
                          <span key={eq} className="badge badge-neutral" style={{ fontSize: '9px' }}>
                            {eq}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Assigned Agents Team */}
          {activeTab === 'team' && (
            <div className="space-y-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                Assigned Team of Specialized AI Agents
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {assignedAgents.map((agent) => (
                  <div
                    key={agent.id}
                    className="p-3 rounded-lg flex items-center justify-between gap-3"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl">{agent.avatar}</span>
                      <div>
                        <div className="text-xs font-medium text-white">{agent.name}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                          {agent.title} • {agent.voiceConfig.language || 'en-IN'}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => onTestVoiceAgent(agent.id)}
                      className="btn-secondary p-1.5"
                      title="Test Sarvam Voice Persona"
                    >
                      <Mic className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex items-center justify-between px-6 py-3.5"
          style={{
            background: 'var(--bg-surface-2)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <button
            onClick={() => {
              setSelectedProjectId(project.id);
              setActiveTab('operations');
              onClose();
            }}
            className="text-caption hover:underline font-medium"
            style={{ color: 'var(--accent)' }}
          >
            Open Live Operations for this project →
          </button>

          <button
            onClick={onClose}
            className="btn-secondary"
            style={{ padding: '6px 14px', fontSize: '11px' }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
