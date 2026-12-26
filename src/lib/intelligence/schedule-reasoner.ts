import {
  detectEventConflicts,
  formatMinutesToTime,
  parseTimeToMinutes,
} from '@/lib/conflict-engine';
import type {
  AgendaItem,
  Announcement,
  EventConflict,
  EventHall,
  EventSpeaker,
  Incident,
  IndicLanguageCode,
  Project,
  ProposedScheduleUpdate,
  ProposedSpeakerUpdate,
  Task,
} from '@/lib/types';
import type { EntityResolutionResult } from './entity-resolver';
import type { StructuredCommand } from './schemas';

export interface ScheduleReasoningResult {
  affectedSessions: AgendaItem[];
  proposedScheduleUpdates: ProposedScheduleUpdate[];
  proposedSpeakerUpdate?: ProposedSpeakerUpdate;
  simulatedConflicts: EventConflict[];
  proposedAnnouncement?: Partial<Announcement>;
  reasoning: string;
}

function norm(v?: string): string {
  return (v || '').trim().toLowerCase();
}

function toIndicLanguageCode(lang?: string): IndicLanguageCode {
  const valid: IndicLanguageCode[] = [
    'en-IN',
    'hi-IN',
    'ta-IN',
    'te-IN',
    'kn-IN',
    'bn-IN',
    'mr-IN',
  ];
  return (valid.includes(lang as IndicLanguageCode) ? lang : 'en-IN') as IndicLanguageCode;
}

function getSessionBounds(session: AgendaItem): { start: number; end: number } | null {
  const start = parseTimeToMinutes(session.time);
  if (start === null) return null;
  const parsedEnd = parseTimeToMinutes(session.endTime);
  const end =
    parsedEnd !== null && parsedEnd > start
      ? parsedEnd
      : start + Math.max(15, session.durationMinutes || 30);
  return { start, end };
}

function findAvailableHall(
  session: AgendaItem,
  halls: EventHall[],
  agenda: AgendaItem[],
  excludeHallName: string
): EventHall | undefined {
  const bounds = getSessionBounds(session);
  if (!bounds) return undefined;

  return halls.find((hall) => {
    if (hall.status !== 'operational') return false;
    if (norm(hall.name) === norm(excludeHallName)) return false;

    const overlapping = agenda.some((other) => {
      if (other.id === session.id || other.status === 'cancelled') return false;
      if (other.hallId !== hall.id && norm(other.stage) !== norm(hall.name)) return false;
      if ((other.day || 'Day 1') !== (session.day || 'Day 1')) return false;
      const otherBounds = getSessionBounds(other);
      if (!otherBounds) return false;
      return bounds.start < otherBounds.end && otherBounds.start < bounds.end;
    });

    return !overlapping;
  });
}

function buildScheduleChangeDraft(
  updates: ProposedScheduleUpdate[],
  speakerUpdate: ProposedSpeakerUpdate | undefined,
  language: string
): string {
  const first = updates[0];
  if (!first) {
    return 'Attention attendees: Please check with the Event Desk for the latest schedule update.';
  }

  if (language === 'hi-IN') {
    if (speakerUpdate?.newStatus === 'delayed') {
      return `कृपया ध्यान दें: "${first.sessionTitle}" सत्र अब ${first.oldTime} के बजाय ${first.newTime} पर ${first.hall} में होगा। आपकी असुविधा के लिए खेद है।`;
    }
    return `महत्वपूर्ण शेड्यूल अपडेट: "${first.sessionTitle}" अब ${first.newTime} पर ${first.hall} में आयोजित किया जाएगा।`;
  }

  if (language === 'ta-IN') {
    if (speakerUpdate?.newStatus === 'delayed') {
      return `கவனத்திற்கு: "${first.sessionTitle}" அமர்வு ${first.oldTime}-க்கு பதிலாக ${first.newTime} மணிக்கு ${first.hall}-இல் நடைபெறும்.`;
    }
    return `முக்கிய நேர மாற்றம்: "${first.sessionTitle}" அமர்வு ${first.newTime} மணிக்கு ${first.hall}-இல் நடைபெறும்.`;
  }

  if (language === 'te-IN') {
    return `గమనిక: "${first.sessionTitle}" సెషన్ ${first.oldTime} బదులుగా ${first.newTime} కి ${first.hall} లో ప్రారంభమవుతుంది.`;
  }

  if (language === 'kn-IN') {
    return `ಗಮನಿಸಿ: "${first.sessionTitle}" ಅಧಿವೇಶನವು ${first.oldTime} ಬದಲಿಗೆ ${first.newTime} ಕ್ಕೆ ${first.hall} ನಲ್ಲಿ ನಡೆಯಲಿದೆ.`;
  }

  if (language === 'bn-IN') {
    return `মনোযোগ দিন: "${first.sessionTitle}" সেশনটি ${first.oldTime}-এর পরিবর্তে ${first.newTime}-এ ${first.hall}-এ অনুষ্ঠিত হবে।`;
  }

  if (language === 'mr-IN') {
    return `कृपया लक्ष द्या: "${first.sessionTitle}" हे सत्र ${first.oldTime} ऐवजी ${first.newTime} वाजता ${first.hall} येथे होईल.`;
  }

  return `Attention attendees: "${first.sessionTitle}" has been updated from ${first.oldTime} to ${first.newTime} at ${first.hall}. ${first.reason}`;
}

