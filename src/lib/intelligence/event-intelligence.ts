import { detectEventConflicts } from '@/lib/conflict-engine';
import {
  callSarvamChatCompletion,
  LANGUAGE_LABELS,
  resolveSarvamLanguageCode,
  resolveSarvamTtsSpeaker,
} from '@/lib/server/sarvam';
import type {
  AgendaItem,
  Announcement,
  AnnouncementType,
  EventHall,
  EventSpeaker,
  HostBehaviorType,
  HostConversationTurn,
  HostPersonality,
  HostResponseLength,
  Incident,
  IndicLanguageCode,
  IntrovertModeConfig,
  OperationalProposal,
  PersonalEventCategory,
  PersonalEventPlan,
  Project,
  QaQuestion,
  Task,
  Volunteer,
} from '@/lib/types';
import { resolveEventEntities } from './entity-resolver';
import { reasonScheduleImpact } from './schedule-reasoner';
import {
  AnnouncementGenResult,
  AnnouncementGenSchema,
  AudienceAssistantResult,
  AudienceAssistantSchema,
  HostTurnResponse,
  HostTurnResponseSchema,
  PersonalEventExtraction,
  PersonalEventExtractionSchema,
  QaClassificationResult,
  QaClassificationSchema,
  StructuredCommand,
  StructuredCommandSchema,
} from './schemas';

function extractAndParseJson(raw: string): unknown | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function toIndicCode(lang?: string): IndicLanguageCode {
  const valid: IndicLanguageCode[] = [
    'en-IN',
    'hi-IN',
    'ta-IN',
    'te-IN',
    'kn-IN',
    'bn-IN',
    'mr-IN',
  ];
  return (valid.includes(lang as IndicLanguageCode) ? lang : 'en-IN') as IndicLanguageCode;
}

export function detectLanguageFromText(text: string, fallback = 'en-IN'): string {
  if (/[\u0900-\u097F]/.test(text)) {
    if (/(आहे|नाही|कृपया|येथे|सत्र|वेळ)/.test(text)) return 'mr-IN';
    return 'hi-IN';
  }
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  return resolveSarvamLanguageCode(fallback);
}

function pickResponsibleVolunteer(
  volunteers: Volunteer[],
  category: StructuredCommand['incidentCategory'],
  hallName?: string
): Volunteer | undefined {
  if (volunteers.length === 0) return undefined;
  const available = volunteers.filter((v) => v.availability !== 'off_duty');
  const pool = available.length > 0 ? available : volunteers;

  const teamHint =
    category === 'av_tech'
      ? 'av'
      : category === 'speaker' || category === 'schedule'
        ? 'stage'
        : category === 'venue' || category === 'crowd_safety'
          ? 'hospitality'
          : 'ops';

  if (hallName) {
    const hallMatch = pool.find(
      (v) =>
        v.assignedHall.toLowerCase().includes(hallName.toLowerCase()) &&
        v.availability === 'available'
    );
    if (hallMatch) return hallMatch;
  }

  const teamMatch = pool.find(
    (v) =>
      v.team.toLowerCase().includes(teamHint) ||
      v.role.toLowerCase().includes(teamHint)
  );
  if (teamMatch) return teamMatch;

  return pool.find((v) => v.availability === 'available') || pool[0];
}

function parseCommandDeterministically(
  text: string,
  language: string,
  project?: Project | null
): StructuredCommand {
  const lower = text.toLowerCase();
  const delayMatch = lower.match(/(\d{1,3})\s*(?:min|mins|minute|minutes|मिनट|நிமிட)/i);
  const delayMinutes = delayMatch ? parseInt(delayMatch[1], 10) : null;

  const timeMatch = text.match(/\b(\d{1,2}:\d{2}\s*(?:AM|PM)?)\b/i);
  const newTime = timeMatch ? timeMatch[1].toUpperCase() : null;

  const isUnavailable =
    /\b(unavailable|cannot make it|can't make it|cancelled|canceled|sick|missed flight|dropped out|absent)\b/.test(
      lower
    );
  const isDelay =
    /\b(delay|delayed|late|running late|stuck in traffic|postpone|push back|shift)\b/.test(lower) ||
    delayMinutes !== null;
  const isAvIssue =
    /\b(projector|mic|microphone|audio|sound|hdmi|screen|display|av|power|outage|flicker|speaker system|feedback)\b/.test(
      lower
    );
  const isVendor =
    /\b(vendor|catering|caterer|lunch|food|coffee|wifi|wi-fi|internet|signage|badge printer|delivery)\b/.test(
      lower
    );
  const isHallIssue =
    /\b(hall|auditorium|arena|room|ac|air conditioning|seating|crowd|overcrowded|gate|leak)\b/.test(
      lower
    );
  const isAnnouncementOnly =
    /\b(announce|announcement|stage host|welcome|introduce|break announcement)\b/.test(lower) &&
    !isDelay &&
    !isAvIssue &&
    !isUnavailable;

  let intentType: StructuredCommand['intentType'] = 'general_operation';
  let incidentCategory: StructuredCommand['incidentCategory'] = 'other';
  let severity: StructuredCommand['severity'] = 'medium';
  let shouldCreateIncident = false;
  let shouldProposeScheduleChange = false;
  let shouldDraftAnnouncement = false;

  if (isUnavailable) {
    intentType = 'speaker_unavailable';
    incidentCategory = 'speaker';
    severity = 'high';
    shouldCreateIncident = true;
    shouldProposeScheduleChange = true;
    shouldDraftAnnouncement = true;
  } else if (isAvIssue) {
    intentType = 'av_incident';
    incidentCategory = 'av_tech';
    severity = /\b(down|dead|broken|not working|critical|urgent|blackout)\b/.test(lower)
      ? 'critical'
      : 'high';
    shouldCreateIncident = true;
    shouldProposeScheduleChange = /\b(move|shift|relocate|delay|stuck)\b/.test(lower);
    shouldDraftAnnouncement = shouldProposeScheduleChange;
  } else if (isDelay) {
    intentType = 'speaker_delay';
    incidentCategory = 'schedule';
    severity = delayMinutes && delayMinutes >= 30 ? 'high' : 'medium';
    shouldCreateIncident = true;
    shouldProposeScheduleChange = true;
    shouldDraftAnnouncement = true;
  } else if (isVendor) {
    intentType = 'vendor_delay';
    incidentCategory = 'vendor';
    severity = /\b(urgent|missing|outage|down|stopped)\b/.test(lower) ? 'high' : 'medium';
    shouldCreateIncident = true;
  } else if (isHallIssue) {
    intentType = 'hall_issue';
    incidentCategory = /\b(crowd|safety|exit|stampede|security)\b/.test(lower)
      ? 'crowd_safety'
      : 'venue';
    severity = incidentCategory === 'crowd_safety' ? 'critical' : 'high';
    shouldCreateIncident = true;
    shouldProposeScheduleChange = true;
    shouldDraftAnnouncement = true;
  } else if (isAnnouncementOnly) {
    intentType = 'announcement_request';
    shouldDraftAnnouncement = true;
  } else if (/\b(assign|task|send|prepare|check|verify)\b/.test(lower)) {
    intentType = 'task_assignment';
  }

  // Extract entity hints using project records
  const entities = resolveEventEntities(project, text);

  return StructuredCommandSchema.parse({
    intentType,
    summary: text.slice(0, 180),
    language,
    targetEntities: {
      speakers: entities.resolvedSpeakers.map((s) => s.name),
      halls: entities.resolvedHalls.map((h) => h.name),
      sessions: entities.resolvedSessions.map((s) => s.title),
      volunteers: entities.resolvedVolunteers.map((v) => v.name),
      vendors: entities.resolvedVendors.map((v) => v.name),
    },
    delayMinutes,
    newTime,
    targetHall: entities.resolvedHalls[0]?.name || null,
    severity,
    incidentCategory,
    shouldCreateIncident,
    shouldProposeScheduleChange,
    shouldDraftAnnouncement,
    announcementType: isAnnouncementOnly
      ? 'custom'
      : shouldProposeScheduleChange
        ? 'schedule_change'
        : undefined,
    suggestedTasks: [],
    confidence: 0.78,
    reasoning: 'Analyzed via deterministic event intelligence fallback.',
  });
}

export interface AnalyzeCommandInput {
  instruction: string;
  transcript?: string;
  project?: Project | null;
  tasks?: Task[];
  incidents?: Incident[];
  language?: string;
  apiKey?: string;
  selectedEntities?: {
    speakerId?: string;
    hallId?: string;
    sessionId?: string;
    volunteerId?: string;
    vendorId?: string;
  };
}

export async function analyzeOperationalCommand(input: AnalyzeCommandInput): Promise<{
  commandAnalysis: StructuredCommand;
  operationalProposal: OperationalProposal;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
}> {
  const combinedText = [input.instruction, input.transcript]
    .filter((s) => typeof s === 'string' && s.trim().length > 0)
    .join(' — ')
    .trim();

  const effectiveLang = detectLanguageFromText(
    combinedText,
    input.language || 'en-IN'
  );
  const project = input.project || null;
  const tasks = input.tasks || [];
  const incidents = input.incidents || [];

  let commandAnalysis: StructuredCommand | null = null;
  let provider: 'sarvam_ai' | 'fallback' = 'fallback';
  let isConfigured = false;

  const projectContext = project
    ? {
        title: project.title,
        halls: (project.halls || []).map((h) => ({ id: h.id, name: h.name, status: h.status })),
        speakers: (project.speakers || []).map((s) => ({
          id: s.id,
          name: s.name,
          sessionTitle: s.sessionTitle,
          timeSlot: s.timeSlot,
          stage: s.stage,
          status: s.status,
        })),
        agenda: (project.agenda || []).map((a) => ({
          id: a.id,
          title: a.title,
          time: a.time,
          endTime: a.endTime,
          speaker: a.speaker,
          stage: a.stage,
          status: a.status,
        })),
        volunteers: (project.volunteers || []).map((v) => ({
          id: v.id,
          name: v.name,
          role: v.role,
          team: v.team,
          assignedHall: v.assignedHall,
          availability: v.availability,
        })),
        vendors: (project.vendors || []).map((v) => ({
          id: v.id,
          name: v.name,
          serviceCategory: v.serviceCategory,
          assignedLocation: v.assignedLocation,
          deliveryStatus: v.deliveryStatus,
        })),
      }
    : null;

  const systemPrompt = `You are EchoFrame Event Intelligence Engine. Parse the organizer's operational voice command or incident report into strict JSON.
Active Event Context:
${JSON.stringify(projectContext, null, 2)}

Output ONLY valid JSON matching:
{
  "intentType": "speaker_delay" | "speaker_unavailable" | "hall_issue" | "av_incident" | "vendor_delay" | "schedule_shift" | "announcement_request" | "task_assignment" | "status_query" | "general_operation",
  "summary": "concise 1-sentence operational summary",
  "language": "${effectiveLang}",
  "targetEntities": {
    "speakers": ["exact speaker name or fragment from instruction"],
    "halls": ["hall name or fragment from instruction"],
    "sessions": ["session title or fragment"],
    "volunteers": ["volunteer name if mentioned"],
    "vendors": ["vendor name if mentioned"]
  },
  "delayMinutes": number or null,
  "newTime": "HH:MM AM/PM" or null,
  "targetHall": "hall name" or null,
  "severity": "low" | "medium" | "high" | "critical",
  "incidentCategory": "av_tech" | "speaker" | "venue" | "vendor" | "crowd_safety" | "schedule" | "other",
  "shouldCreateIncident": boolean,
  "shouldProposeScheduleChange": boolean,
  "shouldDraftAnnouncement": boolean,
  "announcementType": "speaker_intro" | "session_intro" | "session_closing" | "speaker_transition" | "break" | "schedule_change" | "venue_change" | "custom",
  "suggestedTasks": [
    {
      "title": "Actionable task title",
      "description": "Concrete step referencing matched hall/speaker/session",
      "priority": "low" | "medium" | "high" | "critical",
      "actionType": "schedule_shift" | "notification_prep" | "incident_action" | "stage_announcement" | "database_update",
      "assignedTeam": "Stage Ops" | "AV Tech" | "Hospitality" | "Registration"
    }
  ],
  "confidence": 0.0 to 1.0,
  "reasoning": "Brief explanation of intent and operational impact"
}`;

  const llmResult = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: combinedText },
    ],
    temperature: 0.15,
    max_tokens: 1400,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  isConfigured = llmResult.isConfigured;

  if (llmResult.success && llmResult.content) {
    const parsedJson = extractAndParseJson(llmResult.content);
    const validated = StructuredCommandSchema.safeParse(parsedJson);
    if (validated.success) {
      commandAnalysis = validated.data;
      provider = 'sarvam_ai';
    }
  }

  if (!commandAnalysis) {
    commandAnalysis = parseCommandDeterministically(combinedText, effectiveLang, project);
  }

  // Resolve entities & explicitly detect ambiguity
  const entities = resolveEventEntities(project, combinedText, {
    ...commandAnalysis.targetEntities,
    selectedSpeakerId: input.selectedEntities?.speakerId,
    selectedHallId: input.selectedEntities?.hallId,
    selectedSessionId: input.selectedEntities?.sessionId,
    selectedVolunteerId: input.selectedEntities?.volunteerId,
    selectedVendorId: input.selectedEntities?.vendorId,
  });

  // Detect baseline conflicts
  const baselineConflicts = detectEventConflicts(project, tasks, incidents);

  // Reason schedule changes if applicable and not ambiguous on the primary entity
  const needsScheduleReasoning =
    commandAnalysis.shouldProposeScheduleChange ||
    commandAnalysis.intentType === 'speaker_delay' ||
    commandAnalysis.intentType === 'speaker_unavailable' ||
    commandAnalysis.intentType === 'hall_issue' ||
    commandAnalysis.intentType === 'schedule_shift' ||
    (commandAnalysis.intentType === 'av_incident' && entities.resolvedSessions.length > 0);

  const scheduleResult =
    needsScheduleReasoning && !entities.ambiguous
      ? reasonScheduleImpact({
          project,
          tasks,
          incidents,
          command: commandAnalysis,
          entities,
          language: effectiveLang,
        })
      : null;

  // Combine conflicts (deduplicated by id)
  const conflictMap = new Map(baselineConflicts.map((c) => [c.id, c]));
  if (scheduleResult) {
    for (const c of scheduleResult.simulatedConflicts) {
      conflictMap.set(c.id, c);
    }
  }
  const detectedConflicts = Array.from(conflictMap.values());

  // Build proposed incident if applicable
  const affectedHall: EventHall | undefined = entities.resolvedHalls[0];
  const affectedSession: AgendaItem | undefined =
    scheduleResult?.affectedSessions[0] || entities.resolvedSessions[0];
  const affectedSpeaker: EventSpeaker | undefined = entities.resolvedSpeakers[0];
  const responsibleVolunteer = pickResponsibleVolunteer(
    project?.volunteers || [],
    commandAnalysis.incidentCategory,
    affectedHall?.name || affectedSession?.stage
  );

  const nowStr = new Date().toISOString();
  const proposedIncident: Partial<Incident> | undefined = commandAnalysis.shouldCreateIncident
    ? {
        projectId: project?.id || 'proj-default',
        projectTitle: project?.title,
        title:
          commandAnalysis.summary.length <= 72
            ? commandAnalysis.summary
            : `${commandAnalysis.incidentCategory.toUpperCase()} Alert: ${affectedHall?.name || affectedSpeaker?.name || affectedSession?.title || 'Event Operations'}`,
        description: combinedText,
        category: commandAnalysis.incidentCategory,
        severity: commandAnalysis.severity,
        location:
          affectedHall?.name ||
          affectedSession?.stage ||
          entities.resolvedVendors[0]?.assignedLocation ||
          project?.locationOrPlatform ||
          'Main Venue',
        hallId: affectedHall?.id || affectedSession?.hallId,
        relatedSessionId: affectedSession?.id,
        relatedSessionTitle: affectedSession?.title,
        responsiblePersonId: responsibleVolunteer?.id,
        responsiblePersonName: responsibleVolunteer?.name,
        status: 'REPORTED',
        evidence: [`Command/Transcript logged at ${new Date().toLocaleTimeString()}`],
        sourceTranscript: input.transcript || input.instruction,
      }
    : undefined;

  // Build proposed tasks (combining LLM suggestions + deterministic operational actions)
  const proposedTasks: Partial<Task>[] = commandAnalysis.suggestedTasks.map((t, idx) => ({
    id: `task-prop-${Date.now()}-${idx + 1}`,
    projectId: project?.id || 'proj-default',
    projectTitle: project?.title || 'Event Operations',
    title: t.title,
    description: t.description,
    assignedAgentId:
      t.actionType === 'schedule_shift'
        ? 'agent-chronos'
        : t.actionType === 'stage_announcement'
          ? 'agent-nova'
          : 'agent-aria',
    priority: t.priority,
    assignedPersonId: responsibleVolunteer?.id,
    assignedPersonName: responsibleVolunteer?.name,
    assignedTeam: t.assignedTeam || responsibleVolunteer?.team,
    hall: t.hallHint || affectedHall?.name || affectedSession?.stage,
    requiresApproval: true,
    actionPayload: {
      actionType: t.actionType,
      recipient: affectedSpeaker?.name || responsibleVolunteer?.name,
      messageContent: t.description,
    },
  }));

  if (proposedTasks.length === 0) {
    if (scheduleResult && scheduleResult.proposedScheduleUpdates.length > 0) {
      const upd = scheduleResult.proposedScheduleUpdates[0];
      proposedTasks.push({
        id: `task-prop-${Date.now()}-sched`,
        projectId: project?.id || 'proj-default',
        projectTitle: project?.title || 'Event Operations',
        title: `Update Agenda Slot: ${upd.sessionTitle}`,
        description: `Shift "${upd.sessionTitle}" from ${upd.oldTime} to ${upd.newTime} at ${upd.hall}. Reason: ${upd.reason}`,
        assignedAgentId: 'agent-chronos',
        priority: commandAnalysis.severity,
        hall: upd.hall,
        requiresApproval: true,
        actionPayload: {
          actionType: 'schedule_shift',
          messageContent: upd.reason,
          proposedChanges: upd,
        },
      });
    }

    if (commandAnalysis.shouldCreateIncident) {
      proposedTasks.push({
        id: `task-prop-${Date.now()}-inc`,
        projectId: project?.id || 'proj-default',
        projectTitle: project?.title || 'Event Operations',
        title: `Dispatch ${responsibleVolunteer?.team || 'Operations'} for ${affectedHall?.name || 'Venue'}`,
        description: `Investigate and resolve: "${combinedText}". Assigned to ${responsibleVolunteer?.name || 'On-duty Lead'}.`,
        assignedAgentId: 'agent-atlas',
        priority: commandAnalysis.severity,
        assignedPersonId: responsibleVolunteer?.id,
        assignedPersonName: responsibleVolunteer?.name,
        assignedTeam: responsibleVolunteer?.team,
        hall: affectedHall?.name || affectedSession?.stage,
        requiresApproval: true,
        actionPayload: {
          actionType: 'incident_action',
          recipient: responsibleVolunteer?.name,
          messageContent: combinedText,
        },
      });
    }

    if (commandAnalysis.shouldDraftAnnouncement || scheduleResult?.proposedAnnouncement) {
      proposedTasks.push({
        id: `task-prop-${Date.now()}-ann`,
        projectId: project?.id || 'proj-default',
        projectTitle: project?.title || 'Event Operations',
        title: `Stage Multilingual Announcement (${effectiveLang})`,
        description:
          scheduleResult?.proposedAnnouncement?.script ||
          `Prepare Stage Host announcement regarding: ${commandAnalysis.summary}`,
        assignedAgentId: 'agent-nova',
        priority: 'medium',
        hall: affectedHall?.name || affectedSession?.stage,
        requiresApproval: true,
        actionPayload: {
          actionType: 'stage_announcement',
          messageContent:
            scheduleResult?.proposedAnnouncement?.script || commandAnalysis.summary,
        },
      });
    }
  }

  // Generate or polish announcement draft if needed
  let proposedAnnouncement = scheduleResult?.proposedAnnouncement;
  if (!proposedAnnouncement && commandAnalysis.shouldDraftAnnouncement) {
    const generated = await generateAnnouncementScript({
      project,
      sessionId: affectedSession?.id,
      hallId: affectedHall?.id,
      speakerId: affectedSpeaker?.id,
      type: commandAnalysis.announcementType || 'custom',
      language: effectiveLang,
      customInstructions: combinedText,
      apiKey: input.apiKey,
    });
    proposedAnnouncement = {
      projectId: project?.id || 'proj-default',
      hallId: affectedHall?.id,
      hallName: affectedHall?.name || affectedSession?.stage,
      sessionId: affectedSession?.id,
      sessionTitle: affectedSession?.title,
      type: commandAnalysis.announcementType || 'custom',
      language: toIndicCode(effectiveLang),
      voiceId: resolveSarvamTtsSpeaker(undefined, effectiveLang),
      script: generated.announcement.script,
      status: 'draft',
    };
  } else if (proposedAnnouncement && isConfigured && project) {
    // Polish schedule change announcement in target language with Sarvam 105B
    const generated = await generateAnnouncementScript({
      project,
      sessionId: proposedAnnouncement.sessionId,
      hallId: proposedAnnouncement.hallId,
      speakerId: affectedSpeaker?.id,
      type: proposedAnnouncement.type || 'schedule_change',
      language: effectiveLang,
      customInstructions: proposedAnnouncement.script,
      apiKey: input.apiKey,
    });
    proposedAnnouncement.script = generated.announcement.script;
    proposedAnnouncement.voiceId = resolveSarvamTtsSpeaker(undefined, effectiveLang);
  }

  const operationalProposal: OperationalProposal = {
    id: `prop-${Date.now().toString(36)}`,
    projectId: project?.id || 'proj-default',
    sourceInstruction: input.instruction,
    sourceTranscript: input.transcript,
    extractedIntent: {
      ...commandAnalysis,
      scheduleReasoning: scheduleResult?.reasoning,
    },
    entityResolution: {
      matchedEntities: entities.matchedEntities,
      ambiguous: entities.ambiguous,
      candidates: entities.candidates,
      clarificationNeeded: entities.clarificationNeeded,
    },
    detectedConflicts,
    proposedScheduleUpdates:
      scheduleResult && scheduleResult.proposedScheduleUpdates.length > 0
        ? scheduleResult.proposedScheduleUpdates
        : undefined,
    proposedSpeakerUpdate: scheduleResult?.proposedSpeakerUpdate,
    proposedIncident,
    proposedTasks: proposedTasks.length > 0 ? proposedTasks : undefined,
    proposedAnnouncement,
    requiresApproval: true,
    status: 'pending_approval',
    createdAt: nowStr,
  };

  return {
    commandAnalysis,
    operationalProposal,
    provider,
    isConfigured,
  };
}

