import fs from 'node:fs/promises';
import path from 'node:path';
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_CLIENTS,
  INITIAL_INCIDENTS,
  INITIAL_PROJECTS,
  INITIAL_PROPOSALS,
  INITIAL_QA_QUESTIONS,
  INITIAL_TASKS,
} from '@/lib/initial-data';
import { isDemoProject } from '@/lib/selectors';
import {
  deleteProjectFromDb,
  getSupabaseServerClient,
  persistClientToDb,
  persistProjectToDb,
  persistQaQuestionToDb,
} from '@/lib/server/db';
import type {
  ActivityLogItem,
  Announcement,
  ClientProfile,
  DecorationRequirement,
  Incident,
  OperationalProposal,
  Project,
  PublicPortalConfig,
  QaQuestion,
  Task,
} from '@/lib/types';

export type ServerCollectionKey =
  | 'projects'
  | 'clients'
  | 'tasks'
  | 'incidents'
  | 'announcements'
  | 'qaQuestions'
  | 'proposals'
  | 'activityLogs';

interface ServerStoreData {
  projects: Project[];
  clients: ClientProfile[];
  tasks: Task[];
  incidents: Incident[];
  announcements: Announcement[];
  qaQuestions: QaQuestion[];
  proposals: OperationalProposal[];
  activityLogs: ActivityLogItem[];
  updatedAt: string;
}

export interface PublicProjectProjection {
  id: string;
  title: string;
  description: string;
  type: Project['type'];
  accountScope?: Project['accountScope'];
  eventCategory?: Project['eventCategory'];
  date: string;
  locationOrPlatform: string;
  status: Project['status'];
  lifecycleStatus?: Project['lifecycleStatus'];
  publicSlug?: string;
  publicConfig: PublicPortalConfig;
  halls: NonNullable<Project['halls']>;
  agenda: NonNullable<Project['agenda']>;
  speakers: Array<{
    id: string;
    name: string;
    title: string;
    company: string;
    bio?: string;
    sessionTitle: string;
    timeSlot: string;
    stage: string;
    status: string;
  }>;
  guests: Array<{
    id: string;
    name: string;
    role: string;
    topic: string;
    episodeNumber: number;
    recordingDate: string;
  }>;
  venueDetails?: {
    venueName: string;
    address: string;
    wifiSsid: string;
    wifiPassword?: string;
    registrationLocation?: string;
    cafeteriaLocation?: string;
    eventTimings?: string;
    rules?: string[];
    helpDeskLocation?: string;
    zones?: NonNullable<Project['venueDetails']>['zones'];
  };
  faqs: NonNullable<Project['faqs']>;
  sponsors: NonNullable<Project['sponsors']>;
  policies: NonNullable<Project['policies']>;
  decorationsPreview?: Array<
    Pick<
      DecorationRequirement,
      'id' | 'areaName' | 'title' | 'theme' | 'colorPalette' | 'status' | 'referenceImages'
    >
  >;
  approvedAnnouncements: Announcement[];
  qaQuestions: Array<Omit<QaQuestion, 'moderatorNote'>>;
  tags: string[];
}

const STORE_DIR = path.join(process.cwd(), '.echoframe-data');
const STORE_PATH = path.join(STORE_DIR, 'store.json');

let memoryStore: ServerStoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function createInitialStoreData(): ServerStoreData {
  return {
    projects: structuredClone(INITIAL_PROJECTS),
    clients: structuredClone(INITIAL_CLIENTS),
    tasks: structuredClone(INITIAL_TASKS),
    incidents: structuredClone(INITIAL_INCIDENTS),
    announcements: structuredClone(INITIAL_ANNOUNCEMENTS),
    qaQuestions: structuredClone(INITIAL_QA_QUESTIONS),
    proposals: structuredClone(INITIAL_PROPOSALS),
    activityLogs: structuredClone(INITIAL_ACTIVITY_LOGS),
    updatedAt: new Date().toISOString(),
  };
}