export function reasonScheduleImpact(params: {
  project: Project | null | undefined;
  tasks: Task[];
  incidents: Incident[];
  command: StructuredCommand;
  entities: EntityResolutionResult;
  language?: string;
}): ScheduleReasoningResult {
  const { project, tasks, incidents, command, entities, language = 'en-IN' } = params;
  if (!project) {
    return {
      affectedSessions: [],
      proposedScheduleUpdates: [],
      simulatedConflicts: [],
      reasoning: 'No active project available for schedule reasoning.',
    };
  }

  const agenda = [...(project.agenda || [])];
  const speakers = [...(project.speakers || [])];
  const halls = [...(project.halls || [])];

  // Identify affected sessions
  let affectedSessions: AgendaItem[] = [...entities.resolvedSessions];

  if (affectedSessions.length === 0 && entities.resolvedSpeakers.length > 0) {
    const spkIds = new Set(entities.resolvedSpeakers.map((s) => s.id));
    const spkNames = new Set(entities.resolvedSpeakers.map((s) => norm(s.name)));
    affectedSessions = agenda.filter(
      (ag) =>
        ag.status !== 'completed' &&
        ag.status !== 'cancelled' &&
        ((ag.speakerId && spkIds.has(ag.speakerId)) || spkNames.has(norm(ag.speaker)))
    );
  }

  if (
    affectedSessions.length === 0 &&
    (command.intentType === 'hall_issue' || command.intentType === 'av_incident') &&
    entities.resolvedHalls.length > 0
  ) {
    const hallIds = new Set(entities.resolvedHalls.map((h) => h.id));
    const hallNames = new Set(entities.resolvedHalls.map((h) => norm(h.name)));
    affectedSessions = agenda.filter(
      (ag) =>
        ag.status !== 'completed' &&
        ag.status !== 'cancelled' &&
        ((ag.hallId && hallIds.has(ag.hallId)) || hallNames.has(norm(ag.stage)))
    );
  }

  const proposedScheduleUpdates: ProposedScheduleUpdate[] = [];
  let proposedSpeakerUpdate: ProposedSpeakerUpdate | undefined;
  const reasoningSteps: string[] = [];

  const primarySpeaker: EventSpeaker | undefined = entities.resolvedSpeakers[0];
  const delayMins =
    typeof command.delayMinutes === 'number' && command.delayMinutes > 0
      ? command.delayMinutes
      : command.intentType === 'speaker_delay'
        ? 20
        : 0;

  // Case A: Speaker delay or explicit schedule shift
  if (
    (command.intentType === 'speaker_delay' || command.intentType === 'schedule_shift') &&
    affectedSessions.length > 0
  ) {
    const target = affectedSessions[0];
    const bounds = getSessionBounds(target);

    if (primarySpeaker && command.intentType === 'speaker_delay') {
      proposedSpeakerUpdate = {
        speakerId: primarySpeaker.id,
        speakerName: primarySpeaker.name,
        newStatus: 'delayed',
        delayMinutes: delayMins,
      };
    }

    if (bounds) {
      let newStart = bounds.start + delayMins;
      if (command.newTime) {
        const explicitStart = parseTimeToMinutes(command.newTime);
        if (explicitStart !== null) newStart = explicitStart;
      }
      const duration = Math.max(15, target.durationMinutes || bounds.end - bounds.start);
      const newEnd = newStart + duration;
      const newStartStr = formatMinutesToTime(newStart);
      const targetHallName = command.targetHall || target.stage;

      proposedScheduleUpdates.push({
        sessionId: target.id,
        sessionTitle: target.title,
        hall: targetHallName,
        oldTime: target.time,
        newTime: newStartStr,
        oldStatus: target.status,
        newStatus: 'delayed',
        reason:
          delayMins > 0
            ? `${primarySpeaker?.name || target.speaker} delayed by ${delayMins} minutes.`
            : `Requested schedule shift to ${newStartStr}.`,
      });
      reasoningSteps.push(
        `Shifted "${target.title}" from ${target.time} to ${newStartStr} in ${targetHallName}.`
      );

      // Check downstream sessions in the same hall for overlap
      const sameHallFollowing = agenda
        .filter((other) => {
          if (other.id === target.id || other.status === 'cancelled' || other.status === 'completed') {
            return false;
          }
          if (norm(other.stage) !== norm(targetHallName) && other.hallId !== target.hallId) {
            return false;
          }
          if ((other.day || 'Day 1') !== (target.day || 'Day 1')) return false;
          const b = getSessionBounds(other);
          return b !== null && b.start >= bounds.start;
        })
        .sort((a, b) => (parseTimeToMinutes(a.time) ?? 0) - (parseTimeToMinutes(b.time) ?? 0));

      let runningEnd = newEnd + 5; // 5-min buffer
      for (const nextSession of sameHallFollowing) {
        const nextBounds = getSessionBounds(nextSession);
        if (!nextBounds) continue;
        if (nextBounds.start < runningEnd) {
          const shiftedStart = runningEnd;
          const shiftedEnd = shiftedStart + Math.max(15, nextSession.durationMinutes || 30);
          proposedScheduleUpdates.push({
            sessionId: nextSession.id,
            sessionTitle: nextSession.title,
            hall: nextSession.stage,
            oldTime: nextSession.time,
            newTime: formatMinutesToTime(shiftedStart),
            oldStatus: nextSession.status,
            newStatus: 'delayed',
            reason: `Cascaded ${shiftedStart - nextBounds.start}m shift to avoid overlap with "${target.title}" in ${nextSession.stage}.`,
          });
          reasoningSteps.push(
            `Cascaded "${nextSession.title}" from ${nextSession.time} to ${formatMinutesToTime(shiftedStart)} to prevent hall overlap.`
          );
          runningEnd = shiftedEnd + 5;
        } else {
          break;
        }
      }
    }
  }

  // Case B: Speaker unavailable
  if (command.intentType === 'speaker_unavailable' && primarySpeaker) {
    proposedSpeakerUpdate = {
      speakerId: primarySpeaker.id,
      speakerName: primarySpeaker.name,
      newStatus: 'unavailable',
    };

    for (const session of affectedSessions) {
      const bounds = getSessionBounds(session);
      const laterSameHall = agenda
        .filter(
          (other) =>
            other.id !== session.id &&
            other.status !== 'cancelled' &&
            norm(other.stage) === norm(session.stage)
        )
        .map((other) => getSessionBounds(other)?.end ?? 0)
        .reduce((max, end) => Math.max(max, end), 0);

      const newStart = laterSameHall > 0 ? laterSameHall + 15 : (bounds?.start ?? 600) + 60;
      const newTimeStr = formatMinutesToTime(newStart);

      proposedScheduleUpdates.push({
        sessionId: session.id,
        sessionTitle: session.title,
        hall: session.stage,
        oldTime: session.time,
        newTime: newTimeStr,
        oldStatus: session.status,
        newStatus: 'delayed',
        newSpeaker: 'Backup Panel / Replacement Speaker TBD',
        reason: `${primarySpeaker.name} is unavailable; proposing backup slot at ${newTimeStr} pending replacement speaker confirmation.`,
      });
      reasoningSteps.push(
        `Flagged ${primarySpeaker.name} unavailable and proposed rescheduling "${session.title}" to ${newTimeStr}.`
      );
    }
  }

  // Case C: Hall / A/V issue affecting upcoming sessions
  if (
    (command.intentType === 'hall_issue' || command.intentType === 'av_incident') &&
    affectedSessions.length > 0
  ) {
    const targetSession = affectedSessions[0];
    const altHall = findAvailableHall(targetSession, halls, agenda, targetSession.stage);

    if (altHall) {
      proposedScheduleUpdates.push({
        sessionId: targetSession.id,
        sessionTitle: targetSession.title,
        hall: altHall.name,
        oldTime: targetSession.time,
        newTime: targetSession.time,
        oldStatus: targetSession.status,
        newStatus: targetSession.status,
        reason: `Relocated from ${targetSession.stage} to operational ${altHall.name} due to hall/A/V issue.`,
      });
      reasoningSteps.push(
        `Found open operational hall ${altHall.name} (capacity ${altHall.capacity}) with zero overlap at ${targetSession.time}.`
      );
    } else {
      const bounds = getSessionBounds(targetSession);
      const delayedTime = bounds ? formatMinutesToTime(bounds.start + 30) : targetSession.time;
      proposedScheduleUpdates.push({
        sessionId: targetSession.id,
        sessionTitle: targetSession.title,
        hall: targetSession.stage,
        oldTime: targetSession.time,
        newTime: delayedTime,
        oldStatus: targetSession.status,
        newStatus: 'delayed',
        reason: `No alternative hall free at ${targetSession.time}; proposing 30-minute recovery buffer to ${delayedTime} in ${targetSession.stage}.`,
      });
      reasoningSteps.push(
        `No alternative hall free at ${targetSession.time}; proposed 30-minute A/V recovery delay to ${delayedTime}.`
      );
    }
  }

  // Simulate updated project to verify conflicts after proposed changes
  const simulatedAgenda = agenda.map((item) => {
    const update = proposedScheduleUpdates.find((u) => u.sessionId === item.id);
    if (!update) return item;
    const newStart = parseTimeToMinutes(update.newTime);
    const newEnd =
      newStart !== null
        ? formatMinutesToTime(newStart + Math.max(15, item.durationMinutes || 30))
        : item.endTime;
    const matchedHall = halls.find((h) => norm(h.name) === norm(update.hall));
    return {
      ...item,
      time: update.newTime,
      endTime: newEnd,
      stage: update.hall,
      hallId: matchedHall?.id || item.hallId,
      status: update.newStatus as AgendaItem['status'],
      speaker: update.newSpeaker || item.speaker,
    };
  });

  const simulatedSpeakers = speakers.map((spk) => {
    if (!proposedSpeakerUpdate || spk.id !== proposedSpeakerUpdate.speakerId) return spk;
    return {
      ...spk,
      status: proposedSpeakerUpdate.newStatus,
      delayMinutes: proposedSpeakerUpdate.delayMinutes,
    };
  });

  const simulatedProject: Project = {
    ...project,
    agenda: simulatedAgenda,
    speakers: simulatedSpeakers,
  };

  const simulatedConflicts = detectEventConflicts(simulatedProject, tasks, incidents);

  let proposedAnnouncement: Partial<Announcement> | undefined;
  if (proposedScheduleUpdates.length > 0) {
    const firstUpdate = proposedScheduleUpdates[0];
    const matchedHall = halls.find((h) => norm(h.name) === norm(firstUpdate.hall));
    const isVenueChange =
      affectedSessions[0] && norm(firstUpdate.hall) !== norm(affectedSessions[0].stage);
    proposedAnnouncement = {
      projectId: project.id,
      hallId: matchedHall?.id,
      hallName: firstUpdate.hall,
      sessionId: firstUpdate.sessionId,
      sessionTitle: firstUpdate.sessionTitle,
      type: isVenueChange ? 'venue_change' : 'schedule_change',
      language: toIndicLanguageCode(language),
      script: buildScheduleChangeDraft(proposedScheduleUpdates, proposedSpeakerUpdate, language),
      status: 'draft',
    };
  }

  return {
    affectedSessions,
    proposedScheduleUpdates,
    proposedSpeakerUpdate,
    simulatedConflicts,
    proposedAnnouncement,
    reasoning:
      reasoningSteps.join(' ') ||
      'Evaluated schedule impact against active agenda, speakers, and hall capacities.',
  };
}
