/**
 * EchoFrame Orchestrator — Server-side LLM-powered event planning intelligence
 *
 * Uses Sarvam AI (sarvam-105b) chat completions with strict validation & fallback to:
 * 1. Understand multilingual event descriptions (en-IN, hi-IN, ta-IN, te-IN, kn-IN, bn-IN, mr-IN, gu-IN, ml-IN)
 * 2. Extract structured event brief fields
 * 3. Ask intelligent follow-up questions
 * 4. Suggest agent assignments based on event needs
 * 5. Propose concrete operational tasks
 */

import type { ConversationMessage, OrchestratorResponse, EventBrief } from '@/lib/types';
import { callSarvamChatCompletion } from '@/lib/server/sarvam';
import { z } from 'zod';

const OrchestratorResponseSchema = z.object({
  message: z.string().min(1),
  briefUpdates: z.record(z.string(), z.unknown()).optional(),
  questions: z.array(z.string()).default([]),
  readyForPlanning: z.boolean().default(false),
  agentSuggestions: z
    .array(
      z.object({
        agentId: z.string().min(1),
        agentName: z.string().default('EchoFrame Agent'),
        role: z.string().min(1),
        reason: z.string().default('Assigned to match event operations scope'),
      })
    )
    .optional(),
  proposedTasks: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string().default(''),
        agentRole: z.string().min(1),
        actionType: z.string().default('scheduling'),
        requiresApproval: z.boolean().default(true),
        dependsOn: z.array(z.string()).optional(),
      })
    )
    .optional(),
});

// Agent capabilities for the orchestrator's context
const AGENT_CAPABILITIES = [
  { role: 'speaker_coordination', name: 'Aria Vance', agentId: 'agent-aria', capabilities: 'Speaker outreach, confirmations, technical rider collection, slide submissions, green room coordination' },
  { role: 'attendee_support', name: 'Atlas Reid', agentId: 'agent-atlas', capabilities: 'Attendee concierge, venue navigation, badge pickup, Wi-Fi, parking, dietary info' },
  { role: 'registrations_ticketing', name: 'Vance Sterling', agentId: 'agent-vance', capabilities: 'Ticket tiers, corporate group discounts, waitlist management, payment reconciliation' },
  { role: 'scheduling_agenda', name: 'Chronos Webb', agentId: 'agent-chronos', capabilities: 'Master run-of-show, stage timing, schedule conflict resolution, buffer management' },
  { role: 'stage_hosting_mc', name: 'Nova Thorne', agentId: 'agent-nova', capabilities: 'Multilingual stage announcements via Sarvam TTS, speaker introductions, housekeeping, audience Q&A' },
  { role: 'post_event_feedback', name: 'Echo Rivera', agentId: 'agent-echo', capabilities: 'NPS surveys, post-event feedback analysis, sentiment analysis, executive summary decks' },
  { role: 'guest_coordination', name: 'Talia Brooks', agentId: 'agent-talia', capabilities: 'Podcast guest scouting, soundcheck prep, studio booking, recording guidelines' },
  { role: 'research_briefing', name: 'Kaelen Voss', agentId: 'agent-kaelen', capabilities: 'Guest research dossiers, interview question synthesis, publication analysis' },
  { role: 'interviewing_cohost', name: 'Orion Black', agentId: 'agent-orion', capabilities: 'Live interview co-hosting, real-time follow-up prompts, fact-checking' },
  { role: 'episode_production', name: 'Lyra Mercer', agentId: 'agent-lyra', capabilities: 'Audio post-production, show notes generation, chapter markers, loudness normalization' },
  { role: 'content_distribution', name: 'Zephyr Cole', agentId: 'agent-zephyr', capabilities: 'Social media clips, viral hook extraction, LinkedIn carousels, YouTube titles' },
];

