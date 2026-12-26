import type {
  AgendaItem,
  EventHall,
  EventSpeaker,
  Project,
  Vendor,
  Volunteer,
} from '@/lib/types';

export type ResolvedEntityKind = 'speaker' | 'hall' | 'session' | 'volunteer' | 'vendor';

export interface EntityCandidate {
  kind: ResolvedEntityKind;
  id: string;
  name: string;
  detail?: string;
  score: number;
}

export interface EntityResolutionResult {
  matchedEntities: EntityCandidate[];
  ambiguous: boolean;
  candidates: EntityCandidate[];
  clarificationNeeded?: string;
  resolvedSpeakers: EventSpeaker[];
  resolvedHalls: EventHall[];
  resolvedSessions: AgendaItem[];
  resolvedVolunteers: Volunteer[];
  resolvedVendors: Vendor[];
}

function normalize(value?: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/^(dr\.?|prof\.?|mr\.?|ms\.?|mrs\.?|shri)\s+/gi, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value?: string): string[] {
  const norm = normalize(value);
  if (!norm) return [];
  return norm.split(' ').filter((t) => t.length >= 2);
}

const STOP_TOKENS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'will',
  'have',
  'has',
  'been',
  'delayed',
  'delay',
  'late',
  'minutes',
  'minute',
  'mins',
  'min',
  'hour',
  'hours',
  'issue',
  'problem',
  'broken',
  'unavailable',
  'cancelled',
  'shift',
  'move',
  'session',
  'speaker',
  'hall',
  'stage',
  'room',
  'vendor',
  'volunteer',
  'team',
  'please',
  'check',
  'fix',
  'notify',
  'announce',
  'announcement',
  'following',
  'necessary',
  'about',
  'there',
  'their',
  'mein',
  'raha',
  'nahi',
  'kaam',
  'kar',
]);

function meaningfulTokens(value?: string): string[] {
  return tokenize(value).filter(
    (t) => t.length >= 3 && !/^\d+$/.test(t) && !STOP_TOKENS.has(t)
  );
}

function scoreMatch(query: string, candidateText: string): number {
  const qNorm = normalize(query);
  const cNorm = normalize(candidateText);
  if (!qNorm || !cNorm) return 0;

  if (qNorm === cNorm) return 1.0;
  if (cNorm.includes(qNorm) && qNorm.length >= 3) return 0.9;
  if (qNorm.includes(cNorm) && cNorm.length >= 3) return 0.85;

  const qTokens = meaningfulTokens(query);
  const cTokens = meaningfulTokens(candidateText);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  let hits = 0;
  for (const qt of qTokens) {
    if (cTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.startsWith(qt)))) {
      hits += 1;
    }
  }
  if (hits === 0) return 0;

  return Math.min(0.84, (hits / cTokens.length) * 0.7 + (hits / qTokens.length) * 0.25);
}

interface QueryMatchingOptions<T> {
  kind: ResolvedEntityKind;
  items: T[];
  getId: (item: T) => string;
  getName: (item: T) => string;
  getSearchableText: (item: T) => string;
  getDetail: (item: T) => string;
  explicitQueries: string[];
  rawText: string;
  genericCategoryMentioned: boolean;
  categoryLabel: string;
}

