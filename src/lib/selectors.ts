import {
  AgendaItem,
  Agent,
  Announcement,
  ClientProfile,
  EchoFrameTab,
  EventAutopilotBriefing,
  EventConflict,
  EventHall,
  EventLifecycleStatus,
  EventSpeaker,
  HostLaunchChecklistItem,
  Incident,
  OperationalProposal,
  Project,
  QaQuestion,
  Task,
  Vendor,
  Volunteer,
} from './types';

const SEEDED_DEMO_IDS = new Set([
  'proj-bharat-2026',
  'proj-summit-2026',
  'proj-podcast-voicetech',
  'proj-decentral-2026',
]);

export function deriveEventLifecycleStatus(
  project: Project | null | undefined
): EventLifecycleStatus {
  if (!project) return 'Upcoming';
  if (project.lifecycleStatus) return project.lifecycleStatus;
  if (project.status === 'archived') return 'Archived';
  if (project.status === 'completed') return 'Completed';
  if (project.status === 'active' || (project.agenda || []).some((a) => a.status === 'live')) {
    return 'Live';
  }
  if (project.status === 'in_progress') return 'Preparing';
  return 'Upcoming';
}

export function isDemoProject(project: Project | null | undefined): boolean {
  if (!project) return false;
  if (typeof project.isDemo === 'boolean') return project.isDemo;
  if (SEEDED_DEMO_IDS.has(project.id)) return true;
  return (project.tags || []).some((tag) => tag.toLowerCase().includes('demo'));
}

export function getProjectIncidents(incidents: Incident[], projectId?: string | null): Incident[] {
  if (!projectId) return incidents;
  return incidents.filter((inc) => inc.projectId === projectId);
}

export function getOpenIncidents(incidents: Incident[], projectId?: string | null): Incident[] {
  return getProjectIncidents(incidents, projectId).filter(
    (inc) => inc.status !== 'RESOLVED' && inc.status !== 'VERIFIED'
  );
}

export function getCriticalIncidents(incidents: Incident[], projectId?: string | null): Incident[] {
  return getOpenIncidents(incidents, projectId).filter((inc) => inc.severity === 'critical');
}

export function getProjectTasks(tasks: Task[], projectId?: string | null): Task[] {
  if (!projectId) return tasks;
  return tasks.filter((task) => task.projectId === projectId);
}

export function getActiveTasks(tasks: Task[], projectId?: string | null): Task[] {
  return getProjectTasks(tasks, projectId).filter(
    (task) => task.status !== 'completed' && task.status !== 'failed'
  );
}

export function isTaskOverdue(task: Task): boolean {
  if (task.status === 'completed') return false;
  if (!task.dueDate) return false;
  if (task.dueDate.toLowerCase().includes('overdue')) return true;
  if (/^\d{4}-\d{2}-\d{2}/.test(task.dueDate)) {
    const parsed = Date.parse(task.dueDate);
    return !Number.isNaN(parsed) && parsed < Date.now();
  }
  return false;
}

export function getOverdueTasks(tasks: Task[], projectId?: string | null): Task[] {
  return getProjectTasks(tasks, projectId).filter(isTaskOverdue);
}

export function getUnassignedTasks(tasks: Task[], projectId?: string | null): Task[] {
  return getActiveTasks(tasks, projectId).filter(
    (task) => !task.assignedPersonId && !task.assignedPersonName
  );
}

export interface PendingApprovalsSummary {
  tasks: Task[];
  proposals: OperationalProposal[];
  total: number;
}

export function getPendingApprovals(
  tasks: Task[],
  proposals: OperationalProposal[],
  projectId?: string | null
): PendingApprovalsSummary {
  const pendingTasks = getProjectTasks(tasks, projectId).filter(
    (task) => task.status === 'awaiting_approval'
  );
  const pendingProposals = (
    projectId ? proposals.filter((p) => p.projectId === projectId) : proposals
  ).filter((proposal) => proposal.status === 'pending_approval');

  return {
    tasks: pendingTasks,
    proposals: pendingProposals,
    total: pendingTasks.length + pendingProposals.length,
  };
}

export interface SessionBreakdown {
  total: number;
  live: number;
  upcoming: number;
  delayed: number;
  completed: number;
  cancelled: number;
  items: AgendaItem[];
}