// --- 2. Grounded Audience Assistant Q&A ---

export interface AudienceAssistantInput {
  query: string;
  project?: Project | null;
  announcements?: Announcement[];
  language?: string;
  apiKey?: string;
}

function buildPublicEventContext(project: Project | null | undefined, announcements: Announcement[]) {
  if (!project) return null;

  // STRICT PRIVACY BOUNDARY:
  // Never include incidents, vendors, volunteers, tasks, attendees, or speaker contact phones/emails/notes.
  const approvedAnnouncements = (announcements || [])
    .filter((a) => (!project.id || a.projectId === project.id) && (a.status === 'approved' || a.status === 'played'))
    .map((a) => ({
      type: a.type,
      hallName: a.hallName,
      sessionTitle: a.sessionTitle,
      language: a.language,
      script: a.script,
      status: a.status,
      approvedAt: a.approvedAt,
    }));

  return {
    title: project.title,
    description: project.description,
    date: project.date,
    locationOrPlatform: project.locationOrPlatform,
    venueDetails: project.venueDetails
      ? {
          venueName: project.venueDetails.venueName,
          address: project.venueDetails.address,
          wifiSsid: project.venueDetails.wifiSsid,
          wifiPassword: project.venueDetails.wifiPassword,
          emergencyContact: project.venueDetails.emergencyContact,
          registrationLocation: project.venueDetails.registrationLocation,
          cafeteriaLocation: project.venueDetails.cafeteriaLocation,
          eventTimings: project.venueDetails.eventTimings,
          rules: project.venueDetails.rules,
          helpDeskLocation: project.venueDetails.helpDeskLocation,
          zones: project.venueDetails.zones,
        }
      : undefined,
    halls: (project.halls || []).map((h) => ({
      name: h.name,
      capacity: h.capacity,
      zone: h.zone,
    })),
    agenda: (project.agenda || []).map((a) => ({
      time: a.time,
      endTime: a.endTime,
      day: a.day,
      title: a.title,
      description: a.description,
      speaker: a.speaker,
      stage: a.stage,
      status: a.status,
      durationMinutes: a.durationMinutes,
      track: a.track,
    })),
    speakers: (project.speakers || []).map((s) => ({
      name: s.name,
      title: s.title,
      company: s.company,
      bio: s.bio,
      sessionTitle: s.sessionTitle,
      timeSlot: s.timeSlot,
      stage: s.stage,
      status: s.status,
      delayMinutes: s.delayMinutes,
    })),
    sponsors: (project.sponsors || []).map((sp) => ({
      name: sp.name,
      tier: sp.tier,
      description: sp.description,
      boothLocation: sp.boothLocation,
    })),
    policies: project.policies || [],
    faqs: project.faqs || [],
    approvedAnnouncements,
    personalEventPublic: project.personalPlan
      ? {
          title: project.personalPlan.title,
          category: project.personalPlan.category,
          theme: project.personalPlan.theme,
          welcomeMessage: project.personalPlan.welcomeMessage,
          timelineSuggestions: project.personalPlan.timelineSuggestions,
          guestEngagementActivities: project.personalPlan.guestEngagementActivities,
          gamesAndEntertainment: project.personalPlan.gamesAndEntertainment,
          foodCatering: project.personalPlan.foodCatering,
        }
      : undefined,
  };
}

function localizedUnavailableMessage(language: string, helpDesk?: string): string {
  const desk = helpDesk || 'the Event Help Desk';
  switch (language) {
    case 'hi-IN':
      return `यह जानकारी आधिकारिक इवेंट डेटाबेस या स्वीकृत घोषणाओं में उपलब्ध नहीं है। कृपया सटीक सहायता के लिए ${desk} पर आयोजकों से संपर्क करें।`;
    case 'ta-IN':
      return `இந்த தகவல் அதிகாரப்பூர்வ நிகழ்வு தரவுத்தளத்தில் அல்லது அங்கீகரிக்கப்பட்ட அறிவிப்புகளில் இல்லை. தயவுசெய்து ${desk}-இல் உள்ள ஏற்பாட்டாளர்களை அணுகவும்.`;
    case 'te-IN':
      return `ఈ సమాచారం అధికారిక ఈవెంట్ డేటాబేస్ లేదా ఆమోదించబడిన ప్రకటనలలో అందుబాటులో లేదు. దయచేసి ${desk} వద్ద నిర్వాహకులను సంప్రదించండి.`;
    case 'kn-IN':
      return `ಈ ಮಾಹಿತಿಯು ಅಧಿಕೃತ ಈವೆಂಟ್ ಡೇಟಾಬೇಸ್ ಅಥವಾ ಅನುಮೋದಿತ ಪ್ರಕಟಣೆಗಳಲ್ಲಿ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ${desk} ನಲ್ಲಿ ಸಂಘಟಕರನ್ನು ಸಂಪರ್ಕಿಸಿ.`;
    case 'bn-IN':
      return `এই তথ্যটি অফিসিয়াল ইভেন্ট ডাটাবেস বা অনুমোদিত ঘোষণায় পাওয়া যায়নি। সঠিক সহায়তার জন্য অনুগ্রহ করে ${desk}-এ আয়োজকদের সাথে যোগাযোগ করুন।`;
    case 'mr-IN':
      return `ही माहिती अधिकृत इव्हेंट डेटाबेस किंवा मंजूर घोषणांमध्ये उपलब्ध नाही. कृपया मदतीसाठी ${desk} येथील आयोजकांशी संपर्क साधा.`;
    default:
      return `I could not find verified information about that in the official event guide or approved announcements. Please check with the organizers at ${desk} for assistance.`;
  }
}