async function readLocalStore(): Promise<ServerStoreData> {
  if (memoryStore) {
    return memoryStore;
  }

  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerStoreData>;
    const defaults = createInitialStoreData();
    const loaded: ServerStoreData = {
      projects: Array.isArray(parsed.projects) ? parsed.projects : defaults.projects,
      clients: Array.isArray(parsed.clients) ? parsed.clients : defaults.clients,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
      incidents: Array.isArray(parsed.incidents) ? parsed.incidents : defaults.incidents,
      announcements: Array.isArray(parsed.announcements)
        ? parsed.announcements
        : defaults.announcements,
      qaQuestions: Array.isArray(parsed.qaQuestions)
        ? parsed.qaQuestions
        : defaults.qaQuestions,
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals : defaults.proposals,
      activityLogs: Array.isArray(parsed.activityLogs)
        ? parsed.activityLogs
        : defaults.activityLogs,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
    memoryStore = loaded;
    return loaded;
  } catch {
    const initial = createInitialStoreData();
    memoryStore = initial;
    await persistLocalStore(initial);
    return initial;
  }
}

async function persistLocalStore(data: ServerStoreData): Promise<void> {
  data.updatedAt = new Date().toISOString();
  memoryStore = data;

  const task = writeQueue.then(async () => {
    try {
      await fs.mkdir(STORE_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      await fs.rename(tmpPath, STORE_PATH);
    } catch (err) {
      console.warn('[event-store] Unable to write .echoframe-data/store.json:', err);
    }
  });

  writeQueue = task.catch(() => undefined);
  await task;
}

function mapDbRowToProject(row: Record<string, unknown>): Project {
  const publicConfigRaw =
    row.public_config && typeof row.public_config === 'object'
      ? (row.public_config as Partial<PublicPortalConfig>)
      : {};
  const publicEnabled =
    typeof row.public_enabled === 'boolean'
      ? row.public_enabled
      : publicConfigRaw.publicEnabled ?? true;

  return {
    id: String(row.id),
    ownerId: typeof row.owner_id === 'string' ? row.owner_id : undefined,
    workspaceId: typeof row.workspace_id === 'string' ? row.workspace_id : undefined,
    accountScope: row.account_scope === 'business' ? 'business' : row.account_scope === 'personal' ? 'personal' : undefined,
    eventCategory: (row.event_category as Project['eventCategory']) || undefined,
    clientId: typeof row.client_id === 'string' ? row.client_id : undefined,
    type: row.type === 'podcast' ? 'podcast' : 'event',
    title: String(row.title || 'Untitled Event'),
    description: String(row.description || ''),
    date: String(row.date || 'TBD'),
    locationOrPlatform: String(row.location_or_platform || 'Main Venue'),
    status: (row.status as Project['status']) || 'planning',
    isDemo:
      row.owner_id === 'demo-workspace' ||
      isDemoProject({ id: String(row.id), tags: Array.isArray(row.tags) ? (row.tags as string[]) : [] } as Project),
    publicSlug: typeof row.public_slug === 'string' ? row.public_slug : undefined,
    assignedAgentIds: Array.isArray(row.assigned_agent_ids) ? (row.assigned_agent_ids as string[]) : [],
    metrics: (row.metrics as Project['metrics']) || {
      progressPercent: 10,
      tasksTotal: 0,
      tasksCompleted: 0,
      speakersOrGuestsCount: 0,
      callsMadeCount: 0,
    },
    halls: Array.isArray(row.halls) ? (row.halls as Project['halls']) : [],
    speakers: Array.isArray(row.speakers) ? (row.speakers as Project['speakers']) : [],
    volunteers: Array.isArray(row.volunteers) ? (row.volunteers as Project['volunteers']) : [],
    vendors: Array.isArray(row.vendors) ? (row.vendors as Project['vendors']) : [],
    guests: Array.isArray(row.guests) ? (row.guests as Project['guests']) : [],
    agenda: Array.isArray(row.agenda) ? (row.agenda as Project['agenda']) : [],
    venueDetails: (row.venue_details as Project['venueDetails']) || undefined,
    faqs: Array.isArray(row.faqs) ? (row.faqs as Project['faqs']) : [],
    sponsors: Array.isArray(row.sponsors) ? (row.sponsors as Project['sponsors']) : [],
    policies: Array.isArray(row.policies) ? (row.policies as string[]) : [],
    personalPlan: (row.personal_plan as Project['personalPlan']) || undefined,
    decorationItems: Array.isArray(row.decoration_items) ? (row.decoration_items as Project['decorationItems']) : [],
    budgetItems: Array.isArray(row.budget_items) ? (row.budget_items as Project['budgetItems']) : [],
    publicConfig: {
      publicEnabled,
      showSchedule: true,
      showSpeakers: true,
      showVenue: true,
      showAnnouncements: true,
      showQa: true,
      showAssistant: true,
      showSponsors: true,
      showPolicies: true,
      ...publicConfigRaw,
    },
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
  };
}

function isProjectVisibleToUser(
  project: Project,
  userId: string,
  includeDemo: boolean,
  workspaceId?: string
): boolean {
  if (project.ownerId === userId) return true;
  if (workspaceId && project.workspaceId === workspaceId) return true;
  if (includeDemo && (isDemoProject(project) || project.ownerId === 'demo-workspace')) {
    return true;
  }
  return false;
}

export async function listServerEventsForUser(
  userId: string,
  includeDemo = true,
  workspaceId?: string
): Promise<Project[]> {
  const store = await readLocalStore();
  const localMatches = store.projects.filter((project) =>
    isProjectVisibleToUser(project, userId, includeDemo, workspaceId)
  );

  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return localMatches;
  }

  try {
    const { data, error } = await client.from('projects').select('*');
    if (error || !Array.isArray(data)) {
      return localMatches;
    }

    const dbProjects = data
      .map((row) => mapDbRowToProject(row as Record<string, unknown>))
      .filter((project) => isProjectVisibleToUser(project, userId, includeDemo, workspaceId));

    const mergedMap = new Map<string, Project>();
    for (const proj of localMatches) {
      mergedMap.set(proj.id, proj);
    }
    for (const proj of dbProjects) {
      mergedMap.set(proj.id, proj);
    }
    return Array.from(mergedMap.values());
  } catch {
    return localMatches;
  }
}