export function getSessionBreakdown(project: Project | null | undefined): SessionBreakdown {
  const items = project?.agenda || [];
  return {
    total: items.length,
    live: items.filter((s) => s.status === 'live').length,
    upcoming: items.filter((s) => s.status === 'upcoming').length,
    delayed: items.filter((s) => s.status === 'delayed').length,
    completed: items.filter((s) => s.status === 'completed').length,
    cancelled: items.filter((s) => s.status === 'cancelled').length,
    items,
  };
}

export interface HallBreakdown {
  total: number;
  operational: number;
  issue: number;
  maintenance: number;
  standby: number;
  totalCapacity: number;
  items: EventHall[];
}

export function getHallBreakdown(project: Project | null | undefined): HallBreakdown {
  const items = project?.halls || [];
  return {
    total: items.length,
    operational: items.filter((h) => h.status === 'operational').length,
    issue: items.filter((h) => h.status === 'issue').length,
    maintenance: items.filter((h) => h.status === 'maintenance').length,
    standby: items.filter((h) => h.status === 'standby').length,
    totalCapacity: items.reduce((sum, h) => sum + (h.capacity || 0), 0),
    items,
  };
}

export interface VolunteerAvailabilityBreakdown {
  total: number;
  available: number;
  busy: number;
  offDuty: number;
  items: Volunteer[];
}

export function getVolunteerAvailability(
  project: Project | null | undefined
): VolunteerAvailabilityBreakdown {
  const items = project?.volunteers || [];
  return {
    total: items.length,
    available: items.filter((v) => v.availability === 'available').length,
    busy: items.filter((v) => v.availability === 'busy').length,
    offDuty: items.filter((v) => v.availability === 'off_duty').length,
    items,
  };
}

export interface VendorBreakdown {
  total: number;
  delivered: number;
  inTransit: number;
  scheduled: number;
  delayed: number;
  issue: number;
  items: Vendor[];
}

export function getVendorBreakdown(project: Project | null | undefined): VendorBreakdown {
  const items = project?.vendors || [];
  return {
    total: items.length,
    delivered: items.filter((v) => v.deliveryStatus === 'delivered').length,
    inTransit: items.filter((v) => v.deliveryStatus === 'in_transit').length,
    scheduled: items.filter((v) => v.deliveryStatus === 'scheduled').length,
    delayed: items.filter((v) => v.deliveryStatus === 'delayed').length,
    issue: items.filter((v) => v.deliveryStatus === 'issue').length,
    items,
  };
}

export interface SpeakerBreakdown {
  total: number;
  confirmed: number;
  pending: number;
  delayed: number;
  unavailable: number;
  declined: number;
  items: EventSpeaker[];
}

export function getSpeakerBreakdown(project: Project | null | undefined): SpeakerBreakdown {
  const items = project?.speakers || [];
  return {
    total: items.length,
    confirmed: items.filter((s) => s.status === 'confirmed').length,
    pending: items.filter((s) => s.status === 'pending').length,
    delayed: items.filter((s) => s.status === 'delayed').length,
    unavailable: items.filter((s) => s.status === 'unavailable').length,
    declined: items.filter((s) => s.status === 'declined').length,
    items,
  };
}

export function getPendingQaCount(
  qaQuestions: QaQuestion[],
  projectId?: string | null
): number {
  return qaQuestions.filter(
    (q) => (!projectId || q.projectId === projectId) && q.status === 'pending'
  ).length;
}

export interface EventHealthSummary {
  score: number;
  penalty: number;
  label: 'Healthy' | 'Attention Needed' | 'Critical Risk';
  tone: 'success' | 'warning' | 'danger';
  openIncidentsCount: number;
  criticalIncidentsCount: number;
  highIncidentsCount: number;
  criticalConflictsCount: number;
  warningConflictsCount: number;
  overdueTasksCount: number;
  failedTasksCount: number;
  hallsWithIssuesCount: number;
}

