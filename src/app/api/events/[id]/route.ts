import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireEventAccess, verifyServerAuth } from '@/lib/server/auth';
import {
  deleteServerProject,
  getServerProjectById,
  listServerCollection,
  saveServerCollection,
  upsertServerProject,
} from '@/lib/server/event-store';
import { sanitizeError } from '@/lib/server/rate-limit';
import type { Project, QaQuestion } from '@/lib/types';

const PatchEventSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  type: z.enum(['event', 'podcast']).optional(),
  date: z.string().max(200).optional(),
  locationOrPlatform: z.string().max(300).optional(),
  status: z
    .enum(['planning', 'active', 'in_progress', 'completed', 'archived'])
    .optional(),
  lifecycleStatus: z
    .enum(['Upcoming', 'Preparing', 'Live', 'Completed', 'Archived'])
    .optional(),
  accountScope: z.enum(['personal', 'business']).optional(),
  eventCategory: z
    .enum([
      'birthday',
      'anniversary',
      'wedding',
      'engagement',
      'housewarming',
      'house_party',
      'family_gathering',
      'religious_gathering',
      'college_event',
      'corporate_event',
      'custom',
    ])
    .optional(),
  clientId: z.string().max(128).nullable().optional(),
  publicSlug: z.string().max(180).optional(),
  assignedAgentIds: z.array(z.string()).optional(),
  metrics: z.record(z.string(), z.any()).optional(),
  halls: z.array(z.record(z.string(), z.any())).optional(),
  speakers: z.array(z.record(z.string(), z.any())).optional(),
  attendees: z.array(z.record(z.string(), z.any())).optional(),
  volunteers: z.array(z.record(z.string(), z.any())).optional(),
  vendors: z.array(z.record(z.string(), z.any())).optional(),
  guests: z.array(z.record(z.string(), z.any())).optional(),
  agenda: z.array(z.record(z.string(), z.any())).optional(),
  venueDetails: z.record(z.string(), z.any()).optional(),
  faqs: z.array(z.record(z.string(), z.any())).optional(),
  sponsors: z.array(z.record(z.string(), z.any())).optional(),
  policies: z.array(z.string()).optional(),
  personalPlan: z.record(z.string(), z.any()).optional(),
  decorationItems: z.array(z.record(z.string(), z.any())).optional(),
  budgetItems: z.array(z.record(z.string(), z.any())).optional(),
  publicConfig: z.record(z.string(), z.any()).optional(),
  introvertMode: z.record(z.string(), z.any()).optional(),
  hostCustomInstructions: z.string().max(2000).optional(),
  hostPersonality: z.string().max(80).optional(),
  tags: z.array(z.string()).optional(),
  qaQuestion: z.record(z.string(), z.any()).optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Authentication required.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const project = await getServerProjectById(id);
    if (!project) {
      return NextResponse.json(
        { success: false, error: 'Event not found.' },
        { status: 404 }
      );
    }

    const access = requireEventAccess(auth.user, project, 'read');
    if (!access.allowed) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.statusCode || 403 }
      );
    }

    return NextResponse.json({ success: true, event: project });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Authentication required.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const existing = await getServerProjectById(id);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Event not found.' },
        { status: 404 }
      );
    }

    const body = await req.json();
    const parsed = PatchEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid update payload.',
        },
        { status: 400 }
      );
    }

    const { qaQuestion, clientId, ...restUpdates } = parsed.data;
    const hasEventFieldUpdates = Object.keys(restUpdates).length > 0 || clientId !== undefined;

    if (qaQuestion && !hasEventFieldUpdates) {
      const qaAccess = requireEventAccess(auth.user, existing, 'moderate_qa');
      if (!qaAccess.allowed) {
        return NextResponse.json(
          { success: false, error: qaAccess.error },
          { status: qaAccess.statusCode || 403 }
        );
      }
      const q = qaQuestion as unknown as QaQuestion;
      if (q.id) {
        const currentQa = await listServerCollection<QaQuestion>('qaQuestions');
        const exists = currentQa.some((item) => item.id === q.id);
        const nextQa = exists
          ? currentQa.map((item) => (item.id === q.id ? { ...item, ...q, projectId: existing.id } : item))
          : [{ ...q, projectId: existing.id }, ...currentQa];
        await saveServerCollection('qaQuestions', nextQa);
      }
      return NextResponse.json({ success: true, event: existing });
    }

    const access = requireEventAccess(auth.user, existing, 'write');
    if (!access.allowed) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.statusCode || 403 }
      );
    }

    const merged: Project = {
      ...existing,
      ...(restUpdates as Partial<Project>),
      id: existing.id,
      ownerId: existing.ownerId,
      workspaceId: existing.workspaceId,
      clientId: clientId === null ? undefined : clientId ?? existing.clientId,
    };

    const updated = await upsertServerProject(merged, auth.user.id);
    return NextResponse.json({ success: true, event: updated });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Authentication required.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const existing = await getServerProjectById(id);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Event not found.' },
        { status: 404 }
      );
    }

    const access = requireEventAccess(auth.user, existing, 'delete');
    if (!access.allowed) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.statusCode || 403 }
      );
    }

    const deleted = await deleteServerProject(existing.id, auth.user.id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Event not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, deletedId: existing.id });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}
