'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  ReactNode,
  useCallback,
} from 'react';
import {
  Agent,
  Project,
  Task,
  ActivityLogItem,
  WorkflowPlan,
  ExecutionResult,
  TaskStatus,
  EventBrief,
  ConversationMessage,
  ConversationPhase,
  EventAttendee,
  EchoFrameTab,
  SarvamSettings,
  Incident,
  IncidentStatus,
  Announcement,
  QaQuestion,
  Volunteer,
  Vendor,
  EventSpeaker,
  AgendaItem,
  EventConflict,
  OperationalProposal,
  ClientProfile,
  DecorationRequirement,
  BudgetItem,
} from './types';
import {
  INITIAL_AGENTS,
  INITIAL_PROJECTS,
  INITIAL_TASKS,
  INITIAL_ACTIVITY_LOGS,
  INITIAL_INCIDENTS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_QA_QUESTIONS,
  INITIAL_PROPOSALS,
  INITIAL_CLIENTS,
} from './initial-data';
import { SupabaseSettings, DEFAULT_SUPABASE_SETTINGS, getSupabaseClient } from './supabase-client';
import { detectEventConflicts, parseTimeToMinutes, formatMinutesToTime } from './conflict-engine';
import { isDemoProject } from './selectors';
import { getAuthHeaders, useOptionalAuth } from './auth';
import confetti from 'canvas-confetti';

export type { EchoFrameTab };

export function normalizeTab(tab: EchoFrameTab): EchoFrameTab {
  switch (tab) {
    case 'dashboard':
      return 'overview';
    case 'projects':
      return 'events';
    case 'command':
      return 'voice-inbox';
    default:
      return tab;
  }
}

export const DEFAULT_SARVAM_SETTINGS: SarvamSettings = {
  apiKey: '',
  defaultLanguage: 'en-IN',
  defaultVoiceId: 'shubh_en_narration',
  ttsModel: 'bulbul:v4-flash',
  sttModel: 'saarika:v2.5',
  llmModel: 'sarvam-105b',
  sandboxMode: true,
};

interface EchoFrameContextType {
  agents: Agent[];
  projects: Project[];
  tasks: Task[];
  activityLogs: ActivityLogItem[];
  incidents: Incident[];
  announcements: Announcement[];
  qaQuestions: QaQuestion[];
  proposals: OperationalProposal[];
  clients: ClientProfile[];
  conflicts: EventConflict[];
  sarvamSettings: SarvamSettings;
  supabaseSettings: SupabaseSettings;
  activeTab: EchoFrameTab;
  selectedProjectId: string | null;
  activeApprovalTask: Task | null;
  activeExecutionResult: ExecutionResult | null;
  isExecutingWorkflow: boolean;

  // Event Operator Conversation State
  eventBrief: Partial<EventBrief> | null;
  conversationMessages: ConversationMessage[];
  conversationPhase: ConversationPhase;

  // Attendee & Personal AI State
  activeAttendeeId: string | null;

  // Actions
  setActiveTab: (tab: EchoFrameTab) => void;
  setSelectedProjectId: (id: string | null) => void;
  setActiveApprovalTask: (task: Task | null) => void;
  setActiveExecutionResult: (res: ExecutionResult | null) => void;
  setActiveAttendeeId: (id: string | null) => void;
  addAttendee: (projectId: string, attendeeData: Omit<EventAttendee, 'id' | 'badgeCode'>) => EventAttendee;
  updateAttendee: (projectId: string, attendee: EventAttendee) => void;
  deleteAttendee: (projectId: string, attendeeId: string) => void;
  setEventBrief: (brief: Partial<EventBrief> | null) => void;
  updateEventBrief: (updates: Partial<EventBrief>) => void;
  setConversationMessages: (msgs: ConversationMessage[] | ((prev: ConversationMessage[]) => ConversationMessage[])) => void;
  addConversationMessage: (msg: ConversationMessage) => void;
  setConversationPhase: (phase: ConversationPhase) => void;
  launchEventFromBrief: (brief: EventBrief, proposedTasks?: any[], agentSuggestions?: any[]) => Promise<Project>;
  updateAgent: (agent: Agent) => void;
  createAgent: (agentData: Partial<Agent>) => Agent;
  createProject: (projectData: Partial<Project>) => Project;
  updateProject: (project: Project) => void;
  getVisibleProjectsForUser: (userId?: string | null) => Project[];
  createTask: (taskData: Partial<Task>) => Task;
  updateTask: (task: Task) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  approveTask: (taskId: string, comments?: string, customTask?: Task) => Promise<void>;
  rejectTask: (taskId: string, reason: string) => void;
  verifyTaskCompletion: (taskId: string, verifiedBy?: string) => void;
  addActivityLog: (item: Omit<ActivityLogItem, 'id' | 'timestamp'>) => void;
  executeWorkflowPlan: (plan: WorkflowPlan, createdProject?: Project | null) => Promise<void>;
  saveSarvamSettings: (settings: Partial<SarvamSettings>) => void;
  saveSupabaseSettings: (settings: Partial<SupabaseSettings>) => void;
  resetToDefaultData: () => void;

  // Incidents
  createIncident: (
    incidentData: Partial<Incident> & Pick<Incident, 'projectId' | 'title' | 'description'>
  ) => Incident;
  updateIncident: (incident: Incident) => void;
  transitionIncidentStatus: (
    incidentId: string,
    nextStatus: IncidentStatus,
    actor: string,
    note?: string
  ) => void;
  addIncidentComment: (incidentId: string, actor: string, comment: string) => void;
  addIncidentEvidence: (incidentId: string, evidenceItem: string, actor?: string) => void;

  // Announcements
  createAnnouncement: (
    data: Partial<Announcement> & Pick<Announcement, 'projectId' | 'script'>
  ) => Announcement;
  updateAnnouncement: (announcement: Announcement) => void;
  approveAnnouncement: (announcementId: string) => void;
  markAnnouncementPlayed: (announcementId: string) => void;

  // Q&A Moderation
  submitQaQuestion: (
    data: Partial<QaQuestion> & Pick<QaQuestion, 'projectId' | 'attendeeName' | 'questionText'>
  ) => QaQuestion;
  moderateQaQuestion: (
    questionId: string,
    status: QaQuestion['status'],
    moderatorNote?: string
  ) => void;
  setQaPriority: (questionId: string, priority: QaQuestion['priority']) => void;

  // Volunteers, Vendors, Speakers, Agenda
  addVolunteer: (projectId: string, volunteerData: Omit<Volunteer, 'id'>) => Volunteer;
  updateVolunteer: (projectId: string, volunteer: Volunteer) => void;
  addVendor: (projectId: string, vendorData: Omit<Vendor, 'id'>) => Vendor;
  updateVendor: (projectId: string, vendor: Vendor) => void;
  addSpeaker: (projectId: string, speakerData: Omit<EventSpeaker, 'id'>) => EventSpeaker;
  updateSpeaker: (projectId: string, speaker: EventSpeaker) => void;
  updateAgendaItem: (projectId: string, item: AgendaItem) => void;
  addAgendaItem: (projectId: string, itemData: Omit<AgendaItem, 'id'>) => AgendaItem;

  // Operational Proposals (Human-in-the-loop Command Engine)
  stageProposal: (
    proposalData: Omit<OperationalProposal, 'id' | 'createdAt' | 'status'> & {
      id?: string;
      createdAt?: string;
      status?: OperationalProposal['status'];
    }
  ) => OperationalProposal;
  approveProposal: (proposalId: string, actor?: string) => void;
  rejectProposal: (proposalId: string, reason?: string, actor?: string) => void;

  // Clients, Decorations, Budget
  createClientProfile: (
    clientData: Omit<ClientProfile, 'id' | 'createdAt'>
  ) => ClientProfile;
  updateClientProfile: (client: ClientProfile) => void;
  deleteClientProfile: (clientId: string) => void;
  addDecorationItem: (
    projectId: string,
    itemData: Omit<DecorationRequirement, 'id' | 'projectId' | 'createdAt'>
  ) => DecorationRequirement;
  updateDecorationItem: (projectId: string, item: DecorationRequirement) => void;
  deleteDecorationItem: (projectId: string, itemId: string) => void;
  addBudgetItem: (
    projectId: string,
    itemData: Omit<BudgetItem, 'id' | 'projectId' | 'createdAt'>
  ) => BudgetItem;
  updateBudgetItem: (projectId: string, item: BudgetItem) => void;
  deleteBudgetItem: (projectId: string, itemId: string) => void;
}

const EchoFrameContext = createContext<EchoFrameContextType | undefined>(undefined);

function formatShortTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function sanitizeStoredAgents(rawAgents: any[]): Agent[] {
  return rawAgents.map((raw) => {
    const provider = raw?.voiceConfig?.provider === 'browser' ? 'browser' : 'sarvam';
    const voiceId = String(raw?.voiceConfig?.voiceId || '');
    const isValidVoiceId =
      provider === 'browser' ||
      /^[a-z]+_(en|hi|ta|te|kn|bn|mr)_[a-z]+$/i.test(voiceId);
    return {
      id: raw.id,
      name: raw.name,
      role: raw.role,
      domain: raw.domain,
      title: raw.title,
      avatar: raw.avatar,
      status: raw.status,
      autonomyLevel: raw.autonomyLevel,
      voiceConfig: {
        ...(raw?.voiceConfig || {}),
        provider,
        voiceId: isValidVoiceId && voiceId ? voiceId : 'shubh_en_narration',
      },
      systemPrompt: raw.systemPrompt,
      tools: raw.tools || [],
      knowledgeDocs: raw.knowledgeDocs || [],
      totalCallsCompleted: raw.totalCallsCompleted ?? 0,
      totalTasksResolved: raw.totalTasksResolved ?? 0,
      assignedProjectIds: raw.assignedProjectIds || [],
    } as Agent;
  });
}