export function computeEventHealth(
  project: Project | null | undefined,
  tasks: Task[],
  incidents: Incident[],
  conflicts: EventConflict[]
): EventHealthSummary {
  const projectId = project?.id;
  const projectTasks = getProjectTasks(tasks, projectId);
  const openIncidents = getOpenIncidents(incidents, projectId);
  const projectConflicts = projectId
    ? conflicts.filter((c) => c.projectId === projectId)
    : conflicts;

  const criticalOpen = openIncidents.filter((i) => i.severity === 'critical').length;
  const highOpen = openIncidents.filter((i) => i.severity === 'high').length;
  const mediumLowOpen = openIncidents.filter(
    (i) => i.severity === 'medium' || i.severity === 'low'
  ).length;

  const overdueCount = getOverdueTasks(projectTasks, projectId).length;
  const failedCount = projectTasks.filter((t) => t.status === 'failed').length;

  const speakerStats = getSpeakerBreakdown(project);
  const vendorStats = getVendorBreakdown(project);
  const hallStats = getHallBreakdown(project);

  const criticalConflicts = projectConflicts.filter((c) => c.severity === 'critical').length;
  const warningConflicts = projectConflicts.filter((c) => c.severity === 'warning').length;

  const penalty =
    criticalOpen * 18 +
    highOpen * 10 +
    mediumLowOpen * 4 +
    criticalConflicts * 12 +
    warningConflicts * 6 +
    overdueCount * 7 +
    failedCount * 8 +
    (speakerStats.unavailable + speakerStats.declined) * 10 +
    speakerStats.delayed * 5 +
    vendorStats.issue * 10 +
    vendorStats.delayed * 5 +
    hallStats.issue * 10;

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const label: EventHealthSummary['label'] =
    score >= 85 ? 'Healthy' : score >= 60 ? 'Attention Needed' : 'Critical Risk';
  const tone: EventHealthSummary['tone'] =
    score >= 85 ? 'success' : score >= 60 ? 'warning' : 'danger';

  return {
    score,
    penalty,
    label,
    tone,
    openIncidentsCount: openIncidents.length,
    criticalIncidentsCount: criticalOpen,
    highIncidentsCount: highOpen,
    criticalConflictsCount: criticalConflicts,
    warningConflictsCount: warningConflicts,
    overdueTasksCount: overdueCount,
    failedTasksCount: failedCount,
    hallsWithIssuesCount: hallStats.issue,
  };
}

export type GlobalSearchCategory =
  | 'event'
  | 'session'
  | 'speaker'
  | 'attendee'
  | 'incident'
  | 'task'
  | 'volunteer'
  | 'vendor'
  | 'agent'
  | 'qa'
  | 'announcement';

export interface GlobalSearchResult {
  id: string;
  entityId: string;
  category: GlobalSearchCategory;
  title: string;
  subtitle: string;
  status?: string;
  projectId?: string;
  targetTab: EchoFrameTab;
}

export interface GlobalSearchInput {
  projects: Project[];
  tasks?: Task[];
  incidents?: Incident[];
  agents?: Agent[];
  qaQuestions?: QaQuestion[];
  announcements?: Announcement[];
  activeProjectId?: string | null;
  limit?: number;
}

