import {
  AgendaItem,
  EventConflict,
  EventHall,
  EventSpeaker,
  Incident,
  Project,
  Task,
  Vendor,
  Volunteer,
} from './types';

/**
 * Parses a time string such as "09:30 AM", "1:00 PM", or "14:30" into minutes since midnight.
 * Returns null if the string cannot be parsed.
 */
export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();

  const match12 = trimmed.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }

  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hours = parseInt(match24[1], 10);
    const minutes = parseInt(match24[2], 10);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  return null;
}

/**
 * Formats minutes since midnight into a 12-hour clock string like "02:15 PM".
 */
export function formatMinutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

function normalizeKey(value?: string): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isGenericSpeakerLabel(label: string): boolean {
  const norm = normalizeKey(label);
  return (
    !norm ||
    norm.includes('all attendees') ||
    norm.includes('mentors') ||
    norm.includes('finalists') ||
    norm.includes('dignitaries') ||
    norm.includes('staff') ||
    norm.includes('panel') ||
    norm.includes('nova thorne') ||
    norm.includes('atlas reid') ||
    norm.includes('chronos webb')
  );
}

function inferSessionDay(item: AgendaItem): string {
  if (item.day) return normalizeKey(item.day);
  if (item.id && /^ag-b(8|9|10|11)$/.test(item.id)) return 'day 2';
  return 'day 1';
}

function sessionsOverlap(a: AgendaItem, b: AgendaItem): boolean {
  if (inferSessionDay(a) !== inferSessionDay(b)) return false;
  const aStart = parseTimeToMinutes(a.time);
  const bStart = parseTimeToMinutes(b.time);
  if (aStart === null || bStart === null) return false;

  const aEnd =
    parseTimeToMinutes(a.endTime) ?? aStart + Math.max(1, a.durationMinutes || 30);
  const bEnd =
    parseTimeToMinutes(b.endTime) ?? bStart + Math.max(1, b.durationMinutes || 30);

  return aStart < bEnd && bStart < aEnd;
}

function resolveHallId(item: AgendaItem, halls: EventHall[]): string {
  if (item.hallId) return item.hallId;
  const normStage = normalizeKey(item.stage);
  const match = halls.find(
    (h) =>
      normalizeKey(h.name) === normStage ||
      normStage.includes(normalizeKey(h.name)) ||
      normalizeKey(h.name).includes(normStage)
  );
  return match ? match.id : normStage;
}

function resolveSpeakerForSession(
  item: AgendaItem,
  speakers: EventSpeaker[]
): EventSpeaker | undefined {
  if (item.speakerId) {
    return speakers.find((s) => s.id === item.speakerId);
  }
  const normSpeaker = normalizeKey(item.speaker);
  if (!normSpeaker) return undefined;
  return speakers.find(
    (s) =>
      normalizeKey(s.name) === normSpeaker ||
      normSpeaker.includes(normalizeKey(s.name))
  );
}

/**
 * Deterministically inspects a Project, its Tasks, and active Incidents to detect
 * schedule overlaps, speaker unavailability, missing volunteer coverage, vendor issues,
 * duration overruns, and blocked dependencies.
 */