export async function getServerProjectById(id: string): Promise<Project | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;

  const store = await readLocalStore();
  const localMatch =
    store.projects.find((p) => p.id === cleanId) ||
    store.projects.find((p) => p.publicSlug === cleanId) ||
    null;

  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return localMatch;
  }

  try {
    const { data, error } = await client
      .from('projects')
      .select('*')
      .or(`id.eq.${cleanId},public_slug.eq.${cleanId}`)
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return mapDbRowToProject(data as Record<string, unknown>);
    }
  } catch {
    // Fall back to local store match
  }

  return localMatch;
}

export async function upsertServerProject(
  project: Project,
  actorUserId: string
): Promise<Project> {
  const store = await readLocalStore();
  const existing = store.projects.find((p) => p.id === project.id);

  const saved: Project = {
    ...existing,
    ...project,
    ownerId: existing?.ownerId || project.ownerId || actorUserId,
    workspaceId: project.workspaceId || existing?.workspaceId || `ws-${actorUserId}`,
    isDemo:
      project.isDemo ??
      existing?.isDemo ??
      ((existing?.ownerId || project.ownerId || actorUserId) === 'demo-workspace'),
  };

  const nextProjects = existing
    ? store.projects.map((p) => (p.id === saved.id ? saved : p))
    : [saved, ...store.projects];

  await persistLocalStore({
    ...store,
    projects: nextProjects,
  });

  await persistProjectToDb(saved);
  return saved;
}

export async function deleteServerProject(
  id: string,
  _actorUserId?: string
): Promise<boolean> {
  void _actorUserId;
  const store = await readLocalStore();
  const existed = store.projects.some((p) => p.id === id);
  if (!existed) {
    return false;
  }

  await persistLocalStore({
    ...store,
    projects: store.projects.filter((p) => p.id !== id),
  });

  await deleteProjectFromDb(id);
  return true;
}