function matchCategory<T>(opts: QueryMatchingOptions<T>): {
  resolved: T[];
  matchedCandidates: EntityCandidate[];
  ambiguousCandidates: EntityCandidate[];
  clarification?: string;
} {
  const {
    kind,
    items,
    getId,
    getName,
    getSearchableText,
    getDetail,
    explicitQueries,
    rawText,
    genericCategoryMentioned,
    categoryLabel,
  } = opts;

  if (items.length === 0) {
    return { resolved: [], matchedCandidates: [], ambiguousCandidates: [] };
  }

  const resolvedMap = new Map<string, { item: T; candidate: EntityCandidate }>();
  const ambiguousCandidates: EntityCandidate[] = [];
  let clarification: string | undefined;

  const queriesToCheck = explicitQueries.filter((q) => q.trim().length > 0);

  for (const query of queriesToCheck) {
    const scored = items
      .map((item) => ({
        item,
        score: scoreMatch(query, getSearchableText(item)),
      }))
      .filter((entry) => entry.score >= 0.45)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) continue;

    const topScore = scored[0].score;
    const closeMatches = scored.filter((s) => s.score >= topScore - 0.12 && topScore < 0.95);

    if (closeMatches.length > 1) {
      const cands = closeMatches.map((m) => ({
        kind,
        id: getId(m.item),
        name: getName(m.item),
        detail: getDetail(m.item),
        score: Number(m.score.toFixed(2)),
      }));
      ambiguousCandidates.push(...cands);
      if (!clarification) {
        clarification = `Multiple ${categoryLabel} match "${query}": ${cands.map((c) => c.name).join(', ')}. Please specify which one.`;
      }
    } else {
      const winner = scored[0];
      const id = getId(winner.item);
      resolvedMap.set(id, {
        item: winner.item,
        candidate: {
          kind,
          id,
          name: getName(winner.item),
          detail: getDetail(winner.item),
          score: Number(winner.score.toFixed(2)),
        },
      });
    }
  }

  // Also scan rawText against each item if explicit queries didn't resolve everything
  if (resolvedMap.size === 0 && rawText.trim().length > 0) {
    const rawTokens = meaningfulTokens(rawText);
    const directHits: { item: T; score: number }[] = [];

    for (const item of items) {
      const nameNorm = normalize(getName(item));
      const rawNorm = normalize(rawText);

      let best = 0;
      if (nameNorm && rawNorm.includes(nameNorm)) {
        best = 0.96;
      } else {
        const itemTokens = meaningfulTokens(getName(item));
        const shared = itemTokens.filter((it) =>
          rawTokens.some((rt) => rt === it || (rt.length >= 4 && it.startsWith(rt)))
        );
        if (shared.length > 0) {
          best = Math.min(0.88, 0.45 + shared.length * 0.22);
        }
      }

      if (best >= 0.55) {
        directHits.push({ item, score: best });
      }
    }

    directHits.sort((a, b) => b.score - a.score);

    if (directHits.length > 1 && directHits[0].score < 0.92) {
      const top = directHits[0].score;
      const close = directHits.filter((d) => d.score >= top - 0.12);
      if (close.length > 1) {
        const cands = close.map((m) => ({
          kind,
          id: getId(m.item),
          name: getName(m.item),
          detail: getDetail(m.item),
          score: Number(m.score.toFixed(2)),
        }));
        ambiguousCandidates.push(...cands);
        if (!clarification) {
          clarification = `Ambiguous ${categoryLabel} reference. Candidates: ${cands.map((c) => c.name).join(', ')}.`;
        }
      } else {
        const winner = directHits[0];
        resolvedMap.set(getId(winner.item), {
          item: winner.item,
          candidate: {
            kind,
            id: getId(winner.item),
            name: getName(winner.item),
            detail: getDetail(winner.item),
            score: Number(winner.score.toFixed(2)),
          },
        });
      }
    } else if (directHits.length >= 1) {
      // Keep high-confidence hits (e.g., full name appears in rawText)
      for (const hit of directHits) {
        if (hit.score >= directHits[0].score - 0.08 || hit.score >= 0.9) {
          const id = getId(hit.item);
          resolvedMap.set(id, {
            item: hit.item,
            candidate: {
              kind,
              id,
              name: getName(hit.item),
              detail: getDetail(hit.item),
              score: Number(hit.score.toFixed(2)),
            },
          });
        }
      }
    }
  }

  // If user referred generically (e.g., "the speaker is late" or "hall projector issue") without naming which one
  if (
    resolvedMap.size === 0 &&
    ambiguousCandidates.length === 0 &&
    genericCategoryMentioned &&
    items.length > 1
  ) {
    const cands = items.slice(0, 5).map((item) => ({
      kind,
      id: getId(item),
      name: getName(item),
      detail: getDetail(item),
      score: 0.3,
    }));
    ambiguousCandidates.push(...cands);
    clarification = `Which ${categoryLabel.slice(0, -1)} is affected? Candidates: ${cands.map((c) => c.name).join(', ')}.`;
  }

  return {
    resolved: Array.from(resolvedMap.values()).map((v) => v.item),
    matchedCandidates: Array.from(resolvedMap.values()).map((v) => v.candidate),
    ambiguousCandidates,
    clarification,
  };
}