export function detectEventConflicts(
  project: Project | undefined | null,
  tasks: Task[] = [],
  incidents: Incident[] = []
): EventConflict[] {
  if (!project) return [];

  const conflicts: EventConflict[] = [];
  const projectId = project.id;
  const agenda = (project.agenda || []).filter((item) => item.status !== 'cancelled');
  const speakers = project.speakers || [];
  const halls = project.halls || [];
  const volunteers = project.volunteers || [];
  const vendors = project.vendors || [];
  const projectTasks = tasks.filter((t) => t.projectId === projectId);
  const projectIncidents = incidents.filter((inc) => inc.projectId === projectId);

  // 1. Hall / Stage overlaps
  for (let i = 0; i < agenda.length; i++) {
    for (let j = i + 1; j < agenda.length; j++) {
      const a = agenda[i];
      const b = agenda[j];
      const hallA = resolveHallId(a, halls);
      const hallB = resolveHallId(b, halls);
      if (hallA && hallA === hallB && sessionsOverlap(a, b)) {
        conflicts.push({
          id: `conflict-hall-${a.id}-${b.id}`,
          projectId,
          type: 'hall_overlap',
          severity: 'critical',
          title: `Hall Overlap in ${a.stage}`,
          description: `"${a.title}" (${a.time}) and "${b.title}" (${b.time}) overlap in ${a.stage}.`,
          affectedSessionIds: [a.id, b.id],
          affectedEntityNames: [a.stage, a.title, b.title],
          suggestedFix: `Shift "${b.title}" to start after ${a.endTime || formatMinutesToTime((parseTimeToMinutes(a.time) ?? 0) + a.durationMinutes)} or move to an available hall.`,
        });
      }

      // 2. Speaker overlaps
      const spkA = resolveSpeakerForSession(a, speakers);
      const spkB = resolveSpeakerForSession(b, speakers);
      const sameSpeaker =
        (spkA && spkB && spkA.id === spkB.id) ||
        (!isGenericSpeakerLabel(a.speaker) &&
          normalizeKey(a.speaker) === normalizeKey(b.speaker));

      if (sameSpeaker && sessionsOverlap(a, b)) {
        const speakerLabel = spkA?.name || a.speaker;
        conflicts.push({
          id: `conflict-speaker-${a.id}-${b.id}`,
          projectId,
          type: 'speaker_overlap',
          severity: 'critical',
          title: `Speaker Double-Booked: ${speakerLabel}`,
          description: `${speakerLabel} is scheduled for overlapping sessions "${a.title}" (${a.time}) and "${b.title}" (${b.time}).`,
          affectedSessionIds: [a.id, b.id],
          affectedEntityNames: [speakerLabel, a.title, b.title],
          suggestedFix: `Reschedule one of ${speakerLabel}'s sessions or assign a co-speaker.`,
        });
      }
    }
  }

  // 3. Duration exceeded / delayed overrun & missing or unavailable speaker checks
  for (const session of agenda) {
    const startMins = parseTimeToMinutes(session.time);
    const endMins = parseTimeToMinutes(session.endTime);

    if (
      startMins !== null &&
      endMins !== null &&
      endMins > startMins &&
      session.durationMinutes > endMins - startMins
    ) {
      conflicts.push({
        id: `conflict-duration-${session.id}`,
        projectId,
        type: 'duration_exceeded',
        severity: 'warning',
        title: `Session Duration Exceeds Slot: ${session.title}`,
        description: `Configured duration (${session.durationMinutes}m) exceeds time window ${session.time} - ${session.endTime} in ${session.stage}.`,
        affectedSessionIds: [session.id],
        affectedEntityNames: [session.title, session.stage],
        suggestedFix: `Trim session duration to ${endMins - startMins} minutes or extend end time.`,
      });
    } else if (session.durationMinutes > 180) {
      conflicts.push({
        id: `conflict-duration-long-${session.id}`,
        projectId,
        type: 'duration_exceeded',
        severity: 'warning',
        title: `Extended Session Block: ${session.title}`,
        description: `"${session.title}" is scheduled for ${session.durationMinutes} minutes without a scheduled break buffer.`,
        affectedSessionIds: [session.id],
        affectedEntityNames: [session.title, session.stage],
        suggestedFix: 'Split into shorter blocks or insert a 15-minute transition buffer.',
      });
    }

    if (session.status !== 'completed') {
      const matchedSpeaker = resolveSpeakerForSession(session, speakers);
      if (matchedSpeaker) {
        if (
          matchedSpeaker.status === 'unavailable' ||
          matchedSpeaker.status === 'declined'
        ) {
          conflicts.push({
            id: `conflict-missing-spk-${session.id}`,
            projectId,
            type: 'missing_speaker',
            severity: 'critical',
            title: `Speaker ${matchedSpeaker.status === 'declined' ? 'Declined' : 'Unavailable'}: ${matchedSpeaker.name}`,
            description: `${matchedSpeaker.name} is marked ${matchedSpeaker.status} for "${session.title}" (${session.time} at ${session.stage}).`,
            affectedSessionIds: [session.id],
            affectedEntityNames: [matchedSpeaker.name, session.title, session.stage],
            suggestedFix: `Assign a replacement speaker or shift "${session.title}" to a later slot.`,
          });
        } else if (matchedSpeaker.status === 'delayed') {
          const delay = matchedSpeaker.delayMinutes ?? 15;
          conflicts.push({
            id: `conflict-delayed-spk-${session.id}`,
            projectId,
            type: 'missing_speaker',
            severity: delay >= 20 ? 'critical' : 'warning',
            title: `Speaker Delayed (+${delay}m): ${matchedSpeaker.name}`,
            description: `${matchedSpeaker.name} is delayed by ~${delay} mins for "${session.title}" (${session.time} at ${session.stage}).`,
            affectedSessionIds: [session.id],
            affectedEntityNames: [matchedSpeaker.name, session.title, session.stage],
            suggestedFix: `Shift "${session.title}" by ${delay} mins and notify attendees via Stage Host.`,
          });
        }
      } else if (session.speakerId) {
        conflicts.push({
          id: `conflict-unlinked-spk-${session.id}`,
          projectId,
          type: 'missing_speaker',
          severity: 'warning',
          title: `Unresolved Speaker Reference in "${session.title}"`,
          description: `Session references speakerId "${session.speakerId}" (${session.speaker}), which was not found in the active speaker roster.`,
          affectedSessionIds: [session.id],
          affectedEntityNames: [session.speaker, session.title],
          suggestedFix: 'Link a confirmed speaker record or update the session speaker.',
        });
      }
    }
  }

  // 4. Missing volunteer coverage for operational halls with upcoming/live sessions
  for (const hall of halls) {
    if (hall.status === 'maintenance') continue;
    const hallHasActiveSessions = agenda.some(
      (s) =>
        s.status !== 'completed' &&
        (s.hallId === hall.id || normalizeKey(s.stage) === normalizeKey(hall.name))
    );
    if (!hallHasActiveSessions && hall.status !== 'operational') continue;

    const assignedVolunteers = volunteers.filter(
      (v) =>
        normalizeKey(v.assignedHall) === normalizeKey(hall.name) ||
        normalizeKey(v.assignedHall) === normalizeKey(hall.id)
    );
    const activeVolunteers = assignedVolunteers.filter((v) => v.availability !== 'off_duty');

    if (hallHasActiveSessions && activeVolunteers.length === 0) {
      conflicts.push({
        id: `conflict-volunteer-${hall.id}`,
        projectId,
        type: 'missing_volunteer',
        severity: 'warning',
        title: `No Active Volunteer Coverage: ${hall.name}`,
        description: `${hall.name} has active/upcoming sessions but zero available or assigned volunteers on duty.`,
        affectedEntityNames: [hall.name],
        suggestedFix: `Assign an available volunteer from Stage Ops or AV Tech to ${hall.name}.`,
      });
    }

    if (hall.status === 'issue') {
      conflicts.push({
        id: `conflict-hall-issue-${hall.id}`,
        projectId,
        type: 'dependency_blocked',
        severity: 'critical',
        title: `Hall Technical Issue: ${hall.name}`,
        description: `${hall.name} is flagged with status "issue", risking active or upcoming sessions.`,
        affectedSessionIds: agenda
          .filter((s) => s.status !== 'completed' && (s.hallId === hall.id || normalizeKey(s.stage) === normalizeKey(hall.name)))
          .map((s) => s.id),
        affectedEntityNames: [hall.name],
        suggestedFix: `Dispatch AV Tech team to ${hall.name} or relocate upcoming sessions.`,
      });
    }
  }

  // 5. Vendor conflicts (delayed or issue status)
  for (const vendor of vendors) {
    if (vendor.deliveryStatus === 'issue' || vendor.deliveryStatus === 'delayed') {
      const severity = vendor.deliveryStatus === 'issue' ? 'critical' : 'warning';
      conflicts.push({
        id: `conflict-vendor-${vendor.id}`,
        projectId,
        type: 'vendor_conflict',
        severity,
        title: `Vendor ${vendor.deliveryStatus === 'issue' ? 'Issue' : 'Delay'}: ${vendor.name}`,
        description: `${vendor.name} (${vendor.serviceCategory}) at ${vendor.assignedLocation} is marked "${vendor.deliveryStatus}". ${vendor.operationalNotes || ''}`.trim(),
        affectedEntityNames: [vendor.name, vendor.assignedLocation],
        suggestedFix:
          vendor.outstandingRequirements[0]
            ? `Resolve: ${vendor.outstandingRequirements[0]}`
            : `Contact ${vendor.contactName} (${vendor.phone}) for immediate escalation.`,
      });
    }
  }

  // 6. Task dependency & incident blockers
  const taskMap = new Map<string, Task>();
  for (const task of projectTasks) {
    taskMap.set(task.id, task);
  }

  for (const task of projectTasks) {
    if (task.status === 'completed' || !task.dependsOn || task.dependsOn.length === 0) {
      continue;
    }

    const failedPrereqs = task.dependsOn
      .map((id) => taskMap.get(id))
      .filter((p): p is Task => Boolean(p && p.status === 'failed'));

    const incompletePrereqs = task.dependsOn
      .map((id) => taskMap.get(id))
      .filter((p): p is Task => Boolean(p && p.status !== 'completed'));

    if (failedPrereqs.length > 0) {
      conflicts.push({
        id: `conflict-dep-failed-${task.id}`,
        projectId,
        type: 'dependency_blocked',
        severity: 'critical',
        title: `Task Blocked by Failed Dependency: ${task.title}`,
        description: `"${task.title}" depends on failed prerequisite(s): ${failedPrereqs.map((p) => p.title).join(', ')}.`,
        affectedTaskIds: [task.id, ...failedPrereqs.map((p) => p.id)],
        affectedEntityNames: [task.title, ...failedPrereqs.map((p) => p.title)],
        suggestedFix: 'Retry or replace the failed prerequisite task before executing this task.',
      });
    } else if (
      incompletePrereqs.length > 0 &&
      (task.status === 'in_progress' || task.status === 'awaiting_approval')
    ) {
      conflicts.push({
        id: `conflict-dep-pending-${task.id}`,
        projectId,
        type: 'dependency_blocked',
        severity: 'warning',
        title: `Prerequisite Incomplete for "${task.title}"`,
        description: `"${task.title}" is ${task.status.replace('_', ' ')} while prerequisite(s) remain unfinished: ${incompletePrereqs.map((p) => p.title).join(', ')}.`,
        affectedTaskIds: [task.id, ...incompletePrereqs.map((p) => p.id)],
        affectedEntityNames: [task.title, ...incompletePrereqs.map((p) => p.title)],
        suggestedFix: 'Complete prerequisite tasks before approving execution.',
      });
    }
  }

  for (const incident of projectIncidents) {
    if (
      incident.status !== 'RESOLVED' &&
      incident.status !== 'VERIFIED' &&
      incident.relatedSessionId &&
      (incident.severity === 'critical' || incident.severity === 'high')
    ) {
      conflicts.push({
        id: `conflict-inc-session-${incident.id}`,
        projectId,
        type: 'dependency_blocked',
        severity: incident.severity === 'critical' ? 'critical' : 'warning',
        title: `Unresolved Incident Impacting Session: ${incident.title}`,
        description: `${incident.severity.toUpperCase()} incident "${incident.title}" at ${incident.location} affects ${incident.relatedSessionTitle || incident.relatedSessionId}.`,
        affectedSessionIds: [incident.relatedSessionId],
        affectedEntityNames: [incident.title, incident.location, incident.relatedSessionTitle || 'Session'],
        suggestedFix: `Resolve or reassign incident "${incident.title}" before session start.`,
      });
    }
  }

  return conflicts;
}
