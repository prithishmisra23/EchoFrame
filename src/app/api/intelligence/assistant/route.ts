import { NextResponse } from 'next/server';
import { answerAudienceQuestion } from '@/lib/intelligence/event-intelligence';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { Announcement, Project } from '@/lib/types';

const ASSISTANT_RATE_LIMIT = 40;
const ASSISTANT_RATE_WINDOW_MS = 60_000;

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `intel-assistant:${getClientIp(req)}`,
      ASSISTANT_RATE_LIMIT,
      ASSISTANT_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, ASSISTANT_RATE_LIMIT);
    }

    const body = await req.json();
    const { query, project, announcements, language, apiKey } = body as {
      query?: string;
      project?: Project | null;
      announcements?: Announcement[];
      language?: string;
      apiKey?: string;
    };
    overrideApiKey =
      process.env.NODE_ENV === 'production'
        ? undefined
        : typeof apiKey === 'string'
          ? apiKey
          : undefined;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return NextResponse.json(
        { success: false, error: 'query is required for Audience Assistant.' },
        { status: 400 }
      );
    }

    // Explicitly sanitize project before passing in, stripping private/operational fields
    // while preserving public sponsors and policies.
    const safeProject: Project | null = project
      ? {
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
          volunteers: undefined,
          vendors: undefined,
          attendees: undefined,
          guests: undefined,
          speakers: project.speakers?.map((s) => ({
            ...s,
            email: '',
            phone: '',
            notes: undefined,
            lastAgentContact: undefined,
          })),
        }
      : null;

    const safeAnnouncements = Array.isArray(announcements)
      ? announcements.filter((a) => a.status === 'approved' || a.status === 'played')
      : [];

    const result = await answerAudienceQuestion({
      query: query.trim(),
      project: safeProject,
      announcements: safeAnnouncements,
      language,
      apiKey: overrideApiKey,
    });

    return NextResponse.json(
      {
        success: true,
        ...result.response,
        provider: result.provider,
        isConfigured: result.isConfigured,
      },
      { headers: buildRateLimitHeaders(rl, ASSISTANT_RATE_LIMIT) }
    );
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Audience Assistant error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
