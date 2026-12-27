import { NextResponse } from 'next/server';
import { generateAnnouncementScript } from '@/lib/intelligence/event-intelligence';
import {
  checkRateLimit,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { AnnouncementType, Project } from '@/lib/types';

const ANNOUNCEMENT_RATE_LIMIT = 30;
const ANNOUNCEMENT_RATE_WINDOW_MS = 60_000;

const VALID_TYPES: AnnouncementType[] = [
  'speaker_intro',
  'session_intro',
  'session_closing',
  'speaker_transition',
  'break',
  'schedule_change',
  'venue_change',
  'custom',
];

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = checkRateLimit(
      `intel-announcement:${getClientIp(req)}`,
      ANNOUNCEMENT_RATE_LIMIT,
      ANNOUNCEMENT_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, ANNOUNCEMENT_RATE_LIMIT);
    }

    const body = await req.json();
    const {
      project,
      sessionId,
      hallId,
      speakerId,
      type,
      language,
      customInstructions,
      apiKey,
    } = body as {
      project?: Project | null;
      sessionId?: string;
      hallId?: string;
      speakerId?: string;
      type?: AnnouncementType;
      language?: string;
      customInstructions?: string;
      apiKey?: string;
    };
    overrideApiKey = typeof apiKey === 'string' ? apiKey : undefined;

    const resolvedType: AnnouncementType =
      type && VALID_TYPES.includes(type) ? type : 'custom';

    const result = await generateAnnouncementScript({
      project: project || null,
      sessionId,
      hallId,
      speakerId,
      type: resolvedType,
      language: language || 'en-IN',
      customInstructions,
      apiKey: overrideApiKey,
    });

    return NextResponse.json({
      success: true,
      ...result.announcement,
      provider: result.provider,
      isConfigured: result.isConfigured,
    });
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Announcement generation error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