export interface EntityHintInput {
  speakers?: string[];
  halls?: string[];
  sessions?: string[];
  volunteers?: string[];
  vendors?: string[];
  selectedSpeakerId?: string;
  selectedHallId?: string;
  selectedSessionId?: string;
  selectedVolunteerId?: string;
  selectedVendorId?: string;
}

export function resolveEventEntities(
  project: Project | null | undefined,
  rawText: string,
  hints?: EntityHintInput
): EntityResolutionResult {
  if (!project) {
    return {
      matchedEntities: [],
      ambiguous: false,
      candidates: [],
      resolvedSpeakers: [],
      resolvedHalls: [],
      resolvedSessions: [],
      resolvedVolunteers: [],
      resolvedVendors: [],
    };
  }

  const lower = rawText.toLowerCase();
  const speakers = project.speakers || [];
  const sessions = project.agenda || [];
  const volunteers = project.volunteers || [];
  const vendors = project.vendors || [];

  // Derive halls from project.halls or fallback to unique stages in agenda
  const halls: EventHall[] =
    project.halls && project.halls.length > 0
      ? project.halls
      : Array.from(new Set(sessions.map((s) => s.stage).filter(Boolean))).map((stageName, idx) => ({
          id: `hall-derived-${idx + 1}`,
          name: stageName,
          capacity: 200,
          zone: 'Main Venue',
          avEquipment: ['Projector', 'Wireless Mic'],
          status: 'operational',
        }));

  // Honor explicit user disambiguation selections first
  const preselectedSpeaker = hints?.selectedSpeakerId
    ? speakers.find((s) => s.id === hints.selectedSpeakerId)
    : undefined;
  const preselectedHall = hints?.selectedHallId
    ? halls.find((h) => h.id === hints.selectedHallId)
    : undefined;
  const preselectedSession = hints?.selectedSessionId
    ? sessions.find((s) => s.id === hints.selectedSessionId)
    : undefined;
  const preselectedVolunteer = hints?.selectedVolunteerId
    ? volunteers.find((v) => v.id === hints.selectedVolunteerId)
    : undefined;
  const preselectedVendor = hints?.selectedVendorId
    ? vendors.find((v) => v.id === hints.selectedVendorId)
    : undefined;

  const speakerMatch = preselectedSpeaker
    ? {
        resolved: [preselectedSpeaker],
        matchedCandidates: [
          {
            kind: 'speaker' as const,
            id: preselectedSpeaker.id,
            name: preselectedSpeaker.name,
            detail: `${preselectedSpeaker.sessionTitle} (${preselectedSpeaker.timeSlot} • ${preselectedSpeaker.stage})`,
            score: 1,
          },
        ],
        ambiguousCandidates: [],
        clarification: undefined,
      }
    : matchCategory({
        kind: 'speaker',
        items: speakers,
        getId: (s) => s.id,
        getName: (s) => s.name,
        getSearchableText: (s) => `${s.name} ${s.company} ${s.sessionTitle}`,
        getDetail: (s) => `${s.sessionTitle} (${s.timeSlot} • ${s.stage})`,
        explicitQueries: hints?.speakers || [],
        rawText,
        genericCategoryMentioned: /\b(speaker|keynote|presenter|panelist)\b/.test(lower),
        categoryLabel: 'speakers',
      });

  const hallMatch = preselectedHall
    ? {
        resolved: [preselectedHall],
        matchedCandidates: [
          {
            kind: 'hall' as const,
            id: preselectedHall.id,
            name: preselectedHall.name,
            detail: `${preselectedHall.zone} • Capacity ${preselectedHall.capacity} • ${preselectedHall.status}`,
            score: 1,
          },
        ],
        ambiguousCandidates: [],
        clarification: undefined,
      }
    : matchCategory({
        kind: 'hall',
        items: halls,
        getId: (h) => h.id,
        getName: (h) => h.name,
        getSearchableText: (h) => `${h.name} ${h.zone}`,
        getDetail: (h) => `${h.zone} • Capacity ${h.capacity} • ${h.status}`,
        explicitQueries: hints?.halls || [],
        rawText,
        genericCategoryMentioned: /\b(hall|auditorium|stage|room|arena)\b/.test(lower),
        categoryLabel: 'halls',
      });

  const sessionMatch = preselectedSession
    ? {
        resolved: [preselectedSession],
        matchedCandidates: [
          {
            kind: 'session' as const,
            id: preselectedSession.id,
            name: preselectedSession.title,
            detail: `${preselectedSession.time} • ${preselectedSession.stage} • ${preselectedSession.speaker}`,
            score: 1,
          },
        ],
        ambiguousCandidates: [],
        clarification: undefined,
      }
    : matchCategory({
        kind: 'session',
        items: sessions,
        getId: (s) => s.id,
        getName: (s) => s.title,
        getSearchableText: (s) => `${s.title} ${s.speaker} ${s.stage} ${s.track || ''}`,
        getDetail: (s) => `${s.time} • ${s.stage} • ${s.speaker}`,
        explicitQueries: hints?.sessions || [],
        rawText,
        genericCategoryMentioned: /\b(session|talk|workshop|panel|keynote|slot|agenda)\b/.test(lower),
        categoryLabel: 'sessions',
      });

  const volunteerMatch = preselectedVolunteer
    ? {
        resolved: [preselectedVolunteer],
        matchedCandidates: [
          {
            kind: 'volunteer' as const,
            id: preselectedVolunteer.id,
            name: preselectedVolunteer.name,
            detail: `${preselectedVolunteer.role} (${preselectedVolunteer.team}) • ${preselectedVolunteer.assignedHall} • ${preselectedVolunteer.availability}`,
            score: 1,
          },
        ],
        ambiguousCandidates: [],
        clarification: undefined,
      }
    : matchCategory({
        kind: 'volunteer',
        items: volunteers,
        getId: (v) => v.id,
        getName: (v) => v.name,
        getSearchableText: (v) => `${v.name} ${v.role} ${v.team} ${v.assignedHall}`,
        getDetail: (v) => `${v.role} (${v.team}) • ${v.assignedHall} • ${v.availability}`,
        explicitQueries: hints?.volunteers || [],
        rawText,
        genericCategoryMentioned: false,
        categoryLabel: 'volunteers',
      });

  const vendorMatch = preselectedVendor
    ? {
        resolved: [preselectedVendor],
        matchedCandidates: [
          {
            kind: 'vendor' as const,
            id: preselectedVendor.id,
            name: preselectedVendor.name,
            detail: `${preselectedVendor.serviceCategory} • ${preselectedVendor.assignedLocation} • ${preselectedVendor.deliveryStatus}`,
            score: 1,
          },
        ],
        ambiguousCandidates: [],
        clarification: undefined,
      }
    : matchCategory({
        kind: 'vendor',
        items: vendors,
        getId: (v) => v.id,
        getName: (v) => v.name,
        getSearchableText: (v) => `${v.name} ${v.serviceCategory} ${v.assignedLocation}`,
        getDetail: (v) => `${v.serviceCategory} • ${v.assignedLocation} • ${v.deliveryStatus}`,
        explicitQueries: hints?.vendors || [],
        rawText,
        genericCategoryMentioned: /\b(vendor|catering|caterer|wifi|projector vendor)\b/.test(lower),
        categoryLabel: 'vendors',
      });

  // Cross-link: if a speaker was uniquely resolved and no session was explicitly matched, link their agenda sessions
  let resolvedSessions = [...sessionMatch.resolved];
  if (resolvedSessions.length === 0 && speakerMatch.resolved.length > 0) {
    const spkIds = new Set(speakerMatch.resolved.map((s) => s.id));
    const spkNames = new Set(speakerMatch.resolved.map((s) => normalize(s.name)));
    resolvedSessions = sessions.filter(
      (ag) =>
        (ag.speakerId && spkIds.has(ag.speakerId)) ||
        spkNames.has(normalize(ag.speaker))
    );
  }

  // Cross-link: if a single session was uniquely resolved and no speaker was matched, link its speaker
  let resolvedSpeakers = [...speakerMatch.resolved];
  const crossLinkedSpeakerCandidates: EntityCandidate[] = [];
  if (resolvedSpeakers.length === 0 && resolvedSessions.length === 1) {
    const targetSession = resolvedSessions[0];
    const matchedSpk = speakers.find(
      (s) =>
        (targetSession.speakerId && s.id === targetSession.speakerId) ||
        normalize(s.name) === normalize(targetSession.speaker)
    );
    if (matchedSpk) {
      resolvedSpeakers = [matchedSpk];
      crossLinkedSpeakerCandidates.push({
        kind: 'speaker',
        id: matchedSpk.id,
        name: matchedSpk.name,
        detail: `${matchedSpk.sessionTitle} (${matchedSpk.timeSlot} • ${matchedSpk.stage})`,
        score: 0.9,
      });
    }
  }

  // Cross-link: if a session was resolved and no hall was resolved, link the session's hall
  let resolvedHalls = [...hallMatch.resolved];
  if (resolvedHalls.length === 0 && resolvedSessions.length > 0) {
    const sessionHallIds = new Set(resolvedSessions.map((s) => s.hallId).filter(Boolean));
    const sessionStages = new Set(resolvedSessions.map((s) => normalize(s.stage)));
    resolvedHalls = halls.filter(
      (h) => sessionHallIds.has(h.id) || sessionStages.has(normalize(h.name))
    );
  }

  const matchedEntities: EntityCandidate[] = [
    ...speakerMatch.matchedCandidates,
    ...crossLinkedSpeakerCandidates,
    ...hallMatch.matchedCandidates,
    ...sessionMatch.matchedCandidates,
    ...volunteerMatch.matchedCandidates,
    ...vendorMatch.matchedCandidates,
  ];

  // Deduplicate candidates
  const allAmbiguous = [
    ...speakerMatch.ambiguousCandidates,
    ...hallMatch.ambiguousCandidates,
    ...sessionMatch.ambiguousCandidates,
    ...volunteerMatch.ambiguousCandidates,
    ...vendorMatch.ambiguousCandidates,
  ];

  // Suppress generic category ambiguity when cross-linked entities uniquely resolved them
  const effectiveAmbiguous = allAmbiguous.filter((cand) => {
    if (cand.kind === 'hall' && resolvedHalls.length > 0) return false;
    if (cand.kind === 'speaker' && resolvedSpeakers.length > 0) return false;
    if (cand.kind === 'session' && resolvedSessions.length > 0) return false;
    return true;
  });

  const clarificationParts = [
    resolvedSpeakers.length === 0 ? speakerMatch.clarification : undefined,
    resolvedHalls.length === 0 ? hallMatch.clarification : undefined,
    resolvedSessions.length === 0 ? sessionMatch.clarification : undefined,
    volunteerMatch.clarification,
    vendorMatch.clarification,
  ].filter((c): c is string => Boolean(c));

  const ambiguous = effectiveAmbiguous.length > 0;
  const candidates = ambiguous ? effectiveAmbiguous : matchedEntities;

  return {
    matchedEntities,
    ambiguous,
    candidates,
    clarificationNeeded: ambiguous ? clarificationParts[0] : undefined,
    resolvedSpeakers,
    resolvedHalls,
    resolvedSessions,
    resolvedVolunteers: volunteerMatch.resolved,
    resolvedVendors: vendorMatch.resolved,
  };
}
