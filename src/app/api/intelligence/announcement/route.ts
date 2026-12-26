import { NextResponse } from 'next/server';
import { generateAnnouncementScript } from '@/lib/intelligence/event-intelligence';
import type { AnnouncementType, Project } from '@/lib/types';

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
  try {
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
      apiKey,
    });

    return NextResponse.json({
      success: true,
      ...result.announcement,
      provider: result.provider,
      isConfigured: result.isConfigured,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Announcement generation error: ${message}` },
      { status: 500 }
    );
  }
}
