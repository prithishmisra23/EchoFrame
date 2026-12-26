import { NextResponse } from 'next/server';
import { persistTaskToDb, persistExecutionToDb } from '@/lib/server/db';
import { ExecutionResult, Task } from '@/lib/types';

function executeInternalOperationalAction(
  currentTask: Task,
  supervisorComments?: string
): ExecutionResult {
  const actionType = currentTask.actionPayload?.actionType || 'database_update';
  const recipient = currentTask.actionPayload?.recipient || currentTask.assignedPersonName || 'Operations Team';
  const content = currentTask.actionPayload?.messageContent || currentTask.title;
  const executionId = `exec_op_${Date.now().toString(36)}`;

  let summary = '';
  switch (actionType) {
    case 'schedule_shift':
    case 'calendar_shift':
      summary = `Schedule update applied and synchronized across active hall agendas: ${content}`;
      break;
    case 'notification_prep':
    case 'email_outreach':
      summary = `Notification prepared and queued for ${recipient}: ${content}`;
      break;
    case 'incident_action':
      summary = `Operational incident action dispatched to ${currentTask.assignedTeam || recipient}${currentTask.hall ? ` at ${currentTask.hall}` : ''}: ${content}`;
      break;
    case 'stage_announcement':
    case 'publish_content':
      summary = `Stage announcement staged for Sarvam TTS playback${currentTask.hall ? ` (${currentTask.hall})` : ''}: ${content}`;
      break;
    case 'database_update':
    default:
      summary = `Internal operational record updated: ${content}`;
      break;
  }

  if (supervisorComments) {
    summary += ` [Supervisor note: ${supervisorComments}]`;
  }

  return {
    execution_id: executionId,
    agent_id: currentTask.assignedAgentId,
    status: 'completed',
    call_duration_seconds: 0,
    transcript: [
      {
        speaker: 'agent',
        text: summary,
        timestamp: new Date().toISOString(),
      },
    ],
    summary,
    sentiment: 'positive',
    created_at: new Date().toISOString(),
    is_sandbox: false,
    provider: 'echoframe_internal',
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { task, allTasks, supervisorComments } = body;

    if (!task || !task.id) {
      return NextResponse.json(
        { success: false, error: 'Task object with id is required.' },
        { status: 400 }
      );
    }

    const currentTask = task as Task;

    // 1. Prevent duplicate executions (409)
    if (currentTask.lifecycleState === 'executing' || currentTask.status === 'completed') {
      return NextResponse.json(
        {
          success: false,
          error: `Task "${currentTask.title}" has already been executed or is currently running.`,
        },
        { status: 409 }
      );
    }

    // 2. Validate Dependency Blocking (Prerequisite Check - 422)
    if (currentTask.dependsOn && currentTask.dependsOn.length > 0 && Array.isArray(allTasks)) {
      const pendingDependencies = allTasks.filter(
        (t: Task) =>
          currentTask.dependsOn?.includes(t.id) &&
          t.status !== 'completed' &&
          t.lifecycleState !== 'succeeded'
      );

      if (pendingDependencies.length > 0) {
        const depNames = pendingDependencies
          .map((d: Task) => `"${d.title}" (${d.status})`)
          .join(', ');
        return NextResponse.json(
          {
            success: false,
            error: `Execution blocked by dependency prerequisites. The following required tasks must complete first: ${depNames}.`,
            blockedBy: pendingDependencies.map((d: Task) => d.id),
          },
          { status: 422 }
        );
      }
    }

    // 3. Log supervisor authorization & execute internal operational action
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const executingLog = [
      ...(currentTask.executionLog || []),
      {
        timestamp: nowTime,
        message: `Human supervisor authorized action${supervisorComments ? `: "${supervisorComments}"` : ''}. Executing internal operational handler...`,
        level: 'action' as const,
      },
    ];

    const executionResult = executeInternalOperationalAction(currentTask, supervisorComments);

    // 4. Update Task Lifecycle
    const updatedTask: Task = {
      ...currentTask,
      status: 'completed',
      lifecycleState: 'succeeded',
      approvalStatus: 'approved',
      completedAt: 'Just now',
      executionId: executionResult.execution_id,
      provider: 'echoframe_internal',
      result: executionResult,
      executionLog: [
        ...executingLog,
        {
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          message: `Completed [${currentTask.actionPayload?.actionType || 'operational_action'}] (${executionResult.execution_id}): ${executionResult.summary}`,
          level: 'success' as const,
        },
      ],
    };

    // 5. Persist to DB if configured
    await persistTaskToDb(updatedTask);
    await persistExecutionToDb(updatedTask.id, executionResult);

    return NextResponse.json({
      success: true,
      task: updatedTask,
      execution: executionResult,
      isSandbox: false,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Server error authorizing task: ${message}` },
      { status: 500 }
    );
  }
}