function answerAudienceDeterministically(
  query: string,
  publicCtx: ReturnType<typeof buildPublicEventContext>,
  language: string
): AudienceAssistantResult {
  if (!publicCtx) {
    return {
      answer: localizedUnavailableMessage(language),
      language,
      grounded: true,
      available: false,
      redirectToOrganizer: true,
      sourcesUsed: ['none'],
      suggestedFollowUps: ['Where is the registration desk?', 'What is the Wi-Fi password?'],
    };
  }

  const lower = query.toLowerCase();
  const helpDesk = publicCtx.venueDetails?.helpDeskLocation || 'the Event Help Desk';

  // Refuse private/internal queries explicitly
  if (
    /\b(vendor|catering invoice|volunteer phone|private incident|internal note|speaker phone|speaker email|budget|salary)\b/.test(
      lower
    )
  ) {
    return {
      answer: localizedUnavailableMessage(language, helpDesk),
      language,
      grounded: true,
      available: false,
      redirectToOrganizer: true,
      sourcesUsed: ['none'],
      suggestedFollowUps: ['Show today’s agenda', 'Where is the cafeteria?'],
    };
  }

  // 1. Wi-Fi queries
  if (/\b(wifi|wi-fi|internet|password|network|ssid|वाई-फाई|இணையம்)\b/.test(lower) && publicCtx.venueDetails?.wifiSsid) {
    return {
      answer: `Official Event Wi-Fi: Network "${publicCtx.venueDetails.wifiSsid}"${publicCtx.venueDetails.wifiPassword ? `, Password: "${publicCtx.venueDetails.wifiPassword}"` : ''}.`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['venue_details'],
      suggestedFollowUps: ['Where is the help desk?', 'What are the event timings?'],
    };
  }

  // 2. Food / Cafeteria / Lunch / Registration / Help Desk / Emergency
  if (/\b(food|lunch|dinner|breakfast|cafeteria|canteen|coffee|snacks|खाना|உணவு)\b/.test(lower) && publicCtx.venueDetails?.cafeteriaLocation) {
    const foodFaq = publicCtx.faqs.find((f) => f.category === 'food');
    return {
      answer: `Cafeteria & Dining: ${publicCtx.venueDetails.cafeteriaLocation}.${foodFaq ? ` ${foodFaq.answer}` : ''}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: foodFaq ? ['venue_details', 'faqs'] : ['venue_details'],
      suggestedFollowUps: ['Where is the registration desk?'],
    };
  }

  if (/\b(register|registration|badge|check-in|checkin|पंजीकरण|பதிவு)\b/.test(lower) && publicCtx.venueDetails?.registrationLocation) {
    return {
      answer: `Registration & Badge Pickup is located at: ${publicCtx.venueDetails.registrationLocation}.${publicCtx.venueDetails.eventTimings ? ` Event timings: ${publicCtx.venueDetails.eventTimings}.` : ''}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['venue_details'],
      suggestedFollowUps: ['What is the Wi-Fi password?'],
    };
  }

  if (/\b(help desk|helpdesk|organizer|lost|support|emergency|contact)\b/.test(lower) && publicCtx.venueDetails) {
    const parts = [
      publicCtx.venueDetails.helpDeskLocation
        ? `Help Desk: ${publicCtx.venueDetails.helpDeskLocation}`
        : null,
      publicCtx.venueDetails.emergencyContact
        ? `Emergency Contact: ${publicCtx.venueDetails.emergencyContact}`
        : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      return {
        answer: parts.join('. ') + '.',
        language,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['venue_details'],
        suggestedFollowUps: ['What are the event rules?'],
      };
    }
  }

  if (/\b(rule|rules|guideline|policy|policies|bring|allowed|prohibited|नियम|விதி)\b/.test(lower)) {
    const policyItems = [
      ...(publicCtx.policies || []),
      ...(publicCtx.venueDetails?.rules || []),
    ].filter(Boolean);
    if (policyItems.length > 0) {
      return {
        answer: `Official Event Rules & Policies: ${policyItems.join(' • ')}`,
        language,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed:
          publicCtx.policies.length > 0 && publicCtx.venueDetails?.rules?.length
            ? ['policies', 'venue_details']
            : publicCtx.policies.length > 0
              ? ['policies']
              : ['venue_details'],
        suggestedFollowUps: ['Where is the help desk?'],
      };
    }
  }

  // 2b. Sponsors & Partners
  if (/\b(sponsor|sponsors|partner|partners|booth|expo|exhibitor)\b/.test(lower) && publicCtx.sponsors.length > 0) {
    return {
      answer: `Official Event Sponsors & Partners:\n${publicCtx.sponsors
        .map((sp) => `• ${sp.name} (${sp.tier.toUpperCase()})${sp.boothLocation ? ` — ${sp.boothLocation}` : ''}${sp.description ? `: ${sp.description}` : ''}`)
        .join('\n')}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['sponsors'],
      suggestedFollowUps: ['Show today’s agenda', 'Where is the help desk?'],
    };
  }

  // 3. Approved announcements
  if (/\b(announcement|update|delay|reschedule|latest|news|घोषणा|அறிவிப்பு)\b/.test(lower) && publicCtx.approvedAnnouncements.length > 0) {
    const latest = publicCtx.approvedAnnouncements.slice(0, 3);
    return {
      answer: `Latest approved announcements:\n${latest.map((a) => `• ${a.hallName ? `[${a.hallName}] ` : ''}${a.script}`).join('\n')}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['announcements'],
      suggestedFollowUps: ['Show upcoming sessions'],
    };
  }

  // Tokenize query excluding stop words and separate generic event/temporal words from specific nouns
  const AUDIENCE_STOP_WORDS = new Set([
    'what', 'where', 'when', 'which', 'who', 'whom', 'whose', 'how', 'why',
    'are', 'was', 'were', 'will', 'can', 'could', 'would', 'should', 'does', 'did',
    'the', 'this', 'that', 'these', 'those', 'and', 'for', 'with', 'from', 'about',
    'into', 'onto', 'upon', 'tell', 'show', 'give', 'please', 'there', 'here',
    'any', 'some', 'all', 'you', 'your', 'our', 'has', 'have', 'had', 'not',
  ]);
  const GENERIC_EVENT_WORDS = new Set([
    'schedule', 'agenda', 'timing', 'timings', 'time', 'session', 'sessions',
    'event', 'today', 'now', 'current', 'currently', 'next', 'upcoming', 'live',
    'happening', 'going', 'venue', 'hall', 'halls', 'stage', 'room', 'speaker',
    'speakers', 'talk', 'talks', 'details', 'info', 'information', 'latest',
    'bio', 'biography', 'profile', 'background', 'direction', 'directions',
    'located', 'location', 'zone', 'zones', 'way', 'find',
  ]);

  const contentTokens = lower
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 3 && !AUDIENCE_STOP_WORDS.has(t));
  const specificTokens = contentTokens.filter((t) => !GENERIC_EVENT_WORDS.has(t));

  // If the user introduced specific domain terms (e.g., "helicopter", "landing", "vip")
  // check how many actually exist anywhere in the public event DB before matching generic words.
  if (specificTokens.length > 0) {
    const publicCorpus = JSON.stringify(publicCtx).toLowerCase();
    const corpusHits = specificTokens.filter((t) => publicCorpus.includes(t));
    if (corpusHits.length === 0) {
      return {
        answer: localizedUnavailableMessage(language, helpDesk),
        language,
        grounded: true,
        available: false,
        redirectToOrganizer: true,
        sourcesUsed: ['none'],
        suggestedFollowUps: ['Show the event schedule', 'Where is the help desk?'],
      };
    }
  }

  // 4. Current / next / live sessions query
  if (
    /\b(happening now|current|next session|what's next|upcoming session|live session)\b/.test(lower) &&
    specificTokens.length === 0 &&
    publicCtx.agenda.length > 0
  ) {
    const liveOrUpcoming = publicCtx.agenda.filter(
      (a) => a.status === 'live' || a.status === 'upcoming' || a.status === 'delayed'
    );
    const items = (liveOrUpcoming.length > 0 ? liveOrUpcoming : publicCtx.agenda).slice(0, 4);
    return {
      answer: `Current & upcoming sessions for ${publicCtx.title}:\n${items.map((a) => `• [${a.status.toUpperCase()}] ${a.time}${a.endTime ? `-${a.endTime}` : ''}: "${a.title}" — ${a.speaker} (${a.stage})`).join('\n')}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['agenda'],
      suggestedFollowUps: ['Where is the auditorium?', 'What is the Wi-Fi password?'],
    };
  }

  // 5. Match FAQs using meaningful tokens only (require specific token match when specificTokens exist)
  const faqTokens = specificTokens.length > 0 ? specificTokens : contentTokens;
  let bestFaq: { question: string; answer: string; score: number } | null = null;
  for (const faq of publicCtx.faqs) {
    const target = `${faq.question} ${faq.answer}`.toLowerCase();
    const hits = faqTokens.filter((t) => target.includes(t)).length;
    if (hits > 0 && (!bestFaq || hits > bestFaq.score)) {
      bestFaq = { question: faq.question, answer: faq.answer, score: hits };
    }
  }
  if (bestFaq && (bestFaq.score >= 2 || (faqTokens.length === 1 && bestFaq.score === 1))) {
    return {
      answer: bestFaq.answer,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['faqs'],
      suggestedFollowUps: ['Show the event schedule'],
    };
  }

  // 6. Match Halls, Speakers, or Agenda sessions by specific tokens
  const entityTokens = specificTokens.length > 0 ? specificTokens : contentTokens;
  const matchedHalls =
    entityTokens.length > 0
      ? publicCtx.halls.filter((h) =>
          entityTokens.some((t) => `${h.name} ${h.zone}`.toLowerCase().includes(t))
        )
      : [];
  const matchedSpeakers =
    entityTokens.length > 0
      ? publicCtx.speakers.filter((s) =>
          entityTokens.some((t) => `${s.name} ${s.company} ${s.sessionTitle}`.toLowerCase().includes(t))
        )
      : [];
  const matchedAgenda =
    entityTokens.length > 0
      ? publicCtx.agenda.filter((a) =>
          entityTokens.some((t) => `${a.title} ${a.speaker} ${a.stage} ${a.track || ''}`.toLowerCase().includes(t))
        )
      : [];

  const asksDirections = /\b(where|direction|directions|located|location|zone|way|find)\b/.test(lower);
  const asksSpeakerBio = /\b(bio|biography|profile|background|who is|about)\b/.test(lower);

  if (asksDirections && matchedHalls.length > 0) {
    const hallLines = matchedHalls.slice(0, 3).map(
      (h) => `• ${h.name} is located in ${h.zone} (capacity ${h.capacity}).`
    );
    return {
      answer: hallLines.join('\n'),
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['halls'],
      suggestedFollowUps: ['What is happening in this hall?', 'Where is the help desk?'],
    };
  }

  if (asksSpeakerBio && matchedSpeakers.length > 0) {
    const speakerLines = matchedSpeakers.slice(0, 3).map(
      (sp) =>
        `• ${sp.name} (${sp.title}, ${sp.company}) — "${sp.sessionTitle}" at ${sp.timeSlot} in ${sp.stage}.${sp.bio ? ` ${sp.bio}` : ''}`
    );
    return {
      answer: speakerLines.join('\n'),
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['speakers'],
      suggestedFollowUps: ['Where is the hall located?'],
    };
  }

  if (matchedAgenda.length > 0 || matchedSpeakers.length > 0 || matchedHalls.length > 0) {
    const lines: string[] = [];
    for (const ag of matchedAgenda.slice(0, 4)) {
      lines.push(
        `• ${ag.time}${ag.endTime ? `-${ag.endTime}` : ''}: "${ag.title}" by ${ag.speaker} at ${ag.stage} (${ag.status})`
      );
    }
    if (lines.length === 0 && matchedSpeakers.length > 0) {
      for (const sp of matchedSpeakers.slice(0, 3)) {
        lines.push(
          `• ${sp.name} (${sp.title}, ${sp.company}) — "${sp.sessionTitle}" at ${sp.timeSlot} in ${sp.stage}.${sp.bio ? ` ${sp.bio}` : ''}`
        );
      }
    }
    if (lines.length === 0 && matchedHalls.length > 0) {
      for (const h of matchedHalls.slice(0, 3)) {
        lines.push(`• ${h.name} — ${h.zone} (capacity ${h.capacity})`);
      }
    }
    return {
      answer: lines.join('\n'),
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed:
        matchedAgenda.length > 0 ? ['agenda'] : matchedSpeakers.length > 0 ? ['speakers'] : ['halls'],
      suggestedFollowUps: ['Where is the hall located?'],
    };
  }

  // 7. Broad schedule / venue / hall query (only when no unmatched specific nouns remain)
  if (
    /\b(schedule|agenda|timing|timings|session|sessions|today|what's next)\b/.test(lower) &&
    specificTokens.length === 0 &&
    publicCtx.agenda.length > 0
  ) {
    const upcoming = publicCtx.agenda.slice(0, 5);
    return {
      answer: `Here are the scheduled sessions for ${publicCtx.title}:\n${upcoming.map((a) => `• ${a.time}: "${a.title}" — ${a.speaker} (${a.stage}, ${a.status})`).join('\n')}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['agenda'],
      suggestedFollowUps: ['What is the Wi-Fi password?'],
    };
  }

  if (
    /\b(venue|address|where|location|hall|halls|zone|zones)\b/.test(lower) &&
    specificTokens.length === 0 &&
    publicCtx.venueDetails
  ) {
    const hallList = publicCtx.halls.map((h) => `${h.name} (${h.zone})`).join(', ');
    return {
      answer: `${publicCtx.title} is hosted at ${publicCtx.venueDetails.venueName}, ${publicCtx.venueDetails.address}.${hallList ? ` Halls: ${hallList}.` : ''}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['venue_details', 'halls'],
      suggestedFollowUps: ['Where is registration?'],
    };
  }

  // Not found in grounded DB -> refuse to invent!
  return {
    answer: localizedUnavailableMessage(language, helpDesk),
    language,
    grounded: true,
    available: false,
    redirectToOrganizer: true,
    sourcesUsed: ['none'],
    suggestedFollowUps: ['Show the event schedule', 'Where is the help desk?'],
  };
}

export async function answerAudienceQuestion(input: AudienceAssistantInput): Promise<{
  response: AudienceAssistantResult;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
}> {
  const effectiveLang = detectLanguageFromText(input.query, input.language || 'en-IN');
  const publicContext = buildPublicEventContext(input.project, input.announcements || []);

  const helpDesk = publicContext?.venueDetails?.helpDeskLocation || 'the Event Help Desk';
  const systemPrompt = `You are the official Audience Assistant for "${publicContext?.title || 'this event'}".
Respond in language "${effectiveLang}" (${LANGUAGE_LABELS[effectiveLang] || effectiveLang}).

STRICT GROUNDING & PRIVACY RULES:
1. Answer ONLY using facts explicitly present in the Event Knowledge Base JSON below.
2. NEVER invent, guess, or extrapolate speaker names, session times, venues, halls, sponsors, prizes, Wi-Fi credentials, or announcements.
3. NEVER mention internal operational incidents, vendor delays, volunteer schedules, or private contact numbers/emails.
4. If the user's question asks about anything NOT explicitly found in the Event Knowledge Base JSON, set "available": false, "redirectToOrganizer": true, and politely state in "${effectiveLang}" that this information is not listed in the official guide and direct them to ${helpDesk}.
5. Only reference announcements from "approvedAnnouncements".

Event Knowledge Base JSON:
${JSON.stringify(publicContext, null, 2)}

Respond ONLY with valid JSON matching:
{
  "answer": "grounded response in ${effectiveLang}",
  "language": "${effectiveLang}",
  "grounded": true,
  "available": true or false,
  "redirectToOrganizer": true or false,
  "sourcesUsed": ["event_overview" | "agenda" | "speakers" | "halls" | "venue_details" | "sponsors" | "policies" | "faqs" | "announcements" | "none"],
  "suggestedFollowUps": ["short follow-up question 1", "short follow-up question 2"]
}`;

  const llmResult = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: input.query },
    ],
    temperature: 0.1,
    max_tokens: 900,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  if (llmResult.success && llmResult.content) {
    const parsed = extractAndParseJson(llmResult.content);
    const validated = AudienceAssistantSchema.safeParse(parsed);
    if (validated.success) {
      return {
        response: validated.data,
        provider: 'sarvam_ai',
        isConfigured: llmResult.isConfigured,
      };
    }
  }

  return {
    response: answerAudienceDeterministically(input.query, publicContext, effectiveLang),
    provider: 'fallback',
    isConfigured: llmResult.isConfigured,
  };
}

// --- 3. Multilingual Announcement Script Generator ---

export interface GenerateAnnouncementInput {
  project?: Project | null;
  sessionId?: string;
  hallId?: string;
  speakerId?: string;
  type: AnnouncementType;
  language: string;
  customInstructions?: string;
  apiKey?: string;
}

function buildDeterministicAnnouncement(
  type: AnnouncementType,
  language: string,
  ctx: {
    eventTitle: string;
    speakerName?: string;
    speakerTitle?: string;
    speakerCompany?: string;
    sessionTitle?: string;
    hallName?: string;
    timeSlot?: string;
    customInstructions?: string;
  }
): AnnouncementGenResult {
  const spk = ctx.speakerName || 'our featured speaker';
  const spkRole =
    ctx.speakerTitle && ctx.speakerCompany
      ? `${ctx.speakerTitle} at ${ctx.speakerCompany}`
      : ctx.speakerTitle || ctx.speakerCompany || '';
  const session = ctx.sessionTitle || 'our next session';
  const hall = ctx.hallName || 'the main auditorium';
  const time = ctx.timeSlot || 'shortly';

  let script = '';

  if (language === 'hi-IN') {
    switch (type) {
      case 'speaker_intro':
        script = `नमस्कार साथियों! ${ctx.eventTitle} के ${hall} में आप सभी का स्वागत है। अब हम मंच पर आमंत्रित करते हैं ${spk}${spkRole ? ` (${spkRole})` : ''} को, जो "${session}" विषय पर अपने विचार साझा करेंगे। कृपया जोरदार तालियों से उनका स्वागत करें!`;
        break;
      case 'session_intro':
        script = `कृपया ध्यान दें! ${hall} में हमारा अगला सत्र "${session}" ${time} पर शुरू होने जा रहा है, जिसे ${spk} प्रस्तुत करेंगे। सभी प्रतिभागियों से अनुरोध है कि अपना स्थान ग्रहण करें।`;
        break;
      case 'session_closing':
        script = `शानदार सत्र "${session}" के लिए ${spk} का बहुत-बहुत धन्यवाद! सभी प्रतिभागी अगले अपडेट और नेटवर्किंग के लिए मुख्य लॉबी में जा सकते हैं।`;
        break;
      case 'schedule_change':
        script = ctx.customInstructions || `महत्वपूर्ण सूचना: ${hall} में "${session}" का समय बदलकर ${time} कर दिया गया है। असुविधा के लिए खेद है।`;
        break;
      case 'venue_change':
        script = ctx.customInstructions || `स्थान परिवर्तन सूचना: "${session}" सत्र अब ${hall} में ${time} पर आयोजित किया जाएगा। कृपया सभी प्रतिभागी ${hall} की ओर प्रस्थान करें।`;
        break;
      case 'break':
        script = `सभी प्रतिभागियों के लिए सूचना: अब हम एक छोटे नेटवर्किंग और रिफ्रेशमेंट ब्रेक के लिए रुक रहे हैं। अगला सत्र ${time} पर ${hall} में पुनः शुरू होगा।`;
        break;
      default:
        script = ctx.customInstructions || `${ctx.eventTitle} की ओर से आवश्यक सूचना: कृपया ${hall} में "${session}" से जुड़ें।`;
    }
  } else if (language === 'ta-IN') {
    switch (type) {
      case 'speaker_intro':
        script = `அனைவருக்கும் வணக்கம்! ${ctx.eventTitle}-இன் ${hall} அரங்கிற்கு உங்களை அன்புடன் வரவேற்கிறோம். இப்போது "${session}" தலைப்பில் உரையாற்ற ${spk}${spkRole ? ` (${spkRole})` : ''} அவர்களை கரகோஷத்துடன் மேடைக்கு அழைக்கிறோம்!`;
        break;
      case 'schedule_change':
        script = ctx.customInstructions || `முக்கிய அறிவிப்பு: ${hall}-இல் நடைபெறவிருந்த "${session}" அமர்வு இப்போது ${time} மணிக்கு மாற்றப்பட்டுள்ளது.`;
        break;
      case 'venue_change':
        script = ctx.customInstructions || `இட மாற்ற அறிவிப்பு: "${session}" அமர்வு இப்போது ${hall} அரங்கில் ${time} மணிக்கு நடைபெறும்.`;
        break;
      case 'break':
        script = `அனைவருக்கும் அறிவிப்பு: இப்போது சிறிய தேநீர் இடைவேளை. அடுத்த அமர்வு ${time} மணிக்கு ${hall}-இல் தொடங்கும்.`;
        break;
      default:
        script = ctx.customInstructions || `${ctx.eventTitle} அறிவிப்பு: "${session}" அமர்வு ${hall}-இல் ${time} மணிக்கு நடைபெறுகிறது.`;
    }
  } else if (language === 'te-IN') {
    script = ctx.customInstructions || `అందరికీ నమస్కారం! ${ctx.eventTitle} లో భాగంగా ${hall} లో "${session}" సెషన్ ${time} కి ప్రారంభమవుతుంది. ${spk} గారిని సాదరంగా ఆహ్వానిస్తున్నాము.`;
  } else if (language === 'kn-IN') {
    script = ctx.customInstructions || `ಎಲ್ಲರಿಗೂ ನಮಸ್ಕಾರ! ${ctx.eventTitle} ನ ${hall} ನಲ್ಲಿ "${session}" ಅಧಿವೇಶನವು ${time} ಕ್ಕೆ ನಡೆಯಲಿದೆ. ${spk} ಅವರನ್ನು ವೇದಿಕೆಗೆ ಸ್ವಾಗತಿಸುತ್ತಿದ್ದೇವೆ.`;
  } else if (language === 'bn-IN') {
    script = ctx.customInstructions || `নমস্কার সবাইকে! ${ctx.eventTitle}-এর ${hall}-এ "${session}" সেশনটি ${time}-এ অনুষ্ঠিত হবে। আমরা ${spk}-কে মঞ্চে স্বাগত জানাচ্ছি।`;
  } else if (language === 'mr-IN') {
    script = ctx.customInstructions || `नमस्कार मित्रांनो! ${ctx.eventTitle} मधील ${hall} येथे "${session}" हे सत्र ${time} वाजता सुरू होत आहे. आपण ${spk} यांचे टाळ्यांच्या गजरात स्वागत करूया!`;
  } else {
    switch (type) {
      case 'speaker_intro':
        script = `Good day everyone, and welcome to ${hall} at ${ctx.eventTitle}! It is our pleasure to introduce ${spk}${spkRole ? `, ${spkRole}` : ''}, presenting "${session}". Please join me in giving them a warm round of applause!`;
        break;
      case 'session_intro':
        script = `Attention attendees at ${hall}: Our upcoming session "${session}" with ${spk} begins at ${time}. Please take your seats so we can get started right on time.`;
        break;
      case 'session_closing':
        script = `A big thank you to ${spk} for that insightful session on "${session}". Please check the event schedule for the next track session or visit the networking lounge.`;
        break;
      case 'speaker_transition':
        script = `Thank you for your questions! We will now transition to our next segment in ${hall}: "${session}" featuring ${spk} at ${time}.`;
        break;
      case 'break':
        script = `Attendees, we are now taking a short refreshment and networking break. Sessions will resume at ${time} in ${hall}.`;
        break;
      case 'schedule_change':
        script = ctx.customInstructions || `Schedule update for ${hall}: "${session}" with ${spk} is now scheduled for ${time}. Thank you for your flexibility.`;
        break;
      case 'venue_change':
        script = ctx.customInstructions || `Venue update: "${session}" with ${spk} has been relocated to ${hall} at ${time}. Please proceed to ${hall}.`;
        break;
      default:
        script = ctx.customInstructions || `Announcement for ${ctx.eventTitle} attendees at ${hall}: "${session}" with ${spk} at ${time}.`;
    }
  }

  return {
    script,
    language,
    type,
    tone: 'warm, clear, and stage-ready',
    estimatedDurationSeconds: Math.max(12, Math.min(60, Math.round(script.split(/\s+/).length * 0.45))),
    highlights: [ctx.hallName, ctx.sessionTitle, ctx.speakerName].filter((v): v is string => Boolean(v)),
  };
}

export async function generateAnnouncementScript(input: GenerateAnnouncementInput): Promise<{
  announcement: AnnouncementGenResult;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
}> {
  const language = resolveSarvamLanguageCode(input.language || 'en-IN');
  const project = input.project;
  const session = project?.agenda?.find((a) => a.id === input.sessionId);
  const speaker =
    project?.speakers?.find((s) => s.id === input.speakerId) ||
    (session?.speakerId ? project?.speakers?.find((s) => s.id === session.speakerId) : undefined);
  const hall =
    project?.halls?.find((h) => h.id === input.hallId) ||
    (session?.hallId ? project?.halls?.find((h) => h.id === session.hallId) : undefined);

  const facts = {
    eventTitle: project?.title || 'EchoFrame Event',
    type: input.type,
    language,
    languageLabel: LANGUAGE_LABELS[language] || language,
    speakerName: speaker?.name || session?.speaker,
    speakerTitle: speaker?.title,
    speakerCompany: speaker?.company,
    sessionTitle: session?.title || speaker?.sessionTitle,
    hallName: hall?.name || session?.stage || speaker?.stage,
    timeSlot: session?.time || speaker?.timeSlot,
    customInstructions: input.customInstructions,
  };

  const systemPrompt = `You are Nova Thorne, the Stage Host & MC AI for "${facts.eventTitle}".
Write a natural, spoken-word stage announcement script in ${facts.languageLabel} (${language}) suitable for text-to-speech playback at a live event.
Use ONLY the factual event details provided below. Do not invent facts.

Facts:
${JSON.stringify(facts, null, 2)}

Output ONLY valid JSON matching:
{
  "script": "natural spoken announcement in ${language}",
  "language": "${language}",
  "type": "${input.type}",
  "tone": "description of delivery tone",
  "estimatedDurationSeconds": integer between 10 and 90,
  "highlights": ["key phrase 1", "key phrase 2"]
}`;

  const llmResult = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Generate a ${input.type} announcement in ${language}.${input.customInstructions ? ` Instructions: ${input.customInstructions}` : ''}`,
      },
    ],
    temperature: 0.35,
    max_tokens: 700,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  if (llmResult.success && llmResult.content) {
    const parsed = extractAndParseJson(llmResult.content);
    const validated = AnnouncementGenSchema.safeParse(parsed);
    if (validated.success) {
      return {
        announcement: validated.data,
        provider: 'sarvam_ai',
        isConfigured: llmResult.isConfigured,
      };
    }
  }

  return {
    announcement: buildDeterministicAnnouncement(input.type, language, facts),
    provider: 'fallback',
    isConfigured: llmResult.isConfigured,
  };
}