export async function getPublicProjectProjection(
  id: string
): Promise<PublicProjectProjection | null> {
  const project = await getServerProjectById(id);
  if (!project) return null;

  const publicConfig: PublicPortalConfig = {
    publicEnabled: project.publicConfig?.publicEnabled ?? true,
    showSchedule: project.publicConfig?.showSchedule ?? true,
    showSpeakers: project.publicConfig?.showSpeakers ?? true,
    showVenue: project.publicConfig?.showVenue ?? true,
    showWifi: project.publicConfig?.showWifi ?? false,
    showAnnouncements: project.publicConfig?.showAnnouncements ?? true,
    showQa: project.publicConfig?.showQa ?? true,
    showAssistant: project.publicConfig?.showAssistant ?? true,
    showDecorationsPreview: project.publicConfig?.showDecorationsPreview ?? false,
    showSponsors: project.publicConfig?.showSponsors ?? true,
    showPolicies: project.publicConfig?.showPolicies ?? true,
    customWelcomeBanner: project.publicConfig?.customWelcomeBanner,
  };

  if (!publicConfig.publicEnabled) {
    return null;
  }

  const store = await readLocalStore();

  let announcements = store.announcements.filter(
    (a) =>
      a.projectId === project.id &&
      (a.status === 'approved' || a.status === 'played')
  );

  let qaList = store.qaQuestions.filter(
    (q) =>
      q.projectId === project.id &&
      (q.status === 'approved' || q.status === 'answered')
  );

  // Merge cloud approved announcements & QA if Supabase is configured
  const { client, status } = getSupabaseServerClient();
  if (client && status.configured) {
    try {
      const [annRes, qaRes] = await Promise.all([
        client
          .from('announcements')
          .select('*')
          .eq('project_id', project.id)
          .in('status', ['approved', 'played']),
        client
          .from('qa_questions')
          .select('*')
          .eq('project_id', project.id)
          .in('status', ['approved', 'answered']),
      ]);

      if (!annRes.error && Array.isArray(annRes.data) && annRes.data.length > 0) {
        const mappedAnn: Announcement[] = annRes.data.map((row: Record<string, unknown>) => ({
          id: String(row.id),
          projectId: String(row.project_id),
          hallId: typeof row.hall_id === 'string' ? row.hall_id : undefined,
          hallName: typeof row.hall_name === 'string' ? row.hall_name : undefined,
          sessionId: typeof row.session_id === 'string' ? row.session_id : undefined,
          sessionTitle: typeof row.session_title === 'string' ? row.session_title : undefined,
          type: (row.type as Announcement['type']) || 'custom',
          language: (row.language as Announcement['language']) || 'en-IN',
          voiceId: typeof row.voice_id === 'string' ? row.voice_id : 'aditi_en_stories',
          script: String(row.script || ''),
          status: row.status as Announcement['status'],
          createdAt: String(row.created_at || ''),
          approvedAt: typeof row.approved_at === 'string' ? row.approved_at : undefined,
          playedAt: typeof row.played_at === 'string' ? row.played_at : undefined,
          sourceProposalId:
            typeof row.source_proposal_id === 'string' ? row.source_proposal_id : undefined,
        }));
        const annMap = new Map(announcements.map((a) => [a.id, a]));
        for (const a of mappedAnn) annMap.set(a.id, a);
        announcements = Array.from(annMap.values());
      }

      if (!qaRes.error && Array.isArray(qaRes.data) && qaRes.data.length > 0) {
        const mappedQa: QaQuestion[] = qaRes.data.map((row: Record<string, unknown>) => ({
          id: String(row.id),
          projectId: String(row.project_id),
          sessionId: typeof row.session_id === 'string' ? row.session_id : undefined,
          sessionTitle: typeof row.session_title === 'string' ? row.session_title : undefined,
          attendeeName: String(row.attendee_name || 'Attendee'),
          questionText: String(row.question_text || ''),
          category: String(row.category || 'General'),
          duplicateGroupId:
            typeof row.duplicate_group_id === 'string' ? row.duplicate_group_id : undefined,
          similarCount: Number(row.similar_count || 1),
          status: row.status as QaQuestion['status'],
          priority: (row.priority as QaQuestion['priority']) || 'normal',
          createdAt: String(row.created_at || ''),
        }));
        const qaMap = new Map(qaList.map((q) => [q.id, q]));
        for (const q of mappedQa) qaMap.set(q.id, q);
        qaList = Array.from(qaMap.values());
      }
    } catch {
      // Fall back to local store items
    }
  }

  const sanitizedVenue =
    publicConfig.showVenue && project.venueDetails
      ? {
          venueName: project.venueDetails.venueName,
          address: project.venueDetails.address,
          wifiSsid: publicConfig.showWifi ? project.venueDetails.wifiSsid : '',
          wifiPassword: publicConfig.showWifi ? project.venueDetails.wifiPassword : undefined,
          registrationLocation: project.venueDetails.registrationLocation,
          cafeteriaLocation: project.venueDetails.cafeteriaLocation,
          eventTimings: project.venueDetails.eventTimings,
          rules: project.venueDetails.rules,
          helpDeskLocation: project.venueDetails.helpDeskLocation,
          zones: project.venueDetails.zones,
        }
      : undefined;

  const sanitizedSpeakers = publicConfig.showSpeakers
    ? (project.speakers || []).map((s) => ({
        id: s.id,
        name: s.name,
        title: s.title,
        company: s.company,
        bio: s.bio,
        sessionTitle: s.sessionTitle,
        timeSlot: s.timeSlot,
        stage: s.stage,
        status: s.status,
      }))
    : [];

  const sanitizedGuests = publicConfig.showSpeakers
    ? (project.guests || []).map((g) => ({
        id: g.id,
        name: g.name,
        role: g.role,
        topic: g.topic,
        episodeNumber: g.episodeNumber,
        recordingDate: g.recordingDate,
      }))
    : [];

  const sanitizedDecorationsPreview = publicConfig.showDecorationsPreview
    ? (project.decorationItems || []).map((d) => ({
        id: d.id,
        areaName: d.areaName,
        title: d.title,
        theme: d.theme,
        colorPalette: d.colorPalette,
        status: d.status,
        referenceImages: d.referenceImages,
      }))
    : undefined;

  const sanitizedQa = publicConfig.showQa
    ? qaList.map((q) => ({
        id: q.id,
        projectId: q.projectId,
        sessionId: q.sessionId,
        sessionTitle: q.sessionTitle,
        attendeeName: q.attendeeName,
        questionText: q.questionText,
        category: q.category,
        duplicateGroupId: q.duplicateGroupId,
        similarCount: q.similarCount,
        status: q.status,
        priority: q.priority,
        createdAt: q.createdAt,
      }))
    : [];

  return {
    id: project.id,
    title: project.title,
    description: project.description,
    type: project.type,
    accountScope: project.accountScope,
    eventCategory: project.eventCategory,
    date: project.date,
    locationOrPlatform: project.locationOrPlatform,
    status: project.status,
    lifecycleStatus: project.lifecycleStatus,
    publicSlug: project.publicSlug,
    publicConfig,
    halls: publicConfig.showVenue ? project.halls || [] : [],
    agenda: publicConfig.showSchedule ? project.agenda || [] : [],
    speakers: sanitizedSpeakers,
    guests: sanitizedGuests,
    venueDetails: sanitizedVenue,
    faqs: project.faqs || [],
    sponsors: publicConfig.showSponsors ? project.sponsors || [] : [],
    policies: publicConfig.showPolicies ? project.policies || [] : [],
    decorationsPreview: sanitizedDecorationsPreview,
    approvedAnnouncements: publicConfig.showAnnouncements ? announcements : [],
    qaQuestions: sanitizedQa,
    tags: project.tags || [],
  };
}

