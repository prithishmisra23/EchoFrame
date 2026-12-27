import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runStageHostTurn } from '@/lib/intelligence/event-intelligence';
import {
  HostBehaviorSchema,
  HostPersonalitySchema,
  HostResponseLengthSchema,
  IntrovertModeSchema,
} from '@/lib/intelligence/schemas';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { Announcement, HostConversationTurn, Project } from '@/lib/types';

const HOST_TURN_RATE_LIMIT = 45;
const HOST_TURN_RATE_WINDOW_MS = 60_000;

const HostConversationTurnInputSchema = z.object({
  id: z.string().optional(),
  role: z.enum(['user', 'host', 'system']),
  text: z.string().max(4000),
  language: z.string().max(32).optional(),
  behavior: HostBehaviorSchema.optional(),
  timestamp: z.string().optional(),
});

const HostTurnRequestSchema = z.object({
  transcript: z.string().max(4000).optional(),
  behavior: HostBehaviorSchema.optional(),
  project: z.record(z.string(), z.unknown()).nullable().optional(),
  approvedAnnouncements: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
  conversationHistory: z.array(HostConversationTurnInputSchema).max(30).optional(),
  language: z.string().max(32).optional(),
  personality: HostPersonalitySchema.optional(),
  responseLength: HostResponseLengthSchema.optional(),
  customInstructions: z.string().max(1000).optional(),
  introvertMode: IntrovertModeSchema.optional(),
  apiKey: z.string().max(256).optional(),
});

function sanitizeProjectForHost(project: Project | null | undefined): Project | null {
  if (!project) return null;

  return {
    id: project.id,
    type: project.type,
    title: project.title,
    description: project.description,
    date: project.date,
    locationOrPlatform: project.locationOrPlatform,
    status: project.status,
    lifecycleStatus: project.lifecycleStatus,
    publicSlug: project.publicSlug,
    assignedAgentIds: Array.isArray(project.assignedAgentIds) ? project.assignedAgentIds : [],
    metrics: project.metrics,
    tags: Array.isArray(project.tags) ? project.tags : [],
    halls: Array.isArray(project.halls) ? project.halls : undefined,
    agenda: Array.isArray(project.agenda) ? project.agenda : undefined,
    venueDetails: project.venueDetails,
    faqs: Array.isArray(project.faqs) ? project.faqs : undefined,
    sponsors: Array.isArray(project.sponsors) ? project.sponsors : undefined,
    policies: Array.isArray(project.policies) ? project.policies : undefined,
    introvertMode: project.introvertMode,
    hostCustomInstructions: project.hostCustomInstructions,
    hostPersonality: project.hostPersonality,
    personalPlan: project.personalPlan
      ? {
          category: project.personalPlan.category,
          title: project.personalPlan.title,
          theme: project.personalPlan.theme,
          welcomeMessage: project.personalPlan.welcomeMessage,
          timelineSuggestions: project.personalPlan.timelineSuggestions,
          guestEngagementActivities: project.personalPlan.guestEngagementActivities,
          gamesAndEntertainment: project.personalPlan.gamesAndEntertainment,
          foodCatering: project.personalPlan.foodCatering,
          isSuggestedOnly: true,
        }
      : undefined,
    // Strictly strip private & operational fields
    volunteers: undefined,
    vendors: undefined,
    attendees: undefined,
    guests: undefined,
    budgetItems: undefined,
    decorationItems: undefined,
    clientId: undefined,
    speakers: Array.isArray(project.speakers)
      ? project.speakers.map((s) => ({
          ...s,
          email: '',
          phone: '',
          notes: undefined,
          lastAgentContact: undefined,
        }))
      : undefined,
  };
}

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `intel-host-turn:${getClientIp(req)}`,
      HOST_TURN_RATE_LIMIT,
      HOST_TURN_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, HOST_TURN_RATE_LIMIT);
    }

    const rawBody = await req.json();
    const parsed = HostTurnRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid host turn request payload.';
      return NextResponse.json(
        { success: false, error: firstIssue },
        { status: 400 }
      );
    }

    const {
      transcript,
      behavior,
      project,
      approvedAnnouncements,
      conversationHistory,
      language,
      personality,
      responseLength,
      customInstructions,
      introvertMode,
      apiKey,
    } = parsed.data;
    overrideApiKey = process.env.NODE_ENV === 'production' ? undefined : apiKey;

    const safeProject = sanitizeProjectForHost(project as unknown as Project | null);

    // Strictly include only approved or played announcements matching the project
    const rawAnnouncements = (approvedAnnouncements || []) as unknown as Announcement[];
    const safeAnnouncements = rawAnnouncements.filter(
      (a) =>
        (a.status === 'approved' || a.status === 'played') &&
        (!safeProject?.id || !a.projectId || a.projectId === safeProject.id)
    );

    const safeHistory = (conversationHistory || []).map((turn, idx) => ({
      id: turn.id || `turn-${idx}`,
      role: turn.role,
      text: turn.text,
      language: (turn.language || 'en-IN') as HostConversationTurn['language'],
      behavior: turn.behavior,
      timestamp: turn.timestamp || '',
    })) as HostConversationTurn[];

    const result = await runStageHostTurn({
      transcript: transcript?.trim(),
      behavior,
      project: safeProject,
      approvedAnnouncements: safeAnnouncements,
      conversationHistory: safeHistory,
      language,
      personality,
      responseLength,
      customInstructions,
      introvertMode,
      apiKey: overrideApiKey,
    });

    return NextResponse.json(
      {
        success: true,
        ...result.response,
        provider: result.provider,
        isConfigured: result.isConfigured,
      },
      { headers: buildRateLimitHeaders(rl, HOST_TURN_RATE_LIMIT) }
    );
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Stage Host turn error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
