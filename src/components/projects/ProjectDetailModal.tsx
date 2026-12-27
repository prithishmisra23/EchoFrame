'use client';

import React, { useMemo, useState } from 'react';
import {
  AgendaItem,
  EventFaq,
  EventHall,
  EventSpeaker,
  EventSponsor,
  PodcastGuest,
  Project,
} from '@/lib/types';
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
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Award,
  Building2,
  Calendar,
  Clock,
  GitBranch,
  Headphones,
  Megaphone,
  Mic,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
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
    addSpeaker,
    updateSpeaker,
    addAgendaItem,
    updateAgendaItem,
    updateProject,
    setActiveApprovalTask,
    setSelectedProjectId,
    setActiveTab,
    addActivityLog,
  } = useEchoFrame();

  const { toast } = useToast();
  const isEvent = project.type === 'event';
  const [activeTab, setActiveTabLocal] = useState<
    'roster' | 'agenda' | 'halls' | 'context' | 'team'
  >('roster');

  // Add/Edit Speaker state
  const [showAddSpeaker, setShowAddSpeaker] = useState(false);
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [spkName, setSpkName] = useState('');
  const [spkTitle, setSpkTitle] = useState('');
  const [spkCompany, setSpkCompany] = useState('');
  const [spkBio, setSpkBio] = useState('');
  const [spkEmail, setSpkEmail] = useState('');
  const [spkPhone, setSpkPhone] = useState('');
  const [spkSessionTitle, setSpkSessionTitle] = useState('');
  const [spkTimeSlot, setSpkTimeSlot] = useState('Day 1 · 10:00 AM');
  const [spkStage, setSpkStage] = useState(project.halls?.[0]?.name || 'Main Auditorium');
  const [spkStatus, setSpkStatus] = useState<EventSpeaker['status']>('confirmed');

  // Add/Edit Session state
  const [showAddSession, setShowAddSession] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sesTitle, setSesTitle] = useState('');
  const [sesSpeaker, setSesSpeaker] = useState('');
  const [sesDay, setSesDay] = useState('Day 1');
  const [sesTime, setSesTime] = useState('10:00 AM');
  const [sesEndTime, setSesEndTime] = useState('10:45 AM');
  const [sesStage, setSesStage] = useState(project.halls?.[0]?.name || 'Main Auditorium');
  const [sesDuration, setSesDuration] = useState('45');
  const [sesTrack, setSesTrack] = useState('Keynote');
  const [sesStatus, setSesStatus] = useState<AgendaItem['status']>('upcoming');

  // Add/Edit Hall state
  const [showAddHall, setShowAddHall] = useState(false);
  const [editingHallId, setEditingHallId] = useState<string | null>(null);
  const [hallName, setHallName] = useState('');
  const [hallZone, setHallZone] = useState('');
  const [hallCapacity, setHallCapacity] = useState('300');
  const [hallAv, setHallAv] = useState('Projector, PA System');
  const [hallStatus, setHallStatus] = useState<EventHall['status']>('operational');

  // Sponsors, Policies, FAQs state
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorTier, setSponsorTier] = useState<EventSponsor['tier']>('gold');
  const [sponsorBooth, setSponsorBooth] = useState('');
  const [sponsorDesc, setSponsorDesc] = useState('');
  const [editingSponsorId, setEditingSponsorId] = useState<string | null>(null);

  const [policyText, setPolicyText] = useState('');
  const [editingPolicyIdx, setEditingPolicyIdx] = useState<number | null>(null);

  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqCategory, setFaqCategory] = useState<EventFaq['category']>('venue');
  const [editingFaqIdx, setEditingFaqIdx] = useState<number | null>(null);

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

  const resetSpeakerForm = () => {
    setShowAddSpeaker(false);
    setEditingSpeakerId(null);
    setSpkName('');
    setSpkTitle('');
    setSpkCompany('');
    setSpkBio('');
    setSpkEmail('');
    setSpkPhone('');
    setSpkSessionTitle('');
    setSpkTimeSlot('Day 1 · 10:00 AM');
    setSpkStage(halls[0]?.name || 'Main Auditorium');
    setSpkStatus('confirmed');
  };

  const handleSaveSpeaker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spkName.trim()) return;

    if (editingSpeakerId) {
      const existing = (project.speakers || []).find((s) => s.id === editingSpeakerId);
      if (existing) {
        updateSpeaker(project.id, {
          ...existing,
          name: spkName.trim(),
          title: spkTitle.trim() || 'Speaker',
          company: spkCompany.trim() || 'Independent',
          bio: spkBio.trim() || undefined,
          email: spkEmail.trim(),
          phone: spkPhone.trim(),
          sessionTitle: spkSessionTitle.trim() || existing.sessionTitle,
          timeSlot: spkTimeSlot.trim() || existing.timeSlot,
          stage: spkStage,
          status: spkStatus,
        });
        toast({ title: 'Speaker updated', description: spkName.trim(), variant: 'success' });
      }
    } else {
      addSpeaker(project.id, {
        name: spkName.trim(),
        title: spkTitle.trim() || 'Speaker',
        company: spkCompany.trim() || 'Independent',
        bio: spkBio.trim() || undefined,
        email: spkEmail.trim(),
        phone: spkPhone.trim(),
        sessionTitle: spkSessionTitle.trim() || 'Featured Session',
        timeSlot: spkTimeSlot.trim() || 'Day 1 · 10:00 AM',
        stage: spkStage,
        status: spkStatus,
      });
      toast({ title: 'Speaker added', description: spkName.trim(), variant: 'success' });
    }
    resetSpeakerForm();
  };

  const startEditSpeaker = (spk: EventSpeaker) => {
    setEditingSpeakerId(spk.id);
    setShowAddSpeaker(true);
    setSpkName(spk.name);
    setSpkTitle(spk.title);
    setSpkCompany(spk.company);
    setSpkBio(spk.bio || '');
    setSpkEmail(spk.email);
    setSpkPhone(spk.phone);
    setSpkSessionTitle(spk.sessionTitle);
    setSpkTimeSlot(spk.timeSlot);
    setSpkStage(spk.stage);
    setSpkStatus(spk.status);
  };

  const handleDeleteSpeaker = (speakerId: string) => {
    const nextSpeakers = (project.speakers || []).filter((s) => s.id !== speakerId);
    updateProject({
      ...project,
      speakers: nextSpeakers,
      metrics: {
        ...project.metrics,
        speakersOrGuestsCount: nextSpeakers.length,
      },
    });
    toast({ title: 'Speaker removed', variant: 'info' });
  };

  const resetSessionForm = () => {
    setShowAddSession(false);
    setEditingSessionId(null);
    setSesTitle('');
    setSesSpeaker('');
    setSesDay('Day 1');
    setSesTime('10:00 AM');
    setSesEndTime('10:45 AM');
    setSesStage(halls[0]?.name || 'Main Auditorium');
    setSesDuration('45');
    setSesTrack('Keynote');
    setSesStatus('upcoming');
  };

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesTitle.trim()) return;
    const matchedHall = halls.find((h) => h.name === sesStage);

    if (editingSessionId) {
      const existing = (project.agenda || []).find((a) => a.id === editingSessionId);
      if (existing) {
        updateAgendaItem(project.id, {
          ...existing,
          title: sesTitle.trim(),
          speaker: sesSpeaker.trim() || 'TBA',
          day: sesDay.trim() || undefined,
          time: sesTime.trim() || existing.time,
          endTime: sesEndTime.trim() || undefined,
          stage: sesStage,
          hallId: matchedHall?.id || existing.hallId,
          durationMinutes: Math.max(10, Number(sesDuration) || 45),
          track: sesTrack.trim() || undefined,
          status: sesStatus,
        });
        toast({ title: 'Session updated', description: sesTitle.trim(), variant: 'success' });
      }
    } else {
      addAgendaItem(project.id, {
        title: sesTitle.trim(),
        speaker: sesSpeaker.trim() || 'TBA',
        day: sesDay.trim() || 'Day 1',
        time: sesTime.trim() || '10:00 AM',
        endTime: sesEndTime.trim() || undefined,
        stage: sesStage,
        hallId: matchedHall?.id,
        durationMinutes: Math.max(10, Number(sesDuration) || 45),
        track: sesTrack.trim() || undefined,
        status: sesStatus,
      });
      toast({ title: 'Session added', description: sesTitle.trim(), variant: 'success' });
    }
    resetSessionForm();
  };

  const startEditSession = (item: AgendaItem) => {
    setEditingSessionId(item.id);
    setShowAddSession(true);
    setSesTitle(item.title);
    setSesSpeaker(item.speaker);
    setSesDay(item.day || 'Day 1');
    setSesTime(item.time);
    setSesEndTime(item.endTime || '');
    setSesStage(item.stage);
    setSesDuration(String(item.durationMinutes || 45));
    setSesTrack(item.track || '');
    setSesStatus(item.status);
  };

  const handleDeleteSession = (sessionId: string) => {
    updateProject({
      ...project,
      agenda: (project.agenda || []).filter((a) => a.id !== sessionId),
    });
    toast({ title: 'Session removed', variant: 'info' });
  };

  const resetHallForm = () => {
    setShowAddHall(false);
    setEditingHallId(null);
    setHallName('');
    setHallZone('');
    setHallCapacity('300');
    setHallAv('Projector, PA System');
    setHallStatus('operational');
  };

  const handleSaveHall = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hallName.trim()) return;
    const avList = hallAv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingHallId) {
      updateProject({
        ...project,
        halls: halls.map((h) =>
          h.id === editingHallId
            ? {
                ...h,
                name: hallName.trim(),
                zone: hallZone.trim() || 'Main Venue',
                capacity: Math.max(10, Number(hallCapacity) || 200),
                avEquipment: avList.length > 0 ? avList : ['PA System'],
                status: hallStatus,
              }
            : h
        ),
      });
      toast({ title: 'Hall updated', description: hallName.trim(), variant: 'success' });
    } else {
      const nextHall: EventHall = {
        id: `hall-${Date.now().toString(36)}`,
        name: hallName.trim(),
        zone: hallZone.trim() || 'Main Venue',
        capacity: Math.max(10, Number(hallCapacity) || 200),
        avEquipment: avList.length > 0 ? avList : ['PA System'],
        status: hallStatus,
      };
      updateProject({
        ...project,
        halls: [...halls, nextHall],
      });
      toast({ title: 'Hall added', description: hallName.trim(), variant: 'success' });
    }
    resetHallForm();
  };

  const startEditHall = (hall: EventHall) => {
    setEditingHallId(hall.id);
    setShowAddHall(true);
    setHallName(hall.name);
    setHallZone(hall.zone);
    setHallCapacity(String(hall.capacity));
    setHallAv(hall.avEquipment.join(', '));
    setHallStatus(hall.status);
  };

  const handleDeleteHall = (hallId: string) => {
    updateProject({
      ...project,
      halls: halls.filter((h) => h.id !== hallId),
    });
    toast({ title: 'Hall removed', variant: 'info' });
  };

  const handleSaveSponsor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorName.trim()) return;
    const current = project.sponsors || [];
    if (editingSponsorId) {
      updateProject({
        ...project,
        sponsors: current.map((s) =>
          s.id === editingSponsorId
            ? {
                ...s,
                name: sponsorName.trim(),
                tier: sponsorTier,
                boothLocation: sponsorBooth.trim() || undefined,
                description: sponsorDesc.trim() || undefined,
              }
            : s
        ),
      });
      toast({ title: 'Sponsor updated', variant: 'success' });
    } else {
      updateProject({
        ...project,
        sponsors: [
          ...current,
          {
            id: `spon-${Date.now().toString(36)}`,
            name: sponsorName.trim(),
            tier: sponsorTier,
            boothLocation: sponsorBooth.trim() || undefined,
            description: sponsorDesc.trim() || undefined,
          },
        ],
      });
      toast({ title: 'Sponsor added', variant: 'success' });
    }
    setSponsorName('');
    setSponsorTier('gold');
    setSponsorBooth('');
    setSponsorDesc('');
    setEditingSponsorId(null);
  };

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyText.trim()) return;
    const current = project.policies || [];
    if (editingPolicyIdx !== null) {
      updateProject({
        ...project,
        policies: current.map((p, idx) => (idx === editingPolicyIdx ? policyText.trim() : p)),
      });
      toast({ title: 'Policy updated', variant: 'success' });
    } else {
      updateProject({
        ...project,
        policies: [...current, policyText.trim()],
      });
      toast({ title: 'Policy added', variant: 'success' });
    }
    setPolicyText('');
    setEditingPolicyIdx(null);
  };

  const handleSaveFaq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqQuestion.trim() || !faqAnswer.trim()) return;
    const current = project.faqs || [];
    const entry: EventFaq = {
      question: faqQuestion.trim(),
      answer: faqAnswer.trim(),
      category: faqCategory,
    };
    if (editingFaqIdx !== null) {
      updateProject({
        ...project,
        faqs: current.map((f, idx) => (idx === editingFaqIdx ? entry : f)),
      });
      toast({ title: 'FAQ updated', variant: 'success' });
    } else {
      updateProject({
        ...project,
        faqs: [...current, entry],
      });
      toast({ title: 'FAQ added', variant: 'success' });
    }
    setFaqQuestion('');
    setFaqAnswer('');
    setFaqCategory('venue');
    setEditingFaqIdx(null);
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
          {
            id: 'context',
            label: `Sponsors, Policies & FAQs`,
            icon: <Award className="h-3.5 w-3.5" />,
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
                  ? 'Speaker Status, Bio, Delay Tracking & Briefing Directory'
                  : 'Talent Guest Roster'}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {isEvent && (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => {
                      if (showAddSpeaker) {
                        resetSpeakerForm();
                      } else {
                        setShowAddSpeaker(true);
                      }
                    }}
                  >
                    {showAddSpeaker ? 'Cancel' : 'Add Speaker'}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Megaphone className="h-3.5 w-3.5" />}
                  onClick={() => onOpenVoiceCampaign(project)}
                >
                  Open Briefing Dispatcher
                </Button>
              </div>
            </div>

            {isEvent && showAddSpeaker && (
              <form
                onSubmit={handleSaveSpeaker}
                className="rounded-[10px] p-3.5 space-y-3"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {editingSpeakerId ? 'Edit Speaker' : 'Add New Speaker'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    required
                    placeholder="Full name"
                    value={spkName}
                    onChange={(e) => setSpkName(e.target.value)}
                  />
                  <Input
                    placeholder="Title / Role"
                    value={spkTitle}
                    onChange={(e) => setSpkTitle(e.target.value)}
                  />
                  <Input
                    placeholder="Organization"
                    value={spkCompany}
                    onChange={(e) => setSpkCompany(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <Input
                    placeholder="Session title"
                    value={spkSessionTitle}
                    onChange={(e) => setSpkSessionTitle(e.target.value)}
                  />
                  <Input
                    placeholder="Time slot"
                    value={spkTimeSlot}
                    onChange={(e) => setSpkTimeSlot(e.target.value)}
                  />
                  <Select value={spkStage} onChange={(e) => setSpkStage(e.target.value)}>
                    {stageOptions.length > 0 ? (
                      stageOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))
                    ) : (
                      <option value="Main Auditorium">Main Auditorium</option>
                    )}
                  </Select>
                  <Select
                    value={spkStatus}
                    onChange={(e) => setSpkStatus(e.target.value as EventSpeaker['status'])}
                  >
                    {SPEAKER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.toUpperCase()}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    placeholder="Email"
                    value={spkEmail}
                    onChange={(e) => setSpkEmail(e.target.value)}
                  />
                  <Input
                    placeholder="Phone"
                    value={spkPhone}
                    onChange={(e) => setSpkPhone(e.target.value)}
                  />
                </div>
                <Textarea
                  rows={2}
                  placeholder="Speaker bio (used by AI Stage Host and Public Attendee Portal)"
                  value={spkBio}
                  onChange={(e) => setSpkBio(e.target.value)}
                />
                <div className="flex items-center justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={resetSpeakerForm}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    {editingSpeakerId ? 'Save Speaker' : 'Add Speaker'}
                  </Button>
                </div>
              </form>
            )}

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
                      {spk.bio && (
                        <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {spk.bio}
                        </p>
                      )}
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
                        variant="ghost"
                        size="sm"
                        leftIcon={<Pencil className="h-3 w-3" />}
                        onClick={() => startEditSpeaker(spk)}
                      >
                        Edit
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Megaphone className="h-3 w-3" />}
                        onClick={() => handleStageBriefingTask(spk)}
                      >
                        Stage Briefing
                      </Button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSpeaker(spk.id)}
                        aria-label={`Remove ${spk.name}`}
                        className="p-1.5 rounded-[6px] cursor-pointer hover:bg-[var(--bg-surface-2)]"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Auditorium Schedule — Add, Edit Session Status &amp; Hall Assignment
              </div>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (showAddSession) {
                    resetSessionForm();
                  } else {
                    setShowAddSession(true);
                  }
                }}
              >
                {showAddSession ? 'Cancel' : 'Add Session'}
              </Button>
            </div>

            {showAddSession && (
              <form
                onSubmit={handleSaveSession}
                className="rounded-[10px] p-3.5 space-y-3"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {editingSessionId ? 'Edit Session' : 'Add New Session'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    required
                    placeholder="Session title"
                    value={sesTitle}
                    onChange={(e) => setSesTitle(e.target.value)}
                    containerClassName="sm:col-span-2"
                  />
                  <Input
                    placeholder="Speaker name"
                    value={sesSpeaker}
                    onChange={(e) => setSesSpeaker(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <Input
                    placeholder="Day"
                    value={sesDay}
                    onChange={(e) => setSesDay(e.target.value)}
                  />
                  <Input
                    placeholder="Start time"
                    value={sesTime}
                    onChange={(e) => setSesTime(e.target.value)}
                  />
                  <Input
                    placeholder="End time"
                    value={sesEndTime}
                    onChange={(e) => setSesEndTime(e.target.value)}
                  />
                  <Input
                    type="number"
                    min={10}
                    placeholder="Min"
                    value={sesDuration}
                    onChange={(e) => setSesDuration(e.target.value)}
                  />
                  <Select value={sesStage} onChange={(e) => setSesStage(e.target.value)}>
                    {stageOptions.length > 0 ? (
                      stageOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))
                    ) : (
                      <option value="Main Auditorium">Main Auditorium</option>
                    )}
                  </Select>
                  <Select
                    value={sesStatus}
                    onChange={(e) => setSesStatus(e.target.value as AgendaItem['status'])}
                  >
                    {AGENDA_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.toUpperCase()}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Input
                    placeholder="Track (optional)"
                    value={sesTrack}
                    onChange={(e) => setSesTrack(e.target.value)}
                    containerClassName="w-48"
                  />
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={resetSessionForm}>
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" size="sm">
                      {editingSessionId ? 'Save Session' : 'Add Session'}
                    </Button>
                  </div>
                </div>
              </form>
            )}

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
                      className="h-8 text-xs max-w-[160px]"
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

                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Pencil className="h-3 w-3" />}
                      onClick={() => startEditSession(item)}
                    >
                      Edit
                    </Button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSession(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="p-1.5 rounded-[6px] cursor-pointer hover:bg-[var(--bg-surface-2)]"
                      style={{ color: 'var(--status-danger)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Halls */}
        {activeTab === 'halls' && isEvent && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-tertiary)' }}
              >
                Venue Halls &amp; A/V Readiness
              </div>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (showAddHall) {
                    resetHallForm();
                  } else {
                    setShowAddHall(true);
                  }
                }}
              >
                {showAddHall ? 'Cancel' : 'Add Hall'}
              </Button>
            </div>

            {showAddHall && (
              <form
                onSubmit={handleSaveHall}
                className="rounded-[10px] p-3.5 space-y-3"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {editingHallId ? 'Edit Hall' : 'Add Venue Hall'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <Input
                    required
                    placeholder="Hall name"
                    value={hallName}
                    onChange={(e) => setHallName(e.target.value)}
                  />
                  <Input
                    placeholder="Zone"
                    value={hallZone}
                    onChange={(e) => setHallZone(e.target.value)}
                  />
                  <Input
                    type="number"
                    placeholder="Capacity"
                    value={hallCapacity}
                    onChange={(e) => setHallCapacity(e.target.value)}
                  />
                  <Input
                    placeholder="AV (comma-separated)"
                    value={hallAv}
                    onChange={(e) => setHallAv(e.target.value)}
                  />
                  <Select
                    value={hallStatus}
                    onChange={(e) => setHallStatus(e.target.value as EventHall['status'])}
                  >
                    <option value="operational">Operational</option>
                    <option value="standby">Standby</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="issue">Issue</option>
                  </Select>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={resetHallForm}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    {editingHallId ? 'Save Hall' : 'Add Hall'}
                  </Button>
                </div>
              </form>
            )}

            {halls.length === 0 ? (
              <EmptyState
                title="No halls configured"
                description="Add venue halls so sessions and volunteers can be mapped accurately."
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
                      <div className="flex items-center gap-1.5">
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
                        <button
                          type="button"
                          onClick={() => startEditHall(hall)}
                          aria-label={`Edit ${hall.name}`}
                          className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-2)]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteHall(hall.id)}
                          aria-label={`Remove ${hall.name}`}
                          className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-2)]"
                          style={{ color: 'var(--status-danger)' }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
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

        {/* Tab 4: Sponsors, Policies & FAQs */}
        {activeTab === 'context' && isEvent && (
          <div className="space-y-5">
            {/* Sponsors */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Sponsors ({project.sponsors?.length || 0})
              </div>
              <form onSubmit={handleSaveSponsor} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <Input
                    placeholder="Sponsor name"
                    value={sponsorName}
                    onChange={(e) => setSponsorName(e.target.value)}
                  />
                  <Select
                    value={sponsorTier}
                    onChange={(e) => setSponsorTier(e.target.value as EventSponsor['tier'])}
                  >
                    <option value="title">Title</option>
                    <option value="platinum">Platinum</option>
                    <option value="gold">Gold</option>
                    <option value="partner">Partner</option>
                    <option value="community">Community</option>
                  </Select>
                  <Input
                    placeholder="Booth location"
                    value={sponsorBooth}
                    onChange={(e) => setSponsorBooth(e.target.value)}
                  />
                  <Button type="submit" variant="secondary" size="md">
                    {editingSponsorId ? 'Update Sponsor' : 'Add Sponsor'}
                  </Button>
                </div>
                <Input
                  placeholder="Sponsor description (optional)"
                  value={sponsorDesc}
                  onChange={(e) => setSponsorDesc(e.target.value)}
                />
              </form>
              <div className="flex flex-wrap gap-2">
                {(project.sponsors || []).map((sp) => (
                  <div
                    key={sp.id}
                    className="inline-flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    <Badge variant="accent" size="sm" className="uppercase">
                      {sp.tier}
                    </Badge>
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      {sp.name}
                    </span>
                    {sp.boothLocation && (
                      <span style={{ color: 'var(--text-tertiary)' }}>· {sp.boothLocation}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSponsorId(sp.id);
                        setSponsorName(sp.name);
                        setSponsorTier(sp.tier);
                        setSponsorBooth(sp.boothLocation || '');
                        setSponsorDesc(sp.description || '');
                      }}
                      className="cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                      aria-label={`Edit ${sp.name}`}
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject({
                          ...project,
                          sponsors: (project.sponsors || []).filter((s) => s.id !== sp.id),
                        })
                      }
                      className="cursor-pointer"
                      style={{ color: 'var(--status-danger)' }}
                      aria-label={`Remove ${sp.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Policies */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Event Policies ({project.policies?.length || 0})
              </div>
              <form onSubmit={handleSavePolicy} className="flex items-center gap-2">
                <Input
                  placeholder="Add or edit policy rule..."
                  value={policyText}
                  onChange={(e) => setPolicyText(e.target.value)}
                  containerClassName="flex-1"
                />
                <Button type="submit" variant="secondary" size="md">
                  {editingPolicyIdx !== null ? 'Update Policy' : 'Add Policy'}
                </Button>
              </form>
              <div className="space-y-1.5">
                {(project.policies || []).map((pol, idx) => (
                  <div
                    key={`${pol}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-xs"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{pol}</span>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPolicyIdx(idx);
                          setPolicyText(pol);
                        }}
                        className="cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                        aria-label="Edit policy"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateProject({
                            ...project,
                            policies: (project.policies || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                        aria-label="Remove policy"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* FAQs */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Attendee FAQs ({project.faqs?.length || 0})
              </div>
              <form onSubmit={handleSaveFaq} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    placeholder="FAQ question"
                    value={faqQuestion}
                    onChange={(e) => setFaqQuestion(e.target.value)}
                    containerClassName="sm:col-span-2"
                  />
                  <Select
                    value={faqCategory}
                    onChange={(e) => setFaqCategory(e.target.value as EventFaq['category'])}
                  >
                    <option value="venue">Venue</option>
                    <option value="schedule">Schedule</option>
                    <option value="wifi">Wi-Fi</option>
                    <option value="food">Food</option>
                    <option value="rules">Rules</option>
                    <option value="mentors">Mentors</option>
                  </Select>
                </div>
                <div className="flex items-end gap-2">
                  <Textarea
                    rows={2}
                    placeholder="FAQ answer"
                    value={faqAnswer}
                    onChange={(e) => setFaqAnswer(e.target.value)}
                    containerClassName="flex-1"
                  />
                  <Button type="submit" variant="secondary" size="md">
                    {editingFaqIdx !== null ? 'Update FAQ' : 'Add FAQ'}
                  </Button>
                </div>
              </form>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {(project.faqs || []).map((faq, idx) => (
                  <div
                    key={`${faq.question}-${idx}`}
                    className="rounded-[8px] p-2.5 flex items-start justify-between gap-2 text-xs"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="neutral" size="sm" className="uppercase">
                          {faq.category}
                        </Badge>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {faq.question}
                        </span>
                      </div>
                      <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {faq.answer}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFaqIdx(idx);
                          setFaqQuestion(faq.question);
                          setFaqAnswer(faq.answer);
                          setFaqCategory(faq.category);
                        }}
                        className="cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                        aria-label="Edit FAQ"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateProject({
                            ...project,
                            faqs: (project.faqs || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                        aria-label="Remove FAQ"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
