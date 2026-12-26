import { NextResponse } from 'next/server';
import { WorkflowPlan, WorkflowStep, DomainType, Project, EventSpeaker, PodcastGuest } from '@/lib/types';
import { persistProjectToDb } from '@/lib/server/db';
import { orchestrate } from '@/lib/server/orchestrator';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // 1. Conversation Mode (Multi-turn LLM Event Operator)
    if (body.messages && Array.isArray(body.messages)) {
      const response = await orchestrate({
        messages: body.messages,
        currentBrief: body.currentBrief || null,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      });
      return NextResponse.json({ success: true, ...response });
    }

    // 2. Workflow Plan Generation Mode (Prompt -> Dependent Task Graph)
    const { prompt, agents, projects } = body;

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return NextResponse.json({ error: 'Instruction prompt or conversation messages are required' }, { status: 400 });
    }

    const cleanPrompt = prompt.trim();
    const lower = cleanPrompt.toLowerCase();

    const isPodcast = lower.includes('podcast') || lower.includes('episode') || lower.includes('interview') || lower.includes('soundcheck') || lower.includes('show notes');
    const isEvent = lower.includes('event') || lower.includes('conference') || lower.includes('summit') || lower.includes('symposium') || lower.includes('speaker') || lower.includes('agenda') || lower.includes('attendee');

    const domain: DomainType = isPodcast && !isEvent ? 'podcast' : 'event';
    const isCreatingNew = lower.includes('create') || lower.includes('organize') || lower.includes('launch') || lower.includes('setup') || lower.includes('new');

    let projectTitle = '';
    const titleMatch = cleanPrompt.match(/(?:create|organize|launch|for|titled|called)\s+(?:an?\s+)?["']?([^"',.]+?)["']?(?:\s+(?:conference|summit|event|podcast|episode|on|at|with)|$)/i);

    if (titleMatch && titleMatch[1] && titleMatch[1].length > 3) {
      projectTitle = titleMatch[1].trim();
      projectTitle = projectTitle.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      if (!projectTitle.toLowerCase().includes('conference') && !projectTitle.toLowerCase().includes('summit') && !projectTitle.toLowerCase().includes('podcast')) {
        projectTitle += domain === 'event' ? ' Conference 2026' : ' Series';
      }
    } else {
      projectTitle = domain === 'event' ? 'Autonomous AI Symposium 2026' : 'The Synthetic Frontier: Episode 45';
    }

    let targetProject: Project;
    let isNewProjectCreated = false;

    if (isCreatingNew) {
      isNewProjectCreated = true;
      const newProjectId = `proj-${Date.now().toString(36)}`;

      const sampleSpeakers: EventSpeaker[] = [
        {
          id: `spk-${Date.now()}-1`,
          name: 'Dr. Marcus Vance',
          title: 'Head of Voice Systems',
          company: 'HyperSpeech Labs',
          email: 'm.vance@hyperspeech.ai',
          phone: '+91 98450 11220',
          sessionTitle: 'Multilingual Indic Speech Intelligence',
          timeSlot: '10:00 AM - 10:45 AM',
          stage: 'Kalam Grand Auditorium',
          status: 'pending',
        },
        {
          id: `spk-${Date.now()}-2`,
          name: 'Elena Rostova',
          title: 'Lead Speech Architect',
          company: 'OpenVoice Org',
          email: 'elena@openvoice.org',
          phone: '+91 98450 22330',
          sessionTitle: 'Sub-200ms Latency Multi-Agent Coordination',
          timeSlot: '11:15 AM - 12:00 PM',
          stage: 'Kalam Grand Auditorium',
          status: 'pending',
        }
      ];

      const sampleGuests: PodcastGuest[] = [
        {
          id: `gst-${Date.now()}-1`,
          name: 'Dr. Aris Thorne',
          role: 'Creator of UltraVoice',
          topic: 'Low-latency Real-Time Audio Diffusion',
          episodeNumber: 45,
          email: 'aris@ultravoice.org',
          phone: '+91 98450 33440',
          status: 'booked',
          recordingDate: 'Tomorrow at 02:00 PM IST',
        }
      ];

      targetProject = {
        id: newProjectId,
        type: domain,
        title: projectTitle,
        description: `Coordinated multi-agent operation for ${projectTitle}. Extracted from command: "${cleanPrompt}".`,
        date: domain === 'event' ? 'Dec 15 - 17, 2026' : 'Season 3 (Weekly)',
        locationOrPlatform: domain === 'event' ? 'Bengaluru International Convention Centre' : 'Spotify, YouTube, Apple Podcasts',
        status: 'active',
        assignedAgentIds: Array.isArray(agents)
          ? (agents as { id: string; domain: string }[])
              .filter((a) => a.domain === domain || a.domain === 'shared')
              .map((a) => a.id)
          : ['agent-aria', 'agent-chronos', 'agent-nova', 'agent-atlas'],
        metrics: {
          progressPercent: 15,
          tasksTotal: 4,
          tasksCompleted: 0,
          speakersOrGuestsCount: domain === 'event' ? sampleSpeakers.length : sampleGuests.length,
          registeredAttendeesCount: domain === 'event' ? 650 : undefined,
          callsMadeCount: 0,
        },
        speakers: domain === 'event' ? sampleSpeakers : undefined,
        guests: domain === 'podcast' ? sampleGuests : undefined,
        tags: [domain.toUpperCase(), 'Sarvam AI', 'EchoFrame Orchestrated'],
      };

      await persistProjectToDb(targetProject);
    } else {
      targetProject =
        (projects as Project[] | undefined)?.find((p) => p.type === domain) ||
        (projects as Project[] | undefined)?.[0] || {
          id: 'proj-default',
          title: projectTitle,
          type: domain,
          description: '',
          date: '',
          locationOrPlatform: '',
          status: 'active',
          assignedAgentIds: [],
          metrics: {
            progressPercent: 0,
            tasksTotal: 0,
            tasksCompleted: 0,
            speakersOrGuestsCount: 0,
            callsMadeCount: 0,
          },
          tags: [],
        };
    }

    let steps: WorkflowStep[] = [];
    let summary = '';
    let speechFeedback = '';

    if (domain === 'event') {
      summary = `Autonomous Event Setup & Coordinated Operations for ${targetProject.title}`;
      speechFeedback = `I have initialized ${targetProject.title}. Aria Vance has prepared speaker briefing notifications for your approval. Chronos Webb is validating stage timing buffers, and Nova Thorne is staging multilingual Sarvam stage announcements.`;

      const step1Id = `step-${Date.now()}-1`;
      const step2Id = `step-${Date.now()}-2`;
      const step3Id = `step-${Date.now()}-3`;
      const step4Id = `step-${Date.now()}-4`;

      steps = [
        {
          id: step1Id,
          agentId: 'agent-aria',
          title: 'Review Presentation Specs & Technical Riders for Keynotes',
          description: 'Aria validates slide deck ratios (16:9 4K) and wireless microphone requirements across all halls.',
          actionType: 'analysis',
          requiresHumanApproval: false,
          status: 'in_progress',
        },
        {
          id: step2Id,
          agentId: 'agent-aria',
          title: 'Dispatch Speaker Briefing & Check-In Notification',
          description: 'Aria prepares and dispatches confirmation briefing to keynote speakers with hall check-in timings.',
          actionType: 'email',
          requiresHumanApproval: true,
          dependsOn: [step1Id],
          status: 'awaiting_approval',
        },
        {
          id: step3Id,
          agentId: 'agent-chronos',
          title: 'Rebalance Stage Run-of-Show and Lock Transition Buffers',
          description: 'Chronos verifies zero hall/speaker overlaps and locks stage transition buffers across auditoriums.',
          actionType: 'schedule',
          requiresHumanApproval: false,
          dependsOn: [step2Id],
          status: 'pending',
        },
        {
          id: step4Id,
          agentId: 'agent-nova',
          title: 'Stage Multilingual Welcome & Housekeeping Announcements (Sarvam TTS)',
          description: 'Nova Thorne generates English, Hindi, and Tamil welcome scripts for Stage Host playback.',
          actionType: 'schedule',
          requiresHumanApproval: false,
          dependsOn: [step3Id],
          status: 'pending',
        },
      ];
    } else {
      summary = `End-to-End Podcast Production & Audio Mastering for ${targetProject.title}`;
      speechFeedback = `Podcast episode pipeline initialized. Kaelen Voss is generating the research briefing dossier. Talia Brooks has queued the acoustic check briefing for your sign-off, and Lyra Mercer will master the episode stems upon recording.`;

      const step1Id = `step-${Date.now()}-1`;
      const step2Id = `step-${Date.now()}-2`;
      const step3Id = `step-${Date.now()}-3`;
      const step4Id = `step-${Date.now()}-4`;

      steps = [
        {
          id: step1Id,
          agentId: 'agent-kaelen',
          title: 'Assemble Guest Research Dossier & 10 Contrarian Questions',
          description: 'Kaelen parses recent publications, GitHub releases, and past podcast talks to extract interview angles.',
          actionType: 'research',
          requiresHumanApproval: false,
          status: 'in_progress',
        },
        {
          id: step2Id,
          agentId: 'agent-talia',
          title: 'Send Remote Acoustic & Microphone Soundcheck Checklist to Guest',
          description: 'Talia sends studio link, room flutter guidelines, and gain check instructions to the guest.',
          actionType: 'email',
          requiresHumanApproval: true,
          dependsOn: [step1Id],
          status: 'awaiting_approval',
        },
        {
          id: step3Id,
          agentId: 'agent-lyra',
          title: 'Post-Production Audio Stem Mastering (-16 LUFS) & Show Notes',
          description: 'Lyra balances voice tracks, strips background rumble, and writes timestamped Markdown show notes.',
          actionType: 'analysis',
          requiresHumanApproval: false,
          dependsOn: [step2Id],
          status: 'pending',
        },
        {
          id: step4Id,
          agentId: 'agent-zephyr',
          title: 'Extract 5 Viral Short-Form Clips & Social Campaign Copy',
          description: 'Zephyr isolates 30-second high-energy soundbites and drafts promotional threads for X and LinkedIn.',
          actionType: 'email',
          requiresHumanApproval: true,
          dependsOn: [step3Id],
          status: 'pending',
        },
      ];
    }

    const plan: WorkflowPlan = {
      id: `wf-${Date.now()}`,
      userPrompt: cleanPrompt,
      projectId: targetProject.id,
      projectTitle: targetProject.title,
      domain,
      summary,
      steps,
      status: 'draft',
    };

    return NextResponse.json({
      success: true,
      plan,
      speechFeedback,
      createdProject: isNewProjectCreated ? targetProject : null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Workflow orchestration error: ${message}` },
      { status: 500 }
    );
  }
}