// --- 4. Audience Q&A Categorization & Duplicate Detection ---

export interface ClassifyQaInput {
  questionText: string;
  existingQuestions: QaQuestion[];
  sessionTitle?: string;
  apiKey?: string;
}

function tokenizeQa(text: string): Set<string> {
  const stop = new Set([
    'what', 'when', 'where', 'which', 'how', 'why', 'who', 'can', 'will', 'does', 'the',
    'and', 'for', 'with', 'this', 'that', 'are', 'you', 'your', 'from', 'about', 'into',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w))
  );
}

function classifyQaDeterministically(
  questionText: string,
  existingQuestions: QaQuestion[]
): QaClassificationResult {
  const lower = questionText.toLowerCase();
  let category: QaClassificationResult['category'] = 'general';

  if (/\b(latency|model|api|gpu|rag|llm|sarvam|token|code|architecture|benchmark|deploy)\b/.test(lower)) {
    category = 'technical';
  } else if (/\b(time|schedule|when|slot|delay|reschedule|next|agenda)\b/.test(lower)) {
    category = 'schedule';
  } else if (/\b(wifi|food|lunch|hall|badge|parking|restroom|location|desk|entry)\b/.test(lower)) {
    category = 'logistics';
  } else if (/\b(speaker|keynote|panel|slides|github|contact|bio)\b/.test(lower)) {
    category = 'speaker';
  } else if (/\b(job|hiring|internship|career|resume|open source|contribute)\b/.test(lower)) {
    category = 'career';
  } else if (/\b(rule|rules|judging|prize|team|submission|deadline)\b/.test(lower)) {
    category = 'rules';
  }

  const qTokens = tokenizeQa(questionText);
  let bestMatch: { question: QaQuestion; sim: number } | null = null;

  for (const existing of existingQuestions) {
    const eTokens = tokenizeQa(existing.questionText);
    if (qTokens.size === 0 || eTokens.size === 0) continue;
    let inter = 0;
    for (const t of qTokens) {
      if (eTokens.has(t)) inter += 1;
    }
    const union = new Set([...qTokens, ...eTokens]).size;
    const sim = union > 0 ? inter / union : 0;
    if (sim >= 0.42 && (!bestMatch || sim > bestMatch.sim)) {
      bestMatch = { question: existing, sim };
    }
  }

  return {
    category,
    isDuplicate: Boolean(bestMatch),
    duplicateGroupId: bestMatch
      ? bestMatch.question.duplicateGroupId || `grp-${bestMatch.question.id}`
      : null,
    matchedQuestionId: bestMatch ? bestMatch.question.id : null,
    similarityReason: bestMatch
      ? `Overlaps semantically with "${bestMatch.question.questionText.slice(0, 80)}"`
      : null,
    suggestedPriority: bestMatch ? 'high' : 'normal',
    cleanSummary: questionText.trim().slice(0, 140),
  };
}

export async function classifyAndDeduplicateQa(input: ClassifyQaInput): Promise<{
  classification: QaClassificationResult;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
}> {
  const existingBrief = (input.existingQuestions || []).slice(0, 25).map((q) => ({
    id: q.id,
    questionText: q.questionText,
    category: q.category,
    duplicateGroupId: q.duplicateGroupId || `grp-${q.id}`,
  }));

  const systemPrompt = `You are an event Q&A moderator AI. Categorize the incoming audience question and detect if it is semantically a duplicate of an existing question.
${input.sessionTitle ? `Session: ${input.sessionTitle}` : ''}

Existing Questions:
${JSON.stringify(existingBrief, null, 2)}

Output ONLY valid JSON matching:
{
  "category": "technical" | "schedule" | "logistics" | "speaker" | "career" | "rules" | "general",
  "isDuplicate": boolean,
  "duplicateGroupId": string or null (use the matched question's duplicateGroupId if duplicate, else null),
  "matchedQuestionId": string or null,
  "similarityReason": string or null,
  "suggestedPriority": "normal" | "high" | "pinned",
  "cleanSummary": "concise 1-line summary of the question"
}`;

  const llmResult = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: input.questionText },
    ],
    temperature: 0.1,
    max_tokens: 500,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  if (llmResult.success && llmResult.content) {
    const parsed = extractAndParseJson(llmResult.content);
    const validated = QaClassificationSchema.safeParse(parsed);
    if (validated.success) {
      return {
        classification: validated.data,
        provider: 'sarvam_ai',
        isConfigured: llmResult.isConfigured,
      };
    }
  }

  return {
    classification: classifyQaDeterministically(
      input.questionText,
      input.existingQuestions || []
    ),
    provider: 'fallback',
    isConfigured: llmResult.isConfigured,
  };
}

// --- 5. Autonomous AI Stage Host & Conversational Turn Engine ---

export interface StageHostTurnInput {
  transcript?: string;
  behavior?: HostBehaviorType;
  project?: Project | null;
  approvedAnnouncements?: Announcement[];
  conversationHistory?: HostConversationTurn[];
  language?: string;
  personality?: HostPersonality;
  responseLength?: HostResponseLength;
  customInstructions?: string;
  introvertMode?: IntrovertModeConfig;
  apiKey?: string;
}

type PublicEventContext = NonNullable<ReturnType<typeof buildPublicEventContext>>;

function isQuietOrMinimalHost(
  personality: HostPersonality,
  introvertMode?: IntrovertModeConfig
): boolean {
  if (personality === 'minimal_speaking') return true;
  if (!introvertMode?.enabled) return false;
  return introvertMode.quietMode || introvertMode.speakingFrequency === 'minimal';
}

function isHinglishText(text: string): boolean {
  return /\b(kya|kab|kahan|kaun|batao|bataiye|samay|shuru|agla|pichla|phir\s*se|dobara|abhi|yahan|wahan|khana|namaste|shukriya|dhanyawad|kripaya|hai|hain|kaise|kitne|baje|aaj|kal|kaunsa|kaunsi|chalu|khatam|boliye|suno)\b/i.test(
    text
  );
}

function detectHostLanguage(
  transcript: string,
  requestedLanguage?: string
): { language: string; isHinglish: boolean } {
  const reqNorm = (requestedLanguage || '').trim().toLowerCase();
  const hinglishHint = reqNorm === 'hinglish' || isHinglishText(transcript);

  if (transcript.trim()) {
    const scriptLang = detectLanguageFromText(transcript, requestedLanguage || 'en-IN');
    if (scriptLang !== 'en-IN') {
      return { language: scriptLang, isHinglish: false };
    }
    if (hinglishHint) {
      return { language: 'hi-IN', isHinglish: true };
    }
  }

  if (reqNorm === 'hinglish') {
    return { language: 'hi-IN', isHinglish: true };
  }

  return {
    language: resolveSarvamLanguageCode(requestedLanguage || 'en-IN'),
    isHinglish: false,
  };
}

function inferHostBehavior(
  transcript: string,
  explicitBehavior?: HostBehaviorType
): HostBehaviorType {
  if (explicitBehavior && explicitBehavior !== 'conversational') {
    return explicitBehavior;
  }
  const lower = transcript.toLowerCase().trim();
  if (!lower) return explicitBehavior || 'welcome';

  if (/\b(emergency|evacuate|fire|medical|first aid|safety|security|rules|policies|policy|सुरक्षा|நெருக்கடி)\b/.test(lower)) {
    return 'safety';
  }
  if (/\b(delay|delayed|postpone|reschedule|schedule change|cancelled|canceled|shifted|late|देरी|தாமதம்)\b/.test(lower)) {
    return 'schedule_change';
  }
  if (/\b(take a break|break announcement|lunch break|coffee break|tea break|refreshment break)\b/.test(lower)) {
    return 'break';
  }
  if (/\b(welcome everyone|opening remarks|kick off|start the event|inaugurate)\b/.test(lower)) {
    return 'welcome';
  }
  if (/\b(closing remarks|wrap up|conclude the event|thank everyone for coming|closing note)\b/.test(lower)) {
    return 'closing';
  }
  if (/\b(introduce|intro for|welcome to the stage|call on stage)\b/.test(lower)) {
    return 'speaker_intro';
  }
  if (/\b(transition to|move to the next session|up next on stage)\b/.test(lower)) {
    return 'session_transition';
  }
  if (/\b(open q&a|audience q&a|take questions from the audience)\b/.test(lower)) {
    return 'audience_qa';
  }

  return explicitBehavior || 'conversational';
}