function buildSystemPrompt(currentBrief: Partial<EventBrief> | null): string {
  const agentList = AGENT_CAPABILITIES
    .map(a => `- ${a.name} (${a.role}, id: ${a.agentId}): ${a.capabilities}`)
    .join('\n');

  const briefState = currentBrief
    ? `\nCurrent known event details:\n${JSON.stringify(currentBrief, null, 2)}`
    : '\nNo event details have been captured yet.';

  return `You are EchoFrame, an intelligent AI event operations planner powered by Sarvam AI. You help organizers plan, coordinate, and execute live events and podcasts.

Your conversation style:
- Be warm, professional, and concise
- Understand the organizer's vision before jumping to logistics
- Ask ONE or TWO clarifying questions at a time, not a long list
- Respond in the SAME LANGUAGE the organizer writes in (English, Hindi, Tamil, Telugu, Kannada, Bengali, Marathi, Gujarati, Malayalam)
- When you have enough information, proactively suggest a plan

Available AI agents you can assign:
${agentList}
${briefState}

CRITICAL: You must respond with VALID JSON matching this exact schema (no markdown fences, no extra text):
{
  "message": "Your conversational response to the organizer (in their language)",
  "briefUpdates": { "name": "...", "type": "...", "date": "...", "venue": "...", "expectedAttendance": 100 },
  "questions": ["question1", "question2"],
  "readyForPlanning": true/false,
  "agentSuggestions": [{ "agentId": "agent-aria", "agentName": "Aria Vance", "role": "speaker_coordination", "reason": "..." }],
  "proposedTasks": [{ "title": "...", "description": "...", "agentRole": "speaker_coordination", "actionType": "schedule_shift", "requiresApproval": true }]
}

CRITICAL JSON RULES:
- Output MUST be 100% strictly valid parseable JSON.
- Every object inside "proposedTasks" MUST have "title" as a key.
- "briefUpdates" — capture any event details mentioned (name, type, date, venue, expectedAttendance, speakers).
- "questions" — ask 1-2 questions about missing critical details (name, type, date, venue, attendance, speakers). Empty array if you have enough.
- "readyForPlanning" — true ONLY when you have name, type, date, venue (or virtual), and approximate attendance.
- "agentSuggestions" — suggest agents that match the event's needs. Only include when readyForPlanning is true.
- "proposedTasks" — concrete operational tasks. Only include when readyForPlanning is true.
- actionType must be one of: schedule_shift, notification_prep, incident_action, stage_announcement, database_update, research, email, scheduling, content, system
- Always respond in the organizer's language for the "message" field`;
}

interface OrchestrationInput {
  messages: ConversationMessage[];
  currentBrief: Partial<EventBrief> | null;
  apiKey?: string;
}

function cleanAssistantContentForHistory(content: string): string {
  if (!content) return '';
  const trimmed = content.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"message"')) {
    const match = trimmed.match(/"message"\s*:\s*"((?:\\.|[^"\\])*)"/);
    if (match) return match[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
  }
  return content;
}

export async function orchestrate(input: OrchestrationInput): Promise<OrchestratorResponse> {
  const systemPrompt = buildSystemPrompt(input.currentBrief);

  const chatMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...input.messages.map(m => ({
      role: m.role as 'user' | 'assistant',
      content: m.role === 'assistant'
        ? cleanAssistantContentForHistory(m.content)
        : m.content,
    })),
  ];

  const lastUserMsg = [...input.messages].reverse().find(m => m.role === 'user')?.content || '';
  const userLang: 'hi' | 'ta' | 'en' = /[\u0900-\u097F]/.test(lastUserMsg)
    ? 'hi'
    : /[\u0B80-\u0BFF]/.test(lastUserMsg)
      ? 'ta'
      : 'en';

  const completion = await callSarvamChatCompletion({
    model: 'sarvam-105b',
    messages: chatMessages,
    temperature: 0.3,
    max_tokens: 2048,
    jsonMode: true,
    overrideApiKey: input.apiKey,
  });

  if (!completion.success || !completion.content) {
    return generateFallbackResponse(input);
  }

  const repaired = repairAndParseJson(completion.content);
  if (repaired) {
    const validated = OrchestratorResponseSchema.safeParse(repaired);
    if (validated.success) {
      return validateResponse(validated.data as OrchestratorResponse);
    }
    return validateResponse(repaired);
  }

  console.warn('[orchestrate] JSON parse failed, attempting regex fallback extraction');
  const fallbackExtracted = extractFallbackFromRaw(completion.content, userLang);
  return validateResponse(fallbackExtracted);
}

