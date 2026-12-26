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
  Incident,
  IndicLanguageCode,
  OperationalProposal,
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
  // Never include incidents, vendors, volunteers, tasks, attendees, or speaker contact phones/emails.
  const approvedAnnouncements = (announcements || [])
    .filter((a) => a.projectId === project.id && (a.status === 'approved' || a.status === 'played'))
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
    })),
    faqs: project.faqs || [],
    approvedAnnouncements,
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

  if (/\b(rule|rules|guideline|policy|bring|allowed|prohibited|नियम|விதி)\b/.test(lower) && publicCtx.venueDetails?.rules?.length) {
    return {
      answer: `Official Event Rules: ${publicCtx.venueDetails.rules.join(' • ')}`,
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: ['venue_details'],
      suggestedFollowUps: ['Where is the help desk?'],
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

  // 6. Match Speakers or Agenda sessions by specific tokens
  const entityTokens = specificTokens.length > 0 ? specificTokens : contentTokens;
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

  if (matchedAgenda.length > 0 || matchedSpeakers.length > 0) {
    const lines: string[] = [];
    for (const ag of matchedAgenda.slice(0, 4)) {
      lines.push(
        `• ${ag.time}${ag.endTime ? `-${ag.endTime}` : ''}: "${ag.title}" by ${ag.speaker} at ${ag.stage} (${ag.status})`
      );
    }
    if (lines.length === 0) {
      for (const sp of matchedSpeakers.slice(0, 3)) {
        lines.push(
          `• ${sp.name} (${sp.title}, ${sp.company}) — "${sp.sessionTitle}" at ${sp.timeSlot} in ${sp.stage}`
        );
      }
    }
    return {
      answer: lines.join('\n'),
      language,
      grounded: true,
      available: true,
      redirectToOrganizer: false,
      sourcesUsed: matchedAgenda.length > 0 ? ['agenda'] : ['speakers'],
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
  "sourcesUsed": ["event_overview" | "agenda" | "speakers" | "halls" | "venue_details" | "faqs" | "announcements" | "none"],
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
