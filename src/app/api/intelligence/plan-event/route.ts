import { NextResponse } from 'next/server';
import { z } from 'zod';
import { planPersonalEvent } from '@/lib/intelligence/event-intelligence';
import { PersonalEventCategorySchema } from '@/lib/intelligence/schemas';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import type { PersonalEventPlan } from '@/lib/types';

const PLAN_EVENT_RATE_LIMIT = 25;
const PLAN_EVENT_RATE_WINDOW_MS = 60_000;

const PlanOverridesSchema = z
  .object({
    id: z.string().max(120).optional(),
    category: PersonalEventCategorySchema.optional(),
    title: z.string().max(200).optional(),
    date: z.string().max(120).optional(),
    time: z.string().max(80).optional(),
    venue: z.string().max(200).optional(),
    expectedGuests: z.number().int().min(1).max(100000).optional(),
    theme: z.string().max(200).optional(),
    estimatedBudget: z.number().min(0).optional(),
    activities: z.array(z.string().max(200)).max(30).optional(),
    foodCatering: z.array(z.string().max(200)).max(30).optional(),
    decorationPreferences: z.array(z.string().max(200)).max(30).optional(),
    soundMusicNeeds: z.array(z.string().max(200)).max(30).optional(),
    specialInstructions: z.string().max(1000).optional(),
  })
  .optional();

const PlanEventRequestSchema = z.object({
  description: z
    .string()
    .trim()
    .min(5, 'Please provide a brief description of the event (at least 5 characters).')
    .max(4000),
  category: PersonalEventCategorySchema.optional(),
  overrides: PlanOverridesSchema,
  language: z.string().max(32).optional(),
  apiKey: z.string().max(256).optional(),
});

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `intel-plan-event:${getClientIp(req)}`,
      PLAN_EVENT_RATE_LIMIT,
      PLAN_EVENT_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, PLAN_EVENT_RATE_LIMIT);
    }

    const rawBody = await req.json();
    const parsed = PlanEventRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid personal event planning payload.';
      return NextResponse.json(
        { success: false, error: firstIssue },
        { status: 400 }
      );
    }

    const { description, category, overrides, language, apiKey } = parsed.data;
    overrideApiKey = process.env.NODE_ENV === 'production' ? undefined : apiKey;

    const result = await planPersonalEvent({
      description,
      category,
      overrides: overrides as Partial<PersonalEventPlan> | undefined,
      language,
      apiKey: overrideApiKey,
    });

    return NextResponse.json(
      {
        success: true,
        plan: result.plan,
        isSuggestedOnly: true,
        provider: result.provider,
        isConfigured: result.isConfigured,
      },
      { headers: buildRateLimitHeaders(rl, PLAN_EVENT_RATE_LIMIT) }
    );
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Personal event planner error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
