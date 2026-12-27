import { NextResponse } from 'next/server';
import { z } from 'zod';
import { appendPublicQaQuestion, getServerProjectById } from '@/lib/server/event-store';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { QaQuestion } from '@/lib/types';

const PUBLIC_QA_RATE_LIMIT = 30;
const PUBLIC_QA_WINDOW_MS = 60_000;

const PublicQaSubmitSchema = z.object({
  attendeeName: z.string().trim().min(1, 'Your name is required.').max(120),
  questionText: z.string().trim().min(3, 'Question must be at least 3 characters.').max(1000),
  sessionId: z.string().max(128).optional(),
  sessionTitle: z.string().max(200).optional(),
  category: z.string().max(80).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const rl = await checkRateLimitDistributed(
      `public-qa:${getClientIp(req)}`,
      PUBLIC_QA_RATE_LIMIT,
      PUBLIC_QA_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, PUBLIC_QA_RATE_LIMIT);
    }

    const { id } = await context.params;
    const project = await getServerProjectById(id);

    if (!project) {
      return NextResponse.json(
        { success: false, error: 'Event not found.' },
        { status: 404 }
      );
    }

    const publicEnabled = project.publicConfig?.publicEnabled ?? true;
    const showQa = project.publicConfig?.showQa ?? true;

    if (!publicEnabled || !showQa) {
      return NextResponse.json(
        { success: false, error: 'Public Q&A submissions are disabled for this event.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = PublicQaSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid Q&A submission.',
        },
        { status: 400 }
      );
    }

    const newQuestion: QaQuestion = {
      id: `qa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: project.id,
      sessionId: parsed.data.sessionId,
      sessionTitle: parsed.data.sessionTitle,
      attendeeName: parsed.data.attendeeName,
      questionText: parsed.data.questionText,
      category: parsed.data.category || 'General',
      similarCount: 1,
      status: 'pending',
      priority: 'normal',
      createdAt: new Date().toISOString(),
    };

    const saved = await appendPublicQaQuestion(project.id, newQuestion);

    return NextResponse.json(
      {
        success: true,
        question: saved,
      },
      {
        status: 201,
        headers: buildRateLimitHeaders(rl, PUBLIC_QA_RATE_LIMIT),
      }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}
