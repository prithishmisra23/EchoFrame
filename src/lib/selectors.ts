import {
  AgendaItem,
  Agent,
  Announcement,
  EchoFrameTab,
  EventConflict,
  EventHall,
  EventLifecycleStatus,
  EventSpeaker,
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
