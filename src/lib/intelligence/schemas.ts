import { z } from 'zod';

export const SupportedLanguageSchema = z.enum([
  'en-IN',
  'hi-IN',
  'ta-IN',
  'te-IN',
  'kn-IN',
  'bn-IN',
  'mr-IN',
  'gu-IN',
  'ml-IN',
  'pa-IN',
  'od-IN',
]);

export const IncidentCategorySchema = z.enum([
  'av_tech',
  'speaker',
  'venue',
  'vendor',
  'crowd_safety',
  'schedule',
  'other',
]);

export const SeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);

export const CommandIntentTypeSchema = z.enum([
  'speaker_delay',
  'speaker_unavailable',
  'hall_issue',
  'av_incident',
  'vendor_delay',
  'schedule_shift',
  'announcement_request',
  'task_assignment',
  'status_query',
  'general_operation',
]);

export const ProposedTaskDraftSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  priority: SeveritySchema.default('medium'),
  actionType: z
    .enum([
      'schedule_shift',
      'notification_prep',
      'incident_action',
      'stage_announcement',
      'database_update',
      'calendar_shift',
      'email_outreach',
      'publish_content',
    ])
    .default('incident_action'),
  assignedTeam: z.string().optional(),
  assignedPersonHint: z.string().optional(),
  hallHint: z.string().optional(),
});

export const StructuredCommandSchema = z.object({
  intentType: CommandIntentTypeSchema,
  summary: z.string().min(1),
  language: z.string().default('en-IN'),
  targetEntities: z.object({
    speakers: z.array(z.string()).default([]),
    halls: z.array(z.string()).default([]),
    sessions: z.array(z.string()).default([]),
    volunteers: z.array(z.string()).default([]),
    vendors: z.array(z.string()).default([]),
  }),
  delayMinutes: z.number().int().min(0).max(720).nullable().optional(),
  newTime: z.string().nullable().optional(),
  targetHall: z.string().nullable().optional(),
  severity: SeveritySchema.default('medium'),
  incidentCategory: IncidentCategorySchema.default('other'),
  shouldCreateIncident: z.boolean().default(false),
  shouldProposeScheduleChange: z.boolean().default(false),
  shouldDraftAnnouncement: z.boolean().default(false),
  announcementType: z
    .enum([
      'speaker_intro',
      'session_intro',
      'session_closing',
      'speaker_transition',
      'break',
      'schedule_change',
      'venue_change',
      'custom',
    ])
    .optional(),
  suggestedTasks: z.array(ProposedTaskDraftSchema).default([]),
  confidence: z.number().min(0).max(1).default(0.8),
  reasoning: z.string().default(''),
});

export const VoiceIncidentSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  category: IncidentCategorySchema,
  severity: SeveritySchema,
  location: z.string().min(1),
  hallName: z.string().nullable().optional(),
  sessionTitle: z.string().nullable().optional(),
  speakerName: z.string().nullable().optional(),
  vendorName: z.string().nullable().optional(),
  recommendedTeam: z.string().nullable().optional(),
  immediateActions: z.array(z.string()).default([]),
});

export const AudienceAssistantSchema = z.object({
  answer: z.string().min(1),
  language: z.string().default('en-IN'),
  grounded: z.boolean().default(true),
  available: z.boolean().default(true),
  redirectToOrganizer: z.boolean().default(false),
  sourcesUsed: z
    .array(
      z.enum([
        'event_overview',
        'agenda',
        'speakers',
        'halls',
        'venue_details',
        'sponsors',
        'policies',
        'faqs',
        'announcements',
        'none',
      ])
    )
    .default([]),
  suggestedFollowUps: z.array(z.string()).default([]),
});

export const HostBehaviorSchema = z.enum([
  'welcome',
  'speaker_intro',
  'session_transition',
  'audience_qa',
  'break',
  'schedule_change',
  'closing',
  'safety',
  'conversational',
]);

export const HostPersonalitySchema = z.enum([
  'warm_conversational',
  'energetic_mc',
  'concise_professional',
  'professional_emcee',
  'friendly_casual',
  'energetic_entertaining',
  'elegant_formal',
  'traditional_indian',
  'minimal_speaking',
]);

export const IntrovertModeSchema = z.object({
  enabled: z.boolean().default(false),
  speakingFrequency: z.enum(['minimal', 'balanced', 'proactive']).default('balanced'),
  quietMode: z.boolean().default(false),
  autoRespondToGuests: z.boolean().default(true),
  preferWrittenConfirmations: z.boolean().optional(),
});

export const PersonalEventCategorySchema = z.enum([
  'birthday',
  'anniversary',
  'wedding',
  'engagement',
  'housewarming',
  'house_party',
  'family_gathering',
  'religious_gathering',
  'college_event',
  'corporate_event',
  'custom',
]);

const optionalString = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined));

