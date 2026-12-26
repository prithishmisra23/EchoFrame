import { NextResponse } from 'next/server';
import { classifyAndDeduplicateQa } from '@/lib/intelligence/event-intelligence';
import type { QaQuestion } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { questionText, existingQuestions, sessionTitle, apiKey } = body as {
      questionText?: string;
      existingQuestions?: QaQuestion[];
      sessionTitle?: string;
      apiKey?: string;
    };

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
      apiKey,
    });

    return NextResponse.json({
      success: true,
      ...result.classification,
      provider: result.provider,
      isConfigured: result.isConfigured,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Q&A classification error: ${message}` },
      { status: 500 }
    );
  }
}
