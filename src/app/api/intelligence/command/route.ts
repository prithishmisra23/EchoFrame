import { NextResponse } from 'next/server';
import { analyzeOperationalCommand } from '@/lib/intelligence/event-intelligence';
import type { Incident, Project, Task } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      instruction,
      transcript,
      project,
      tasks,
      incidents,
      language,
      apiKey,
      selectedEntities,
    } = body as {
      instruction?: string;
      transcript?: string;
      project?: Project | null;
      tasks?: Task[];
      incidents?: Incident[];
      language?: string;
      apiKey?: string;
      selectedEntities?: {
        speakerId?: string;
        hallId?: string;
        sessionId?: string;
        volunteerId?: string;
        vendorId?: string;
      };
    };

    const primaryText = (instruction || transcript || '').trim();
    if (!primaryText) {
      return NextResponse.json(
        { success: false, error: 'instruction or transcript is required.' },
        { status: 400 }
      );
    }

    const result = await analyzeOperationalCommand({
      instruction: instruction || primaryText,
      transcript,
      project: project || null,
      tasks: Array.isArray(tasks) ? tasks : [],
      incidents: Array.isArray(incidents) ? incidents : [],
      language,
      apiKey,
      selectedEntities,
    });

    return NextResponse.json({
      success: true,
      commandAnalysis: result.commandAnalysis,
      proposal: result.operationalProposal,
      operationalProposal: result.operationalProposal,
      provider: result.provider,
      isConfigured: result.isConfigured,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Command intelligence error: ${message}` },
      { status: 500 }
    );
  }
}
