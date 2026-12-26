import { NextResponse } from 'next/server';
import { answerAudienceQuestion } from '@/lib/intelligence/event-intelligence';
import type { Announcement, Project } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { query, project, announcements, language, apiKey } = body as {
      query?: string;
      project?: Project | null;
      announcements?: Announcement[];
      language?: string;
      apiKey?: string;
    };

    if (!query || typeof query !== 'string' || !query.trim()) {
      return NextResponse.json(
        { success: false, error: 'query is required for Audience Assistant.' },
        { status: 400 }
      );
    }

    // Explicitly sanitize project before passing in, stripping private/operational fields
    const safeProject: Project | null = project
      ? {
          ...project,
          volunteers: undefined,
          vendors: undefined,
          attendees: undefined,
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
      apiKey,
    });

    return NextResponse.json({
      success: true,
      ...result.response,
      provider: result.provider,
      isConfigured: result.isConfigured,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Audience Assistant error: ${message}` },
      { status: 500 }
    );
  }
}
