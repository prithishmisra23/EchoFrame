import { NextResponse } from 'next/server';
import { classifyAndDeduplicateQa } from '@/lib/intelligence/event-intelligence';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { QaQuestion } from '@/lib/types';

const QA_RATE_LIMIT = 40;
const QA_RATE_WINDOW_MS = 60_000;

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `intel-qa:${getClientIp(req)}`,
      QA_RATE_LIMIT,
      QA_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, QA_RATE_LIMIT);
    }

    const body = await req.json();
    const { questionText, existingQuestions, sessionTitle, apiKey } = body as {
      questionText?: string;
      existingQuestions?: QaQuestion[];
      sessionTitle?: string;
      apiKey?: string;
    };
    overrideApiKey =
      process.env.NODE_ENV === 'production'
        ? undefined
        : typeof apiKey === 'string'
          ? apiKey
          : undefined;

    if (!questionText || typeof questionText !== 'string' || !questionText.trim()) {
      return NextResponse.json(
        { success: false, error: 'questionText is required.' },
        { status: 400 }
      );
    }

    const result = await classifyAndDeduplicateQa({
      questionText: questionText.trim(),
      existingQuestions: Array.isArray(existingQuestions) ? existingQuestions : [],
      sessionTitle,
      apiKey: overrideApiKey,
    });

    return NextResponse.json(
      {
        success: true,
        ...result.classification,
        provider: result.provider,
        isConfigured: result.isConfigured,
      },
      { headers: buildRateLimitHeaders(rl, QA_RATE_LIMIT) }
    );
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Q&A classification error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