export const PersonalEventExtractionSchema = z.object({
  title: z.string().min(1),
  category: PersonalEventCategorySchema.default('custom'),
  date: optionalString,
  time: optionalString,
  venue: optionalString,
  expectedGuests: z
    .number()
    .int()
    .min(1)
    .max(100000)
    .nullable()
    .optional()
    .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)),
  theme: optionalString,
  estimatedBudget: z
    .number()
    .min(0)
    .nullable()
    .optional()
    .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)),
  activities: z.array(z.string()).default([]),
  foodCatering: z.array(z.string()).default([]),
  decorationPreferences: z.array(z.string()).default([]),
  soundMusicNeeds: z.array(z.string()).default([]),
  specialInstructions: optionalString,
  // All 10 AI Planner outputs (strictly suggested-only)
  timelineSuggestions: z
    .array(
      z.object({
        time: z.string().min(1),
        title: z.string().min(1),
        durationMinutes: z
          .number()
          .int()
          .min(1)
          .max(720)
          .nullable()
          .optional()
          .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)),
        notes: optionalString,
      })
    )
    .default([]),
  hostingScript: z.string().min(1),
  welcomeMessage: z.string().min(1),
  guestEngagementActivities: z.array(z.string()).default([]),
  gamesAndEntertainment: z.array(z.string()).default([]),
  announcementSchedule: z
    .array(
      z.object({
        time: z.string().min(1),
        cue: z.string().min(1),
        script: z.string().min(1),
      })
    )
    .default([]),
  preparationChecklist: z.array(z.string()).default([]),
  shoppingAndVendorNeeds: z
    .array(
      z.object({
        item: z.string().min(1),
        category: z.string().min(1),
        notes: optionalString,
        isSuggestedOnly: z.literal(true).default(true),
      })
    )
    .default([]),
  eventDayChecklist: z.array(z.string()).default([]),
  postEventFollowUps: z.array(z.string()).default([]),
  isSuggestedOnly: z.literal(true).default(true),
});

export const HostResponseLengthSchema = z.enum([
  'short',
  'medium',
  'detailed',
]);

export const HostSourceSchema = z.enum([
  'event_overview',
  'agenda',
  'speakers',
  'halls',
  'venue_details',
  'sponsors',
  'policies',
  'faqs',
  'announcements',
  'conversation_history',
  'none',
]);

export const HostTurnResponseSchema = z.object({
  spokenText: z.string().min(1),
  language: z.string().default('en-IN'),
  behavior: HostBehaviorSchema.default('conversational'),
  grounded: z.boolean().default(true),
  available: z.boolean().default(true),
  redirectToOrganizer: z.boolean().default(false),
  sourcesUsed: z.array(HostSourceSchema).default([]),
  followUpPrompt: z.string().nullable().optional(),
  requiresConfirmation: z.boolean().default(false),
});

export const AnnouncementGenSchema = z.object({
  script: z.string().min(1),
  language: z.string().default('en-IN'),
  type: z.enum([
    'speaker_intro',
    'session_intro',
    'session_closing',
    'speaker_transition',
    'break',
    'schedule_change',
    'venue_change',
    'custom',
  ]),
  tone: z.string().default('warm and authoritative'),
  estimatedDurationSeconds: z.number().int().min(5).max(300).default(25),
  highlights: z.array(z.string()).default([]),
});

export const QaClassificationSchema = z.object({
  category: z.enum([
    'technical',
    'schedule',
    'logistics',
    'speaker',
    'career',
    'rules',
    'general',
  ]),
  isDuplicate: z.boolean().default(false),
  duplicateGroupId: z.string().nullable().default(null),
  matchedQuestionId: z.string().nullable().default(null),
  similarityReason: z.string().nullable().optional(),
  suggestedPriority: z.enum(['normal', 'high', 'pinned']).default('normal'),
  cleanSummary: z.string().min(1),
});

export type StructuredCommand = z.infer<typeof StructuredCommandSchema>;
export type VoiceIncident = z.infer<typeof VoiceIncidentSchema>;
export type AudienceAssistantResult = z.infer<typeof AudienceAssistantSchema>;
export type AnnouncementGenResult = z.infer<typeof AnnouncementGenSchema>;
export type QaClassificationResult = z.infer<typeof QaClassificationSchema>;
export type HostBehavior = z.infer<typeof HostBehaviorSchema>;
export type HostPersonality = z.infer<typeof HostPersonalitySchema>;
export type HostResponseLength = z.infer<typeof HostResponseLengthSchema>;
export type HostTurnResponse = z.infer<typeof HostTurnResponseSchema>;
export type IntrovertMode = z.infer<typeof IntrovertModeSchema>;
export type PersonalEventCategoryValue = z.infer<typeof PersonalEventCategorySchema>;
export type PersonalEventExtraction = z.infer<typeof PersonalEventExtractionSchema>;