export async function appendPublicQaQuestion(
  projectId: string,
  question: QaQuestion
): Promise<QaQuestion> {
  const store = await readLocalStore();
  const nextQa = [question, ...store.qaQuestions.filter((q) => q.id !== question.id)];
  await persistLocalStore({
    ...store,
    qaQuestions: nextQa,
  });
  await persistQaQuestionToDb(question);
  return question;
}

export async function listServerClientsForUser(
  userId: string,
  workspaceId?: string
): Promise<ClientProfile[]> {
  const store = await readLocalStore();
  return store.clients.filter(
    (c) =>
      c.ownerId === userId ||
      c.ownerId === 'demo-workspace' ||
      (workspaceId && c.workspaceId === workspaceId)
  );
}

export async function upsertServerClient(
  clientProfile: ClientProfile,
  actorUserId: string
): Promise<ClientProfile> {
  const store = await readLocalStore();
  const existing = store.clients.find((c) => c.id === clientProfile.id);
  const saved: ClientProfile = {
    ...existing,
    ...clientProfile,
    ownerId: existing?.ownerId || clientProfile.ownerId || actorUserId,
    updatedAt: new Date().toISOString(),
  };
  const nextClients = existing
    ? store.clients.map((c) => (c.id === saved.id ? saved : c))
    : [saved, ...store.clients];

  await persistLocalStore({
    ...store,
    clients: nextClients,
  });
  await persistClientToDb(saved);
  return saved;
}

export async function listServerCollection<T = unknown>(
  key: ServerCollectionKey
): Promise<T[]> {
  const store = await readLocalStore();
  return (store[key] as unknown as T[]) || [];
}

export async function saveServerCollection<T = unknown>(
  key: ServerCollectionKey,
  items: T[]
): Promise<T[]> {
  const store = await readLocalStore();
  const updated: ServerStoreData = {
    ...store,
    [key]: items,
  };
  await persistLocalStore(updated);
  return items;
}
