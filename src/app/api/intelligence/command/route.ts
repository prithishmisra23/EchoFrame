import { NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeOperationalCommand } from '@/lib/intelligence/event-intelligence';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { Incident, Project, Task } from '@/lib/types';

const COMMAND_RATE_LIMIT = 30;
const COMMAND_RATE_WINDOW_MS = 60_000;

const CommandRequestSchema = z
  .object({
    instruction: z.string().max(4000).optional(),
    transcript: z.string().max(8000).optional(),
    project: z.record(z.string(), z.unknown()).nullable().optional(),
    tasks: z.array(z.record(z.string(), z.unknown())).max(500).optional(),
    incidents: z.array(z.record(z.string(), z.unknown())).max(500).optional(),
    language: z.string().max(32).optional(),
    apiKey: z.string().max(256).optional(),
    selectedEntities: z
      .object({
        speakerId: z.string().optional(),
        hallId: z.string().optional(),
        sessionId: z.string().optional(),
        volunteerId: z.string().optional(),
        vendorId: z.string().optional(),
      })
      .optional(),
  })
  .refine(
    (data) =>
      Boolean(
        (typeof data.instruction === 'string' && data.instruction.trim()) ||
          (typeof data.transcript === 'string' && data.transcript.trim())
      ),
    { message: 'instruction or transcript is required.' }
  );

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `intel-command:${getClientIp(req)}`,
      COMMAND_RATE_LIMIT,
      COMMAND_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, COMMAND_RATE_LIMIT);
    }

    const rawBody = await req.json();
    const parsed = CommandRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid command request payload.';
      return NextResponse.json(
        { success: false, error: firstIssue },
        { status: 400 }
      );
    }

    const {
      instruction,
      transcript,
      project,
      tasks,
      incidents,
      language,
      apiKey,
      selectedEntities,
    } = parsed.data;
    overrideApiKey = process.env.NODE_ENV === 'production' ? undefined : apiKey;

    const primaryText = (instruction || transcript || '').trim();

    const result = await analyzeOperationalCommand({
      instruction: instruction || primaryText,
      transcript,
      project: (project as unknown as Project | null) || null,
      tasks: (tasks as unknown as Task[]) || [],
      incidents: (incidents as unknown as Incident[]) || [],
      language,
      apiKey: overrideApiKey,
      selectedEntities,
    });

    return NextResponse.json(
      {
        success: true,
        commandAnalysis: result.commandAnalysis,
        proposal: result.operationalProposal,
        operationalProposal: result.operationalProposal,
        provider: result.provider,
        isConfigured: result.isConfigured,
      },
      { headers: buildRateLimitHeaders(rl, COMMAND_RATE_LIMIT) }
    );
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Command intelligence error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