export function globalSearchEventOs(
  query: string,
  input: GlobalSearchInput
): GlobalSearchResult[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const limit = input.limit ?? 24;
  const results: GlobalSearchResult[] = [];
  const matches = (...fields: Array<string | undefined | null>) =>
    fields.some((f) => (f || '').toLowerCase().includes(normalized));

  const pushResult = (item: GlobalSearchResult) => {
    if (results.length < limit) {
      results.push(item);
    }
  };

  for (const project of input.projects) {
    if (matches(project.title, project.description, project.locationOrPlatform, project.date)) {
      pushResult({
        id: `search-proj-${project.id}`,
        entityId: project.id,
        category: 'event',
        title: project.title,
        subtitle: `${project.locationOrPlatform} • ${project.date}`,
        status: deriveEventLifecycleStatus(project),
        projectId: project.id,
        targetTab: 'events',
      });
    }
  }

  const scopedProjects = input.activeProjectId
    ? input.projects.filter((p) => p.id === input.activeProjectId)
    : input.projects;

  for (const project of scopedProjects) {
    for (const session of project.agenda || []) {
      if (matches(session.title, session.speaker, session.stage, session.track, session.time)) {
        pushResult({
          id: `search-ses-${session.id}`,
          entityId: session.id,
          category: 'session',
          title: session.title,
          subtitle: `${session.time} • ${session.stage} • ${session.speaker}`,
          status: session.status,
          projectId: project.id,
          targetTab: 'schedule',
        });
      }
    }

    for (const speaker of project.speakers || []) {
      if (matches(speaker.name, speaker.company, speaker.sessionTitle, speaker.stage, speaker.email)) {
        pushResult({
          id: `search-spk-${speaker.id}`,
          entityId: speaker.id,
          category: 'speaker',
          title: speaker.name,
          subtitle: `${speaker.company} • ${speaker.sessionTitle}`,
          status: speaker.status,
          projectId: project.id,
          targetTab: 'schedule',
        });
      }
    }

    for (const attendee of project.attendees || []) {
      if (matches(attendee.name, attendee.email, attendee.badgeCode, attendee.teamName, attendee.track)) {
        pushResult({
          id: `search-att-${attendee.id}`,
          entityId: attendee.id,
          category: 'attendee',
          title: attendee.name,
          subtitle: `${attendee.badgeCode} • ${attendee.role.toUpperCase()}${attendee.teamName ? ` • ${attendee.teamName}` : ''}`,
          status: attendee.checkInStatus,
          projectId: project.id,
          targetTab: 'attendees',
        });
      }
    }

    for (const volunteer of project.volunteers || []) {
      if (matches(volunteer.name, volunteer.role, volunteer.team, volunteer.assignedHall)) {
        pushResult({
          id: `search-vol-${volunteer.id}`,
          entityId: volunteer.id,
          category: 'volunteer',
          title: volunteer.name,
          subtitle: `${volunteer.role} • ${volunteer.assignedHall}`,
          status: volunteer.availability,
          projectId: project.id,
          targetTab: 'team-vendors',
        });
      }
    }

    for (const vendor of project.vendors || []) {
      if (matches(vendor.name, vendor.serviceCategory, vendor.contactName, vendor.assignedLocation)) {
        pushResult({
          id: `search-ven-${vendor.id}`,
          entityId: vendor.id,
          category: 'vendor',
          title: vendor.name,
          subtitle: `${vendor.serviceCategory} • ${vendor.assignedLocation}`,
          status: vendor.deliveryStatus,
          projectId: project.id,
          targetTab: 'team-vendors',
        });
      }
    }
  }

  for (const inc of getProjectIncidents(input.incidents || [], input.activeProjectId)) {
    if (matches(inc.title, inc.description, inc.location, inc.responsiblePersonName, inc.category)) {
      pushResult({
        id: `search-inc-${inc.id}`,
        entityId: inc.id,
        category: 'incident',
        title: inc.title,
        subtitle: `${inc.location} • ${inc.severity.toUpperCase()}`,
        status: inc.status,
        projectId: inc.projectId,
        targetTab: 'operations',
      });
    }
  }

  for (const task of getProjectTasks(input.tasks || [], input.activeProjectId)) {
    if (matches(task.title, task.description, task.assignedPersonName, task.hall, task.assignedTeam)) {
      pushResult({
        id: `search-task-${task.id}`,
        entityId: task.id,
        category: 'task',
        title: task.title,
        subtitle: `${task.hall || task.projectTitle} • ${task.priority.toUpperCase()}`,
        status: task.status,
        projectId: task.projectId,
        targetTab: 'operations',
      });
    }
  }

  for (const agent of input.agents || []) {
    if (matches(agent.name, agent.title, agent.role)) {
      pushResult({
        id: `search-agent-${agent.id}`,
        entityId: agent.id,
        category: 'agent',
        title: agent.name,
        subtitle: agent.title,
        status: agent.status,
        targetTab: 'agents',
      });
    }
  }

  for (const qa of input.qaQuestions || []) {
    if (
      (!input.activeProjectId || qa.projectId === input.activeProjectId) &&
      matches(qa.questionText, qa.attendeeName, qa.category, qa.sessionTitle)
    ) {
      pushResult({
        id: `search-qa-${qa.id}`,
        entityId: qa.id,
        category: 'qa',
        title: qa.questionText,
        subtitle: `${qa.attendeeName} • ${qa.category}`,
        status: qa.status,
        projectId: qa.projectId,
        targetTab: 'audience-qa',
      });
    }
  }

  for (const ann of input.announcements || []) {
    if (
      (!input.activeProjectId || ann.projectId === input.activeProjectId) &&
      matches(ann.script, ann.hallName, ann.sessionTitle, ann.language)
    ) {
      pushResult({
        id: `search-ann-${ann.id}`,
        entityId: ann.id,
        category: 'announcement',
        title: ann.sessionTitle || ann.hallName || 'Stage Announcement',
        subtitle: `${ann.hallName || 'Main Stage'} • ${ann.language}`,
        status: ann.status,
        projectId: ann.projectId,
        targetTab: 'stage-host',
      });
    }
  }

  return results;
}

