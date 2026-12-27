import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  Project,
  Task,
  ActivityLogItem,
  ExecutionResult,
  Incident,
  Announcement,
  QaQuestion,
  OperationalProposal,
  ClientProfile,
} from '@/lib/types';

export interface DbStatus {
  configured: boolean;
  url?: string;
  mode: 'supabase_cloud' | 'local_storage_labelled';
}

export function getSupabaseServerClient(): { client: SupabaseClient | null; status: DbStatus } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!url || !key) {
    return {
      client: null,
      status: {
        configured: false,
        mode: 'local_storage_labelled',
      },
    };
  }

  try {
    const client = createClient(url, key, {
      auth: { persistSession: false },
    });
    return {
      client,
      status: {
        configured: true,
        url,
        mode: 'supabase_cloud',
      },
    };
  } catch (err) {
    console.warn('Failed to initialize Supabase server client:', err);
    return {
      client: null,
      status: {
        configured: false,
        mode: 'local_storage_labelled',
      },
    };
  }
}

export async function persistProjectToDb(project: Project): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  const basePayload = {
    id: project.id,
    type: project.type,
    title: project.title,
    description: project.description,
    date: project.date,
    location_or_platform: project.locationOrPlatform,
    status: project.status,
    assigned_agent_ids: project.assignedAgentIds,
    metrics: project.metrics,
    halls: project.halls || [],
    speakers: project.speakers || [],
    volunteers: project.volunteers || [],
    vendors: project.vendors || [],
    guests: project.guests || [],
    agenda: project.agenda || [],
    venue_details: project.venueDetails || {},
    faqs: project.faqs || [],
    tags: project.tags,
    updated_at: new Date().toISOString(),
  };

  const extendedPayload = {
    ...basePayload,
    owner_id: project.ownerId || null,
    workspace_id: project.workspaceId || null,
    account_scope: project.accountScope || 'personal',
    event_category: project.eventCategory || null,
    client_id: project.clientId || null,
    sponsors: project.sponsors || [],
    policies: project.policies || [],
    public_enabled: project.publicConfig?.publicEnabled ?? true,
    public_slug: project.publicSlug || null,
    personal_plan: project.personalPlan || null,
    decoration_items: project.decorationItems || [],
    budget_items: project.budgetItems || [],
    public_config: project.publicConfig || {},
  };

  try {
    const { error } = await client.from('projects').upsert(extendedPayload);

    if (error) {
      // Fall back to base columns if migration 004 hasn't been applied yet
      const fallback = await client.from('projects').upsert(basePayload);
      if (fallback.error) {
        console.warn('Supabase project upsert error:', fallback.error.message);
        return { savedToCloud: false };
      }
    }
    return { savedToCloud: true };
  } catch (err) {
    console.warn('Supabase project persist exception:', err);
    return { savedToCloud: false };
  }
}

export async function deleteProjectFromDb(projectId: string): Promise<{ deletedFromCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { deletedFromCloud: false };
  }

  try {
    const { error } = await client.from('projects').delete().eq('id', projectId);
    if (error) {
      console.warn('Supabase project delete error:', error.message);
      return { deletedFromCloud: false };
    }
    return { deletedFromCloud: true };
  } catch {
    return { deletedFromCloud: false };
  }
}

export async function persistClientToDb(
  clientProfile: ClientProfile
): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('clients').upsert({
      id: clientProfile.id,
      workspace_id: clientProfile.workspaceId || null,
      owner_id: clientProfile.ownerId || null,
      name: clientProfile.name,
      company: clientProfile.company || null,
      email: clientProfile.email || null,
      phone: clientProfile.phone || null,
      notes: clientProfile.notes || null,
      tags: clientProfile.tags || [],
      updated_at: new Date().toISOString(),
    });
    if (error) {
      return { savedToCloud: false };
    }
    return { savedToCloud: true };
  } catch {
    return { savedToCloud: false };
  }
}

export async function persistTaskToDb(task: Task): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('tasks').upsert({
      id: task.id,
      project_id: task.projectId,
      project_title: task.projectTitle,
      title: task.title,
      description: task.description,
      assigned_agent_id: task.assignedAgentId,
      status: task.status,
      lifecycle_state:
        task.lifecycleState ||
        (task.status === 'awaiting_approval'
          ? 'awaiting_approval'
          : task.status === 'completed'
          ? 'succeeded'
          : 'planned'),
      depends_on: task.dependsOn || [],
      priority: task.priority,
      due_date: task.dueDate || null,
      assigned_person_id: task.assignedPersonId || null,
      assigned_person_name: task.assignedPersonName || null,
      assigned_team: task.assignedTeam || null,
      hall: task.hall || null,
      completion_verified: Boolean(task.completionVerified),
      verified_by: task.verifiedBy || null,
      requires_approval: task.requiresApproval,
      approval_status: task.approvalStatus,
      rejection_reason: task.rejectionReason,
      action_payload: task.actionPayload,
      execution_log: task.executionLog,
      execution_id: task.executionId || null,
      provider: task.provider || 'sarvam',
      result: task.result,
      error: task.error,
      completed_at: task.completedAt ? new Date().toISOString() : null,
    });

    if (error) {
      console.warn('Supabase task upsert error:', error.message);
      return { savedToCloud: false };
    }
    return { savedToCloud: true };
  } catch (err) {
    console.warn('Supabase task persist exception:', err);
    return { savedToCloud: false };
  }
}

