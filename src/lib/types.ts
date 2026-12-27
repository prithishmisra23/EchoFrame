export type DomainType = 'event' | 'podcast' | 'shared';

export type EventLifecycleStatus =
  | 'Upcoming'
  | 'Preparing'
  | 'Live'
  | 'Completed'
  | 'Archived';

export type AccountType = 'personal' | 'business';

export type WorkspaceRole = 'owner' | 'admin' | 'coordinator' | 'stage_manager' | 'viewer';

export type PersonalEventCategory =
  | 'birthday'
  | 'anniversary'
  | 'wedding'
  | 'engagement'
  | 'housewarming'
  | 'house_party'
  | 'family_gathering'
  | 'religious_gathering'
  | 'college_event'
  | 'corporate_event'
  | 'custom';

export type VendorCategory =
  | 'decoration'
  | 'catering'
  | 'photography'
  | 'videography'
  | 'sound'
  | 'lighting'
  | 'furniture'
  | 'flowers'
  | 'transportation'
  | 'entertainment'
  | 'security'
  | 'venue'
  | 'av_tech'
  | 'hospitality'
  | 'other';

export interface WorkspaceInfo {
  id: string;
  name: string;
  accountType: AccountType;
  role: WorkspaceRole;
  ownerId: string;
  organizationName?: string;
  createdAt?: string;
}