/**
 * Clean and repair malformed JSON from LLM outputs
 */
export function repairAndParseJson(raw: string): OrchestratorResponse | null {
  if (!raw) return null;
  let s = raw.trim();

  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const firstBrace = s.indexOf('{');
  const lastBrace = s.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    s = s.slice(firstBrace, lastBrace + 1);
  }

  s = s.replace(/(\{\s*)"([^":\r\n]+)",\s*"(description|agentRole|actionType|requiresApproval)"/g, '$1"title": "$2", "$3"');
  s = s.replace(/,\s*([}\]])/g, '$1');

  try {
    const parsed = JSON.parse(s) as OrchestratorResponse;
    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Fallback regex extractor if JSON is partially cut off or has complex syntax errors
 */
export function extractFallbackFromRaw(raw: string, userLanguage: 'hi' | 'ta' | 'en' = 'en'): OrchestratorResponse {
  const briefUpdates: Partial<EventBrief> = {};

  const nameMatch = raw.match(/"name"\s*:\s*"([^"]+)"/);
  if (nameMatch) briefUpdates.name = nameMatch[1].trim();

  const typeMatch = raw.match(/"type"\s*:\s*"([^"]+)"/);
  if (typeMatch) briefUpdates.type = typeMatch[1].trim();

  const dateMatch = raw.match(/"date"\s*:\s*"([^"]+)"/);
  if (dateMatch) briefUpdates.date = dateMatch[1].trim();

  const venueMatch = raw.match(/"venue"\s*:\s*"([^"]+)"/);
  if (venueMatch) briefUpdates.venue = venueMatch[1].trim();

  const scaleMatch = raw.match(/"expectedAttendance"\s*:\s*(\d+)/);
  if (scaleMatch) briefUpdates.expectedAttendance = parseInt(scaleMatch[1], 10);

  const readyMatch = raw.match(/"readyForPlanning"\s*:\s*(true|false)/);
  const readyForPlanning = readyMatch ? readyMatch[1] === 'true' : !!(briefUpdates.name && briefUpdates.date && briefUpdates.venue);

  let message = '';
  const msgMatch = raw.match(/"message"\s*:\s*"((?:\\.|[^"\\])*)"/);
  if (msgMatch) {
    message = msgMatch[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
  } else {
    const nonJsonText = raw.replace(/\{[\s\S]*$/, '').trim();
    if (nonJsonText && !nonJsonText.startsWith('{')) {
      message = nonJsonText;
    } else if (briefUpdates.name) {
      message = userLanguage === 'hi'
        ? `बिल्कुल! '${briefUpdates.name}' के सारे मुख्य विवरण नोट कर लिए गए हैं। अब हम ऑपरेशंस प्लान तैयार कर सकते हैं।`
        : userLanguage === 'ta'
          ? `'${briefUpdates.name}' நிகழ்வின் அனைத்து விவரங்களும் பெறப்பட்டன. இப்போது திட்டமிடலைத் தொடங்கலாம்.`
          : `Wonderful! I have captured the details for "${briefUpdates.name}". We are ready to launch operations.`;
    } else {
      message = userLanguage === 'hi'
        ? `विवरण नोट कर लिए गए हैं। चलिए आगे की प्लानिंग करते हैं।`
        : `Details noted. Let's proceed with your event operations.`;
    }
  }

  let agentSuggestions: OrchestratorResponse['agentSuggestions'];
  const agentsMatch = raw.match(/"agentSuggestions"\s*:\s*(\[[\s\S]*?\])(?=\s*,\s*"|\s*})/);
  if (agentsMatch) {
    try {
      agentSuggestions = JSON.parse(agentsMatch[1]);
    } catch {
      // ignore parse failure
    }
  }

  let proposedTasks: OrchestratorResponse['proposedTasks'];
  const tasksMatch = raw.match(/"proposedTasks"\s*:\s*(\[[\s\S]*?\])(?=\s*})/);
  if (tasksMatch) {
    try {
      const fixedTasks = tasksMatch[1]
        .replace(/(\{\s*)"([^":\r\n]+)",\s*"(description|agentRole|actionType|requiresApproval)"/g, '$1"title": "$2", "$3"')
        .replace(/,\s*([}\]])/g, '$1');
      proposedTasks = JSON.parse(fixedTasks);
    } catch {
      // ignore parse failure
    }
  }

  return {
    message,
    briefUpdates: Object.keys(briefUpdates).length > 0 ? briefUpdates : undefined,
    questions: [],
    readyForPlanning,
    agentSuggestions,
    proposedTasks,
  };
}