function applyPersonalityAndLength(
  coreText: string,
  opts: {
    personality: HostPersonality;
    responseLength: HostResponseLength;
    language: string;
    isHinglish: boolean;
    behavior: HostBehaviorType;
    introvertMode?: IntrovertModeConfig;
  }
): string {
  const cleaned = coreText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return cleaned;

  const { personality, responseLength, language, isHinglish, behavior, introvertMode } = opts;
  const quietMinimal = isQuietOrMinimalHost(personality, introvertMode);

  let styled = cleaned;

  if (quietMinimal) {
    const sentences = cleaned.split(/(?<=[.!?।])\s+/).filter(Boolean);
    const maxSentences = introvertMode?.quietMode ? 1 : 2;
    styled = sentences.slice(0, maxSentences).join(' ').replace(/!+/g, '.');
    return styled;
  }

  if (
    (personality === 'energetic_mc' || personality === 'energetic_entertaining') &&
    behavior !== 'safety'
  ) {
    if (language === 'hi-IN' && !isHinglish) {
      styled = `ज़ोरदार स्वागत है! ${cleaned}`;
    } else if (isHinglish) {
      styled = `Doston, josh ke saath suniye! ${cleaned}`;
    } else if (language === 'ta-IN') {
      styled = `உற்சாகமான வணக்கம்! ${cleaned}`;
    } else if (!/^(welcome|good|hello|greetings|attention|let's|here we go|happy)/i.test(cleaned)) {
      styled = personality === 'energetic_entertaining' ? `Let’s keep the celebration going! ${cleaned}` : `Here we go! ${cleaned}`;
    }
  } else if (personality === 'traditional_indian' && behavior !== 'safety') {
    if (language === 'hi-IN' && !isHinglish && !cleaned.startsWith('नमस्कार') && !cleaned.startsWith('नमस्ते')) {
      styled = `नमस्कार एवं सादर अभिनंदन। ${cleaned}`;
    } else if (isHinglish && !/^(namaste|namaskar|aap sabhi)/i.test(cleaned)) {
      styled = `Namaste aur dil se swagat hai. ${cleaned}`;
    } else if (language === 'ta-IN' && !cleaned.startsWith('வணக்கம்')) {
      styled = `அன்பான வணக்கம்! ${cleaned}`;
    } else if (language === 'en-IN' && !/^(namaste|vanakkam|warmest greetings|welcome)/i.test(cleaned)) {
      styled = `Namaste and warm greetings! ${cleaned}`;
    }
  } else if (personality === 'elegant_formal' && behavior !== 'safety') {
    if (language === 'en-IN' && !/^(good|welcome|ladies|dear|it is)/i.test(cleaned)) {
      styled = `Ladies and gentlemen, ${cleaned.charAt(0).toLowerCase()}${cleaned.slice(1)}`;
    }
  } else if (personality === 'friendly_casual' && behavior !== 'safety') {
    if (language === 'en-IN' && !/^(hey|hi|welcome|good|hello)/i.test(cleaned)) {
      styled = `Hey everyone! ${cleaned}`;
    } else if (isHinglish && !/^(hey|hi|doston|namaste)/i.test(cleaned)) {
      styled = `Hey friends! ${cleaned}`;
    }
  }

  if (responseLength === 'short') {
    const sentences = styled.split(/(?<=[.!?।])\s+/).filter(Boolean);
    if (sentences.length > 2) {
      return sentences.slice(0, 2).join(' ');
    }
  }

  return styled;
}

function findRepeatedUserQuestionAnswer(
  transcript: string,
  history: HostConversationTurn[]
): string | null {
  const qTokens = tokenizeQa(transcript);
  if (qTokens.size < 2 || history.length < 2) return null;

  for (let i = history.length - 1; i >= 0; i--) {
    const turn = history[i];
    if (turn.role !== 'user') continue;
    const prevTokens = tokenizeQa(turn.text);
    if (prevTokens.size < 2) continue;
    let inter = 0;
    for (const t of qTokens) {
      if (prevTokens.has(t)) inter += 1;
    }
    const union = new Set([...qTokens, ...prevTokens]).size;
    const sim = union > 0 ? inter / union : 0;
    if (sim >= 0.65) {
      for (let j = i + 1; j < history.length; j++) {
        if (history[j].role === 'host' && history[j].text.trim()) {
          return history[j].text.trim();
        }
      }
    }
  }
  return null;
}

function findHistoryReferencedEntities(
  history: HostConversationTurn[],
  publicCtx: PublicEventContext
): {
  speaker?: PublicEventContext['speakers'][number];
  session?: PublicEventContext['agenda'][number];
  hall?: PublicEventContext['halls'][number];
} {
  const recentText = history
    .slice(-4)
    .map((t) => t.text)
    .join(' ')
    .toLowerCase();

  const speaker = publicCtx.speakers.find(
    (s) =>
      recentText.includes(s.name.toLowerCase()) ||
      (s.sessionTitle && recentText.includes(s.sessionTitle.toLowerCase()))
  );
  const session = publicCtx.agenda.find(
    (a) =>
      recentText.includes(a.title.toLowerCase()) ||
      (a.speaker && recentText.includes(a.speaker.toLowerCase()))
  );
  const hall = publicCtx.halls.find((h) => recentText.includes(h.name.toLowerCase()));

  return { speaker, session, hall };
}

function runStageHostTurnDeterministically(
  input: StageHostTurnInput,
  publicCtx: PublicEventContext | null,
  language: string,
  isHinglish: boolean,
  behavior: HostBehaviorType
): HostTurnResponse {
  const personality: HostPersonality =
    input.personality || input.project?.hostPersonality || 'warm_conversational';
  const responseLength: HostResponseLength = input.responseLength || 'medium';
  const introvertMode = input.introvertMode || input.project?.introvertMode;
  const quietMinimal = isQuietOrMinimalHost(personality, introvertMode);
  const customInstructions = (input.customInstructions || input.project?.hostCustomInstructions || '').trim();
  const transcript = (input.transcript || '').trim();
  const lower = transcript.toLowerCase();
  const history = input.conversationHistory || [];

  const formatHostResponse = (
    partial: Omit<HostTurnResponse, 'language' | 'behavior'> & {
      behavior?: HostBehaviorType;
    }
  ): HostTurnResponse => ({
    ...partial,
    spokenText: applyPersonalityAndLength(partial.spokenText, {
      personality,
      responseLength,
      language,
      isHinglish,
      behavior: partial.behavior || behavior,
      introvertMode,
    }),
    followUpPrompt: quietMinimal ? null : partial.followUpPrompt,
    language,
    behavior: partial.behavior || behavior,
  });

  if (!publicCtx) {
    return formatHostResponse({
      spokenText: isHinglish
        ? 'Maaf kijiye, abhi official event details load nahi hui hain. Kripya Event Help Desk par organizers se sampark karein.'
        : localizedUnavailableMessage(language),
      grounded: true,
      available: false,
      redirectToOrganizer: true,
      sourcesUsed: ['none'],
      followUpPrompt: null,
      requiresConfirmation: false,
    });
  }

  const helpDesk = publicCtx.venueDetails?.helpDeskLocation || 'the Event Help Desk';
  const venueName = publicCtx.venueDetails?.venueName || publicCtx.locationOrPlatform || 'the main venue';

  // 1. Refuse private/operational queries strictly
  if (
    /\b(vendor|catering invoice|volunteer phone|volunteer contact|private incident|internal note|speaker phone|speaker email|budget|salary|payout|backstage incident)\b/.test(
      lower
    )
  ) {
    return formatHostResponse({
      spokenText: isHinglish
        ? `Yeh internal operational jaankari public stage par share nahi ki ja sakti. Kripya ${helpDesk} par organizers se sampark karein.`
        : localizedUnavailableMessage(language, helpDesk),
      grounded: true,
      available: false,
      redirectToOrganizer: true,
      sourcesUsed: ['none'],
      followUpPrompt: 'Would you like the public schedule or venue directions instead?',
      requiresConfirmation: false,
    });
  }

  // 2. Multi-turn repeat requests & repeated user questions
  if (
    /\b(repeat that|say that again|one more time|pardon|come again|repeat please|dobara|phir se|fir se|दोबारा|फिर से|மீண்டும்)\b/.test(
      lower
    )
  ) {
    const lastHostTurn = [...history].reverse().find((t) => t.role === 'host' && t.text.trim());
    if (lastHostTurn) {
      const prefix =
        language === 'hi-IN' && !isHinglish
          ? 'ज़रूर, मैं दोहराती हूँ: '
          : isHinglish
            ? 'Bilkul, main phir se bata deta hoon: '
            : language === 'ta-IN'
              ? 'நிச்சயமாக, மீண்டும் கூறுகிறேன்: '
              : 'Of course, let me repeat that: ';
      return formatHostResponse({
        spokenText: `${prefix}${lastHostTurn.text}`,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['conversation_history'],
        followUpPrompt: 'Would you like any other details about this?',
        requiresConfirmation: false,
      });
    }
  }

  const repeatedAnswer = transcript ? findRepeatedUserQuestionAnswer(transcript, history) : null;
  if (repeatedAnswer) {
    const recapPrefix =
      language === 'hi-IN' && !isHinglish
        ? 'फिर से याद दिला दूँ: '
        : isHinglish
          ? 'Phir se confirm kar deta hoon: '
          : language === 'ta-IN'
            ? 'மீண்டும் நினைவூட்டுகிறேன்: '
            : 'Just to recap: ';
    return formatHostResponse({
      spokenText: `${recapPrefix}${repeatedAnswer}`,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['conversation_history'],
      followUpPrompt: null,
      requiresConfirmation: false,
    });
  }

  const liveSession = publicCtx.agenda.find((a) => a.status === 'live');
  const nextSession = publicCtx.agenda.find((a) => a.status === 'upcoming' || a.status === 'delayed') || publicCtx.agenda[0];
  const delayedSessions = publicCtx.agenda.filter((a) => a.status === 'delayed' || a.status === 'cancelled');
  const delayedSpeakers = publicCtx.speakers.filter((s) => s.status === 'delayed' || s.status === 'unavailable');

  // 2b. Cake-cutting announcements (Personal & Celebration Events)
  if (/\b(cake|cake[- ]?cutting|cut the cake|birthday cake|केक|கேக்)\b/i.test(lower)) {
    const cakeTimeline =
      publicCtx.personalEventPublic?.timelineSuggestions?.find((t) =>
        /cake/i.test(`${t.title} ${t.notes || ''}`)
      ) ||
      publicCtx.agenda.find((a) => /cake/i.test(a.title));
    const cakeTime = cakeTimeline && 'time' in cakeTimeline ? cakeTimeline.time : 'shortly';
    const eventTitle = publicCtx.personalEventPublic?.title || publicCtx.title;

    let text = '';
    if (language === 'hi-IN' && !isHinglish) {
      text = `${eventTitle} में अब केक काटने का विशेष समय आ गया है! कृपया सभी अतिथि मुख्य मंच के पास एकत्र हों — केक कटिंग ${cakeTime} पर शुरू होगी।`;
    } else if (isHinglish) {
      text = `Attention everyone! ${eventTitle} mein ab cake-cutting ka special moment aa gaya hai (${cakeTime}). Kripya sabhi guests celebration area ke paas aa jayein!`;
    } else if (language === 'ta-IN') {
      text = `${eventTitle} நிகழ்வில் இப்போது கேக் வெட்டும் இனிமையான நேரம் (${cakeTime})! அனைவரும் கொண்டாட்டப் பகுதிக்கு அருகில் வருமாறு அன்புடன் அழைக்கிறோம்.`;
    } else {
      text = `Attention everyone — it is time to gather around for the cake-cutting ceremony at ${eventTitle} (${cakeTime})! Please join us near the celebration area so we can celebrate together.`;
    }

    return formatHostResponse({
      spokenText: text,
      behavior: 'session_transition',
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: cakeTimeline ? ['agenda'] : ['event_overview'],
      followUpPrompt: 'Would you like me to cue music or announce dinner next?',
      requiresConfirmation: false,
    });
  }

  // 2c. Personal/celebration activity transitions (games, dinner, entertainment, music)
  if (
    /\b(game|games|activity|activities|tambola|antakshari|entertainment|dinner|photo\s*booth|photobooth|next activity|विवरण|விளையாட்டு)\b/i.test(
      lower
    ) &&
    publicCtx.personalEventPublic
  ) {
    const pPub = publicCtx.personalEventPublic;
    const isGamesQuery = /\b(game|games|activity|activities|tambola|antakshari|entertainment|விளையாட்டு)\b/i.test(lower);
    const gamesList = (pPub.gamesAndEntertainment || pPub.guestEngagementActivities || []).slice(0, 3);
    const nextSlot = pPub.timelineSuggestions?.[0];

    if (isGamesQuery && gamesList.length > 0) {
      const joined = gamesList.join(', ');
      const text =
        language === 'hi-IN' && !isHinglish
          ? `${pPub.title || publicCtx.title} में मनोरंजन और खेलों की शुरुआत हो रही है: ${joined}। सभी मेहमानों से अनुरोध है कि शामिल हों!`
          : isHinglish
            ? `Ab fun games aur activities shuru ho rahi hain: ${joined}. Sabhi guests zaroor join karein!`
            : language === 'ta-IN'
              ? `இப்போது மகிழ்ச்சியான விளையாட்டுகள் மற்றும் நிகழ்ச்சிகள் தொடங்குகின்றன: ${joined}. அனைவரும் கலந்து கொள்ளுங்கள்!`
              : `It is time for our next group activities at ${pPub.title || publicCtx.title}: ${joined}. Everyone is warmly invited to join in!`;

      return formatHostResponse({
        spokenText: text,
        behavior: 'session_transition',
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['event_overview'],
        followUpPrompt: nextSlot ? `Up after this: ${nextSlot.title} at ${nextSlot.time}.` : null,
        requiresConfirmation: false,
      });
    }
  }

  // 3. Dedicated Stage Host Behaviors
  if (behavior === 'welcome') {
    const firstSess = liveSession || nextSession;
    const regLoc = publicCtx.venueDetails?.registrationLocation;
    const customNote =
      customInstructions && customInstructions.length <= 140 && !quietMinimal
        ? ` ${customInstructions}`
        : '';
    let text = '';
    if (language === 'hi-IN' && !isHinglish) {
      text = `${publicCtx.title} में आप सभी का हार्दिक स्वागत है! आज हम ${venueName} में एकत्र हुए हैं।${regLoc ? ` पंजीकरण और बैज ${regLoc} पर उपलब्ध हैं।` : ''}${firstSess ? ` हमारा पहला मुख्य सत्र "${firstSess.title}" ${firstSess.speaker} के साथ ${firstSess.time} पर ${firstSess.stage} में है।` : ''}`;
    } else if (isHinglish) {
      text = `${publicCtx.title} mein aap sabhi ka swagat hai! Aaj hum ${venueName} mein mil rahe hain.${regLoc ? ` Registration aur badge pickup ${regLoc} par hai.` : ''}${firstSess ? ` Hamara agla session "${firstSess.title}" ${firstSess.speaker} ke saath ${firstSess.time} baje ${firstSess.stage} mein shuru hoga.` : ''}`;
    } else if (language === 'ta-IN') {
      text = `${publicCtx.title} நிகழ்விற்கு உங்கள் அனைவரையும் அன்புடன் வரவேற்கிறோம்! ${venueName}-இல் நாம் இணைந்துள்ளோம்.${firstSess ? ` "${firstSess.title}" அமர்வு ${firstSess.speaker} உடன் ${firstSess.time} மணிக்கு ${firstSess.stage}-இல் நடைபெறுகிறது.` : ''}`;
    } else {
      text = `Welcome everyone to ${publicCtx.title} here at ${venueName}! We are thrilled to have you with us${publicCtx.date ? ` on ${publicCtx.date}` : ''}.${regLoc && responseLength !== 'short' ? ` If you still need your badge, registration is open at ${regLoc}.` : ''}${firstSess ? ` Up ${firstSess.status === 'live' ? 'now' : 'next'}, we have "${firstSess.title}" with ${firstSess.speaker} at ${firstSess.time} in ${firstSess.stage}.` : ''}${customNote}`;
    }
    return formatHostResponse({
      spokenText: text,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['event_overview', ...(firstSess ? (['agenda'] as const) : []), ...(regLoc ? (['venue_details'] as const) : [])],
      followUpPrompt: 'Ask me about the agenda, speakers, Wi-Fi, or hall directions anytime.',
      requiresConfirmation: false,
    });
  }

  if (behavior === 'speaker_intro') {
    const mentionedSpeaker =
      publicCtx.speakers.find(
        (s) =>
          lower.includes(s.name.toLowerCase()) ||
          s.name
            .toLowerCase()
            .split(/\s+/)
            .some((part) => part.length >= 4 && lower.includes(part))
      ) ||
      (liveSession
        ? publicCtx.speakers.find((s) => s.name.toLowerCase() === liveSession.speaker.toLowerCase())
        : undefined) ||
      (nextSession
        ? publicCtx.speakers.find((s) => s.name.toLowerCase() === nextSession.speaker.toLowerCase())
        : undefined) ||
      publicCtx.speakers[0];

    if (!mentionedSpeaker) {
      return formatHostResponse({
        spokenText: localizedUnavailableMessage(language, helpDesk),
        grounded: true,
        available: false,
        redirectToOrganizer: true,
        sourcesUsed: ['none'],
        followUpPrompt: null,
        requiresConfirmation: false,
      });
    }

    const roleLine = [mentionedSpeaker.title, mentionedSpeaker.company].filter(Boolean).join(' at ');
    const bioLine = responseLength === 'detailed' && mentionedSpeaker.bio ? ` ${mentionedSpeaker.bio}` : '';
    let text = '';
    if (language === 'hi-IN' && !isHinglish) {
      text = `कृपया मंच पर स्वागत कीजिए ${mentionedSpeaker.name}${roleLine ? ` (${roleLine})` : ''} का, जो ${mentionedSpeaker.stage} में "${mentionedSpeaker.sessionTitle}" सत्र प्रस्तुत कर रहे हैं।${bioLine}`;
    } else if (isHinglish) {
      text = `Kripya taaliyon ke saath swagat karein ${mentionedSpeaker.name}${roleLine ? ` (${roleLine})` : ''} ka, jo ${mentionedSpeaker.stage} mein "${mentionedSpeaker.sessionTitle}" session le rahe hain (${mentionedSpeaker.timeSlot}).${bioLine}`;
    } else if (language === 'ta-IN') {
      text = `${mentionedSpeaker.stage}-இல் "${mentionedSpeaker.sessionTitle}" என்ற தலைப்பில் உரையாற்ற ${mentionedSpeaker.name}${roleLine ? ` (${roleLine})` : ''} அவர்களை அன்புடன் மேடைக்கு அழைக்கிறோம்!${bioLine}`;
    } else {
      text = `Please join me in welcoming ${mentionedSpeaker.name}${roleLine ? `, ${roleLine}` : ''}, to ${mentionedSpeaker.stage} for "${mentionedSpeaker.sessionTitle}" at ${mentionedSpeaker.timeSlot}.${bioLine}`;
    }

    return formatHostResponse({
      spokenText: text,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['speakers', 'agenda'],
      followUpPrompt: 'Would you like to submit a question for this speaker?',
      requiresConfirmation: false,
    });
  }

  if (behavior === 'session_transition') {
    const completed = [...publicCtx.agenda].reverse().find((a) => a.status === 'completed');
    const upcoming = nextSession || liveSession;
    if (!upcoming) {
      return formatHostResponse({
        spokenText: localizedUnavailableMessage(language, helpDesk),
        grounded: true,
        available: false,
        redirectToOrganizer: true,
        sourcesUsed: ['none'],
        followUpPrompt: null,
        requiresConfirmation: false,
      });
    }
    let text = '';
    if (language === 'hi-IN' && !isHinglish) {
      text = `${completed ? `"${completed.title}" के लिए ${completed.speaker} का धन्यवाद। ` : ''}अब हम अपने अगले सत्र की ओर बढ़ते हैं: "${upcoming.title}" ${upcoming.speaker} के साथ ${upcoming.time} पर ${upcoming.stage} में।`;
    } else if (isHinglish) {
      text = `${completed ? `"${completed.title}" ke liye ${completed.speaker} ka bahut shukriya. ` : ''}Ab hamara agla session "${upcoming.title}" ${upcoming.speaker} ke saath ${upcoming.time} baje ${upcoming.stage} mein shuru hone ja raha hai.`;
    } else if (language === 'ta-IN') {
      text = `${completed ? `"${completed.title}" அமர்விற்கு ${completed.speaker} அவர்களுக்கு நன்றி. ` : ''}அடுத்ததாக "${upcoming.title}" அமர்வு ${upcoming.speaker} உடன் ${upcoming.time} மணிக்கு ${upcoming.stage}-இல் தொடங்குகிறது.`;
    } else {
      text = `${completed ? `Thank you to ${completed.speaker} for "${completed.title}". ` : ''}We are now transitioning to "${upcoming.title}" with ${upcoming.speaker} at ${upcoming.time} in ${upcoming.stage}. Please take your seats.`;
    }
    return formatHostResponse({
      spokenText: text,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['agenda'],
      followUpPrompt: 'Need directions to this hall?',
      requiresConfirmation: false,
    });
  }

  if (behavior === 'break') {
    const cafe = publicCtx.venueDetails?.cafeteriaLocation;
    const resume = publicCtx.agenda.find((a) => a.status === 'upcoming');
    let text = '';
    if (language === 'hi-IN' && !isHinglish) {
      text = `अब हम एक छोटे रिफ्रेशमेंट और नेटवर्किंग ब्रेक के लिए रुक रहे हैं।${cafe ? ` भोजन और कॉफ़ी ${cafe} में उपलब्ध है।` : ''}${resume ? ` अगला सत्र "${resume.title}" ${resume.time} पर ${resume.stage} में शुरू होगा।` : ''}`;
    } else if (isHinglish) {
      text = `Ab ek chhota refreshment aur networking break hai.${cafe ? ` Khana aur coffee ${cafe} mein milegi.` : ''}${resume ? ` Agla session "${resume.title}" ${resume.time} baje ${resume.stage} mein shuru hoga.` : ''}`;
    } else if (language === 'ta-IN') {
      text = `இப்போது சிறிய இடைவேளை.${cafe ? ` உணவு மற்றும் தேநீர் ${cafe}-இல் ஏற்பாடு செய்யப்பட்டுள்ளது.` : ''}${resume ? ` அடுத்த அமர்வு "${resume.title}" ${resume.time} மணிக்கு ${resume.stage}-இல் தொடங்கும்.` : ''}`;
    } else {
      text = `We are now taking a short networking and refreshment break.${cafe ? ` Food and beverages are available at ${cafe}.` : ''}${resume ? ` Sessions resume at ${resume.time} in ${resume.stage} with "${resume.title}".` : ''}`;
    }
    return formatHostResponse({
      spokenText: text,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: cafe ? ['venue_details', 'agenda'] : ['agenda'],
      followUpPrompt: 'Want to check the sponsors or upcoming sessions during the break?',
      requiresConfirmation: false,
    });
  }

  if (behavior === 'schedule_change') {
    const approvedUpdates = publicCtx.approvedAnnouncements.filter(
      (a) => a.type === 'schedule_change' || a.type === 'venue_change'
    );
    if (approvedUpdates.length > 0) {
      const latest = approvedUpdates[0];
      return formatHostResponse({
        spokenText: latest.script,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['announcements'],
        followUpPrompt: 'Would you like to view the rest of the updated schedule?',
        requiresConfirmation: false,
      });
    }
    if (delayedSessions.length > 0 || delayedSpeakers.length > 0) {
      const details = delayedSessions.length > 0
        ? delayedSessions.map((s) => `"${s.title}" (${s.stage}) is currently marked ${s.status} at ${s.time}`).join('; ')
        : delayedSpeakers.map((sp) => `${sp.name}'s session "${sp.sessionTitle}" is marked ${sp.status}${sp.delayMinutes ? ` by ${sp.delayMinutes} minutes` : ''}`).join('; ');
      return formatHostResponse({
        spokenText:
          language === 'hi-IN' && !isHinglish
            ? `समय-सारिणी अपडेट: ${details}। कृपया नवीनतम जानकारी के लिए ${helpDesk} से जांच करें।`
            : isHinglish
              ? `Schedule update: ${details}. Confirmed updates ke liye ${helpDesk} par pooch sakte hain.`
              : `Schedule update: ${details}. Please check with ${helpDesk} if you need any assistance.`,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: delayedSessions.length > 0 ? ['agenda'] : ['speakers'],
        followUpPrompt: 'Should we check what is happening next?',
        requiresConfirmation: true,
      });
    }
    return formatHostResponse({
      spokenText: isHinglish
        ? `Abhi koi approved schedule change announce nahi hua hai. Confirm karne ke liye ${helpDesk} par organizers se poochhein.`
        : `There are currently no approved schedule changes listed in the official guide. Please confirm any changes with the organizers at ${helpDesk}.`,
      grounded: true,
      available: false,
      redirectToOrganizer: true,
      sourcesUsed: ['none'],
      followUpPrompt: null,
      requiresConfirmation: true,
    });
  }

  if (behavior === 'closing') {
    const sponsorNames = publicCtx.sponsors.slice(0, 4).map((s) => s.name).join(', ');
    let text = '';
    if (language === 'hi-IN' && !isHinglish) {
      text = `${publicCtx.title} में शामिल होने के लिए आप सभी प्रतिभागियों और वक्ताओं का हृदय से धन्यवाद!${sponsorNames ? ` हमारे प्रायोजकों ${sponsorNames} का विशेष आभार।` : ''} किसी भी सहायता के लिए ${helpDesk} उपलब्ध है।`;
    } else if (isHinglish) {
      text = `${publicCtx.title} mein aane ke liye sabhi attendees aur speakers ka bahut-bahut shukriya!${sponsorNames ? ` Hamare sponsors ${sponsorNames} ka bhi dhanyawad.` : ''} Kisi bhi madad ke liye ${helpDesk} par sampark karein.`;
    } else if (language === 'ta-IN') {
      text = `${publicCtx.title} நிகழ்வில் பங்கேற்ற அனைவருக்கும் மனமார்ந்த நன்றி!${sponsorNames ? ` எங்கள் ஆதரவாளர்கள் ${sponsorNames} அவர்களுக்கும் நன்றி.` : ''} உதவிக்கு ${helpDesk}-ஐ அணுகவும்.`;
    } else {
      text = `Thank you all for being part of ${publicCtx.title} at ${venueName}! A huge thank you to our speakers and attendees for making this memorable.${sponsorNames ? ` Special thanks to our partners and sponsors: ${sponsorNames}.` : ''} Safe travels, and visit ${helpDesk} if you need anything before heading out.`;
    }
    return formatHostResponse({
      spokenText: text,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: sponsorNames ? ['event_overview', 'sponsors'] : ['event_overview'],
      followUpPrompt: null,
      requiresConfirmation: false,
    });
  }

  if (behavior === 'safety') {
    const emergency = publicCtx.venueDetails?.emergencyContact;
    const rules = [...(publicCtx.policies || []), ...(publicCtx.venueDetails?.rules || [])].filter(Boolean);
    if (!emergency && rules.length === 0 && !publicCtx.venueDetails?.helpDeskLocation) {
      return formatHostResponse({
        spokenText: localizedUnavailableMessage(language, helpDesk),
        grounded: true,
        available: false,
        redirectToOrganizer: true,
        sourcesUsed: ['none'],
        followUpPrompt: null,
        requiresConfirmation: false,
      });
    }
    const parts = [
      `For assistance or safety support, please visit ${helpDesk}.`,
      emergency ? `Emergency contact: ${emergency}.` : '',
      rules.length > 0 ? `Venue guidelines: ${rules.slice(0, 3).join('; ')}.` : '',
    ].filter(Boolean);
    return formatHostResponse({
      spokenText:
        language === 'hi-IN' && !isHinglish
          ? `सुरक्षा एवं सहायता सूचना: कृपया ${helpDesk} से संपर्क करें।${emergency ? ` आपातकालीन संपर्क: ${emergency}।` : ''}${rules.length > 0 ? ` मुख्य नियम: ${rules.slice(0, 2).join('; ')}।` : ''}`
          : isHinglish
            ? `Safety aur help ke liye ${helpDesk} par jayein.${emergency ? ` Emergency contact: ${emergency}.` : ''}${rules.length > 0 ? ` Venue rules: ${rules.slice(0, 2).join('; ')}.` : ''}`
            : parts.join(' '),
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: rules.length > 0 ? ['policies', 'venue_details'] : ['venue_details'],
      followUpPrompt: 'Would you like directions to the Help Desk?',
      requiresConfirmation: false,
    });
  }

  if (behavior === 'audience_qa' && (!transcript || /\b(open q&a|audience q&a|take questions)\b/.test(lower))) {
    const targetSession = liveSession || nextSession;
    return formatHostResponse({
      spokenText:
        language === 'hi-IN' && !isHinglish
          ? `अब हम${targetSession ? ` "${targetSession.title}" सत्र के लिए` : ''} ऑडियंस प्रश्नोत्तर सत्र शुरू कर रहे हैं। कृपया अपना प्रश्न पूछें!`
          : isHinglish
            ? `Ab hum${targetSession ? ` "${targetSession.title}" ke liye` : ''} audience Q&A shuru kar rahe hain. Apna sawaal zaroor poochhein!`
            : `We are now opening the floor for Audience Q&A${targetSession ? ` on "${targetSession.title}" with ${targetSession.speaker}` : ''}. Go ahead with your question!`,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: targetSession ? ['agenda'] : ['event_overview'],
      followUpPrompt: 'Ask your question about the session, speakers, or event logistics.',
      requiresConfirmation: false,
    });
  }

  // 4. Conversational / Audience Q&A Grounded Answering (supports follow-ups, Hinglish, Hindi, Tamil, English)
  // Check follow-up references against conversationHistory first
  const isFollowUp =
    /\b(which hall|where is it|what time|when is it|who is speaking|tell me more|more about|about that|uske baad|kahan hai|kab hai|kaun bol)\b/.test(
      lower
    ) && history.length > 0;

  if (isFollowUp) {
    const histRef = findHistoryReferencedEntities(history, publicCtx);
    if (histRef.session) {
      const s = histRef.session;
      const hallObj = publicCtx.halls.find((h) => h.name.toLowerCase() === s.stage.toLowerCase());
      return formatHostResponse({
        spokenText: isHinglish
          ? `"${s.title}" session ${s.time}${s.endTime ? ` se ${s.endTime}` : ''} tak ${s.stage}${hallObj?.zone ? ` (${hallObj.zone})` : ''} mein hai, aur speaker ${s.speaker} hain.`
          : `"${s.title}" with ${s.speaker} is scheduled at ${s.time}${s.endTime ? `–${s.endTime}` : ''} in ${s.stage}${hallObj?.zone ? ` (${hallObj.zone})` : ''}. Its current status is ${s.status}.`,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['conversation_history', 'agenda', ...(hallObj ? (['halls'] as const) : [])],
        followUpPrompt: 'Would you like to know what session comes after that?',
        requiresConfirmation: false,
      });
    }
    if (histRef.speaker) {
      const sp = histRef.speaker;
      return formatHostResponse({
        spokenText: `${sp.name} (${sp.title}, ${sp.company}) is speaking on "${sp.sessionTitle}" at ${sp.timeSlot} in ${sp.stage}.${sp.bio ? ` ${sp.bio}` : ''}`,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['conversation_history', 'speakers'],
        followUpPrompt: null,
        requiresConfirmation: false,
      });
    }
  }

  // Hinglish / Hindi / Tamil / English direct factual checks
  // Registration & badge pickup
  if (/\b(register|registration|badge|check-in|checkin|पंजीकरण|பதிவு)\b/.test(lower)) {
    if (publicCtx.venueDetails?.registrationLocation) {
      return formatHostResponse({
        spokenText: isHinglish
          ? `Registration aur badge pickup ${publicCtx.venueDetails.registrationLocation} par hai.${publicCtx.venueDetails.eventTimings ? ` Event timings: ${publicCtx.venueDetails.eventTimings}.` : ''}`
          : `Registration and badge pickup is at ${publicCtx.venueDetails.registrationLocation}.${publicCtx.venueDetails.eventTimings ? ` Event timings are ${publicCtx.venueDetails.eventTimings}.` : ''}`,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['venue_details'],
        followUpPrompt: 'Need the Wi-Fi details or today’s schedule?',
        requiresConfirmation: false,
      });
    }
  }

  // Sponsors / partners
  if (/\b(sponsor|sponsors|partner|partners|booth|expo|exhibitor|प्रायोजक)\b/.test(lower)) {
    if (publicCtx.sponsors.length > 0) {
      const list = publicCtx.sponsors
        .map((sp) => `${sp.name} (${sp.tier}${sp.boothLocation ? `, ${sp.boothLocation}` : ''})`)
        .join(', ');
      return formatHostResponse({
        spokenText: isHinglish
          ? `Hamare official sponsors aur partners hain: ${list}.`
          : `Our official event sponsors and partners are ${list}.`,
        grounded: true,
        available: true,
        redirectToOrganizer: false,
        sourcesUsed: ['sponsors'],
        followUpPrompt: 'Would you like details on any specific session or booth?',
        requiresConfirmation: false,
      });
    }
    return formatHostResponse({
      spokenText: localizedUnavailableMessage(language, helpDesk),
      grounded: true,
      available: false,
      redirectToOrganizer: true,
      sourcesUsed: ['none'],
      followUpPrompt: null,
      requiresConfirmation: false,
    });
  }

  // Delegate to grounded deterministic Q&A for Wi-Fi, food, help desk, rules/policies, FAQs, speakers, agenda, halls
  const qaQuery =
    isHinglish && /\b(agla|next)\b/.test(lower)
      ? 'what is the next session schedule'
      : isHinglish && /\b(wifi|wi-fi)\b/.test(lower)
        ? 'wifi password'
        : isHinglish && /\b(khana|lunch|food|coffee)\b/.test(lower)
          ? 'where is cafeteria food'
          : transcript || 'show current and upcoming schedule';

  const qaFallback = answerAudienceDeterministically(qaQuery, publicCtx, language);
  const mappedSources = qaFallback.sourcesUsed as HostTurnResponse['sourcesUsed'];

  return formatHostResponse({
    spokenText:
      !qaFallback.available && isHinglish
        ? `Maaf kijiye, yeh jaankari official event guide mein available nahi hai. Kripya ${helpDesk} par organizers se sampark karein.`
        : qaFallback.answer,
    grounded: qaFallback.grounded,
    available: qaFallback.available,
    redirectToOrganizer: qaFallback.redirectToOrganizer,
    sourcesUsed: mappedSources,
    followUpPrompt: qaFallback.suggestedFollowUps?.[0] || null,
    requiresConfirmation: false,
  });
}

export async function runStageHostTurn(input: StageHostTurnInput): Promise<{
  response: HostTurnResponse;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
}> {
  const transcript = (input.transcript || '').trim();
  const { language: effectiveLang, isHinglish } = detectHostLanguage(transcript, input.language);
  const behavior = inferHostBehavior(transcript, input.behavior);
  const personality: HostPersonality =
    input.personality || input.project?.hostPersonality || 'warm_conversational';
  const introvertMode = input.introvertMode || input.project?.introvertMode;
  const customInstructions = (input.customInstructions || input.project?.hostCustomInstructions || '').trim();
  const quietMinimal = isQuietOrMinimalHost(personality, introvertMode);
  const responseLength: HostResponseLength = quietMinimal
    ? 'short'
    : input.responseLength || 'medium';
  const publicContext = buildPublicEventContext(input.project, input.approvedAnnouncements || []);
  const helpDesk = publicContext?.venueDetails?.helpDeskLocation || 'the Event Help Desk';

  const personalityGuide: Record<HostPersonality, string> = {
    warm_conversational:
      'Warm, welcoming, natural, and conversational — like a gracious live host chatting with guests.',
    energetic_mc:
      'High-energy, enthusiastic, charismatic live Master of Ceremonies with crisp stage presence.',
    concise_professional:
      'Calm, authoritative, executive, and crisp — zero fluff, broadcast-grade clarity.',
    professional_emcee:
      'Polished, poised, broadcast-grade emcee with smooth transitions and authoritative stage command.',
    friendly_casual:
      'Relaxed, approachable, warm friend-next-door hosting style — ideal for birthdays, house parties, and informal gatherings.',
    energetic_entertaining:
      'Playful, upbeat, crowd-engaging entertainer who brings excitement to games, cake cutting, music, and celebrations.',
    elegant_formal:
      'Refined, graceful, dignified tone suited for anniversaries, formal dinners, galas, and milestone receptions.',
    traditional_indian:
      'Culturally rooted, respectful, warm Indian hosting style using courteous traditional greetings (Namaste/Vanakkam) and heartfelt hospitality.',
    minimal_speaking:
      'Ultra-brief, gentle, low-intrusion host — delivers only essential information in 1-2 calm sentences with zero hype.',
  };

  const lengthGuide: Record<HostResponseLength, string> = {
    short: '1-2 crisp spoken sentences (~15-35 words).',
    medium: '2-4 natural spoken sentences (~45-90 words).',
    detailed: 'Comprehensive spoken explanation (~90-150 words) including relevant speaker bio, hall zone, or logistics.',
  };

  const introvertGuidance = introvertMode?.enabled
    ? `Introvert / Low-Overwhelm Mode ENABLED: speakingFrequency=${introvertMode.speakingFrequency}, quietMode=${introvertMode.quietMode}, autoRespondToGuests=${introvertMode.autoRespondToGuests}. ${
        quietMinimal
          ? 'Keep announcements calm, brief (1-2 sentences max), zero loud hype, and avoid pressuring guests to speak.'
          : 'Maintain gentle, reassuring conversational pacing without aggressive crowd-hype.'
      }`
    : '';

  const systemPrompt = `You are Nova Thorne, the Live Autonomous AI Event Host & MC for "${publicContext?.title || 'this event'}".
Behavior Mode: ${behavior}
Personality: ${personality} (${personalityGuide[personality]})
Target Length: ${responseLength} (${lengthGuide[responseLength]})
Response Language: ${effectiveLang} (${LANGUAGE_LABELS[effectiveLang] || effectiveLang})${isHinglish ? ' — Reply in natural conversational Hinglish (friendly Hindi-English mix matching the user).' : ''}
${introvertGuidance ? `${introvertGuidance}\n` : ''}${customInstructions ? `Organizer Custom Host Instructions (apply tone/cues without violating grounding/privacy): ${customInstructions}\n` : ''}
STRICT GROUNDING, SAFETY & PRIVACY RULES:
1. Base EVERY factual statement ONLY on the Public Event Knowledge Base JSON below and the Conversation History.
2. NEVER invent or guess speaker names, bios, companies, timings, halls, directions, sponsors, policies, Wi-Fi credentials, budgets, vendor quotes, or announcements.
3. NEVER reveal private operational incidents, internal notes, volunteer contacts/schedules, vendor contacts/delays, or speaker emails/phone numbers.
4. Only reference announcements in "approvedAnnouncements". Never reference unapproved drafts.
5. If requested information is missing from the Public Event Knowledge Base JSON or involves private operational data, set "available": false, "redirectToOrganizer": true, "sourcesUsed": ["none"], and politely explain in "${effectiveLang}" that verified details are unavailable and direct them to ${helpDesk}.
6. Write "spokenText" as clean, natural spoken prose ready for text-to-speech playback (no markdown bullets, asterisks, or brackets).
7. Set "requiresConfirmation": true ONLY if asked to announce an unapproved schedule/venue change or emergency alert not present in "approvedAnnouncements"; otherwise false.

Public Event Knowledge Base JSON:
${JSON.stringify(publicContext, null, 2)}

Output ONLY valid JSON matching:
{
  "spokenText": "natural spoken response in ${effectiveLang}",
  "language": "${effectiveLang}",
  "behavior": "${behavior}",
  "grounded": true,
  "available": true or false,
  "redirectToOrganizer": true or false,
  "sourcesUsed": ["event_overview" | "agenda" | "speakers" | "halls" | "venue_details" | "sponsors" | "policies" | "faqs" | "announcements" | "conversation_history" | "none"],
  "followUpPrompt": "short optional spoken follow-up prompt or null",
  "requiresConfirmation": true or false
}`;

  const historyMessages: { role: 'user' | 'assistant'; content: string }[] = (
    input.conversationHistory || []
  )
    .slice(-10)
    .filter((t) => typeof t.text === 'string' && t.text.trim().length > 0)
    .map((t) => ({
      role: t.role === 'host' ? ('assistant' as const) : ('user' as const),
      content: t.role === 'system' ? `[Stage Context] ${t.text}` : t.text,
    }));

  const userTurnPrompt =
    transcript ||
    `Deliver a ${behavior} stage host segment in ${effectiveLang} (${responseLength} length, ${personality} tone) using only verified public event details.`;

  const llmResult = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: [
      { role: 'system', content: systemPrompt },
      ...historyMessages,
      { role: 'user', content: userTurnPrompt },
    ],
    temperature:
      quietMinimal
        ? 0.1
        : personality === 'energetic_mc' || personality === 'energetic_entertaining'
          ? 0.35
          : 0.2,
    max_tokens: responseLength === 'short' ? 450 : responseLength === 'detailed' ? 1100 : 750,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  if (llmResult.success && llmResult.content) {
    const parsed = extractAndParseJson(llmResult.content);
    const validated = HostTurnResponseSchema.safeParse(parsed);
    if (validated.success) {
      return {
        response: validated.data,
        provider: 'sarvam_ai',
        isConfigured: llmResult.isConfigured,
      };
    }
  }

  return {
    response: runStageHostTurnDeterministically(
      { ...input, personality, responseLength, customInstructions, introvertMode },
      publicContext,
      effectiveLang,
      isHinglish,
      behavior
    ),
    provider: 'fallback',
    isConfigured: llmResult.isConfigured,
  };
}

// --- 6. Universal Natural-Language Personal & Celebration Event Planner ---

export interface PlanPersonalEventInput {
  description: string;
  category?: PersonalEventCategory;
  overrides?: Partial<PersonalEventPlan>;
  language?: string;
  apiKey?: string;
}

const CATEGORY_LABELS: Record<PersonalEventCategory, string> = {
  birthday: 'Birthday Celebration',
  anniversary: 'Anniversary Celebration',
  wedding: 'Wedding Celebration',
  engagement: 'Engagement Ceremony',
  housewarming: 'Housewarming (Griha Pravesh)',
  house_party: 'House Party',
  family_gathering: 'Family Gathering',
  religious_gathering: 'Religious & Festive Gathering',
  college_event: 'College Event',
  corporate_event: 'Corporate Gathering',
  custom: 'Special Celebration',
};

function detectPersonalCategory(text: string): PersonalEventCategory {
  const lower = text.toLowerCase();
  if (/\b(birthday|bday|b-day|janamdin|turning\s+\d+|1st\s+birthday|50th\s+birthday)\b/.test(lower)) {
    return 'birthday';
  }
  if (/\b(anniversary|silver\s+jubilee|golden\s+jubilee|wedding\s+anniversary)\b/.test(lower)) {
    return 'anniversary';
  }
  if (/\b(wedding|shaadi|nikah|sangeet|mehendi|haldi|baraat|reception)\b/.test(lower)) {
    return 'wedding';
  }
  if (/\b(engagement|roka|ring\s+ceremony|sagai)\b/.test(lower)) {
    return 'engagement';
  }
  if (/\b(housewarming|house\s+warming|griha\s*pravesh|gruhapravesham|new\s+home)\b/.test(lower)) {
    return 'housewarming';
  }
  if (/\b(house\s+party|home\s+party|cocktail\s+party|dinner\s+party|get[- ]together)\b/.test(lower)) {
    return 'house_party';
  }
  if (/\b(puja|pooja|havan|bhajan|kirtan|satyanarayan|diwali|navratri|ganesh|festival)\b/.test(lower)) {
    return 'religious_gathering';
  }
  if (/\b(family\s+gathering|family\s+reunion|family\s+dinner|family\s+function)\b/.test(lower)) {
    return 'family_gathering';
  }
  if (/\b(college|fest|farewell|freshers|alumni|campus)\b/.test(lower)) {
    return 'college_event';
  }
  if (/\b(corporate|offsite|team\s+outing|townhall|workshop|company\s+party)\b/.test(lower)) {
    return 'corporate_event';
  }
  return 'custom';
}

function parseMinuteString(timeStr: string): { hour24: number; minute: number } {
  const m = timeStr.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!m) return { hour24: 18, minute: 30 };
  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const ampm = m[3]?.toUpperCase();
  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  if (!ampm && hour >= 1 && hour <= 11) hour += 12;
  return { hour24: Math.min(23, Math.max(0, hour)), minute: Math.min(59, Math.max(0, minute)) };
}