export function EchoFrameProvider({ children }: { children: ReactNode }) {
  const auth = useOptionalAuth();
  const currentUserId = auth?.user?.id ?? null;
  const currentWorkspaceId = auth?.user?.workspaceId ?? null;
  const currentAccountType = auth?.user?.accountType ?? 'personal';

  const [agents, setAgents] = useState<Agent[]>(INITIAL_AGENTS);
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>(INITIAL_ACTIVITY_LOGS);
  const [incidents, setIncidents] = useState<Incident[]>(INITIAL_INCIDENTS);
  const [announcements, setAnnouncements] = useState<Announcement[]>(INITIAL_ANNOUNCEMENTS);
  const [qaQuestions, setQaQuestions] = useState<QaQuestion[]>(INITIAL_QA_QUESTIONS);
  const [proposals, setProposals] = useState<OperationalProposal[]>(INITIAL_PROPOSALS);
  const [clients, setClients] = useState<ClientProfile[]>(INITIAL_CLIENTS);
  const [sarvamSettings, setSarvamSettingsState] = useState<SarvamSettings>(DEFAULT_SARVAM_SETTINGS);
  const [supabaseSettings, setSupabaseSettingsState] = useState<SupabaseSettings>(DEFAULT_SUPABASE_SETTINGS);
  const [activeTab, setActiveTabState] = useState<EchoFrameTab>('overview');
  const setActiveTab = useCallback((tab: EchoFrameTab) => {
    setActiveTabState(normalizeTab(tab));
  }, []);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>('proj-bharat-2026');
  const [activeApprovalTask, setActiveApprovalTask] = useState<Task | null>(null);
  const [activeExecutionResult, setActiveExecutionResult] = useState<ExecutionResult | null>(null);
  const [activeAttendeeId, setActiveAttendeeId] = useState<string | null>('att-1');
  const [isExecutingWorkflow, setIsExecutingWorkflow] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const lastSerializedRef = useRef<Record<string, string>>({});
  const projectsRef = useRef<Project[]>(projects);
  const qaRef = useRef<QaQuestion[]>(qaQuestions);

  useEffect(() => {
    projectsRef.current = projects;
    qaRef.current = qaQuestions;
  }, [projects, qaQuestions]);

  // Event Operator conversation state
  const [eventBrief, setEventBrief] = useState<Partial<EventBrief> | null>(null);
  const [conversationMessages, setConversationMessages] = useState<ConversationMessage[]>([]);
  const [conversationPhase, setConversationPhase] = useState<ConversationPhase>('initial');

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0],
    [projects, selectedProjectId]
  );

  const conflicts = useMemo(
    () => detectEventConflicts(activeProject, tasks, incidents),
    [activeProject, tasks, incidents]
  );

  const syncToSupabase = useCallback(
    async (table: string, payload: Record<string, any>) => {
      if (!supabaseSettings.enabled || !supabaseSettings.url || !supabaseSettings.anonKey) {
        return;
      }
      try {
        const client = getSupabaseClient(supabaseSettings);
        if (!client) return;
        await client.from(table).upsert(payload);
      } catch {
        // Best-effort cloud sync; local state remains authoritative in browser
      }
    },
    [supabaseSettings]
  );

  const syncProjectToBackend = useCallback(
    async (project: Project, isNew = false) => {
      const headers = getAuthHeaders();
      if (!currentUserId || Object.keys(headers).length === 0) return;
      try {
        if (isNew) {
          await fetch('/api/events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(project),
          });
        } else {
          const patchRes = await fetch(`/api/events/${encodeURIComponent(project.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(project),
          });
          if (patchRes.status === 404) {
            await fetch('/api/events', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify(project),
            });
          }
        }
      } catch {
        // Best-effort backend sync; localStorage remains instant cache
      }
    },
    [currentUserId]
  );

  const syncClientToBackend = useCallback(
    async (clientProfile: ClientProfile) => {
      const headers = getAuthHeaders();
      if (!currentUserId || Object.keys(headers).length === 0) return;
      try {
        await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ kind: 'client', client: clientProfile }),
        });
      } catch {
        // Best-effort backend sync
      }
    },
    [currentUserId]
  );

  const syncProposalToBackend = useCallback(
    async (proposal: OperationalProposal) => {
      const headers = getAuthHeaders();
      if (!currentUserId || Object.keys(headers).length === 0) return;
      try {
        await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ kind: 'proposal', proposal }),
        });
      } catch {
        // Best-effort backend sync
      }
    },
    [currentUserId]
  );

  const syncQaToBackend = useCallback(
    async (question: QaQuestion) => {
      const headers = getAuthHeaders();
      if (!currentUserId || Object.keys(headers).length === 0) return;
      try {
        await fetch(`/api/events/${encodeURIComponent(question.projectId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ qaQuestion: question }),
        });
      } catch {
        // Best-effort backend sync
      }
    },
    [currentUserId]
  );

  const updateEventBrief = useCallback((updates: Partial<EventBrief>) => {
    setEventBrief((prev) => ({
      ...(prev || {}),
      ...updates,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const addConversationMessage = useCallback((msg: ConversationMessage) => {
    setConversationMessages((prev) => [...prev, msg]);
  }, []);

  // Hydrate from localStorage once on client and merge Think for Bharat 1.0 defaults
  useEffect(() => {
    try {
      const storedAgents = localStorage.getItem('echoframe_agents');
      const storedProjects = localStorage.getItem('echoframe_projects');
      const storedTasks = localStorage.getItem('echoframe_tasks');
      const storedLogs = localStorage.getItem('echoframe_logs');
      const storedIncidents = localStorage.getItem('echoframe_incidents');
      const storedAnnouncements = localStorage.getItem('echoframe_announcements');
      const storedQa = localStorage.getItem('echoframe_qa');
      const storedProposals = localStorage.getItem('echoframe_proposals');
      const storedClients = localStorage.getItem('echoframe_clients');
      const storedSarvam = localStorage.getItem('echoframe_sarvam');
      const storedSupabase = localStorage.getItem('echoframe_supabase');

      if (storedAgents) {
        setAgents(sanitizeStoredAgents(JSON.parse(storedAgents)));
      }

      if (storedProjects) {
        const parsedProjects: Project[] = JSON.parse(storedProjects);
        for (const seed of INITIAL_PROJECTS) {
          const idx = parsedProjects.findIndex((p) => p.id === seed.id);
          if (idx === -1) {
            if (seed.id === 'proj-bharat-2026') {
              parsedProjects.unshift(seed);
            }
            continue;
          }
          const existing = parsedProjects[idx];
          if (!existing.ownerId && seed.ownerId) {
            existing.ownerId = seed.ownerId;
          }
          if (existing.isDemo === undefined && seed.isDemo !== undefined) {
            existing.isDemo = seed.isDemo;
          }
          if (!existing.publicSlug && seed.publicSlug) {
            existing.publicSlug = seed.publicSlug;
          }
          if ((!existing.sponsors || existing.sponsors.length === 0) && seed.sponsors) {
            existing.sponsors = seed.sponsors;
          }
          if ((!existing.policies || existing.policies.length === 0) && seed.policies) {
            existing.policies = seed.policies;
          }
          if (seed.id === 'proj-bharat-2026') {
            if (!existing.attendees || existing.attendees.length === 0) {
              existing.attendees = seed.attendees;
            }
            if (!existing.venueDetails) {
              existing.venueDetails = seed.venueDetails;
            } else {
              existing.venueDetails = {
                ...seed.venueDetails,
                ...existing.venueDetails,
              };
            }
            if (!existing.faqs || existing.faqs.length === 0) {
              existing.faqs = seed.faqs;
            }
            if (!existing.halls || existing.halls.length === 0) {
              existing.halls = seed.halls;
            }
            if (!existing.volunteers || existing.volunteers.length === 0) {
              existing.volunteers = seed.volunteers;
            }
            if (!existing.vendors || existing.vendors.length === 0) {
              existing.vendors = seed.vendors;
            }
          }
        }
        setProjects(parsedProjects);
      } else {
        setProjects(INITIAL_PROJECTS);
      }

      if (storedTasks) {
        const parsedTasks: Task[] = JSON.parse(storedTasks);
        const existingTbIds = new Set(
          parsedTasks.filter((t) => t.id?.startsWith('task-tb-')).map((t) => t.id)
        );
        const allTbTasks = INITIAL_TASKS.filter((t) => t.id?.startsWith('task-tb-'));
        const missingTbTasks = allTbTasks.filter((t) => !existingTbIds.has(t.id));
        if (missingTbTasks.length > 0) {
          parsedTasks.unshift(...missingTbTasks);
        }
        setTasks(parsedTasks);
      } else {
        setTasks(INITIAL_TASKS);
      }

      if (storedLogs) setActivityLogs(JSON.parse(storedLogs));
      if (storedIncidents) setIncidents(JSON.parse(storedIncidents));
      if (storedAnnouncements) setAnnouncements(JSON.parse(storedAnnouncements));
      if (storedQa) setQaQuestions(JSON.parse(storedQa));
      if (storedProposals) setProposals(JSON.parse(storedProposals));
      if (storedClients) setClients(JSON.parse(storedClients));
      if (storedSarvam) setSarvamSettingsState({ ...DEFAULT_SARVAM_SETTINGS, ...JSON.parse(storedSarvam) });
      if (storedSupabase) setSupabaseSettingsState(JSON.parse(storedSupabase));
    } catch (e) {
      console.warn('LocalStorage hydration error, using initial defaults:', e);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Save to localStorage when state changes
  useEffect(() => {
    if (!isHydrated) return;
    try {
      const entries: Array<[string, unknown]> = [
        ['echoframe_agents', agents],
        ['echoframe_projects', projects],
        ['echoframe_tasks', tasks],
        ['echoframe_logs', activityLogs],
        ['echoframe_incidents', incidents],
        ['echoframe_announcements', announcements],
        ['echoframe_qa', qaQuestions],
        ['echoframe_proposals', proposals],
        ['echoframe_clients', clients],
        ['echoframe_sarvam', sarvamSettings],
        ['echoframe_supabase', supabaseSettings],
      ];
      for (const [key, value] of entries) {
        const serialized = JSON.stringify(value);
        if (lastSerializedRef.current[key] !== serialized) {
          localStorage.setItem(key, serialized);
          lastSerializedRef.current[key] = serialized;
        }
      }
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }
  }, [
    agents,
    projects,
    tasks,
    activityLogs,
    incidents,
    announcements,
    qaQuestions,
    proposals,
    clients,
    sarvamSettings,
    supabaseSettings,
    isHydrated,
  ]);

  // Hydrate from backend /api/events when authenticated for cross-device persistence
  useEffect(() => {
    if (!isHydrated || !currentUserId) return;
    const headers = getAuthHeaders();
    if (Object.keys(headers).length === 0) return;

    let cancelled = false;
    async function hydrateFromBackend() {
      try {
        const res = await fetch('/api/events?includeDemo=true', {
          method: 'GET',
          headers,
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          success?: boolean;
          events?: Project[];
          clients?: ClientProfile[];
          qaQuestions?: QaQuestion[];
          proposals?: OperationalProposal[];
        };
        if (!data.success || cancelled) return;

        if (Array.isArray(data.events) && data.events.length > 0) {
          setProjects((prev) => {
            const byId = new Map<string, Project>();
            for (const p of prev) byId.set(p.id, p);
            for (const srv of data.events!) {
              byId.set(srv.id, srv);
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(data.clients) && data.clients.length > 0) {
          setClients((prev) => {
            const byId = new Map<string, ClientProfile>();
            for (const c of prev) byId.set(c.id, c);
            for (const srv of data.clients!) {
              byId.set(srv.id, srv);
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(data.qaQuestions) && data.qaQuestions.length > 0) {
          setQaQuestions((prev) => {
            const byId = new Map<string, QaQuestion>();
            for (const q of prev) byId.set(q.id, q);
            for (const srv of data.qaQuestions!) {
              byId.set(srv.id, srv);
            }
            return Array.from(byId.values());
          });
        }

        if (Array.isArray(data.proposals) && data.proposals.length > 0) {
          setProposals((prev) => {
            const byId = new Map<string, OperationalProposal>();
            for (const pr of prev) byId.set(pr.id, pr);
            for (const srv of data.proposals!) {
              byId.set(srv.id, srv);
            }
            return Array.from(byId.values());
          });
        }
      } catch {
        // Offline / localStorage fallback remains intact
      }
    }

    void hydrateFromBackend();
    return () => {
      cancelled = true;
    };
  }, [isHydrated, currentUserId, currentWorkspaceId]);

  // Synchronize EchoFrame state across browser tabs (e.g. organizer dashboard <-> /event/[id])
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === null) {
        lastSerializedRef.current = {};
        setAgents(INITIAL_AGENTS);
        setProjects(INITIAL_PROJECTS);
        setTasks(INITIAL_TASKS);
        setActivityLogs(INITIAL_ACTIVITY_LOGS);
        setIncidents(INITIAL_INCIDENTS);
        setAnnouncements(INITIAL_ANNOUNCEMENTS);
        setQaQuestions(INITIAL_QA_QUESTIONS);
        setProposals(INITIAL_PROPOSALS);
        setClients(INITIAL_CLIENTS);
        return;
      }

      if (!event.newValue) return;

      try {
        const parsed = JSON.parse(event.newValue);
        lastSerializedRef.current[event.key] = event.newValue;

        switch (event.key) {
          case 'echoframe_projects':
            if (Array.isArray(parsed)) setProjects(parsed);
            break;
          case 'echoframe_tasks':
            if (Array.isArray(parsed)) setTasks(parsed);
            break;
          case 'echoframe_incidents':
            if (Array.isArray(parsed)) setIncidents(parsed);
            break;
          case 'echoframe_announcements':
            if (Array.isArray(parsed)) setAnnouncements(parsed);
            break;
          case 'echoframe_qa':
          case 'echoframe_qa_questions':
            if (Array.isArray(parsed)) {
              lastSerializedRef.current['echoframe_qa'] = event.newValue;
              setQaQuestions(parsed);
            }
            break;
          case 'echoframe_proposals':
            if (Array.isArray(parsed)) setProposals(parsed);
            break;
          case 'echoframe_clients':
            if (Array.isArray(parsed)) setClients(parsed);
            break;
          case 'echoframe_logs':
            if (Array.isArray(parsed)) setActivityLogs(parsed);
            break;
          case 'echoframe_agents':
            if (Array.isArray(parsed)) setAgents(sanitizeStoredAgents(parsed));
            break;
          default:
            break;
        }
      } catch {
        // Ignore malformed storage values from external scripts
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  const addActivityLog = useCallback(
    (item: Omit<ActivityLogItem, 'id' | 'timestamp'>) => {
      const newLog: ActivityLogItem = {
        ...item,
        id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: 'Just now',
      };
      setActivityLogs((prev) => [newLog, ...prev.slice(0, 99)]);
      void syncToSupabase('activity_logs', {
        id: newLog.id,
        agent_id: newLog.agentId,
        agent_name: newLog.agentName,
        agent_role: newLog.agentRole,
        domain: newLog.domain,
        project_id: newLog.projectId || null,
        project_title: newLog.projectTitle || null,
        type: newLog.type,
        message: newLog.message,
        details: newLog.details || null,
      });
    },
    [syncToSupabase]
  );

  const updateAgent = useCallback(
    (updatedAgent: Agent) => {
      setAgents((prev) => prev.map((a) => (a.id === updatedAgent.id ? updatedAgent : a)));
      addActivityLog({
        agentId: updatedAgent.id,
        agentName: updatedAgent.name,
        agentRole: updatedAgent.role,
        domain: updatedAgent.domain,
        type: 'agent_sync',
        message: `Agent ${updatedAgent.name} configuration updated (Voice: ${updatedAgent.voiceConfig.voiceName}, Autonomy: ${updatedAgent.autonomyLevel}).`,
      });
    },
    [addActivityLog]
  );

  const createAgent = useCallback(
    (agentData: Partial<Agent>): Agent => {
      const newId = `agent-${Date.now().toString(36)}`;
      const newAgent: Agent = {
        id: newId,
        name: agentData.name || 'New Specialized Agent',
        role: agentData.role || 'custom',
        domain: agentData.domain || 'shared',
        title: agentData.title || 'AI Specialist',
        avatar: agentData.avatar || '🤖',
        status: 'idle',
        autonomyLevel: agentData.autonomyLevel || 'require_approval',
        voiceConfig: agentData.voiceConfig || {
          provider: 'sarvam',
          voiceId: sarvamSettings.defaultVoiceId || 'shubh_en_narration',
          voiceName: 'Sarvam Natural',
          language: sarvamSettings.defaultLanguage || 'en-IN',
          pitch: 1.0,
          speed: 1.0,
          temperature: 0.3,
        },
        systemPrompt: agentData.systemPrompt || 'You are an EchoFrame specialized agent.',
        tools: agentData.tools || [],
        knowledgeDocs: agentData.knowledgeDocs || [],
        totalCallsCompleted: 0,
        totalTasksResolved: 0,
        assignedProjectIds: agentData.assignedProjectIds || [],
      };

      setAgents((prev) => [newAgent, ...prev]);
      addActivityLog({
        agentId: newAgent.id,
        agentName: newAgent.name,
        agentRole: newAgent.role,
        domain: newAgent.domain,
        type: 'agent_sync',
        message: `New agent ${newAgent.name} provisioned in Agent Studio.`,
      });
      return newAgent;
    },
    [addActivityLog, sarvamSettings]
  );

  const createProject = useCallback(
    (projectData: Partial<Project>): Project => {
      const newId = projectData.id || `proj-${Date.now().toString(36)}`;
      const resolvedOwnerId = projectData.ownerId ?? currentUserId ?? 'demo-workspace';
      const resolvedWorkspaceId =
        projectData.workspaceId ?? currentWorkspaceId ?? `ws-${resolvedOwnerId}`;
      const newProject: Project = {
        id: newId,
        ownerId: resolvedOwnerId,
        workspaceId: resolvedWorkspaceId,
        accountScope: projectData.accountScope ?? currentAccountType,
        eventCategory: projectData.eventCategory,
        clientId: projectData.clientId,
        type: projectData.type || 'event',
        title: projectData.title || 'New Untitled Project',
        description: projectData.description || '',
        date: projectData.date || 'TBD',
        locationOrPlatform: projectData.locationOrPlatform || 'Main Stage / Studio',
        status: projectData.status || 'planning',
        lifecycleStatus: projectData.lifecycleStatus,
        isDemo: projectData.isDemo ?? resolvedOwnerId === 'demo-workspace',
        publicSlug: projectData.publicSlug,
        assignedAgentIds: projectData.assignedAgentIds || [],
        metrics: {
          progressPercent: projectData.metrics?.progressPercent ?? 10,
          tasksTotal: projectData.metrics?.tasksTotal ?? 1,
          tasksCompleted: projectData.metrics?.tasksCompleted ?? 0,
          speakersOrGuestsCount:
            projectData.metrics?.speakersOrGuestsCount ??
            (projectData.speakers?.length || projectData.guests?.length || 0),
          registeredAttendeesCount:
            projectData.type === 'event'
              ? projectData.metrics?.registeredAttendeesCount ??
                projectData.attendees?.length ??
                50
              : undefined,
          callsMadeCount: projectData.metrics?.callsMadeCount ?? 0,
        },
        halls: projectData.halls || [],
        speakers: projectData.speakers || [],
        attendees: projectData.attendees || [],
        volunteers: projectData.volunteers || [],
        vendors: projectData.vendors || [],
        guests: projectData.guests || [],
        agenda: projectData.agenda || [],
        venueDetails: projectData.venueDetails,
        faqs: projectData.faqs || [],
        sponsors: projectData.sponsors || [],
        policies: projectData.policies || [],
        personalPlan: projectData.personalPlan,
        decorationItems: projectData.decorationItems || [],
        budgetItems: projectData.budgetItems || [],
        publicConfig: projectData.publicConfig || {
          publicEnabled: true,
          showSchedule: true,
          showSpeakers: true,
          showVenue: true,
          showAnnouncements: true,
          showQa: true,
          showAssistant: true,
          showSponsors: true,
          showPolicies: true,
        },
        introvertMode: projectData.introvertMode,
        hostCustomInstructions: projectData.hostCustomInstructions,
        hostPersonality: projectData.hostPersonality,
        tags: projectData.tags || ['General'],
      };

      setProjects((prev) => [newProject, ...prev]);
      void syncProjectToBackend(newProject, true);
      addActivityLog({
        agentId: 'system',
        agentName: 'EchoFrame Orchestrator',
        agentRole: 'scheduling_agenda',
        domain: newProject.type,
        projectId: newProject.id,
        projectTitle: newProject.title,
        type: 'task_created',
        message: `Created new ${newProject.type.toUpperCase()}: "${newProject.title}".`,
      });
      return newProject;
    },
    [addActivityLog, currentUserId, currentWorkspaceId, currentAccountType, syncProjectToBackend]
  );

  const updateProject = useCallback(
    (updated: Project) => {
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      void syncProjectToBackend(updated, false);
    },
    [syncProjectToBackend]
  );

  const getVisibleProjectsForUser = useCallback(
    (userId?: string | null): Project[] => {
      const effectiveUserId = userId === undefined ? currentUserId : userId;
      return projects.filter((project) => {
        if (isDemoProject(project) || project.ownerId === 'demo-workspace') {
          return true;
        }
        if (effectiveUserId && project.ownerId === effectiveUserId) {
          return true;
        }
        if (currentWorkspaceId && project.workspaceId === currentWorkspaceId) {
          return true;
        }
        return false;
      });
    },
    [projects, currentUserId, currentWorkspaceId]
  );

  const addAttendee = useCallback(
    (projectId: string, attendeeData: Omit<EventAttendee, 'id' | 'badgeCode'>): EventAttendee => {
      const newId = `att-${Date.now()}`;
      const badgeCode = `TB-${attendeeData.role.substring(0, 3).toUpperCase()}-${Math.floor(
        100 + Math.random() * 900
      )}`;
      const newAttendee: EventAttendee = {
        ...attendeeData,
        id: newId,
        badgeCode,
      };

      setProjects((prev) =>
        prev.map((proj) => {
          if (proj.id !== projectId) return proj;
          const existingAttendees = proj.attendees || [];
          return {
            ...proj,
            attendees: [newAttendee, ...existingAttendees],
            metrics: {
              ...proj.metrics,
              registeredAttendeesCount: (proj.metrics.registeredAttendeesCount || 0) + 1,
            },
          };
        })
      );

      const targetProj = projectsRef.current.find((p) => p.id === projectId);
      if (targetProj) {
        void syncProjectToBackend(
          {
            ...targetProj,
            attendees: [newAttendee, ...(targetProj.attendees || [])],
            metrics: {
              ...targetProj.metrics,
              registeredAttendeesCount: (targetProj.metrics.registeredAttendeesCount || 0) + 1,
            },
          },
          false
        );
      }
      addActivityLog({
        agentId: 'agent-atlas',
        agentName: 'Atlas Reid',
        agentRole: 'attendee_support',
        domain: 'event',
        projectId,
        projectTitle: targetProj?.title || 'Event',
        type: 'task_created',
        message: `Registered new attendee: ${newAttendee.name} (${newAttendee.role.toUpperCase()}) with badge ${newAttendee.badgeCode}. Personal AI companion activated.`,
      });

      return newAttendee;
    },
    [addActivityLog, syncProjectToBackend]
  );

  const updateAttendee = useCallback((projectId: string, updatedAttendee: EventAttendee) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        return {
          ...proj,
          attendees: (proj.attendees || []).map((att) =>
            att.id === updatedAttendee.id ? updatedAttendee : att
          ),
        };
      })
    );
  }, []);

  const deleteAttendee = useCallback((projectId: string, attendeeId: string) => {
    setProjects((prev) =>
      prev.map((proj) => {
        if (proj.id !== projectId) return proj;
        return {
          ...proj,
          attendees: (proj.attendees || []).filter((att) => att.id !== attendeeId),
          metrics: {
            ...proj.metrics,
            registeredAttendeesCount: Math.max(0, (proj.metrics.registeredAttendeesCount || 1) - 1),
          },
        };
      })
    );
  }, []);

  const createTask = useCallback(
    (taskData: Partial<Task>): Task => {
      const newId = taskData.id || `task-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 5)}`;
      const assignedAgent = agents.find((a) => a.id === taskData.assignedAgentId) || agents[0];
      const project = projects.find((p) => p.id === taskData.projectId) || projects[0];

      const newTask: Task = {
        id: newId,
        projectId: project?.id || taskData.projectId || 'proj-bharat-2026',
        projectTitle: project?.title || taskData.projectTitle || 'Event Operations',
        title: taskData.title || 'Autonomous Action Task',
        description: taskData.description || '',
        assignedAgentId: assignedAgent?.id || 'agent-chronos',
        status: taskData.status || (taskData.requiresApproval ? 'awaiting_approval' : 'in_progress'),
        lifecycleState:
          taskData.lifecycleState ||
          (taskData.requiresApproval ? 'awaiting_approval' : 'executing'),
        dependsOn: taskData.dependsOn,
        priority: taskData.priority || 'medium',
        createdAt: taskData.createdAt || 'Just now',
        dueDate: taskData.dueDate,
        assignedPersonId: taskData.assignedPersonId,
        assignedPersonName: taskData.assignedPersonName,
        assignedTeam: taskData.assignedTeam,
        hall: taskData.hall,
        completionVerified: taskData.completionVerified,
        verifiedBy: taskData.verifiedBy,
        requiresApproval: taskData.requiresApproval ?? false,
        approvalStatus: taskData.requiresApproval ? 'pending' : taskData.approvalStatus,
        actionPayload: taskData.actionPayload,
        executionLog: taskData.executionLog || [
          {
            timestamp: formatShortTime(),
            message: `Task initialized and assigned to ${assignedAgent?.name || 'Operations Agent'}.`,
            level: 'info',
          },
        ],
      };

      setTasks((prev) => [newTask, ...prev]);
      addActivityLog({
        agentId: assignedAgent?.id || 'system',
        agentName: assignedAgent?.name || 'EchoFrame Agent',
        agentRole: assignedAgent?.role || 'custom',
        domain: assignedAgent?.domain || 'event',
        projectId: newTask.projectId,
        projectTitle: newTask.projectTitle,
        type: newTask.requiresApproval ? 'approval_requested' : 'task_created',
        message: newTask.requiresApproval
          ? `Approval requested: "${newTask.title}" for ${assignedAgent?.name || 'Agent'}`
          : `New task assigned to ${assignedAgent?.name || 'Agent'}: "${newTask.title}"`,
      });
      return newTask;
    },
    [agents, projects, addActivityLog]
  );

  const updateTaskStatus = useCallback((taskId: string, status: TaskStatus) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const now = formatShortTime();
        const newLog = [
          ...t.executionLog,
          { timestamp: now, message: `Status updated to ${status}.`, level: 'info' as const },
        ];
        return {
          ...t,
          status,
          lifecycleState:
            status === 'completed'
              ? 'succeeded'
              : status === 'failed'
              ? 'failed'
              : status === 'awaiting_approval'
              ? 'awaiting_approval'
              : status === 'in_progress'
              ? 'executing'
              : 'planned',
          completedAt: status === 'completed' ? 'Just now' : t.completedAt,
          executionLog: newLog,
        };
      })
    );
  }, []);

  const updateTask = useCallback((updatedTask: Task) => {
    setTasks((prev) => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
  }, []);

  const verifyTaskCompletion = useCallback(
    (taskId: string, verifiedBy = 'Event Director') => {
      const target = tasks.find((t) => t.id === taskId);
      const now = formatShortTime();
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            status: 'completed',
            lifecycleState: 'succeeded',
            completedAt: t.completedAt || 'Just now',
            completionVerified: true,
            verifiedBy,
            executionLog: [
              ...t.executionLog,
              {
                timestamp: now,
                message: `Task completion verified by ${verifiedBy}.`,
                level: 'success' as const,
              },
            ],
          };
        })
      );

      if (target) {
        addActivityLog({
          agentId: target.assignedAgentId,
          agentName: verifiedBy,
          agentRole: 'scheduling_agenda',
          domain: 'event',
          projectId: target.projectId,
          projectTitle: target.projectTitle,
          type: 'approval_granted',
          message: `Verified task completion: "${target.title}".`,
        });
      }
    },
    [tasks, addActivityLog]
  );

  const approveTask = useCallback(
    async (taskId: string, comments?: string, customTask?: Task) => {
      const task = customTask || tasks.find((t) => t.id === taskId);
      if (!task) return;

      const agent = agents.find((a) => a.id === task.assignedAgentId);

      try {
        const res = await fetch('/api/tasks/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            task,
            allTasks: tasks,
            supervisorComments: comments,
            overrideApiKey: sarvamSettings.apiKey || undefined,
            overrideSandbox: sarvamSettings.sandboxMode,
          }),
        });

        const data = await res.json();

        if (!res.ok || !data.success) {
          alert(`Authorization Error: ${data.error || 'Server rejected task approval.'}`);
          return;
        }

        const updatedServerTask: Task = data.task;

        setTasks((prev) =>
          prev.map((t) => {
            if (t.id === taskId) {
              return updatedServerTask;
            }
            if (t.dependsOn?.includes(taskId) && t.status === 'backlog') {
              return {
                ...t,
                status: t.requiresApproval ? 'awaiting_approval' : 'in_progress',
                lifecycleState: t.requiresApproval ? 'awaiting_approval' : 'executing',
                executionLog: [
                  ...t.executionLog,
                  {
                    timestamp: formatShortTime(),
                    message: `Prerequisite task "${task.title}" succeeded. Task unblocked and queued.`,
                    level: 'info' as const,
                  },
                ],
              };
            }
            return t;
          })
        );

        if (data.execution) {
          setActiveExecutionResult(data.execution);
        }

        try {
          confetti({
            particleCount: 50,
            spread: 60,
            origin: { y: 0.7 },
            colors: ['#10b981', '#059669', '#34d399', '#ffffff'],
          });
        } catch {
          // ignore confetti errors in headless environments
        }

        addActivityLog({
          agentId: task.assignedAgentId,
          agentName: agent?.name || 'Agent',
          agentRole: agent?.role || 'custom',
          domain: agent?.domain || 'shared',
          projectId: task.projectId,
          projectTitle: task.projectTitle,
          type: 'approval_granted',
          message: `Approved: "${task.title}". Executed via ${data.isSandbox ? '[SANDBOX]' : '[SARVAM CLOUD]'}.`,
        });

        setActiveApprovalTask(null);
      } catch (err: any) {
        alert(`Network error approving task: ${err.message}`);
      }
    },
    [tasks, agents, sarvamSettings, addActivityLog]
  );

  const rejectTask = useCallback(
    (taskId: string, reason: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      const agent = agents.find((a) => a.id === task.assignedAgentId);
      const now = formatShortTime();

      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          return {
            ...t,
            status: 'failed',
            lifecycleState: 'failed',
            approvalStatus: 'rejected',
            rejectionReason: reason,
            executionLog: [
              ...t.executionLog,
              {
                timestamp: now,
                message: `Action rejected by human supervisor: "${reason}". Rollback initiated.`,
                level: 'warning',
              },
            ],
          };
        })
      );

      addActivityLog({
        agentId: task.assignedAgentId,
        agentName: agent?.name || 'Agent',
        agentRole: agent?.role || 'custom',
        domain: agent?.domain || 'shared',
        projectId: task.projectId,
        projectTitle: task.projectTitle,
        type: 'alert',
        message: `Task rejected: "${task.title}". Reason: ${reason}`,
      });

      setActiveApprovalTask(null);
    },
    [tasks, agents, addActivityLog]
  );

  const executeWorkflowPlan = useCallback(
    async (plan: WorkflowPlan, createdProject?: Project | null) => {
      setIsExecutingWorkflow(true);

      if (createdProject && !projects.some((p) => p.id === createdProject.id)) {
        setProjects((prev) => [createdProject, ...prev]);
      }

      addActivityLog({
        agentId: 'system',
        agentName: 'EchoFrame Orchestrator',
        agentRole: 'scheduling_agenda',
        domain: plan.domain,
        projectId: plan.projectId,
        projectTitle: plan.projectTitle,
        type: 'task_created',
        message: `Initiating multi-agent workflow: "${plan.summary}" with ${plan.steps.length} coordinated agent actions.`,
      });

      for (const step of plan.steps) {
        const agent = agents.find((a) => a.id === step.agentId) || agents[0];
        const isBlockedByPrereq = Boolean(step.dependsOn && step.dependsOn.length > 0);

        const taskStatus: TaskStatus = step.requiresHumanApproval
          ? 'awaiting_approval'
          : isBlockedByPrereq
          ? 'backlog'
          : 'in_progress';

        const lifecycleState = step.requiresHumanApproval
          ? 'awaiting_approval'
          : isBlockedByPrereq
          ? 'planned'
          : 'executing';

        createTask({
          id: step.id,
          projectId: plan.projectId,
          projectTitle: plan.projectTitle,
          title: step.title,
          description: step.description,
          assignedAgentId: agent.id,
          priority: step.requiresHumanApproval ? 'high' : 'medium',
          requiresApproval: step.requiresHumanApproval,
          status: taskStatus,
          lifecycleState,
          dependsOn: step.dependsOn || [],
          actionPayload: {
            actionType: step.actionType === 'voice_call' ? 'voice_call' : 'database_update',
            recipient: step.actionType === 'voice_call' ? 'Speaker / Guest Coordinator' : plan.projectTitle,
            phone: step.actionType === 'voice_call' ? '+91 98100 44211' : undefined,
            messageContent: step.description,
          },
        });
      }

      setIsExecutingWorkflow(false);
      setActiveTab('operations');
    },
    [agents, projects, createTask, addActivityLog, setActiveTab]
  );

  const launchEventFromBrief = useCallback(
    async (brief: EventBrief, proposedTasks?: any[], agentSuggestions?: any[]) => {
      setIsExecutingWorkflow(true);
      const isPodcast = (brief.type || '').toLowerCase().includes('podcast');
      const domain = isPodcast ? 'podcast' : 'event';
      const projectId = `proj-${Date.now().toString(36)}`;
      const projectTitle =
        brief.name || (domain === 'podcast' ? 'New Podcast Series' : 'New AI Conference 2026');

      let assignedAgentIds: string[] = [];
      if (agentSuggestions && agentSuggestions.length > 0) {
        assignedAgentIds = agentSuggestions.map((a: any) => a.agentId).filter(Boolean);
      }
      if (assignedAgentIds.length === 0) {
        assignedAgentIds = agents
          .filter((a) => a.domain === domain || a.domain === 'shared')
          .map((a) => a.id);
      }

      const resolvedOwnerId = currentUserId ?? 'demo-workspace';
      const newProject: Project = {
        id: projectId,
        ownerId: resolvedOwnerId,
        workspaceId: currentWorkspaceId ?? `ws-${resolvedOwnerId}`,
        accountScope: currentAccountType,
        isDemo: resolvedOwnerId === 'demo-workspace',
        type: domain,
        title: projectTitle,
        description:
          brief.description ||
          `Event planned via EchoFrame AI Operator. ${
            brief.expectedAttendance ? `${brief.expectedAttendance} expected attendees.` : ''
          }`,
        date: brief.date || 'Upcoming 2026',
        locationOrPlatform: brief.venue || (domain === 'podcast' ? 'Studio & Remote Feeds' : 'Main Venue'),
        status: 'active',
        assignedAgentIds,
        metrics: {
          progressPercent: 10,
          tasksTotal: proposedTasks?.length || 4,
          tasksCompleted: 0,
          speakersOrGuestsCount: 2,
          registeredAttendeesCount: brief.expectedAttendance || 500,
          callsMadeCount: 0,
        },
        halls: [],
        speakers: [],
        volunteers: [],
        vendors: [],
        agenda: [],
        sponsors: [],
        policies: [],
        tags: [domain.toUpperCase(), 'AI Operator', 'EchoFrame Live'],
      };

      setProjects((prev) => [newProject, ...prev]);
      void syncProjectToBackend(newProject, true);
      setSelectedProjectId(newProject.id);

      if (proposedTasks && proposedTasks.length > 0) {
        for (let i = 0; i < proposedTasks.length; i++) {
          const pt = proposedTasks[i];
          const matchedAgent =
            agents.find((a) => a.role === pt.agentRole || a.id === pt.agentId) || agents[0];
          const isApproval = pt.requiresApproval ?? (i === 1 || pt.actionType === 'voice_call');

          createTask({
            id: `task-${Date.now()}-${i + 1}`,
            projectId: newProject.id,
            projectTitle: newProject.title,
            title: pt.title,
            description: pt.description,
            priority: i === 0 ? 'high' : 'medium',
            status: isApproval ? 'awaiting_approval' : i === 0 ? 'in_progress' : 'backlog',
            lifecycleState: isApproval ? 'awaiting_approval' : i === 0 ? 'executing' : 'planned',
            assignedAgentId: matchedAgent.id,
            requiresApproval: isApproval,
            actionPayload: {
              actionType: pt.actionType === 'voice_call' ? 'voice_call' : 'database_update',
              recipient: pt.actionType === 'voice_call' ? 'Keynote Coordinator' : projectTitle,
              phone: pt.actionType === 'voice_call' ? '+91 98100 44211' : undefined,
              messageContent: pt.description,
            },
          });
        }
      } else {
        const defaultRole1 = domain === 'podcast' ? 'guest_coordination' : 'speaker_coordination';
        const defaultRole2 = domain === 'podcast' ? 'research_briefing' : 'scheduling_agenda';
        const agent1 = agents.find((a) => a.role === defaultRole1) || agents[0];
        const agent2 = agents.find((a) => a.role === defaultRole2) || agents[1] || agents[0];

        createTask({
          id: `task-${Date.now()}-1`,
          projectId: newProject.id,
          projectTitle: newProject.title,
          title:
            domain === 'podcast'
              ? 'Conduct Remote Guest Soundcheck Briefing'
              : 'Outbound Speaker Confirmation Briefing',
          description:
            domain === 'podcast'
              ? 'Test guest microphone and headphones via Sarvam voice briefing.'
              : 'Contact keynote speakers to confirm stage timing and A/V requirements.',
          priority: 'high',
          status: 'awaiting_approval',
          lifecycleState: 'awaiting_approval',
          assignedAgentId: agent1.id,
          requiresApproval: true,
          actionPayload: {
            actionType: 'voice_call',
            recipient: 'VIP Guest',
            phone: '+91 98100 44211',
            messageContent: 'Speaker confirmation and stage requirements check.',
          },
        });

        createTask({
          id: `task-${Date.now()}-2`,
          projectId: newProject.id,
          projectTitle: newProject.title,
          title:
            domain === 'podcast'
              ? 'Assemble Episode Research Dossier'
              : 'Finalize Master Stage Run-of-Show',
          description:
            domain === 'podcast'
              ? 'Generate contrarian questions and background research.'
              : 'Balance stage drift, intermission buffers, and A/V cues.',
          priority: 'medium',
          status: 'in_progress',
          lifecycleState: 'executing',
          assignedAgentId: agent2.id,
          requiresApproval: false,
        });
      }

      addActivityLog({
        agentId: 'system',
        agentName: 'EchoFrame Operator',
        agentRole: 'scheduling_agenda',
        domain,
        projectId: newProject.id,
        projectTitle: newProject.title,
        type: 'task_created',
        message: `Plan converted to live operations for "${newProject.title}". Agents assigned and tasks queued.`,
      });

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'],
        });
      } catch {
        // ignore
      }

      setIsExecutingWorkflow(false);
      setConversationPhase('executing');
      setActiveTab('operations');
      return newProject;
    },
    [
      agents,
      createTask,
      addActivityLog,
      setActiveTab,
      currentUserId,
      currentWorkspaceId,
      currentAccountType,
      syncProjectToBackend,
    ]
  );

  // --- Incidents ---
  const createIncident = useCallback(
    (
      incidentData: Partial<Incident> & Pick<Incident, 'projectId' | 'title' | 'description'>
    ): Incident => {
      const proj = projects.find((p) => p.id === incidentData.projectId);
      const newIncident: Incident = {
        id: incidentData.id || `inc-${Date.now().toString(36)}`,
        projectId: incidentData.projectId,
        projectTitle: incidentData.projectTitle || proj?.title || 'Event Operations',
        title: incidentData.title,
        description: incidentData.description,
        category: incidentData.category || 'other',
        severity: incidentData.severity || 'medium',
        location: incidentData.location || 'Main Venue',
        hallId: incidentData.hallId,
        relatedSessionId: incidentData.relatedSessionId,
        relatedSessionTitle: incidentData.relatedSessionTitle,
        responsiblePersonId: incidentData.responsiblePersonId,
        responsiblePersonName: incidentData.responsiblePersonName,
        createdAt: incidentData.createdAt || 'Just now',
        deadline: incidentData.deadline,
        status: incidentData.status || 'REPORTED',
        evidence: incidentData.evidence || [],
        resolutionNotes: incidentData.resolutionNotes,
        sourceTranscript: incidentData.sourceTranscript,
        history: incidentData.history || [
          {
            timestamp: formatShortTime(),
            actor: incidentData.responsiblePersonName || 'Operations Desk',
            action: 'Incident reported',
            details: incidentData.description,
          },
        ],
      };

      setIncidents((prev) => [newIncident, ...prev]);
      addActivityLog({
        agentId: 'agent-chronos',
        agentName: 'Chronos Webb',
        agentRole: 'scheduling_agenda',
        domain: 'event',
        projectId: newIncident.projectId,
        projectTitle: newIncident.projectTitle,
        type: 'incident_updated',
        message: `New ${newIncident.severity.toUpperCase()} incident logged: "${newIncident.title}" at ${newIncident.location}.`,
      });
      void syncToSupabase('incidents', {
        id: newIncident.id,
        project_id: newIncident.projectId,
        title: newIncident.title,
        description: newIncident.description,
        category: newIncident.category,
        severity: newIncident.severity,
        location: newIncident.location,
        hall_id: newIncident.hallId || null,
        related_session_id: newIncident.relatedSessionId || null,
        responsible_person_id: newIncident.responsiblePersonId || null,
        responsible_person_name: newIncident.responsiblePersonName || null,
        status: newIncident.status,
        evidence: newIncident.evidence,
        resolution_notes: newIncident.resolutionNotes || null,
        source_transcript: newIncident.sourceTranscript || null,
        history: newIncident.history,
      });
      return newIncident;
    },
    [projects, addActivityLog, syncToSupabase]
  );

  const updateIncident = useCallback(
    (updated: Incident) => {
      setIncidents((prev) => prev.map((inc) => (inc.id === updated.id ? updated : inc)));
      void syncToSupabase('incidents', {
        id: updated.id,
        project_id: updated.projectId,
        title: updated.title,
        description: updated.description,
        category: updated.category,
        severity: updated.severity,
        location: updated.location,
        hall_id: updated.hallId || null,
        related_session_id: updated.relatedSessionId || null,
        responsible_person_id: updated.responsiblePersonId || null,
        responsible_person_name: updated.responsiblePersonName || null,
        status: updated.status,
        evidence: updated.evidence,
        resolution_notes: updated.resolutionNotes || null,
        source_transcript: updated.sourceTranscript || null,
        history: updated.history,
      });
    },
    [syncToSupabase]
  );

  const transitionIncidentStatus = useCallback(
    (incidentId: string, nextStatus: IncidentStatus, actor: string, note?: string) => {
      const target = incidents.find((inc) => inc.id === incidentId);
      const now = formatShortTime();

      setIncidents((prev) =>
        prev.map((inc) => {
          if (inc.id !== incidentId) return inc;
          return {
            ...inc,
            status: nextStatus,
            resolutionNotes:
              nextStatus === 'RESOLVED' || nextStatus === 'VERIFIED'
                ? note || inc.resolutionNotes
                : inc.resolutionNotes,
            history: [
              ...inc.history,
              {
                timestamp: now,
                actor,
                action: `Status changed to ${nextStatus}`,
                details: note,
              },
            ],
          };
        })
      );

      if (target) {
        addActivityLog({
          agentId: 'agent-chronos',
          agentName: actor,
          agentRole: 'scheduling_agenda',
          domain: 'event',
          projectId: target.projectId,
          projectTitle: target.projectTitle,
          type: 'incident_updated',
          message: `Incident "${target.title}" transitioned to ${nextStatus}.`,
          details: note,
        });
      }
    },
    [incidents, addActivityLog]
  );

  const addIncidentComment = useCallback(
    (incidentId: string, actor: string, comment: string) => {
      const now = formatShortTime();
      setIncidents((prev) =>
        prev.map((inc) => {
          if (inc.id !== incidentId) return inc;
          return {
            ...inc,
            history: [
              ...inc.history,
              {
                timestamp: now,
                actor,
                action: 'Added note',
                details: comment,
              },
            ],
          };
        })
      );
    },
    []
  );

  const addIncidentEvidence = useCallback(
    (incidentId: string, evidenceItem: string, actor = 'Operations Staff') => {
      const now = formatShortTime();
      setIncidents((prev) =>
        prev.map((inc) => {
          if (inc.id !== incidentId) return inc;
          return {
            ...inc,
            evidence: [...inc.evidence, evidenceItem],
            history: [
              ...inc.history,
              {
                timestamp: now,
                actor,
                action: 'Attached evidence',
                details: evidenceItem,
              },
            ],
          };
        })
      );
    },
    []
  );

  // --- Announcements ---
  const createAnnouncement = useCallback(
    (data: Partial<Announcement> & Pick<Announcement, 'projectId' | 'script'>): Announcement => {
      const newAnnouncement: Announcement = {
        id: data.id || `ann-${Date.now().toString(36)}`,
        projectId: data.projectId,
        hallId: data.hallId,
        hallName: data.hallName || 'Main Stage',
        sessionId: data.sessionId,
        sessionTitle: data.sessionTitle,
        type: data.type || 'custom',
        language: data.language || sarvamSettings.defaultLanguage || 'en-IN',
        voiceId: data.voiceId || sarvamSettings.defaultVoiceId || 'aditi_en_stories',
        script: data.script,
        status: data.status || 'draft',
        createdAt: data.createdAt || 'Just now',
        approvedAt: data.approvedAt,
        playedAt: data.playedAt,
        sourceProposalId: data.sourceProposalId,
      };
      setAnnouncements((prev) => [newAnnouncement, ...prev]);
      void syncToSupabase('announcements', {
        id: newAnnouncement.id,
        project_id: newAnnouncement.projectId,
        hall_id: newAnnouncement.hallId || null,
        hall_name: newAnnouncement.hallName || null,
        session_id: newAnnouncement.sessionId || null,
        session_title: newAnnouncement.sessionTitle || null,
        type: newAnnouncement.type,
        language: newAnnouncement.language,
        voice_id: newAnnouncement.voiceId,
        script: newAnnouncement.script,
        status: newAnnouncement.status,
      });
      return newAnnouncement;
    },
    [sarvamSettings, syncToSupabase]
  );

  const updateAnnouncement = useCallback((updated: Announcement) => {
    setAnnouncements((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  }, []);

  const approveAnnouncement = useCallback(
    (announcementId: string) => {
      const target = announcements.find((a) => a.id === announcementId);
      const now = formatShortTime();
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === announcementId ? { ...a, status: 'approved', approvedAt: now } : a
        )
      );
      if (target) {
        addActivityLog({
          agentId: 'agent-nova',
          agentName: 'Nova Thorne',
          agentRole: 'stage_hosting_mc',
          domain: 'event',
          projectId: target.projectId,
          type: 'approval_granted',
          message: `Stage Host announcement approved (${target.language} • ${target.hallName || 'Main Stage'}).`,
        });
      }
    },
    [announcements, addActivityLog]
  );

  const markAnnouncementPlayed = useCallback(
    (announcementId: string) => {
      const target = announcements.find((a) => a.id === announcementId);
      const now = formatShortTime();
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === announcementId
            ? { ...a, status: 'played', approvedAt: a.approvedAt || now, playedAt: now }
            : a
        )
      );
      if (target) {
        addActivityLog({
          agentId: 'agent-nova',
          agentName: 'Nova Thorne',
          agentRole: 'stage_hosting_mc',
          domain: 'event',
          projectId: target.projectId,
          type: 'announcement_played',
          message: `Broadcast played in ${target.hallName || 'Main Stage'} (${target.language}).`,
          details: target.script.slice(0, 140),
        });
      }
    },
    [announcements, addActivityLog]
  );

  // --- Q&A Moderation ---
  const submitQaQuestion = useCallback(
    (
      data: Partial<QaQuestion> & Pick<QaQuestion, 'projectId' | 'attendeeName' | 'questionText'>
    ): QaQuestion => {
      const newQ: QaQuestion = {
        id: data.id || `qa-${Date.now().toString(36)}`,
        projectId: data.projectId,
        sessionId: data.sessionId,
        sessionTitle: data.sessionTitle,
        attendeeName: data.attendeeName,
        questionText: data.questionText,
        category: data.category || 'General',
        duplicateGroupId: data.duplicateGroupId,
        similarCount: data.similarCount ?? 1,
        status: data.status || 'pending',
        priority: data.priority || 'normal',
        createdAt: data.createdAt || 'Just now',
        moderatorNote: data.moderatorNote,
      };
      setQaQuestions((prev) => [newQ, ...prev]);
      void syncQaToBackend(newQ);
      return newQ;
    },
    [syncQaToBackend]
  );

  const moderateQaQuestion = useCallback(
    (questionId: string, status: QaQuestion['status'], moderatorNote?: string) => {
      const existing = qaRef.current.find((q) => q.id === questionId);
      setQaQuestions((prev) =>
        prev.map((q) =>
          q.id === questionId
            ? {
                ...q,
                status,
                moderatorNote: moderatorNote !== undefined ? moderatorNote : q.moderatorNote,
              }
            : q
        )
      );
      if (existing) {
        void syncQaToBackend({
          ...existing,
          status,
          moderatorNote: moderatorNote !== undefined ? moderatorNote : existing.moderatorNote,
        });
      }
    },
    [syncQaToBackend]
  );

  const setQaPriority = useCallback(
    (questionId: string, priority: QaQuestion['priority']) => {
      const existing = qaRef.current.find((q) => q.id === questionId);
      setQaQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, priority } : q))
      );
      if (existing) {
        void syncQaToBackend({ ...existing, priority });
      }
    },
    [syncQaToBackend]
  );

  // --- Volunteers, Vendors, Speakers, Agenda ---
  const addVolunteer = useCallback(
    (projectId: string, volunteerData: Omit<Volunteer, 'id'>): Volunteer => {
      const newVolunteer: Volunteer = {
        ...volunteerData,
        id: `vol-${Date.now().toString(36)}`,
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, volunteers: [newVolunteer, ...(p.volunteers || [])] }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          { ...existing, volunteers: [newVolunteer, ...(existing.volunteers || [])] },
          false
        );
      }
      return newVolunteer;
    },
    [syncProjectToBackend]
  );

  const updateVolunteer = useCallback(
    (projectId: string, volunteer: Volunteer) => {
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                volunteers: (p.volunteers || []).map((v) =>
                  v.id === volunteer.id ? volunteer : v
                ),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            volunteers: (existing.volunteers || []).map((v) =>
              v.id === volunteer.id ? volunteer : v
            ),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const addVendor = useCallback(
    (projectId: string, vendorData: Omit<Vendor, 'id'>): Vendor => {
      const newVendor: Vendor = {
        ...vendorData,
        id: `ven-${Date.now().toString(36)}`,
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, vendors: [newVendor, ...(p.vendors || [])] } : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          { ...existing, vendors: [newVendor, ...(existing.vendors || [])] },
          false
        );
      }
      return newVendor;
    },
    [syncProjectToBackend]
  );

  const updateVendor = useCallback(
    (projectId: string, vendor: Vendor) => {
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                vendors: (p.vendors || []).map((v) => (v.id === vendor.id ? vendor : v)),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            vendors: (existing.vendors || []).map((v) => (v.id === vendor.id ? vendor : v)),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const addSpeaker = useCallback(
    (projectId: string, speakerData: Omit<EventSpeaker, 'id'>): EventSpeaker => {
      const newSpeaker: EventSpeaker = {
        ...speakerData,
        id: `spk-${Date.now().toString(36)}`,
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                speakers: [newSpeaker, ...(p.speakers || [])],
                metrics: {
                  ...p.metrics,
                  speakersOrGuestsCount: (p.speakers?.length || 0) + 1,
                },
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            speakers: [newSpeaker, ...(existing.speakers || [])],
            metrics: {
              ...existing.metrics,
              speakersOrGuestsCount: (existing.speakers?.length || 0) + 1,
            },
          },
          false
        );
      }
      return newSpeaker;
    },
    [syncProjectToBackend]
  );

  const updateSpeaker = useCallback(
    (projectId: string, speaker: EventSpeaker) => {
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                speakers: (p.speakers || []).map((s) =>
                  s.id === speaker.id ? speaker : s
                ),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            speakers: (existing.speakers || []).map((s) =>
              s.id === speaker.id ? speaker : s
            ),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const updateAgendaItem = useCallback(
    (projectId: string, item: AgendaItem) => {
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                agenda: (p.agenda || []).map((a) => (a.id === item.id ? item : a)),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            agenda: (existing.agenda || []).map((a) => (a.id === item.id ? item : a)),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const addAgendaItem = useCallback(
    (projectId: string, itemData: Omit<AgendaItem, 'id'>): AgendaItem => {
      const newItem: AgendaItem = {
        ...itemData,
        id: `ag-${Date.now().toString(36)}`,
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, agenda: [...(p.agenda || []), newItem] } : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          { ...existing, agenda: [...(existing.agenda || []), newItem] },
          false
        );
      }
      return newItem;
    },
    [syncProjectToBackend]
  );

  // --- Operational Proposals ---
  const stageProposal = useCallback(
    (
      proposalData: Omit<OperationalProposal, 'id' | 'createdAt' | 'status'> & {
        id?: string;
        createdAt?: string;
        status?: OperationalProposal['status'];
      }
    ): OperationalProposal => {
      const newProposal: OperationalProposal = {
        ...proposalData,
        id: proposalData.id || `prop-${Date.now().toString(36)}`,
        createdAt: proposalData.createdAt || new Date().toISOString(),
        status: proposalData.status || 'pending_approval',
      };
      setProposals((prev) => [newProposal, ...prev]);
      void syncProposalToBackend(newProposal);
      addActivityLog({
        agentId: 'agent-chronos',
        agentName: 'Chronos Webb',
        agentRole: 'scheduling_agenda',
        domain: 'event',
        projectId: newProposal.projectId,
        type: 'approval_requested',
        message: `Staged operational proposal awaiting approval: "${newProposal.sourceInstruction.slice(0, 90)}"`,
      });
      void syncToSupabase('proposals', {
        id: newProposal.id,
        project_id: newProposal.projectId,
        source_instruction: newProposal.sourceInstruction,
        source_transcript: newProposal.sourceTranscript || null,
        extracted_intent: newProposal.extractedIntent,
        entity_resolution: newProposal.entityResolution,
        detected_conflicts: newProposal.detectedConflicts,
        proposed_schedule_updates: newProposal.proposedScheduleUpdates || [],
        proposed_speaker_update: newProposal.proposedSpeakerUpdate || null,
        proposed_incident: newProposal.proposedIncident || null,
        proposed_tasks: newProposal.proposedTasks || [],
        proposed_announcement: newProposal.proposedAnnouncement || null,
        requires_approval: newProposal.requiresApproval,
        status: newProposal.status,
      });
      return newProposal;
    },
    [addActivityLog, syncToSupabase, syncProposalToBackend]
  );

  const approveProposal = useCallback(
    (proposalId: string, actor = 'Event Director') => {
      const proposal = proposals.find((p) => p.id === proposalId);
      if (!proposal || proposal.status !== 'pending_approval') return;

      const resolvedAt = new Date().toISOString();
      const targetProject = projects.find((p) => p.id === proposal.projectId);
      const nowShort = formatShortTime();

      // 1. Atomically update Project agenda & speakers
      const scheduleUpdates = proposal.proposedScheduleUpdates || [];
      const speakerUpdate = proposal.proposedSpeakerUpdate;

      if (scheduleUpdates.length > 0 || speakerUpdate) {
        setProjects((prev) =>
          prev.map((proj) => {
            if (proj.id !== proposal.projectId) return proj;

            const updatedAgenda = (proj.agenda || []).map((item) => {
              const update = scheduleUpdates.find((u) => u.sessionId === item.id);
              if (!update) return item;
              const parsedNewStart = parseTimeToMinutes(update.newTime);
              const computedEndTime =
                parsedNewStart !== null
                  ? formatMinutesToTime(parsedNewStart + Math.max(15, item.durationMinutes || 30))
                  : item.endTime;
              return {
                ...item,
                time: update.newTime || item.time,
                endTime: computedEndTime,
                status: (update.newStatus as AgendaItem['status']) || item.status,
                speaker: update.newSpeaker || item.speaker,
              };
            });

            const updatedSpeakers = (proj.speakers || []).map((spk) => {
              if (!speakerUpdate || spk.id !== speakerUpdate.speakerId) return spk;
              return {
                ...spk,
                status: speakerUpdate.newStatus,
                delayMinutes: speakerUpdate.delayMinutes,
                lastAgentContact: `Updated by ${actor} via approved proposal (${nowShort}).`,
              };
            });

            return {
              ...proj,
              agenda: updatedAgenda,
              speakers: updatedSpeakers,
            };
          })
        );
      }

      // 2. Create any proposed Incident
      let createdIncidentId = proposal.relatedIncidentId;
      if (proposal.proposedIncident && (proposal.proposedIncident.title || proposal.proposedIncident.description)) {
        const inc = createIncident({
          ...proposal.proposedIncident,
          projectId: proposal.projectId,
          projectTitle: targetProject?.title,
          title: proposal.proposedIncident.title || 'Operational Incident',
          description: proposal.proposedIncident.description || proposal.sourceInstruction,
          sourceTranscript: proposal.sourceTranscript || proposal.proposedIncident.sourceTranscript,
          history: [
            {
              timestamp: nowShort,
              actor,
              action: 'Created from approved operational proposal',
              details: proposal.sourceInstruction,
            },
          ],
        });
        createdIncidentId = inc.id;
      }

      // 3. Create any proposed Tasks
      const proposedTasks = proposal.proposedTasks || [];
      if (proposedTasks.length > 0) {
        const createdTasks: Task[] = proposedTasks.map((pt, idx) => {
          const assignedAgent =
            agents.find((a) => a.id === pt.assignedAgentId) || agents[0];
          return {
            id: pt.id || `task-prop-${Date.now().toString(36)}-${idx}`,
            projectId: proposal.projectId,
            projectTitle: targetProject?.title || 'Think for Bharat 1.0',
            title: pt.title || 'Operational Action Task',
            description: pt.description || proposal.sourceInstruction,
            assignedAgentId: assignedAgent?.id || 'agent-chronos',
            status: pt.status || 'in_progress',
            lifecycleState: pt.lifecycleState || 'executing',
            priority: pt.priority || 'high',
            createdAt: 'Just now',
            dueDate: pt.dueDate,
            assignedPersonId: pt.assignedPersonId,
            assignedPersonName: pt.assignedPersonName,
            assignedTeam: pt.assignedTeam,
            hall: pt.hall,
            requiresApproval: pt.requiresApproval ?? false,
            approvalStatus: 'approved',
            actionPayload: pt.actionPayload,
            executionLog: [
              {
                timestamp: nowShort,
                message: `Task generated from approved proposal #${proposal.id} by ${actor}.`,
                level: 'success',
              },
            ],
          };
        });
        setTasks((prev) => [...createdTasks, ...prev]);
      }

      // 4. Stage any proposed Announcement for Stage Host
      if (proposal.proposedAnnouncement && proposal.proposedAnnouncement.script) {
        createAnnouncement({
          ...proposal.proposedAnnouncement,
          projectId: proposal.projectId,
          script: proposal.proposedAnnouncement.script,
          status: proposal.proposedAnnouncement.status || 'draft',
          sourceProposalId: proposal.id,
        });
      }

      // 5. Mark proposal approved
      setProposals((prev) =>
        prev.map((p) =>
          p.id === proposalId
            ? {
                ...p,
                status: 'approved',
                resolvedAt,
                relatedIncidentId: createdIncidentId,
              }
            : p
        )
      );

      // 6. Log to Activity History
      addActivityLog({
        agentId: 'agent-chronos',
        agentName: actor,
        agentRole: 'scheduling_agenda',
        domain: 'event',
        projectId: proposal.projectId,
        projectTitle: targetProject?.title,
        type: 'schedule_updated',
        message: `Approved proposal: ${scheduleUpdates.length} schedule change(s), ${
          proposedTasks.length
        } task(s), ${proposal.proposedIncident ? '1 incident' : '0 incidents'}, ${
          proposal.proposedAnnouncement?.script ? '1 staged Stage Host announcement' : '0 announcements'
        }.`,
        details: proposal.sourceInstruction,
      });

      void syncToSupabase('proposals', {
        id: proposal.id,
        project_id: proposal.projectId,
        source_instruction: proposal.sourceInstruction,
        status: 'approved',
        resolved_at: resolvedAt,
      });
      void syncProposalToBackend({
        ...proposal,
        status: 'approved',
        resolvedAt,
        relatedIncidentId: createdIncidentId,
      });
      if ((scheduleUpdates.length > 0 || speakerUpdate) && targetProject) {
        const updatedAgenda = (targetProject.agenda || []).map((item) => {
          const update = scheduleUpdates.find((u) => u.sessionId === item.id);
          if (!update) return item;
          const parsedNewStart = parseTimeToMinutes(update.newTime);
          const computedEndTime =
            parsedNewStart !== null
              ? formatMinutesToTime(parsedNewStart + Math.max(15, item.durationMinutes || 30))
              : item.endTime;
          return {
            ...item,
            time: update.newTime || item.time,
            endTime: computedEndTime,
            status: (update.newStatus as AgendaItem['status']) || item.status,
            speaker: update.newSpeaker || item.speaker,
          };
        });
        const updatedSpeakers = (targetProject.speakers || []).map((spk) => {
          if (!speakerUpdate || spk.id !== speakerUpdate.speakerId) return spk;
          return {
            ...spk,
            status: speakerUpdate.newStatus,
            delayMinutes: speakerUpdate.delayMinutes,
          };
        });
        void syncProjectToBackend(
          { ...targetProject, agenda: updatedAgenda, speakers: updatedSpeakers },
          false
        );
      }
    },
    [
      proposals,
      projects,
      agents,
      createIncident,
      createAnnouncement,
      addActivityLog,
      syncToSupabase,
      syncProposalToBackend,
      syncProjectToBackend,
    ]
  );

  const rejectProposal = useCallback(
    (proposalId: string, reason = 'Rejected by operator', actor = 'Event Director') => {
      const proposal = proposals.find((p) => p.id === proposalId);
      if (!proposal) return;
      const resolvedAt = new Date().toISOString();

      setProposals((prev) =>
        prev.map((p) =>
          p.id === proposalId ? { ...p, status: 'rejected', resolvedAt } : p
        )
      );
      void syncProposalToBackend({ ...proposal, status: 'rejected', resolvedAt });

      addActivityLog({
        agentId: 'agent-chronos',
        agentName: actor,
        agentRole: 'scheduling_agenda',
        domain: 'event',
        projectId: proposal.projectId,
        type: 'alert',
        message: `Operational proposal rejected: "${proposal.sourceInstruction.slice(0, 80)}".`,
        details: reason,
      });
    },
    [proposals, addActivityLog, syncProposalToBackend]
  );

  // --- Clients, Decorations, Budget ---
  const createClientProfile = useCallback(
    (clientData: Omit<ClientProfile, 'id' | 'createdAt'>): ClientProfile => {
      const newClient: ClientProfile = {
        ...clientData,
        id: `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        workspaceId: clientData.workspaceId ?? currentWorkspaceId ?? 'demo-workspace',
        ownerId: clientData.ownerId ?? currentUserId ?? 'demo-workspace',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setClients((prev) => [newClient, ...prev]);
      void syncClientToBackend(newClient);
      return newClient;
    },
    [currentWorkspaceId, currentUserId, syncClientToBackend]
  );

  const updateClientProfile = useCallback(
    (updatedClient: ClientProfile) => {
      const next: ClientProfile = {
        ...updatedClient,
        updatedAt: new Date().toISOString(),
      };
      setClients((prev) => prev.map((c) => (c.id === next.id ? next : c)));
      void syncClientToBackend(next);
    },
    [syncClientToBackend]
  );

  const deleteClientProfile = useCallback((clientId: string) => {
    setClients((prev) => prev.filter((c) => c.id !== clientId));
  }, []);

  const addDecorationItem = useCallback(
    (
      projectId: string,
      itemData: Omit<DecorationRequirement, 'id' | 'projectId' | 'createdAt'>
    ): DecorationRequirement => {
      const now = new Date().toISOString();
      const newItem: DecorationRequirement = {
        ...itemData,
        id: `dec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        projectId,
        createdAt: now,
        updatedAt: now,
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, decorationItems: [newItem, ...(p.decorationItems || [])] }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            decorationItems: [newItem, ...(existing.decorationItems || [])],
          },
          false
        );
      }
      return newItem;
    },
    [syncProjectToBackend]
  );

  const updateDecorationItem = useCallback(
    (projectId: string, item: DecorationRequirement) => {
      const nextItem: DecorationRequirement = {
        ...item,
        updatedAt: new Date().toISOString(),
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                decorationItems: (p.decorationItems || []).map((d) =>
                  d.id === nextItem.id ? nextItem : d
                ),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            decorationItems: (existing.decorationItems || []).map((d) =>
              d.id === nextItem.id ? nextItem : d
            ),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const deleteDecorationItem = useCallback(
    (projectId: string, itemId: string) => {
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                decorationItems: (p.decorationItems || []).filter((d) => d.id !== itemId),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            decorationItems: (existing.decorationItems || []).filter(
              (d) => d.id !== itemId
            ),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const addBudgetItem = useCallback(
    (
      projectId: string,
      itemData: Omit<BudgetItem, 'id' | 'projectId' | 'createdAt'>
    ): BudgetItem => {
      const now = new Date().toISOString();
      const newItem: BudgetItem = {
        ...itemData,
        id: `bud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        projectId,
        createdAt: now,
        updatedAt: now,
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, budgetItems: [newItem, ...(p.budgetItems || [])] }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            budgetItems: [newItem, ...(existing.budgetItems || [])],
          },
          false
        );
      }
      return newItem;
    },
    [syncProjectToBackend]
  );

  const updateBudgetItem = useCallback(
    (projectId: string, item: BudgetItem) => {
      const nextItem: BudgetItem = {
        ...item,
        updatedAt: new Date().toISOString(),
      };
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                budgetItems: (p.budgetItems || []).map((b) =>
                  b.id === nextItem.id ? nextItem : b
                ),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            budgetItems: (existing.budgetItems || []).map((b) =>
              b.id === nextItem.id ? nextItem : b
            ),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const deleteBudgetItem = useCallback(
    (projectId: string, itemId: string) => {
      const existing = projectsRef.current.find((p) => p.id === projectId);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                budgetItems: (p.budgetItems || []).filter((b) => b.id !== itemId),
              }
            : p
        )
      );
      if (existing) {
        void syncProjectToBackend(
          {
            ...existing,
            budgetItems: (existing.budgetItems || []).filter((b) => b.id !== itemId),
          },
          false
        );
      }
    },
    [syncProjectToBackend]
  );

  const saveSarvamSettings = useCallback((newSettings: Partial<SarvamSettings>) => {
    setSarvamSettingsState((prev) => ({ ...prev, ...newSettings }));
  }, []);

  const saveSupabaseSettings = useCallback((newSettings: Partial<SupabaseSettings>) => {
    setSupabaseSettingsState((prev) => ({ ...prev, ...newSettings }));
  }, []);

  const resetToDefaultData = useCallback(() => {
    setAgents(INITIAL_AGENTS);
    setProjects(INITIAL_PROJECTS);
    setTasks(INITIAL_TASKS);
    setActivityLogs(INITIAL_ACTIVITY_LOGS);
    setIncidents(INITIAL_INCIDENTS);
    setAnnouncements(INITIAL_ANNOUNCEMENTS);
    setQaQuestions(INITIAL_QA_QUESTIONS);
    setProposals(INITIAL_PROPOSALS);
    setClients(INITIAL_CLIENTS);
    setSarvamSettingsState(DEFAULT_SARVAM_SETTINGS);
    setSupabaseSettingsState(DEFAULT_SUPABASE_SETTINGS);
    setEventBrief(null);
    setConversationMessages([]);
    setConversationPhase('initial');
    localStorage.clear();
  }, []);

  return (
    <EchoFrameContext.Provider
      value={{
        agents,
        projects,
        tasks,
        activityLogs,
        incidents,
        announcements,
        qaQuestions,
        proposals,
        clients,
        conflicts,
        sarvamSettings,
        supabaseSettings,
        activeTab,
        selectedProjectId,
        activeApprovalTask,
        activeExecutionResult,
        isExecutingWorkflow,
        eventBrief,
        conversationMessages,
        conversationPhase,
        activeAttendeeId,
        setActiveAttendeeId,
        addAttendee,
        updateAttendee,
        deleteAttendee,
        setActiveTab,
        setSelectedProjectId,
        setActiveApprovalTask,
        setActiveExecutionResult,
        setEventBrief,
        updateEventBrief,
        setConversationMessages,
        addConversationMessage,
        setConversationPhase,
        launchEventFromBrief,
        updateAgent,
        createAgent,
        createProject,
        updateProject,
        getVisibleProjectsForUser,
        createTask,
        updateTask,
        updateTaskStatus,
        approveTask,
        rejectTask,
        verifyTaskCompletion,
        addActivityLog,
        executeWorkflowPlan,
        saveSarvamSettings,
        saveSupabaseSettings,
        resetToDefaultData,
        createIncident,
        updateIncident,
        transitionIncidentStatus,
        addIncidentComment,
        addIncidentEvidence,
        createAnnouncement,
        updateAnnouncement,
        approveAnnouncement,
        markAnnouncementPlayed,
        submitQaQuestion,
        moderateQaQuestion,
        setQaPriority,
        addVolunteer,
        updateVolunteer,
        addVendor,
        updateVendor,
        addSpeaker,
        updateSpeaker,
        updateAgendaItem,
        addAgendaItem,
        stageProposal,
        approveProposal,
        rejectProposal,
        createClientProfile,
        updateClientProfile,
        deleteClientProfile,
        addDecorationItem,
        updateDecorationItem,
        deleteDecorationItem,
        addBudgetItem,
        updateBudgetItem,
        deleteBudgetItem,
      }}
    >
      {children}
    </EchoFrameContext.Provider>
  );
}

export function useEchoFrame() {
  const context = useContext(EchoFrameContext);
  if (!context) {
    throw new Error('useEchoFrame must be used within an EchoFrameProvider');
  }
  return context;
}
