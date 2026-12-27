import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireEventAccess, verifyServerAuth } from '@/lib/server/auth';
import {
  getServerProjectById,
  listServerClientsForUser,
  listServerCollection,
  listServerEventsForUser,
  saveServerCollection,
  upsertServerClient,
  upsertServerProject,
} from '@/lib/server/event-store';
import { sanitizeError } from '@/lib/server/rate-limit';
import type {
  ClientProfile,
  OperationalProposal,
  Project,
  QaQuestion,
} from '@/lib/types';

const CreateEventSchema = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1, 'Event title is required.').max(200),
  description: z.string().max(4000).optional().default(''),
  type: z.enum(['event', 'podcast']).optional().default('event'),
  date: z.string().max(200).optional().default('TBD'),
  locationOrPlatform: z.string().max(300).optional().default('Main Venue'),
  status: z
    .enum(['planning', 'active', 'in_progress', 'completed', 'archived'])
    .optional()
    .default('planning'),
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
  clientId: z.string().max(128).optional(),
  workspaceId: z.string().max(128).optional(),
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
});

const ClientUpsertSchema = z.object({
  kind: z.literal('client'),
  client: z.object({
    id: z.string().min(1).max(128),
    name: z.string().trim().min(1).max(200),
    company: z.string().max(200).optional(),
    email: z.string().max(200).optional(),
    phone: z.string().max(60).optional(),
    eventCount: z.number().int().min(0).optional(),
    notes: z.string().max(2000).optional(),
    tags: z.array(z.string()).optional(),
    workspaceId: z.string().max(128).optional(),
    createdAt: z.string().optional(),
  }),
});

export async function GET(req: Request) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Authentication required.' },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    const includeDemo = url.searchParams.get('includeDemo') !== 'false';

    const [events, clients, allQa, allProposals] = await Promise.all([
      listServerEventsForUser(auth.user.id, includeDemo, auth.user.workspaceId),
      listServerClientsForUser(auth.user.id, auth.user.workspaceId),
      listServerCollection<QaQuestion>('qaQuestions'),
      listServerCollection<OperationalProposal>('proposals'),
    ]);

    const visibleEventIds = new Set(events.map((e) => e.id));
    const qaQuestions = allQa.filter((q) => visibleEventIds.has(q.projectId));
    const proposals = allProposals.filter((p) => visibleEventIds.has(p.projectId));

    return NextResponse.json({
      success: true,
      events,
      clients,
      qaQuestions,
      proposals,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Authentication required.' },
        { status: 401 }
      );
    }

    if (!['owner', 'admin', 'coordinator'].includes(auth.user.role)) {
      return NextResponse.json(
        {
          success: false,
          error: `Forbidden: role "${auth.user.role}" cannot create or modify events.`,
        },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Optional client CRM sync via /api/events
    if (body && typeof body === 'object' && body.kind === 'client') {
      const parsedClient = ClientUpsertSchema.safeParse(body);
      if (!parsedClient.success) {
        return NextResponse.json(
          {
            success: false,
            error: parsedClient.error.issues[0]?.message || 'Invalid client payload.',
          },
          { status: 400 }
        );
      }

      const savedClient: ClientProfile = await upsertServerClient(
        {
          ...parsedClient.data.client,
          workspaceId: parsedClient.data.client.workspaceId || auth.user.workspaceId,
          ownerId: auth.user.id,
          createdAt: parsedClient.data.client.createdAt || new Date().toISOString(),
        },
        auth.user.id
      );

      return NextResponse.json(
        { success: true, client: savedClient },
        { status: 201 }
      );
    }

    // Optional proposal staging sync via /api/events
    if (body && typeof body === 'object' && body.kind === 'proposal' && body.proposal?.id) {
      const proposal = body.proposal as OperationalProposal;
      const targetProject = await getServerProjectById(proposal.projectId);
      const access = requireEventAccess(auth.user, targetProject, 'write');
      if (!access.allowed) {
        return NextResponse.json(
          { success: false, error: access.error },
          { status: access.statusCode || 403 }
        );
      }
      const existingProposals = await listServerCollection<OperationalProposal>('proposals');
      const nextProposals = [
        proposal,
        ...existingProposals.filter((p) => p.id !== proposal.id),
      ];
      await saveServerCollection('proposals', nextProposals);
      return NextResponse.json({ success: true, proposal }, { status: 201 });
    }

    const parsed = CreateEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid event payload.',
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const eventId =
      input.id ||
      `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const existing = await getServerProjectById(eventId);
    if (existing) {
      const access = requireEventAccess(auth.user, existing, 'write');
      if (!access.allowed) {
        return NextResponse.json(
          { success: false, error: access.error },
          { status: access.statusCode || 403 }
        );
      }
    }

    const projectPayload: Project = {
      ...(existing || {}),
      ...(input as Partial<Project>),
      id: eventId,
      ownerId: existing?.ownerId || auth.user.id,
      workspaceId: existing?.workspaceId || input.workspaceId || auth.user.workspaceId,
      accountScope: input.accountScope || existing?.accountScope || auth.user.accountType,
      type: input.type,
      title: input.title,
      description: input.description,
      date: input.date,
      locationOrPlatform: input.locationOrPlatform,
      status: input.status,
      assignedAgentIds: input.assignedAgentIds || existing?.assignedAgentIds || [],
      metrics: (input.metrics as Project['metrics']) ||
        existing?.metrics || {
          progressPercent: 10,
          tasksTotal: 0,
          tasksCompleted: 0,
          speakersOrGuestsCount: 0,
          registeredAttendeesCount: 0,
          callsMadeCount: 0,
        },
      tags: input.tags || existing?.tags || [],
    };

    const saved = await upsertServerProject(projectPayload, auth.user.id);
    return NextResponse.json(
      { success: true, event: saved },
      { status: existing ? 200 : 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}