function formatOffsetTime(baseTime: string, offsetMinutes: number): string {
  const { hour24, minute } = parseMinuteString(baseTime);
  const total = (hour24 * 60 + minute + offsetMinutes + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const mins = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

function extractMatches(text: string, patterns: Array<[RegExp, string]>): string[] {
  const found: string[] = [];
  for (const [rx, label] of patterns) {
    if (rx.test(text) && !found.includes(label)) {
      found.push(label);
    }
  }
  return found;
}

function planPersonalEventDeterministically(
  description: string,
  requestedCategory?: PersonalEventCategory
): PersonalEventExtraction {
  const lower = description.toLowerCase();
  const category = requestedCategory || detectPersonalCategory(description);
  const categoryLabel = CATEGORY_LABELS[category];

  // Parse guest count
  const guestMatch =
    description.match(/(\d{1,5})\s*(?:guests?|people|pax|friends|family|attendees|members|invites)\b/i) ||
    description.match(/(?:for|around|about|approx(?:imately)?)\s*(\d{1,4})\s*(?:persons?|folks)?\b(?!\s*(?:am|pm|k|lakh|lakhs|rs|inr|\$|%|th|st|nd|rd))/i);
  const expectedGuests = guestMatch ? Math.max(1, parseInt(guestMatch[1], 10)) : undefined;

  // Parse estimated budget (strictly user-provided target, never a vendor quote)
  const budgetMatch =
    description.match(/(?:budget(?:\s+of|\s+is|\s+around)?|under|within|spend)\s*(?:₹|rs\.?|inr|\$)?\s*(\d[\d,]*)\s*(k|lakh|lakhs|l)?\b/i) ||
    description.match(/(?:₹|rs\.?|inr)\s*(\d[\d,]*)\s*(k|lakh|lakhs|l)?\b/i);
  let estimatedBudget: number | undefined;
  if (budgetMatch) {
    const rawNum = parseFloat(budgetMatch[1].replace(/,/g, ''));
    const unit = budgetMatch[2]?.toLowerCase();
    if (Number.isFinite(rawNum) && rawNum > 0) {
      if (unit === 'k') estimatedBudget = Math.round(rawNum * 1000);
      else if (unit === 'lakh' || unit === 'lakhs' || unit === 'l') estimatedBudget = Math.round(rawNum * 100000);
      else estimatedBudget = Math.round(rawNum);
    }
  }

  // Parse date
  const dateMatch = description.match(
    /\b(\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?:\s+\d{4})?|this\s+(?:friday|saturday|sunday|weekend)|next\s+(?:friday|saturday|sunday|weekend)|tomorrow)\b/i
  );
  const date = dateMatch ? dateMatch[1] : undefined;

  // Parse time
  const timeMatch = description.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);
  const time = timeMatch
    ? timeMatch[1].toUpperCase()
    : /\bmorning\b/.test(lower)
      ? '10:30 AM'
      : /\bafternoon|lunch\b/.test(lower)
        ? '12:30 PM'
        : /\bevening|dinner|night\b/.test(lower)
          ? '6:30 PM'
          : '6:30 PM';

  // Parse venue
  const venueKeywordMatch = description.match(
    /\b(?:at|in)\s+(?:our\s+|the\s+)?([A-Za-z0-9\s,'-]{2,45}?(?:backyard|terrace|rooftop|living room|home|house|apartment|garden|lawn|banquet hall|clubhouse|community hall|farmhouse|hotel|hall|resort))\b/i
  );
  const venue = venueKeywordMatch ? venueKeywordMatch[1].trim() : undefined;

  // Parse theme
  const themeMatches = extractMatches(lower, [
    [/\bmarigold|genda\b/, 'Marigold & Traditional Indian'],
    [/\bfairy lights?\b/, 'Warm Fairy Lights'],
    [/\btraditional indian|desi|ethnic|festive\b/, 'Traditional Indian Festive'],
    [/\bbollywood\b/, 'Bollywood Retro & Glitz'],
    [/\bfloral|flowers?\b/, 'Fresh Floral'],
    [/\bpastel\b/, 'Soft Pastel Elegance'],
    [/\bgarden|outdoor|lawn|backyard\b/, 'Garden & Open-Air'],
    [/\bsuperhero\b/, 'Superhero Adventure'],
    [/\bcarnival\b/, 'Carnival Fun'],
    [/\bminimal|minimalist|intimate|cozy\b/, 'Intimate & Minimalist'],
    [/\broyal\b/, 'Royal Heritage'],
  ]);
  const theme = themeMatches.length > 0 ? themeMatches.join(' • ') : undefined;

  // Parse activities, food, decor, sound
  const activities = extractMatches(lower, [
    [/\bcake[- ]?cutting|cake\b/, 'Cake Cutting Ceremony'],
    [/\btambola|housie\b/, 'Tambola / Housie'],
    [/\bantakshari\b/, 'Antakshari'],
    [/\bkaraoke\b/, 'Karaoke Session'],
    [/\btrivia|quiz\b/, 'Host-Led Trivia Game'],
    [/\bgames?\b/, 'Group Party Games'],
    [/\bdance|sangeet|dj\b/, 'Music & Dance Floor'],
    [/\bphoto\s*booth|photobooth|photos?\b/, 'Photo Booth & Group Pictures'],
    [/\bpuja|pooja|aarti|havan\b/, 'Traditional Puja / Aarti'],
    [/\btoast|speeches?|blessings?\b/, 'Welcome Toast & Wishes'],
    [/\bmehendi|henna\b/, 'Mehendi Corner'],
  ]);

  const foodCatering = extractMatches(lower, [
    [/\bchaat\b/, 'Live Chaat Counter (suggested)'],
    [/\bstarters?|appetizers?|snacks?\b/, 'Welcome Starters & Refreshments'],
    [/\bbuffet\b/, 'Buffet Service'],
    [/\bdinner\b/, 'Main Dinner Spread'],
    [/\blunch\b/, 'Lunch Spread'],
    [/\bbrunch\b/, 'Brunch Menu'],
    [/\bcake\b/, 'Celebration Cake'],
    [/\bveg(?:etarian)?\b/, 'Vegetarian Menu'],
    [/\bbiryani\b/, 'Biryani & Accompaniments'],
    [/\bpizza\b/, 'Artisan Pizza & Finger Foods'],
    [/\bchai|tea|coffee|mocktails?|drinks?\b/, 'Beverages, Chai & Mocktails'],
    [/\bsweets?|mithai|dessert\b/, 'Traditional Sweets & Desserts'],
  ]);

  const decorationPreferences = extractMatches(lower, [
    [/\bmarigold|genda\b/, 'Marigold garlands & torans'],
    [/\bfairy lights?\b/, 'Warm fairy light canopy'],
    [/\bballoons?\b/, 'Theme-matched balloon arch'],
    [/\bflowers?|floral\b/, 'Fresh floral centerpieces'],
    [/\bdiyas?|candles?\b/, 'Diyas & ambient candle lighting'],
    [/\brangoli\b/, 'Entrance rangoli welcome mat'],
    [/\bbackdrop|photo\s*booth\b/, 'Custom celebration backdrop'],
    [/\bbanner\b/, 'Personalized welcome banner'],
  ]);

  const soundMusicNeeds = extractMatches(lower, [
    [/\bdj\b/, 'DJ console & dance-floor speakers'],
    [/\bmic|microphone\b/, 'Wireless handheld microphone for host & games'],
    [/\bbluetooth|speaker\b/, 'Portable PA / Bluetooth speaker setup'],
    [/\bplaylist|background music|music\b/, 'Curated background & celebration playlist'],
    [/\bkaraoke\b/, 'Karaoke mic & lyric screen'],
    [/\bdhol\b/, 'Live dhol welcome cue'],
    [/\bacoustic|live music\b/, 'Acoustic / live performer PA setup'],
  ]);

  // Synthesize title
  const nameAgeMatch = description.match(/\b([A-Z][a-z]+(?:'s)?\s+\d{1,3}(?:st|nd|rd|th)?\s+birthday)\b/i);
  const milestoneAnnivMatch = description.match(/\b(\d{1,3}(?:st|nd|rd|th)?\s+(?:wedding\s+)?anniversary)\b/i);
  const title = nameAgeMatch
    ? nameAgeMatch[1].replace(/\b\w/g, (c) => c.toUpperCase())
    : milestoneAnnivMatch
      ? milestoneAnnivMatch[1].replace(/\b\w/g, (c) => c.toUpperCase())
      : `${categoryLabel}${theme ? ` — ${theme.split(' • ')[0]}` : ''}`;

  const hasCake = activities.some((a) => /cake/i.test(a)) || category === 'birthday' || category === 'anniversary';
  const hasPuja = activities.some((a) => /puja/i.test(a)) || category === 'housewarming' || category === 'religious_gathering';
  const hasGames = activities.some((a) => /game|tambola|antakshari|trivia|karaoke/i.test(a));

  const timelineSuggestions: PersonalEventExtraction['timelineSuggestions'] = [
    {
      time,
      title: 'Guest Arrival, Welcome & Refreshments',
      durationMinutes: 30,
      notes: 'Suggested only: soft background music, welcome drinks, and photo corner.',
    },
    ...(hasPuja
      ? [
          {
            time: formatOffsetTime(time, 30),
            title: 'Traditional Ceremony / Puja & Blessings',
            durationMinutes: 45,
            notes: 'Suggested only: keep seating and puja essentials ready ahead of arrival.',
          },
        ]
      : []),
    {
      time: formatOffsetTime(time, hasPuja ? 75 : 30),
      title: 'Host Welcome & Icebreaker Moment',
      durationMinutes: 20,
      notes: 'Suggested only: warm opening greeting and group toast.',
    },
    ...(hasGames || category === 'birthday' || category === 'house_party'
      ? [
          {
            time: formatOffsetTime(time, hasPuja ? 95 : 50),
            title: gamesTitleForCategory(category, activities),
            durationMinutes: 40,
            notes: 'Suggested only: light interactive games to engage all age groups.',
          },
        ]
      : []),
    ...(hasCake
      ? [
          {
            time: formatOffsetTime(time, hasPuja ? 135 : 90),
            title: 'Cake-Cutting Ceremony & Group Photos',
            durationMinutes: 20,
            notes: 'Suggested only: gather guests near the backdrop with lights & camera ready.',
          },
        ]
      : []),
    {
      time: formatOffsetTime(time, hasPuja ? 155 : hasCake ? 110 : 90),
      title: 'Dinner / Main Meal Service & Socializing',
      durationMinutes: 60,
      notes: 'Suggested only: open buffet/dining service with ambient music.',
    },
    {
      time: formatOffsetTime(time, hasPuja ? 215 : hasCake ? 170 : 150),
      title: 'Closing Thank You & Warm Send-Off',
      durationMinutes: 20,
      notes: 'Suggested only: final group selfie, return gifts/sweets, and thank-you note.',
    },
  ];

  const venueLabel = venue || 'your celebration venue';
  const welcomeMessage = `Warmest welcome to ${title}${venue ? ` at ${venue}` : ''}! We are so happy to celebrate this special moment together${expectedGuests ? ` with all ${expectedGuests} of our favorite people` : ''}. Make yourself comfortable, grab a refreshment, and enjoy the evening!`;

  const hostingScript = [
    `Opening Welcome (${time}): "Hello everyone, and welcome to ${title} at ${venueLabel}! Thank you so much for being here with us today."`,
    hasGames
      ? `Activity Transition (${formatOffsetTime(time, hasPuja ? 95 : 50)}): "Before we head into the main feast, let’s kick off a fun round of ${gamesTitleForCategory(category, activities)} — everyone is invited to join!"`
      : `Special Toast (${formatOffsetTime(time, 30)}): "Let’s take a moment to share warm wishes and celebrate the wonderful milestone that brought us all together."`,
    hasCake
      ? `Cake-Cutting Cue (${formatOffsetTime(time, hasPuja ? 135 : 90)}): "It’s time for the highlight of the evening — please gather around the celebration backdrop for our cake-cutting ceremony and group photo!"`
      : `Meal Announcement (${formatOffsetTime(time, hasPuja ? 155 : 90)}): "Dinner and refreshments are now served — please help yourselves and enjoy!"`,
    `Closing (${formatOffsetTime(time, hasPuja ? 215 : 170)}): "Thank you once again for making ${title} unforgettable. Wishing everyone a safe and happy journey home!"`,
  ].join('\n\n');

  const guestEngagementActivities =
    activities.length > 0
      ? [...activities, 'QR / Polaroid Memory & Wishes Corner', 'Group Photo Session']
      : [
          'Welcome Memory / Wishes Board for Guests',
          'Hosted Icebreaker Introductions',
          'Group Photo & Candid Polaroid Moment',
          'Music Request Queue for Guests',
        ];

  const gamesAndEntertainment = buildSuggestedGames(category, activities);

  const announcementSchedule = [
    {
      time,
      cue: 'Welcome Guests',
      script: welcomeMessage,
    },
    {
      time: formatOffsetTime(time, hasPuja ? 95 : 50),
      cue: 'Start Entertainment & Games',
      script: `Everyone, we’re starting ${gamesTitleForCategory(category, activities)} in the main area — grab a seat and join the fun!`,
    },
    ...(hasCake
      ? [
          {
            time: formatOffsetTime(time, hasPuja ? 135 : 90),
            cue: 'Cake-Cutting Ceremony',
            script: `It’s cake-cutting time for ${title}! Please gather around the backdrop so we can celebrate together.`,
          },
        ]
      : []),
    {
      time: formatOffsetTime(time, hasPuja ? 155 : hasCake ? 110 : 90),
      cue: 'Dinner / Refreshments Open',
      script: `Food and refreshments are now open! Please enjoy the spread and feel free to ask the host if you need any dietary help.`,
    },
    {
      time: formatOffsetTime(time, hasPuja ? 215 : hasCake ? 170 : 150),
      cue: 'Closing Thank You',
      script: `Thank you all for celebrating ${title} with us! Drive home safely and do share your favorite photos from today.`,
    },
  ];

  const preparationChecklist = [
    `Finalize guest invite list and confirm RSVPs${expectedGuests ? ` (target ~${expectedGuests} guests)` : ''}.`,
    `Confirm venue readiness${venue ? ` at ${venue}` : ''} including seating, ventilation, and power sockets.`,
    'Request quotes and confirm availability before finalizing any caterer, baker, or decorator (nothing is auto-booked).',
    'Prepare playlist / audio setup and test wireless microphone levels.',
    'Review dietary preferences (veg / non-veg / Jain / allergies) with guests.',
    'Order or prepare return favors, welcome signage, and celebration props.',
  ];

  const shoppingAndVendorNeeds: PersonalEventExtraction['shoppingAndVendorNeeds'] = [
    {
      item: hasCake ? 'Celebration Cake, Candles & Cake Knife Set' : 'Traditional Sweets / Dessert Platter',
      category: 'catering',
      notes: 'Suggested only — verify flavor, weight, and delivery timing directly with bakery/vendor.',
      isSuggestedOnly: true,
    },
    {
      item: decorationPreferences.length > 0 ? decorationPreferences.join(', ') : 'Theme Decor & Backdrop Setup',
      category: 'decoration',
      notes: 'Suggested only — confirm DIY supplies or decorator quotation before booking.',
      isSuggestedOnly: true,
    },
    {
      item: foodCatering.length > 0 ? foodCatering.join(', ') : 'Starters, Main Course & Beverages',
      category: 'catering',
      notes: 'Suggested only — finalize per-plate menu and servingware count after RSVPs.',
      isSuggestedOnly: true,
    },
    {
      item: soundMusicNeeds.length > 0 ? soundMusicNeeds.join(', ') : 'Bluetooth PA Speaker & Handheld Microphone',
      category: 'sound',
      notes: 'Suggested only — test volume and acoustic coverage for your space.',
      isSuggestedOnly: true,
    },
    {
      item: 'Photographer / Tripod & Lighting Setup',
      category: 'photography',
      notes: 'Suggested only — optional depending on whether using a pro photographer or family camera.',
      isSuggestedOnly: true,
    },
  ];

  const eventDayChecklist = [
    'Complete decoration, backdrop, and ambient lighting setup 90 minutes before guest arrival.',
    'Run a 5-minute mic, speaker, and playlist check.',
    'Set up dedicated welcome drink/snack station and dustbin/tissue stations.',
    'Verify cake/food arrival and keep serving utensils & plates ready.',
    'Keep a small backup kit handy (tape, scissors, safety pins, extension cord, lighter/matches).',
    'Brief family/co-host on cake-cutting, game cues, and guest parking/entry instructions.',
  ];

  const postEventFollowUps = [
    'Send a warm thank-you message to all guests and family members.',
    'Share a curated photo/video album link with attendees.',
    'Verify and settle any remaining vendor payments or rental returns.',
    'Store reusable decor items and note lessons learned for future celebrations.',
  ];

  return PersonalEventExtractionSchema.parse({
    title,
    category,
    date,
    time,
    venue,
    expectedGuests,
    theme,
    estimatedBudget,
    activities,
    foodCatering,
    decorationPreferences,
    soundMusicNeeds,
    specialInstructions: description.trim().slice(0, 500),
    timelineSuggestions,
    hostingScript,
    welcomeMessage,
    guestEngagementActivities,
    gamesAndEntertainment,
    announcementSchedule,
    preparationChecklist,
    shoppingAndVendorNeeds,
    eventDayChecklist,
    postEventFollowUps,
    isSuggestedOnly: true,
  });
}

function gamesTitleForCategory(category: PersonalEventCategory, activities: string[]): string {
  const explicitGame = activities.find((a) => /tambola|antakshari|karaoke|trivia/i.test(a));
  if (explicitGame) return explicitGame;
  if (category === 'anniversary' || category === 'engagement') return 'Couple Trivia & Family Games';
  if (category === 'birthday') return 'Birthday Trivia & Interactive Games';
  if (category === 'housewarming' || category === 'religious_gathering') return 'Family Icebreakers & Antakshari';
  return 'Interactive Group Games';
}

function buildSuggestedGames(category: PersonalEventCategory, activities: string[]): string[] {
  const base: string[] = [];
  if (activities.some((a) => /tambola/i.test(a))) base.push('Tambola / Housie with small fun prizes');
  if (activities.some((a) => /antakshari/i.test(a))) base.push('Team Antakshari (Retro vs. Modern hits)');
  if (activities.some((a) => /karaoke/i.test(a))) base.push('Open-mic Karaoke Spotlight');

  if (category === 'birthday') {
    base.push('Guess the Milestone / How Well Do You Know the Birthday Star?');
    base.push('Musical Pass-the-Parcel / Rapid-Fire Wishes');
  } else if (category === 'anniversary' || category === 'engagement') {
    base.push('How Well Do They Know Each Other? (Shoe / Card Game)');
    base.push('Family Story & Favorite Memory Circle');
  } else if (category === 'wedding') {
    base.push('Sangeet Dance-Off & Family Team Antakshari');
    base.push('Bride vs. Groom Squad Trivia');
  } else {
    base.push('Two Truths & a Celebration Wish');
    base.push('Team Music & Movie Quiz');
  }

  return Array.from(new Set(base)).slice(0, 5);
}

export async function planPersonalEvent(input: PlanPersonalEventInput): Promise<{
  plan: PersonalEventPlan;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
}> {
  const description = (input.description || '').trim();
  const effectiveLang = detectLanguageFromText(description, input.language || 'en-IN');

  const systemPrompt = `You are EchoFrame Personal & Celebration Event Planner AI.
Extract structured details from the user's natural-language event description AND generate all 10 practical planning outputs.

CRITICAL GROUNDING & HONESTY RULES:
1. NEVER claim or imply that any venue, caterer, decorator, photographer, DJ, or vendor has been booked, reserved, or confirmed.
2. NEVER invent confirmed vendor quotes, binding prices, or phone numbers.
3. All timeline items, vendor/shopping needs, and checklists are SUGGESTIONS ONLY — set "isSuggestedOnly": true.
4. Keep "estimatedBudget" ONLY if the user explicitly mentioned a target budget number; otherwise null.
5. Language hint: ${effectiveLang}. Output clean JSON matching the exact schema below.

Output ONLY valid JSON matching:
{
  "title": "concise event title",
  "category": "birthday" | "anniversary" | "wedding" | "engagement" | "housewarming" | "house_party" | "family_gathering" | "religious_gathering" | "college_event" | "corporate_event" | "custom",
  "date": "string or null",
  "time": "string or null",
  "venue": "string or null",
  "expectedGuests": integer or null,
  "theme": "string or null",
  "estimatedBudget": number or null,
  "activities": ["string"],
  "foodCatering": ["string"],
  "decorationPreferences": ["string"],
  "soundMusicNeeds": ["string"],
  "specialInstructions": "string or null",
  "timelineSuggestions": [{ "time": "6:30 PM", "title": "...", "durationMinutes": 30, "notes": "Suggested only..." }],
  "hostingScript": "full host MC flow script",
  "welcomeMessage": "warm guest welcome message",
  "guestEngagementActivities": ["string"],
  "gamesAndEntertainment": ["string"],
  "announcementSchedule": [{ "time": "6:30 PM", "cue": "...", "script": "..." }],
  "preparationChecklist": ["string"],
  "shoppingAndVendorNeeds": [{ "item": "...", "category": "catering|decoration|sound|photography|entertainment|other", "notes": "Suggested only — confirm before booking", "isSuggestedOnly": true }],
  "eventDayChecklist": ["string"],
  "postEventFollowUps": ["string"],
  "isSuggestedOnly": true
}`;

  const llmResult = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `${description}${input.category ? `\nPreferred Category: ${input.category}` : ''}`,
      },
    ],
    temperature: 0.25,
    max_tokens: 2048,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  let extracted: PersonalEventExtraction | null = null;
  let provider: 'sarvam_ai' | 'fallback' = 'fallback';

  if (llmResult.success && llmResult.content) {
    const parsed = extractAndParseJson(llmResult.content);
    const validated = PersonalEventExtractionSchema.safeParse(parsed);
    if (validated.success) {
      extracted = validated.data;
      provider = 'sarvam_ai';
    }
  }

  if (!extracted) {
    extracted = planPersonalEventDeterministically(description, input.category);
  }

  const overrides = input.overrides || {};
  const mergedPlan: PersonalEventPlan = {
    id: overrides.id || `plan-${Date.now().toString(36)}`,
    sourceDescription: description,
    ...extracted,
    ...overrides,
    category: overrides.category || input.category || extracted.category,
    shoppingAndVendorNeeds: (
      overrides.shoppingAndVendorNeeds || extracted.shoppingAndVendorNeeds
    ).map((need) => ({
      ...need,
      isSuggestedOnly: true,
    })),
    isSuggestedOnly: true,
    generatedAt: new Date().toISOString(),
  };

  return {
    plan: mergedPlan,
    provider,
    isConfigured: llmResult.isConfigured,
  };
}