export function buildEventAutopilotBriefing(
  project: Project | null | undefined,
  tasks: Task[],
  incidents: Incident[],
  conflicts: EventConflict[],
  proposals: OperationalProposal[]
): EventAutopilotBriefing {
  const projectId = project?.id;
  const agenda = project?.agenda || [];

  const happeningNow = agenda.filter((item) => item.status === 'live');
  const comingNext = agenda
    .filter((item) => item.status === 'upcoming' || item.status === 'delayed')
    .slice(0, 5);
  const overdueTasks = getOverdueTasks(tasks, projectId);
  const unresolvedIncidents = getOpenIncidents(incidents, projectId);
  const unconfirmedSpeakers = (project?.speakers || []).filter(
    (speaker) => speaker.status !== 'confirmed'
  );
  const delayedOrIssueVendors = (project?.vendors || []).filter(
    (vendor) => vendor.deliveryStatus === 'delayed' || vendor.deliveryStatus === 'issue'
  );
  const activeConflicts = projectId
    ? conflicts.filter((conflict) => conflict.projectId === projectId)
    : conflicts;
  const pendingApprovals = getPendingApprovals(tasks, proposals, projectId);
  const hallsWithIssues = (project?.halls || []).filter(
    (hall) => hall.status === 'issue' || hall.status === 'maintenance'
  );

  const recommendedActions: EventAutopilotBriefing['recommendedActions'] = [];

  if (unresolvedIncidents.length > 0) {
    const criticalCount = unresolvedIncidents.filter(
      (inc) => inc.severity === 'critical' || inc.severity === 'high'
    ).length;
    const leadIncident = unresolvedIncidents[0];
    recommendedActions.push({
      id: 'action-unresolved-incidents',
      priority: criticalCount > 0 ? 'high' : 'medium',
      title: `Resolve ${unresolvedIncidents.length} open incident${unresolvedIncidents.length === 1 ? '' : 's'}`,
      detail: `${leadIncident.title} (${leadIncident.location}) is ${leadIncident.status}.`,
      targetTab: 'operations',
    });
  }

  if (activeConflicts.length > 0) {
    const criticalConflicts = activeConflicts.filter((c) => c.severity === 'critical').length;
    recommendedActions.push({
      id: 'action-active-conflicts',
      priority: criticalConflicts > 0 ? 'high' : 'medium',
      title: `Clear ${activeConflicts.length} schedule or resource conflict${activeConflicts.length === 1 ? '' : 's'}`,
      detail: activeConflicts[0].title,
      targetTab: 'schedule',
    });
  }

  if (pendingApprovals.total > 0) {
    recommendedActions.push({
      id: 'action-pending-approvals',
      priority: 'high',
      title: `Review ${pendingApprovals.total} pending human approval${pendingApprovals.total === 1 ? '' : 's'}`,
      detail: `${pendingApprovals.proposals.length} operational proposal(s) and ${pendingApprovals.tasks.length} agent task(s) awaiting sign-off.`,
      targetTab: 'operations',
    });
  }

  if (overdueTasks.length > 0) {
    recommendedActions.push({
      id: 'action-overdue-tasks',
      priority: 'high',
      title: `Follow up on ${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'}`,
      detail: `${overdueTasks[0].title}${overdueTasks[0].assignedPersonName ? ` (${overdueTasks[0].assignedPersonName})` : ''}.`,
      targetTab: 'operations',
    });
  }

  if (delayedOrIssueVendors.length > 0) {
    recommendedActions.push({
      id: 'action-vendor-issues',
      priority: delayedOrIssueVendors.some((v) => v.deliveryStatus === 'issue') ? 'high' : 'medium',
      title: `Coordinate ${delayedOrIssueVendors.length} vendor issue${delayedOrIssueVendors.length === 1 ? '' : 's'} / delay${delayedOrIssueVendors.length === 1 ? '' : 's'}`,
      detail: delayedOrIssueVendors
        .map((v) => `${v.name} (${v.deliveryStatus})`)
        .slice(0, 2)
        .join(', '),
      targetTab: 'team-vendors',
    });
  }

  if (unconfirmedSpeakers.length > 0) {
    recommendedActions.push({
      id: 'action-unconfirmed-speakers',
      priority: unconfirmedSpeakers.some((s) => s.status === 'unavailable' || s.status === 'declined')
        ? 'high'
        : 'medium',
      title: `Confirm ${unconfirmedSpeakers.length} speaker${unconfirmedSpeakers.length === 1 ? '' : 's'}`,
      detail: unconfirmedSpeakers
        .map((s) => `${s.name} (${s.status})`)
        .slice(0, 2)
        .join(', '),
      targetTab: 'schedule',
    });
  }

  if (hallsWithIssues.length > 0) {
    recommendedActions.push({
      id: 'action-hall-issues',
      priority: 'medium',
      title: `Verify AV readiness in ${hallsWithIssues.map((h) => h.name).join(', ')}`,
      detail: `${hallsWithIssues.length} hall(s) currently flagged with status ${hallsWithIssues[0].status}.`,
      targetTab: 'schedule',
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    happeningNow,
    comingNext,
    overdueTasks,
    unresolvedIncidents,
    unconfirmedSpeakers,
    delayedOrIssueVendors,
    activeConflicts,
    pendingApprovalsCount: pendingApprovals.total,
    recommendedActions,
  };
}

export function evaluateHostLaunchChecklist(params: {
  project: Project | null | undefined;
  micPermission: 'unknown' | 'granted' | 'denied';
  hasMicrophone: boolean;
  speakerTested: boolean;
  sarvamConfigured: boolean;
}): HostLaunchChecklistItem[] {
  const { project, micPermission, hasMicrophone, speakerTested, sarvamConfigured } = params;

  const hasTitle = Boolean(project?.title?.trim());
  const hasDate = Boolean(project?.date?.trim()) && project?.date?.trim().toUpperCase() !== 'TBD';
  const hasVenue =
    Boolean(project?.locationOrPlatform?.trim()) &&
    project?.locationOrPlatform?.trim().toUpperCase() !== 'TBD';

  const agendaItems = project?.agenda || [];
  const speakers = project?.speakers || [];
  const unconfirmedSpeakers = speakers.filter((s) => s.status !== 'confirmed');

  const contextBlocks = [
    Boolean(project?.venueDetails?.venueName || project?.venueDetails?.address),
    (project?.faqs?.length || 0) > 0,
    (project?.sponsors?.length || 0) > 0,
    (project?.policies?.length || 0) > 0,
    (project?.halls?.length || 0) > 0,
  ].filter(Boolean).length;

  return [
    {
      id: 'event-info',
      label: 'Event Information',
      status: !hasTitle ? 'missing' : hasDate && hasVenue ? 'ready' : 'warning',
      detail: !hasTitle
        ? 'No active event selected or event title is missing.'
        : hasDate && hasVenue
          ? `${project?.title} • ${project?.date} • ${project?.locationOrPlatform}`
          : `${project?.title} is missing finalized date or venue details.`,
      actionHint: !hasTitle
        ? 'Select or create an event in Events.'
        : !hasDate || !hasVenue
          ? 'Complete event date and venue details.'
          : undefined,
    },
    {
      id: 'schedule',
      label: 'Run-of-Show Schedule',
      status: agendaItems.length >= 2 ? 'ready' : agendaItems.length === 1 ? 'warning' : 'missing',
      detail:
        agendaItems.length === 0
          ? 'No agenda sessions are configured for this event.'
          : `${agendaItems.length} session${agendaItems.length === 1 ? '' : 's'} loaded (${
              agendaItems.filter((a) => a.status === 'live').length
            } live, ${agendaItems.filter((a) => a.status === 'upcoming').length} upcoming).`,
      actionHint:
        agendaItems.length < 2
          ? 'Add sessions in Schedule & Halls so the host can introduce talks accurately.'
          : undefined,
    },
    {
      id: 'speakers',
      label: 'Speaker Roster',
      status:
        speakers.length === 0
          ? 'missing'
          : unconfirmedSpeakers.length > 0
            ? 'warning'
            : 'ready',
      detail:
        speakers.length === 0
          ? 'No speakers added to this event.'
          : unconfirmedSpeakers.length > 0
            ? `${speakers.length - unconfirmedSpeakers.length}/${speakers.length} confirmed (${unconfirmedSpeakers.length} pending or delayed).`
            : `All ${speakers.length} speakers confirmed with bios and stage slots.`,
      actionHint:
        speakers.length === 0
          ? 'Add speakers in Schedule & Halls.'
          : unconfirmedSpeakers.length > 0
            ? 'Confirm pending speakers before stage introductions.'
            : undefined,
    },
    {
      id: 'audio-permissions',
      label: 'Microphone Permission',
      status:
        micPermission === 'granted'
          ? 'ready'
          : micPermission === 'unknown'
            ? 'warning'
            : 'missing',
      detail:
        micPermission === 'granted'
          ? 'Browser microphone permission granted for live host voice turns.'
          : micPermission === 'unknown'
            ? 'Microphone permission has not been requested yet.'
            : 'Microphone permission was denied in this browser.',
      actionHint:
        micPermission === 'denied'
          ? 'Allow microphone access in browser site settings or use text cue mode.'
          : micPermission === 'unknown'
            ? 'Click Enable Mic / Test Audio to grant permission.'
            : undefined,
    },
    {
      id: 'microphone',
      label: 'Microphone Hardware',
      status: hasMicrophone ? 'ready' : 'missing',
      detail: hasMicrophone
        ? 'Audio input device detected.'
        : 'No active microphone input device detected.',
      actionHint: hasMicrophone
        ? undefined
        : 'Connect a microphone or run the Stage Host via typed cues.',
    },
    {
      id: 'audio-output',
      label: 'PA / Speaker Output Test',
      status: speakerTested ? 'ready' : 'warning',
      detail: speakerTested
        ? 'Audio output chime & playback verified on this device.'
        : 'Speaker / PA output has not been tested in this session.',
      actionHint: speakerTested ? undefined : 'Run the Audio Output Test before going live on PA.',
    },
    {
      id: 'sarvam-config',
      label: 'Sarvam AI Engine',
      status: sarvamConfigured ? 'ready' : 'warning',
      detail: sarvamConfigured
        ? 'Sarvam AI configured for live Bulbul TTS, Saarika STT, and Sarvam 105B.'
        : 'Sarvam API key not configured; running deterministic host fallback & browser speech preview.',
      actionHint: sarvamConfigured
        ? undefined
        : 'Add SARVAM_API_KEY in Integrations or .env.local for live Indic voice synthesis.',
    },
    {
      id: 'event-context',
      label: 'Grounded Host Context',
      status: contextBlocks >= 3 ? 'ready' : contextBlocks >= 1 ? 'warning' : 'missing',
      detail:
        contextBlocks === 0
          ? 'Missing venue details, halls, FAQs, sponsors, and policies.'
          : `${contextBlocks}/5 public context blocks populated (venue, halls, FAQs, sponsors, policies).`,
      actionHint:
        contextBlocks < 3
          ? 'Enrich venue details, FAQs, sponsors, and policies so host Q&A stays grounded.'
          : undefined,
    },
  ];
}

export interface BudgetSummary {
  estimatedTotal: number;
  quotedTotal: number;
  actualExpenditure: number;
  advancePaid: number;
  outstandingPayments: number;
  remainingBudget: number;
  totalBudgetCap: number;
  itemCount: number;
}

export function computeBudgetSummary(project: Project | null | undefined): BudgetSummary {
  const budgetItems = project?.budgetItems || [];
  const vendors = project?.vendors || [];
  const linkedVendorIds = new Set(
    budgetItems.map((item) => item.vendorId).filter((id): id is string => Boolean(id))
  );

  const estimatedTotal = budgetItems.reduce((sum, item) => sum + (item.estimatedCost || 0), 0);
  const budgetQuotedTotal = budgetItems.reduce(
    (sum, item) => sum + (item.quotedAmount ?? 0),
    0
  );
  const unlinkedVendorQuotes = vendors
    .filter((vendor) => !linkedVendorIds.has(vendor.id) && typeof vendor.quotationAmount === 'number')
    .reduce((sum, vendor) => sum + (vendor.quotationAmount || 0), 0);

  const quotedTotal = budgetQuotedTotal + unlinkedVendorQuotes;
  const actualExpenditure = budgetItems.reduce((sum, item) => sum + (item.actualCost ?? 0), 0);
  const advancePaid = budgetItems.reduce((sum, item) => sum + (item.advancePaid ?? 0), 0);

  const outstandingPayments = budgetItems.reduce((sum, item) => {
    if (item.paymentStatus === 'paid') return sum;
    const committed = item.actualCost ?? item.quotedAmount ?? item.estimatedCost ?? 0;
    const paid = item.advancePaid ?? 0;
    return sum + Math.max(0, committed - paid);
  }, 0);

  const planCap = project?.personalPlan?.estimatedBudget;
  const totalBudgetCap =
    typeof planCap === 'number' && planCap > 0 ? planCap : estimatedTotal;
  const remainingBudget = totalBudgetCap - actualExpenditure;

  return {
    estimatedTotal,
    quotedTotal,
    actualExpenditure,
    advancePaid,
    outstandingPayments,
    remainingBudget,
    totalBudgetCap,
    itemCount: budgetItems.length,
  };
}

export interface BusinessMetricsSummary {
  totalEvents: number;
  activeEvents: number;
  completedEvents: number;
  personalEventsCount: number;
  businessEventsCount: number;
  totalClients: number;
  totalVendors: number;
  totalBudgetEstimated: number;
  totalBudgetQuoted: number;
  totalActualSpent: number;
  totalOutstandingPayments: number;
  totalTasks: number;
  completedTasks: number;
  openIncidentsCount: number;
  averageEventHealthScore: number;
}

export function computeBusinessMetrics(
  projects: Project[],
  clients: ClientProfile[],
  tasks: Task[],
  incidents: Incident[]
): BusinessMetricsSummary {
  const activeEvents = projects.filter((p) => {
    const status = deriveEventLifecycleStatus(p);
    return status === 'Live' || status === 'Preparing' || status === 'Upcoming';
  }).length;
  const completedEvents = projects.filter(
    (p) => deriveEventLifecycleStatus(p) === 'Completed'
  ).length;
  const personalEventsCount = projects.filter(
    (p) => (p.accountScope || 'personal') === 'personal'
  ).length;
  const businessEventsCount = projects.filter(
    (p) => p.accountScope === 'business'
  ).length;

  const totalVendors = projects.reduce((sum, p) => sum + (p.vendors?.length || 0), 0);

  let totalBudgetEstimated = 0;
  let totalBudgetQuoted = 0;
  let totalActualSpent = 0;
  let totalOutstandingPayments = 0;
  let healthSum = 0;

  for (const project of projects) {
    const budget = computeBudgetSummary(project);
    totalBudgetEstimated += budget.estimatedTotal;
    totalBudgetQuoted += budget.quotedTotal;
    totalActualSpent += budget.actualExpenditure;
    totalOutstandingPayments += budget.outstandingPayments;
    healthSum += computeEventHealth(project, tasks, incidents, []).score;
  }

  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const openIncidentsCount = getOpenIncidents(incidents).length;
  const averageEventHealthScore =
    projects.length > 0 ? Math.round(healthSum / projects.length) : 100;

  return {
    totalEvents: projects.length,
    activeEvents,
    completedEvents,
    personalEventsCount,
    businessEventsCount,
    totalClients: clients.length,
    totalVendors,
    totalBudgetEstimated,
    totalBudgetQuoted,
    totalActualSpent,
    totalOutstandingPayments,
    totalTasks: tasks.length,
    completedTasks,
    openIncidentsCount,
    averageEventHealthScore,
  };
}