export interface ClientProfile {
  id: string;
  workspaceId?: string;
  ownerId?: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  eventCount?: number;
  notes?: string;
  tags?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface DecorationReferenceImage {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface DecorationRequirement {
  id: string;
  projectId: string;
  areaName: string;
  title: string;
  theme?: string;
  colorPalette?: string[];
  itemsNeeded: string[];
  vendorId?: string;
  vendorName?: string;
  estimatedCost?: number;
  quotedCost?: number;
  actualCost?: number;
  status:
    | 'idea'
    | 'planned'
    | 'quoted'
    | 'approved'
    | 'ordered'
    | 'setup_in_progress'
    | 'ready';
  referenceImages?: DecorationReferenceImage[];
  internalNotes?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BudgetItem {
  id: string;
  projectId: string;
  category: VendorCategory | string;
  title: string;
  vendorId?: string;
  vendorName?: string;
  estimatedCost: number;
  quotedAmount?: number;
  actualCost?: number;
  advancePaid?: number;
  paymentStatus: 'unpaid' | 'advance_paid' | 'partial' | 'paid';
  dueDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IntrovertModeConfig {
  enabled: boolean;
  speakingFrequency: 'minimal' | 'balanced' | 'proactive';
  quietMode: boolean;
  autoRespondToGuests: boolean;
  preferWrittenConfirmations?: boolean;
}

export interface PersonalEventPlan {
  id?: string;
  sourceDescription?: string;
  category: PersonalEventCategory;
  title?: string;
  date?: string;
  time?: string;
  venue?: string;
  expectedGuests?: number;
  theme?: string;
  estimatedBudget?: number;
  activities?: string[];
  foodCatering?: string[];
  decorationPreferences?: string[];
  soundMusicNeeds?: string[];
  specialInstructions?: string;
  timelineSuggestions?: Array<{
    time: string;
    title: string;
    durationMinutes?: number;
    notes?: string;
  }>;
  hostingScript?: string;
  welcomeMessage?: string;
  guestEngagementActivities?: string[];
  gamesAndEntertainment?: string[];
  announcementSchedule?: Array<{
    time: string;
    cue: string;
    script: string;
  }>;
  preparationChecklist?: string[];
  shoppingAndVendorNeeds?: Array<{
    item: string;
    category: VendorCategory | string;
    notes?: string;
    isSuggestedOnly?: boolean;
  }>;
  eventDayChecklist?: string[];
  postEventFollowUps?: string[];
  isSuggestedOnly: true;
  generatedAt?: string;
}

export interface PublicPortalConfig {
  publicEnabled: boolean;
  showSchedule: boolean;
  showSpeakers: boolean;
  showVenue: boolean;
  showWifi?: boolean;
  showAnnouncements: boolean;
  showQa: boolean;
  showAssistant: boolean;
  showDecorationsPreview?: boolean;
  showSponsors: boolean;
  showPolicies: boolean;
  customWelcomeBanner?: string;
}

export type EchoFrameTab =
  | 'overview'
  | 'events'
  | 'operations'
  | 'schedule'
  | 'attendees'
  | 'team-vendors'
  | 'stage-host'
  | 'voice-inbox'
  | 'audience-qa'
  | 'integrations'
  | 'settings'
  | 'operator'
  | 'dashboard'
  | 'projects'
  | 'command'
  | 'agents'
  | 'personal-studio'
  | 'clients'
  | 'decorations'
  | 'budget';

export type IndicLanguageCode =
  | 'en-IN'
  | 'hi-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'bn-IN'
  | 'mr-IN';

export type AgentRole =
  // Event Agents
  | 'speaker_coordination'
  | 'attendee_support'
  | 'registrations_ticketing'
  | 'scheduling_agenda'
  | 'stage_hosting_mc'
  | 'post_event_feedback'
  // Podcast Agents
  | 'guest_coordination'
  | 'research_briefing'
  | 'interviewing_cohost'
  | 'episode_production'
  | 'content_distribution'
  // Custom
  | 'custom';

export type AgentStatus = 'active' | 'idle' | 'in_call' | 'processing' | 'paused';

export type AutonomyLevel = 'full_autonomous' | 'require_approval' | 'read_only';

export interface AgentTool {
  id: string;
  name: string;
  description: string;
  requiresApproval: boolean;
  category: 'voice' | 'email' | 'calendar' | 'research' | 'publishing' | 'system';
}

export interface AgentKnowledgeDoc {
  id: string;
  title: string;
  size: string;
  type: 'pdf' | 'doc' | 'link' | 'faq';
  lastUpdated: string;
  contentSnippet?: string;
}

export interface Agent {
  id: string;
  name: string;
  role: AgentRole;
  domain: DomainType;
  title: string;
  avatar: string;
  status: AgentStatus;
  autonomyLevel: AutonomyLevel;
  voiceConfig: {
    provider: 'sarvam' | 'browser';
    voiceId: string;
    voiceName: string;
    language?: IndicLanguageCode;
    pitch: number;
    speed: number;
    temperature: number;
  };
  systemPrompt: string;
  tools: AgentTool[];
  knowledgeDocs: AgentKnowledgeDoc[];
  totalCallsCompleted: number;
  totalTasksResolved: number;
  assignedProjectIds: string[];
}

export type ProjectType = 'event' | 'podcast';

export interface EventHall {
  id: string;
  name: string;
  capacity: number;
  zone: string;
  avEquipment: string[];
  status: 'operational' | 'issue' | 'maintenance' | 'standby';
}

export interface EventSpeaker {
  id: string;
  name: string;
  title: string;
  company: string;
  email: string;
  phone: string;
  bio?: string;
  sessionTitle: string;
  timeSlot: string;
  stage: string;
  status: 'confirmed' | 'pending' | 'unavailable' | 'delayed' | 'declined';
  delayMinutes?: number;
  notes?: string;
  lastAgentContact?: string;
}

export interface EventAttendee {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'hacker' | 'mentor' | 'judge' | 'vip' | 'organizer' | 'attendee';
  track?: string;
  teamName?: string;
  ticketTier?: string;
  badgeCode: string;
  languagePref?: 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'bn' | 'mr';
  checkInStatus: 'checked_in' | 'registered' | 'pending';
  lastAiInteraction?: string;
}

export interface EventVenueZone {
  name: string;
  description: string;
  stage?: string;
}

export interface EventVenueDetails {
  venueName: string;
  address: string;
  wifiSsid: string;
  wifiPassword?: string;
  emergencyContact?: string;
  registrationLocation?: string;
  cafeteriaLocation?: string;
  eventTimings?: string;
  rules?: string[];
  helpDeskLocation?: string;
  zones?: EventVenueZone[];
}

export interface EventFaq {
  question: string;
  answer: string;
  category: 'schedule' | 'wifi' | 'venue' | 'rules' | 'mentors' | 'food';
}

export interface Volunteer {
  id: string;
  name: string;
  role: string;
  team: string;
  assignedHall: string;
  phone: string;
  email: string;
  availability: 'available' | 'busy' | 'off_duty';
  currentTaskId?: string;
}

export interface Vendor {
  id: string;
  name: string;
  serviceCategory: string;
  contactName: string;
  phone: string;
  email: string;
  assignedLocation: string;
  deliveryStatus: 'scheduled' | 'in_transit' | 'delivered' | 'delayed' | 'issue';
  outstandingRequirements: string[];
  linkedIncidentIds: string[];
  operationalNotes: string;
  quotationAmount?: number;
  bookingStatus?: 'shortlisted' | 'quoted' | 'booked' | 'confirmed' | 'completed' | 'cancelled';
  paymentStatus?: 'unpaid' | 'advance_paid' | 'partial' | 'paid';
  deliverables?: string[];
}

export interface PodcastGuest {
  id: string;
  name: string;
  role: string;
  topic: string;
  episodeNumber: number;
  email: string;
  phone: string;
  status: 'booked' | 'briefing_ready' | 'recording_scheduled' | 'post_production';
  recordingDate: string;
}

export interface AgendaItem {
  id: string;
  time: string;
  endTime?: string;
  day?: string;
  title: string;
  description?: string;
  speaker: string;
  speakerId?: string;
  stage: string;
  hallId?: string;
  status: 'upcoming' | 'live' | 'completed' | 'delayed' | 'cancelled';
  durationMinutes: number;
  track?: string;
}

export interface EventSponsor {
  id: string;
  name: string;
  tier: 'title' | 'platinum' | 'gold' | 'partner' | 'community';
  description?: string;
  boothLocation?: string;
}

export interface Project {
  id: string;
  ownerId?: string;
  workspaceId?: string;
  accountScope?: AccountType;
  eventCategory?: PersonalEventCategory;
  clientId?: string;
  type: ProjectType;
  title: string;
  description: string;
  date: string;
  locationOrPlatform: string;
  status: 'planning' | 'active' | 'in_progress' | 'completed' | 'archived';
  lifecycleStatus?: EventLifecycleStatus;
  isDemo?: boolean;
  publicSlug?: string;
  assignedAgentIds: string[];
  metrics: {
    progressPercent: number;
    tasksTotal: number;
    tasksCompleted: number;
    speakersOrGuestsCount: number;
    registeredAttendeesCount?: number;
    callsMadeCount: number;
  };
  halls?: EventHall[];
  speakers?: EventSpeaker[];
  attendees?: EventAttendee[];
  volunteers?: Volunteer[];
  vendors?: Vendor[];
  guests?: PodcastGuest[];
  agenda?: AgendaItem[];
  venueDetails?: EventVenueDetails;
  faqs?: EventFaq[];
  sponsors?: EventSponsor[];
  policies?: string[];
  personalPlan?: PersonalEventPlan;
  decorationItems?: DecorationRequirement[];
  budgetItems?: BudgetItem[];
  publicConfig?: PublicPortalConfig;
  introvertMode?: IntrovertModeConfig;
  hostCustomInstructions?: string;
  hostPersonality?: HostPersonality;
  tags: string[];
}

export type TaskStatus = 'backlog' | 'in_progress' | 'awaiting_approval' | 'completed' | 'failed';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface TaskActionPayload {
  actionType:
    | 'voice_call'
    | 'email_outreach'
    | 'calendar_shift'
    | 'publish_content'
    | 'database_update'
    | 'schedule_shift'
    | 'notification_prep'
    | 'incident_action'
    | 'stage_announcement';
  recipient?: string;
  phone?: string;
  subject?: string;
  messageContent?: string;
  proposedChanges?: Record<string, any>;
}

export type TaskLifecycleState =
  | 'planned'
  | 'awaiting_approval'
  | 'queued'
  | 'executing'
  | 'succeeded'
  | 'failed';

export interface Task {
  id: string;
  projectId: string;
  projectTitle: string;
  title: string;
  description: string;
  assignedAgentId: string;
  status: TaskStatus;
  lifecycleState?: TaskLifecycleState;
  dependsOn?: string[];
  priority: TaskPriority;
  createdAt: string;
  completedAt?: string;
  dueDate?: string;
  assignedPersonId?: string;
  assignedPersonName?: string;
  assignedTeam?: string;
  hall?: string;
  completionVerified?: boolean;
  verifiedBy?: string;
  actionPayload?: TaskActionPayload;
  requiresApproval: boolean;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  provider?: string;
  result?: any;
  error?: string;
  executionId?: string;
  executionLog: {
    timestamp: string;
    message: string;
    level: 'info' | 'action' | 'warning' | 'success';
  }[];
}

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  agentRole: AgentRole;
  domain: DomainType;
  projectId?: string;
  projectTitle?: string;
  type:
    | 'call_completed'
    | 'call_started'
    | 'task_created'
    | 'approval_requested'
    | 'approval_granted'
    | 'alert'
    | 'agent_sync'
    | 'incident_updated'
    | 'announcement_played'
    | 'schedule_updated';
  message: string;
  details?: string;
}

export interface ExecutionResult {
  execution_id: string;
  agent_id: string;
  status: 'queued' | 'ringing' | 'in_progress' | 'completed' | 'failed';
  call_duration_seconds: number;
  transcript: {
    speaker: 'agent' | 'user';
    text: string;
    timestamp: string;
  }[];
  summary?: string;
  sentiment?: 'positive' | 'neutral' | 'skeptical' | 'enthusiastic';
  created_at: string;
  is_sandbox?: boolean;
  provider?: string;
  error?: string;
}

export interface SarvamSettings {
  apiKey: string;
  defaultLanguage: IndicLanguageCode;
  defaultVoiceId: string;
  ttsModel: string;
  sttModel: string;
  llmModel: string;
  sandboxMode: boolean;
}

export type IncidentStatus =
  | 'REPORTED'
  | 'TRIAGED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'VERIFIED';

export interface IncidentHistoryEntry {
  timestamp: string;
  actor: string;
  action: string;
  details?: string;
}

export interface Incident {
  id: string;
  projectId: string;
  projectTitle?: string;
  title: string;
  description: string;
  category: 'av_tech' | 'speaker' | 'venue' | 'vendor' | 'crowd_safety' | 'schedule' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  location: string;
  hallId?: string;
  relatedSessionId?: string;
  relatedSessionTitle?: string;
  responsiblePersonId?: string;
  responsiblePersonName?: string;
  createdAt: string;
  deadline?: string;
  status: IncidentStatus;
  evidence: string[];
  resolutionNotes?: string;
  sourceTranscript?: string;
  history: IncidentHistoryEntry[];
}

export type AnnouncementType =
  | 'speaker_intro'
  | 'session_intro'
  | 'session_closing'
  | 'speaker_transition'
  | 'break'
  | 'schedule_change'
  | 'venue_change'
  | 'custom';

export interface Announcement {
  id: string;
  projectId: string;
  hallId?: string;
  hallName?: string;
  sessionId?: string;
  sessionTitle?: string;
  type: AnnouncementType;
  language: IndicLanguageCode;
  voiceId: string;
  script: string;
  status: 'draft' | 'approved' | 'played';
  createdAt: string;
  approvedAt?: string;
  playedAt?: string;
  sourceProposalId?: string;
}

export interface QaQuestion {
  id: string;
  projectId: string;
  sessionId?: string;
  sessionTitle?: string;
  attendeeName: string;
  questionText: string;
  category: string;
  duplicateGroupId?: string;
  similarCount: number;
  status: 'pending' | 'approved' | 'rejected' | 'answered';
  priority: 'normal' | 'high' | 'pinned';
  createdAt: string;
  moderatorNote?: string;
}

export interface EventConflict {
  id: string;
  projectId: string;
  type:
    | 'speaker_overlap'
    | 'hall_overlap'
    | 'duration_exceeded'
    | 'missing_speaker'
    | 'missing_volunteer'
    | 'vendor_conflict'
    | 'dependency_blocked';
  severity: 'warning' | 'critical';
  title: string;
  description: string;
  affectedSessionIds?: string[];
  affectedTaskIds?: string[];
  affectedEntityNames: string[];
  suggestedFix?: string;
}

export interface ProposedScheduleUpdate {
  sessionId: string;
  sessionTitle: string;
  hall: string;
  oldTime: string;
  newTime: string;
  oldStatus: string;
  newStatus: string;
  newSpeaker?: string;
  reason: string;
}

export interface ProposedSpeakerUpdate {
  speakerId: string;
  speakerName: string;
  newStatus: EventSpeaker['status'];
  delayMinutes?: number;
}

export interface OperationalProposal {
  id: string;
  projectId: string;
  sourceInstruction: string;
  sourceTranscript?: string;
  extractedIntent: Record<string, any>;
  entityResolution: {
    matchedEntities: any[];
    ambiguous: boolean;
    candidates: any[];
    clarificationNeeded?: string;
  };
  detectedConflicts: EventConflict[];
  proposedScheduleUpdates?: ProposedScheduleUpdate[];
  proposedSpeakerUpdate?: ProposedSpeakerUpdate;
  proposedIncident?: Partial<Incident>;
  proposedTasks?: Partial<Task>[];
  proposedAnnouncement?: Partial<Announcement>;
  requiresApproval: boolean;
  status: 'pending_approval' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
  relatedIncidentId?: string;
}

export interface WorkflowStep {
  id: string;
  agentId: string;
  title: string;
  description: string;
  actionType: 'voice_call' | 'research' | 'schedule' | 'email' | 'analysis';
  requiresHumanApproval: boolean;
  dependsOn?: string[];
  status: 'pending' | 'in_progress' | 'awaiting_approval' | 'completed';
}

export interface WorkflowPlan {
  id: string;
  userPrompt: string;
  projectId: string;
  projectTitle: string;
  domain: DomainType;
  summary: string;
  steps: WorkflowStep[];
  status: 'draft' | 'executing' | 'completed';
}

// --- Event Operator Conversation Types ---

export interface EventBrief {
  id: string;
  name?: string;
  type?: string;
  description?: string;
  goals?: string;
  date?: string;
  timezone?: string;
  venue?: string;
  venueConfirmed?: boolean;
  expectedAttendance?: number;
  budget?: string;
  audience?: string;
  speakers?: string;
  sponsors?: string;
  registrationNeeds?: string;
  scheduleNeeds?: string;
  languages?: string[];
  constraints?: string;
  status: 'draft' | 'clarifying' | 'confirmed' | 'planning' | 'active';
  createdAt: string;
  updatedAt: string;
}

export interface AgentAssignment {
  agentId: string;
  agentName: string;
  role: string;
  reason: string;
}

export interface OrchestratorResponse {
  message: string;
  briefUpdates?: Partial<EventBrief>;
  questions?: string[];
  readyForPlanning: boolean;
  agentSuggestions?: AgentAssignment[];
  proposedTasks?: {
    title: string;
    description: string;
    agentRole: string;
    actionType: string;
    requiresApproval: boolean;
    dependsOn?: string[];
  }[];
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  briefUpdates?: Partial<EventBrief>;
  agentSuggestions?: AgentAssignment[];
  proposedTasks?: OrchestratorResponse['proposedTasks'];
  readyForPlanning?: boolean;
}

export type ConversationPhase =
  | 'initial'
  | 'understanding'
  | 'clarifying'
  | 'briefReady'
  | 'planning'
  | 'executing'
  | 'completed'
  | 'blocked';

// --- Autonomous AI Stage Host & Autopilot Briefing Types ---

export type HostBehaviorType =
  | 'welcome'
  | 'speaker_intro'
  | 'session_transition'
  | 'audience_qa'
  | 'break'
  | 'schedule_change'
  | 'closing'
  | 'safety'
  | 'conversational';

export type HostPersonality =
  | 'warm_conversational'
  | 'energetic_mc'
  | 'concise_professional'
  | 'professional_emcee'
  | 'friendly_casual'
  | 'energetic_entertaining'
  | 'elegant_formal'
  | 'traditional_indian'
  | 'minimal_speaking';

export type HostResponseLength = 'short' | 'medium' | 'detailed';

export interface HostConversationTurn {
  id: string;
  role: 'user' | 'host' | 'system';
  text: string;
  language: IndicLanguageCode;
  behavior?: HostBehaviorType;
  timestamp: string;
  provider?: 'sarvam_ai' | 'simulation' | 'browser';
  sourcesUsed?: string[];
  unavailable?: boolean;
}

export interface HostLaunchChecklistItem {
  id: string;
  label: string;
  status: 'ready' | 'warning' | 'missing';
  detail: string;
  actionHint?: string;
}

export interface EventAutopilotBriefing {
  generatedAt: string;
  happeningNow: AgendaItem[];
  comingNext: AgendaItem[];
  overdueTasks: Task[];
  unresolvedIncidents: Incident[];
  unconfirmedSpeakers: EventSpeaker[];
  delayedOrIssueVendors: Vendor[];
  activeConflicts: EventConflict[];
  pendingApprovalsCount: number;
  recommendedActions: {
    id: string;
    priority: 'high' | 'medium' | 'low';
    title: string;
    detail: string;
    targetTab: EchoFrameTab;
  }[];
}
