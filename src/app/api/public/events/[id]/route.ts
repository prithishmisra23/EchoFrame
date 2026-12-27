import { NextResponse } from 'next/server';
import { getPublicProjectProjection } from '@/lib/server/event-store';
import { sanitizeError } from '@/lib/server/rate-limit';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const projection = await getPublicProjectProjection(id);

    if (!projection) {
      return NextResponse.json(
        {
          success: false,
          error: 'Public event not found or public attendee portal is disabled.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      event: projection,
      project: projection,
      approvedAnnouncements: projection.approvedAnnouncements,
      qaQuestions: projection.qaQuestions,
      publicConfig: projection.publicConfig,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}