export async function persistExecutionToDb(
  taskId: string,
  execution: ExecutionResult
): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('executions').insert({
      id: execution.execution_id,
      task_id: taskId,
      agent_id: execution.agent_id,
      provider: execution.provider || (execution.is_sandbox ? 'sarvam_sandbox' : 'sarvam_cloud'),
      is_sandbox: Boolean(execution.is_sandbox),
      status: execution.status,
      duration_seconds: execution.call_duration_seconds,
      transcript: execution.transcript,
      summary: execution.summary,
      sentiment: execution.sentiment,
      error: execution.error,
    });

    if (error) {
      console.warn('Supabase execution insert error:', error.message);
      return { savedToCloud: false };
    }
    return { savedToCloud: true };
  } catch (err) {
    console.warn('Supabase execution persist exception:', err);
    return { savedToCloud: false };
  }
}

export async function persistIncidentToDb(incident: Incident): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('incidents').upsert({
      id: incident.id,
      project_id: incident.projectId,
      project_title: incident.projectTitle || null,
      title: incident.title,
      description: incident.description,
      category: incident.category,
      severity: incident.severity,
      location: incident.location,
      hall_id: incident.hallId || null,
      related_session_id: incident.relatedSessionId || null,
      related_session_title: incident.relatedSessionTitle || null,
      responsible_person_id: incident.responsiblePersonId || null,
      responsible_person_name: incident.responsiblePersonName || null,
      deadline: incident.deadline || null,
      status: incident.status,
      evidence: incident.evidence,
      resolution_notes: incident.resolutionNotes || null,
      source_transcript: incident.sourceTranscript || null,
      history: incident.history,
    });
    if (error) return { savedToCloud: false };
    return { savedToCloud: true };
  } catch {
    return { savedToCloud: false };
  }
}

export async function persistAnnouncementToDb(
  announcement: Announcement
): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('announcements').upsert({
      id: announcement.id,
      project_id: announcement.projectId,
      hall_id: announcement.hallId || null,
      hall_name: announcement.hallName || null,
      session_id: announcement.sessionId || null,
      session_title: announcement.sessionTitle || null,
      type: announcement.type,
      language: announcement.language,
      voice_id: announcement.voiceId,
      script: announcement.script,
      status: announcement.status,
      approved_at: announcement.approvedAt || null,
      played_at: announcement.playedAt || null,
      source_proposal_id: announcement.sourceProposalId || null,
    });
    if (error) return { savedToCloud: false };
    return { savedToCloud: true };
  } catch {
    return { savedToCloud: false };
  }
}

export async function persistQaQuestionToDb(
  question: QaQuestion
): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('qa_questions').upsert({
      id: question.id,
      project_id: question.projectId,
      session_id: question.sessionId || null,
      session_title: question.sessionTitle || null,
      attendee_name: question.attendeeName,
      question_text: question.questionText,
      category: question.category,
      duplicate_group_id: question.duplicateGroupId || null,
      similar_count: question.similarCount,
      status: question.status,
      priority: question.priority,
      moderator_note: question.moderatorNote || null,
    });
    if (error) return { savedToCloud: false };
    return { savedToCloud: true };
  } catch {
    return { savedToCloud: false };
  }
}

export async function persistProposalToDb(
  proposal: OperationalProposal
): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('proposals').upsert({
      id: proposal.id,
      project_id: proposal.projectId,
      source_instruction: proposal.sourceInstruction,
      source_transcript: proposal.sourceTranscript || null,
      extracted_intent: proposal.extractedIntent,
      entity_resolution: proposal.entityResolution,
      detected_conflicts: proposal.detectedConflicts,
      proposed_schedule_updates: proposal.proposedScheduleUpdates || [],
      proposed_speaker_update: proposal.proposedSpeakerUpdate || null,
      proposed_incident: proposal.proposedIncident || null,
      proposed_tasks: proposal.proposedTasks || [],
      proposed_announcement: proposal.proposedAnnouncement || null,
      requires_approval: proposal.requiresApproval,
      status: proposal.status,
      resolved_at: proposal.resolvedAt || null,
      related_incident_id: proposal.relatedIncidentId || null,
    });
    if (error) return { savedToCloud: false };
    return { savedToCloud: true };
  } catch {
    return { savedToCloud: false };
  }
}

export async function persistActivityLogToDb(
  log: ActivityLogItem
): Promise<{ savedToCloud: boolean }> {
  const { client, status } = getSupabaseServerClient();
  if (!client || !status.configured) {
    return { savedToCloud: false };
  }

  try {
    const { error } = await client.from('activity_logs').upsert({
      id: log.id,
      agent_id: log.agentId,
      agent_name: log.agentName,
      agent_role: log.agentRole,
      domain: log.domain,
      project_id: log.projectId || null,
      project_title: log.projectTitle || null,
      type: log.type,
      message: log.message,
      details: log.details || null,
    });
    if (error) return { savedToCloud: false };
    return { savedToCloud: true };
  } catch {
    return { savedToCloud: false };
  }
}