function validateResponse(raw: OrchestratorResponse): OrchestratorResponse {
  let cleanMsg = typeof raw.message === 'string' ? raw.message : 'I understand. Let me help you plan this event.';
  if (cleanMsg.trim().startsWith('{') && cleanMsg.includes('"message"')) {
    const extracted = cleanAssistantContentForHistory(cleanMsg);
    if (extracted) cleanMsg = extracted;
  }

  return {
    message: cleanMsg,
    briefUpdates: raw.briefUpdates && typeof raw.briefUpdates === 'object' ? raw.briefUpdates : undefined,
    questions: Array.isArray(raw.questions) ? raw.questions.filter(q => typeof q === 'string') : [],
    readyForPlanning: typeof raw.readyForPlanning === 'boolean' ? raw.readyForPlanning : false,
    agentSuggestions: Array.isArray(raw.agentSuggestions)
      ? raw.agentSuggestions.filter(a => a.agentId && a.role)
      : undefined,
    proposedTasks: Array.isArray(raw.proposedTasks)
      ? raw.proposedTasks.filter(t => t.title && t.agentRole)
      : undefined,
  };
}

function generateFallbackResponse(input: OrchestrationInput): OrchestratorResponse {
  const lastUserMsg = [...input.messages].reverse().find(m => m.role === 'user')?.content || '';
  const brief = input.currentBrief || {};
  const lower = lastUserMsg.toLowerCase();

  const hasDevanagari = /[\u0900-\u097F]/.test(lastUserMsg);
  const hasTamil = /[\u0B80-\u0BFF]/.test(lastUserMsg);

  const updates: Partial<EventBrief> = {};
  const questions: string[] = [];

  if (!brief.name) {
    const nameMatch = lower.match(/(?:called|named|titled|event)\s+["']?([^"'\n,]{3,50})/i);
    if (nameMatch) {
      updates.name = nameMatch[1].trim();
    } else {
      const trimmed = lastUserMsg.trim();
      if (trimmed.length >= 3 && trimmed.length <= 60 && !/[?¿!]/.test(trimmed) && !/^(what|where|when|who|how|why|is|can|could|please|yes|no|ok|okay)\b/i.test(trimmed)) {
        updates.name = trimmed;
      }
    }
  }

  if (!brief.type) {
    if (lower.includes('conference') || lower.includes('summit')) updates.type = 'conference';
    else if (lower.includes('workshop')) updates.type = 'workshop';
    else if (lower.includes('podcast')) updates.type = 'podcast';
    else if (lower.includes('webinar')) updates.type = 'webinar';
    else if (lower.includes('meetup')) updates.type = 'meetup';
    else if (lower.includes('hackathon')) updates.type = 'hackathon';
    else if (lower.includes('concert') || lower.includes('festival')) updates.type = 'festival';
  }

  const attendeeMatch = lower.match(/(\d{2,5})\s*(?:people|attendees|guests|participants|seats)/);
  if (attendeeMatch && !brief.expectedAttendance) {
    updates.expectedAttendance = parseInt(attendeeMatch[1], 10);
  }

  if (!brief.name && !updates.name) {
    questions.push(hasDevanagari ? 'आपके इवेंट का नाम क्या है?' :
      hasTamil ? 'உங்கள் நிகழ்வின் பெயர் என்ன?' :
        'What would you like to name this event?');
  }
  if (!brief.date) {
    questions.push(hasDevanagari ? 'इवेंट की तारीख क्या है?' :
      hasTamil ? 'நிகழ்வு எந்த தேதியில் நடைபெறும்?' :
        'When is the event planned for?');
  }
  if (!brief.venue) {
    questions.push(hasDevanagari ? 'इवेंट कहाँ होगा?' :
      hasTamil ? 'நிகழ்வு எங்கே நடைபெறும்?' :
        'Where will the event take place? (venue or virtual)');
  }

  const hasEnoughForPlan = !!(
    (brief.name || updates.name) &&
    brief.date &&
    brief.venue &&
    (brief.expectedAttendance || updates.expectedAttendance)
  );

  let message: string;
  if (input.messages.length <= 1) {
    message = hasDevanagari
      ? `बहुत अच्छा! मैं EchoFrame हूँ, आपका AI इवेंट ऑपरेटर। मैं आपके इवेंट को समझ रहा हूँ। कुछ और बातें जानना चाहूँगा...`
      : hasTamil
        ? `அருமை! நான் EchoFrame, உங்கள் AI நிகழ்வு ஆபரேட்டர். உங்கள் நிகழ்வைப் புரிந்துகொள்கிறேன். சில கேள்விகள்...`
        : `Wonderful! I'm EchoFrame, your AI event operator. I'm understanding your vision. Let me ask a couple of things to shape the right plan for you.`;
  } else if (hasEnoughForPlan) {
    message = hasDevanagari
      ? `शानदार! मेरे पास प्लान बनाने के लिए काफी जानकारी है। मैं अब आपके इवेंट के लिए एजेंट्स और टास्क सुझा रहा हूँ।`
      : `Excellent! I have enough to build your operations plan. Let me suggest the right team and tasks for your event.`;
  } else {
    message = hasDevanagari
      ? `समझ गया। कुछ और जानकारी चाहिए:`
      : hasTamil
        ? `புரிகிறது. இன்னும் சில தகவல்கள் தேவை:`
        : `Got it! I need a couple more details to build your plan:`;
  }

  let agentSuggestions;
  let proposedTasks;
  if (hasEnoughForPlan) {
    const eventType = brief.type || updates.type || 'event';
    agentSuggestions = AGENT_CAPABILITIES
      .filter(a => {
        if (eventType === 'podcast') return a.role.includes('guest') || a.role.includes('research') || a.role.includes('interview') || a.role.includes('episode') || a.role.includes('content');
        return a.role.includes('speaker') || a.role.includes('attendee') || a.role.includes('registration') || a.role.includes('scheduling') || a.role.includes('stage') || a.role.includes('feedback');
      })
      .map(a => ({
        agentId: a.agentId,
        agentName: a.name,
        role: a.role,
        reason: `Handles ${a.capabilities.split(',')[0].toLowerCase()} for your ${eventType}`,
      }));

    proposedTasks = [
      { title: 'Confirm venue & hall logistics', description: `Verify hall A/V availability and run-of-show requirements for ${brief.venue || 'the venue'}`, agentRole: 'scheduling_agenda', actionType: 'schedule_shift', requiresApproval: true },
      { title: 'Prepare speaker confirmation notifications', description: 'Draft speaker briefing and check-in notifications with event details', agentRole: 'speaker_coordination', actionType: 'notification_prep', requiresApproval: true },
      { title: 'Stage multilingual welcome announcement', description: `Configure Sarvam TTS welcome briefing for ${brief.expectedAttendance || updates.expectedAttendance || 'expected'} attendees`, agentRole: 'stage_hosting_mc', actionType: 'stage_announcement', requiresApproval: false },
    ];
  }

  return {
    message,
    briefUpdates: Object.keys(updates).length > 0 ? updates : undefined,
    questions: questions.slice(0, 2),
    readyForPlanning: hasEnoughForPlan,
    agentSuggestions,
    proposedTasks,
  };
}
