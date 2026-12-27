'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AgendaItem,
  EventFaq,
  EventHall,
  EventSpeaker,
  EventSponsor,
  IndicLanguageCode,
  Project,
  ProjectType,
} from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { useOptionalAuth } from '@/lib/auth';
import { evaluateHostLaunchChecklist } from '@/lib/selectors';
import {
  Badge,
  BadgeVariant,
  Button,
  Dialog,
  Input,
  Select,
  StatusIndicator,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Mic,
  MicOff,
  Plus,
  Radio,
  Rocket,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';

export interface EventOnboardingWizardProps {
  open?: boolean;
  onClose: () => void;
  onCompleted?: (project: Project) => void;
}

const STEPS = [
  { id: 1, label: 'Event Details' },
  { id: 2, label: 'Halls & Schedule' },
  { id: 3, label: 'Speakers' },
  { id: 4, label: 'FAQs & Facilities' },
  { id: 5, label: 'AI Stage Host' },
  { id: 6, label: 'Mic & Speaker Test' },
  { id: 7, label: 'Launch Checklist' },
] as const;

const LANGUAGE_OPTIONS: { value: IndicLanguageCode; label: string }[] = [
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { value: 'ta-IN', label: 'Tamil (தமிழ்)' },
  { value: 'te-IN', label: 'Telugu (తెలుగు)' },
  { value: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' },
  { value: 'bn-IN', label: 'Bengali (বাংলা)' },
  { value: 'mr-IN', label: 'Marathi (मराठी)' },
];

const VOICE_OPTIONS_BY_LANGUAGE: Record<
  IndicLanguageCode,
  { id: string; label: string }[]
> = {
  'en-IN': [
    { id: 'aditi_en_stories', label: 'Aditi — Vibrant Stage Host' },
    { id: 'shubh_en_narration', label: 'Shubh — Clear Narration' },
    { id: 'simran_en_conversation', label: 'Simran — Warm Conversational' },
    { id: 'dev_en_conversational', label: 'Dev — Confident Studio' },
  ],
  'hi-IN': [
    { id: 'simran_hi_conversation', label: 'Simran — Hindi Conversational' },
    { id: 'aayan_hi_conversational', label: 'Aayan — Hindi Warm Host' },
    { id: 'anand_hi_news', label: 'Anand — Hindi Formal Broadcast' },
  ],
  'ta-IN': [
    { id: 'gokul_ta_narration', label: 'Gokul — Tamil Narration' },
    { id: 'vijay_ta_narration', label: 'Vijay — Tamil Stage Host' },
  ],
  'te-IN': [
    { id: 'kavitha_te_conversation', label: 'Kavitha — Telugu Conversational' },
    { id: 'tarun_te_narration', label: 'Tarun — Telugu Narration' },
  ],
  'kn-IN': [
    { id: 'chaitra_kn_conversation', label: 'Chaitra — Kannada Conversational' },
    { id: 'suchitra_kn_narration', label: 'Suchitra — Kannada Narration' },
  ],
  'bn-IN': [
    { id: 'roopa_bn_conversational', label: 'Roopa — Bengali Conversational' },
    { id: 'bappa_bn_conversation', label: 'Bappa — Bengali Host' },
  ],
  'mr-IN': [
    { id: 'ishita_mr_conversational', label: 'Ishita — Marathi Conversational' },
    { id: 'soham_mr_narration', label: 'Soham — Marathi Narration' },
  ],
};

interface ImportFeedback {
  status: 'success' | 'warning' | 'error';
  summary: string;
  warnings: string[];
}

function slugifyTitle(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `event-${Date.now().toString(36)}`
  );
}

function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

const SAMPLE_JSON_TEMPLATE = {
  title: 'Indic Voice & AI Summit 2026',
  type: 'event',
  date: 'Dec 12 - 13, 2026',
  venue: 'Bengaluru International Exhibition Centre',
  address: '10th Mile, Tumkur Road, Bengaluru 562123',
  timings: '09:00 AM - 06:30 PM IST',
  description:
    'Two-day conference on multilingual voice agents, sovereign AI, and developer tooling.',
  facilities: {
    registrationLocation: 'Main North Lobby, Gate 2',
    cafeteriaLocation: 'Garden Pavilion, Level 1',
    helpDeskLocation: 'Central Atrium Concierge Booth',
    wifiSsid: 'IndicSummit_5G',
    wifiPassword: 'Voice2026',
    emergencyContact: '+91 80 4000 9112',
  },
  halls: [
    {
      name: 'Main Auditorium',
      capacity: 1200,
      zone: 'Hall 1 East',
      avEquipment: ['4K LED Wall', 'Line-Array PA', 'Wireless Lavalier Mics'],
      status: 'operational',
    },
    {
      name: 'Developer Arena',
      capacity: 400,
      zone: 'Hall 2 West',
      avEquipment: ['Dual Projectors', 'Handheld Q&A Mics'],
      status: 'operational',
    },
  ],
  sessions: [
    {
      day: 'Day 1',
      time: '09:30 AM',
      endTime: '10:15 AM',
      title: 'Opening Keynote: Sovereign Voice AI at Population Scale',
      speaker: 'Dr. Kavita Rao',
      stage: 'Main Auditorium',
      durationMinutes: 45,
      track: 'Keynote',
      status: 'upcoming',
    },
    {
      day: 'Day 1',
      time: '10:30 AM',
      endTime: '11:15 AM',
      title: 'Building Sub-300ms Multilingual Agents with Sarvam',
      speaker: 'Rohan Deshmukh',
      stage: 'Developer Arena',
      durationMinutes: 45,
      track: 'Engineering',
      status: 'upcoming',
    },
  ],
  speakers: [
    {
      name: 'Dr. Kavita Rao',
      title: 'Chief AI Scientist',
      company: 'Bhasha Labs',
      bio: 'Researcher leading open-weights Indic speech recognition and neural TTS.',
      email: 'kavita@bhashalabs.in',
      phone: '+91 98450 11223',
      sessionTitle: 'Opening Keynote: Sovereign Voice AI at Population Scale',
      timeSlot: 'Day 1 · 09:30 AM',
      stage: 'Main Auditorium',
      status: 'confirmed',
    },
    {
      name: 'Rohan Deshmukh',
      title: 'Principal Voice Architect',
      company: 'VoiceStack India',
      bio: 'Designs real-time telephony and stage-hosting pipelines.',
      email: 'rohan@voicestack.in',
      phone: '+91 98450 44556',
      sessionTitle: 'Building Sub-300ms Multilingual Agents with Sarvam',
      timeSlot: 'Day 1 · 10:30 AM',
      stage: 'Developer Arena',
      status: 'confirmed',
    },
  ],
  sponsors: [
    {
      name: 'Sarvam AI',
      tier: 'title',
      boothLocation: 'Atrium Booth A1',
      description: 'Official Indic Voice, STT & LLM Infrastructure Partner',
    },
    {
      name: 'CloudBharat',
      tier: 'gold',
      boothLocation: 'Hall 1 Booth B4',
      description: 'GPU Inference Cloud Partner',
    },
  ],
  faqs: [
    {
      question: 'Where do I collect my conference badge?',
      answer: 'Visit the Main North Lobby at Gate 2 starting 08:15 AM with your QR pass.',
      category: 'venue',
    },
    {
      question: 'What is the event Wi-Fi?',
      answer: 'Connect to IndicSummit_5G using password Voice2026.',
      category: 'wifi',
    },
  ],
  policies: [
    'Wear your event badge visibly inside all halls.',
    'Keep mobile phones on silent during keynote recordings.',
  ],
};

const SAMPLE_CSV_TEMPLATE = [
  'record_type,name_or_title,secondary,stage_or_booth,time_or_tier,end_time,day_or_category,email_or_capacity,phone_or_zone,status,notes_or_answer',
  'hall,Main Auditorium,4K LED Wall; Line-Array PA; Wireless Mics,Main Auditorium,,,operational,1200,Hall 1 East,operational,Main keynote auditorium',
  'hall,Developer Arena,Dual Projectors; Handheld Mics,Developer Arena,,,operational,400,Hall 2 West,operational,Technical workshops',
  'session,Opening Keynote: Sovereign Voice AI,Dr. Kavita Rao,Main Auditorium,09:30 AM,10:15 AM,Day 1,45,Keynote,upcoming,Opening address',
  'session,Low-Latency Multilingual Agents,Rohan Deshmukh,Developer Arena,10:30 AM,11:15 AM,Day 1,45,Engineering,upcoming,Live architecture demo',
  'speaker,Dr. Kavita Rao,Chief AI Scientist @ Bhasha Labs,Main Auditorium,Day 1 · 09:30 AM,Opening Keynote: Sovereign Voice AI,,kavita@bhashalabs.in,+91 98450 11223,confirmed,Pioneer in Indic speech synthesis',
  'speaker,Rohan Deshmukh,Principal Architect @ VoiceStack,Developer Arena,Day 1 · 10:30 AM,Low-Latency Multilingual Agents,,rohan@voicestack.in,+91 98450 44556,confirmed,Builds real-time voice pipelines',
  'sponsor,Sarvam AI,Official Indic Voice AI Partner,Atrium Booth A1,title,,,,,,,',
  'faq,Where is badge pickup?,,,venue,,,,,Main North Lobby Gate 2 starting 08:15 AM.,',
  'policy,Wear your event badge visibly across all conference halls.,,,,,,,,,',
].join('\n');

export function EventOnboardingWizard({
  open = true,
  onClose,
  onCompleted,
}: EventOnboardingWizardProps) {
  const {
    agents,
    sarvamSettings,
    createProject,
    saveSarvamSettings,
    setSelectedProjectId,
  } = useEchoFrame();
  const auth = useOptionalAuth();
  const { toast } = useToast();

  const [step, setStep] = useState<number>(1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 1: Event Details, Sponsors, Policies
  const [title, setTitle] = useState('');
  const [projectType, setProjectType] = useState<ProjectType>('event');
  const [date, setDate] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [eventTimings, setEventTimings] = useState('09:00 AM - 06:00 PM IST');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('Sarvam AI, Multilingual, Event OS');
  const [sponsors, setSponsors] = useState<EventSponsor[]>([]);
  const [policies, setPolicies] = useState<string[]>([
    'Carry your event badge inside all halls.',
  ]);

  // Sponsor draft
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorTier, setSponsorTier] = useState<EventSponsor['tier']>('gold');
  const [sponsorBooth, setSponsorBooth] = useState('');
  const [sponsorDesc, setSponsorDesc] = useState('');
  const [policyInput, setPolicyInput] = useState('');

  // Step 2: Halls & Sessions + Import
  const [halls, setHalls] = useState<EventHall[]>([
    {
      id: 'hall-onb-1',
      name: 'Main Auditorium',
      capacity: 500,
      zone: 'Main Wing',
      avEquipment: ['LED Wall', 'PA System', 'Wireless Mics'],
      status: 'operational',
    },
  ]);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null);

  // Hall draft
  const [hallName, setHallName] = useState('');
  const [hallCapacity, setHallCapacity] = useState('250');
  const [hallZone, setHallZone] = useState('');
  const [hallAv, setHallAv] = useState('Projector, PA System');

  // Session draft
  const [sessionDay, setSessionDay] = useState('Day 1');
  const [sessionTime, setSessionTime] = useState('10:00 AM');
  const [sessionEndTime, setSessionEndTime] = useState('10:45 AM');
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionSpeaker, setSessionSpeaker] = useState('');
  const [sessionStage, setSessionStage] = useState('Main Auditorium');
  const [sessionDuration, setSessionDuration] = useState('45');
  const [sessionTrack, setSessionTrack] = useState('Keynote');

  // Step 3: Speakers
  const [speakers, setSpeakers] = useState<EventSpeaker[]>([]);
  const [spkName, setSpkName] = useState('');
  const [spkTitle, setSpkTitle] = useState('');
  const [spkCompany, setSpkCompany] = useState('');
  const [spkBio, setSpkBio] = useState('');
  const [spkEmail, setSpkEmail] = useState('');
  const [spkPhone, setSpkPhone] = useState('');
  const [spkSession, setSpkSession] = useState('');
  const [spkTimeSlot, setSpkTimeSlot] = useState('Day 1 · 10:00 AM');
  const [spkStage, setSpkStage] = useState('Main Auditorium');
  const [spkStatus, setSpkStatus] = useState<EventSpeaker['status']>('confirmed');

  // Step 4: FAQs & Facilities
  const [registrationLocation, setRegistrationLocation] = useState('');
  const [cafeteriaLocation, setCafeteriaLocation] = useState('');
  const [helpDeskLocation, setHelpDeskLocation] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [faqs, setFaqs] = useState<EventFaq[]>([]);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqCategory, setFaqCategory] = useState<EventFaq['category']>('venue');

  // Step 5: AI Host Config
  const [hostLanguage, setHostLanguage] = useState<IndicLanguageCode>(
    sarvamSettings.defaultLanguage || 'en-IN'
  );
  const [hostVoiceId, setHostVoiceId] = useState<string>(
    sarvamSettings.defaultVoiceId || 'aditi_en_stories'
  );
  const [hostingNotes, setHostingNotes] = useState('');

  // Step 6: Mic & Speaker Test
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [hasMicrophone, setHasMicrophone] = useState(false);
  const [micTesting, setMicTesting] = useState(false);
  const [vuLevel, setVuLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [speakerTested, setSpeakerTested] = useState(false);

  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMicCheck = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicTesting(false);
    setVuLevel(0);
  };

  useEffect(() => {
    return () => {
      stopMicCheck();
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        setHasMicrophone(devices.some((d) => d.kind === 'audioinput'));
      })
      .catch(() => {});
  }, []);

  const handleLanguageChange = (nextLang: IndicLanguageCode) => {
    setHostLanguage(nextLang);
    const voices = VOICE_OPTIONS_BY_LANGUAGE[nextLang] || VOICE_OPTIONS_BY_LANGUAGE['en-IN'];
    if (voices.length > 0) {
      setHostVoiceId(voices[0].id);
    }
  };

  const handleDownloadTemplate = (format: 'json' | 'csv') => {
    const content =
      format === 'json'
        ? JSON.stringify(SAMPLE_JSON_TEMPLATE, null, 2)
        : SAMPLE_CSV_TEMPLATE;
    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `echoframe-event-template.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({
      title: `Sample ${format.toUpperCase()} downloaded`,
      description: 'Edit the template and upload it below to populate your event.',
      variant: 'info',
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const raw = await file.text();
      const warnings: string[] = [];
      const importedHalls: EventHall[] = [];
      let importedAgenda: AgendaItem[] = [];
      const importedSpeakers: EventSpeaker[] = [];
      const importedFaqs: EventFaq[] = [];
      const importedSponsors: EventSponsor[] = [];
      let importedPolicies: string[] = [];

      const isJson =
        file.name.toLowerCase().endsWith('.json') || raw.trim().startsWith('{') || raw.trim().startsWith('[');

      if (isJson) {
        const parsed = JSON.parse(raw) as Record<string, unknown> | unknown[];
        if (Array.isArray(parsed)) {
          parsed.forEach((item, idx) => {
            if (!item || typeof item !== 'object') {
              warnings.push(`Row ${idx + 1}: ignored non-object entry.`);
              return;
            }
            const rec = item as Record<string, unknown>;
            const rowTitle = String(rec.title || rec.sessionTitle || '').trim();
            if (!rowTitle) {
              warnings.push(`Item ${idx + 1}: missing session title.`);
              return;
            }
            importedAgenda.push({
              id: `ag-imp-${Date.now()}-${idx}`,
              time: String(rec.time || rec.startTime || '10:00 AM'),
              endTime: rec.endTime ? String(rec.endTime) : undefined,
              day: rec.day ? String(rec.day) : 'Day 1',
              title: rowTitle,
              speaker: String(rec.speaker || 'TBA'),
              stage: String(rec.stage || rec.hall || 'Main Auditorium'),
              status: 'upcoming',
              durationMinutes: Number(rec.durationMinutes || rec.duration || 45) || 45,
              track: rec.track ? String(rec.track) : undefined,
            });
          });
        } else if (parsed && typeof parsed === 'object') {
          if (typeof parsed.title === 'string' && !title.trim()) setTitle(parsed.title);
          if (typeof parsed.name === 'string' && !title.trim()) setTitle(parsed.name);
          if (typeof parsed.date === 'string' && !date.trim()) setDate(parsed.date);
          if (typeof parsed.venue === 'string' && !venueName.trim()) setVenueName(parsed.venue);
          if (typeof parsed.locationOrPlatform === 'string' && !venueName.trim()) {
            setVenueName(parsed.locationOrPlatform);
          }
          if (typeof parsed.address === 'string' && !venueAddress.trim()) {
            setVenueAddress(parsed.address);
          }
          if (typeof parsed.timings === 'string') setEventTimings(parsed.timings);
          if (typeof parsed.description === 'string' && !description.trim()) {
            setDescription(parsed.description);
          }

          const facilities = parsed.facilities as Record<string, unknown> | undefined;
          if (facilities && typeof facilities === 'object') {
            if (typeof facilities.registrationLocation === 'string') {
              setRegistrationLocation(facilities.registrationLocation);
            }
            if (typeof facilities.cafeteriaLocation === 'string') {
              setCafeteriaLocation(facilities.cafeteriaLocation);
            }
            if (typeof facilities.helpDeskLocation === 'string') {
              setHelpDeskLocation(facilities.helpDeskLocation);
            }
            if (typeof facilities.wifiSsid === 'string') setWifiSsid(facilities.wifiSsid);
            if (typeof facilities.wifiPassword === 'string') {
              setWifiPassword(facilities.wifiPassword);
            }
            if (typeof facilities.emergencyContact === 'string') {
              setEmergencyContact(facilities.emergencyContact);
            }
          }

          if (Array.isArray(parsed.halls)) {
            parsed.halls.forEach((rawHall, idx) => {
              if (!rawHall || typeof rawHall !== 'object') return;
              const h = rawHall as Record<string, unknown>;
              const name = String(h.name || '').trim();
              if (!name) {
                warnings.push(`Hall ${idx + 1}: missing name.`);
                return;
              }
              const av = Array.isArray(h.avEquipment)
                ? h.avEquipment.map(String)
                : String(h.avEquipment || 'PA System')
                    .split(/[;,]/)
                    .map((s) => s.trim())
                    .filter(Boolean);
              importedHalls.push({
                id: `hall-imp-${Date.now()}-${idx}`,
                name,
                capacity: Number(h.capacity || 200) || 200,
                zone: String(h.zone || 'Main Venue'),
                avEquipment: av.length > 0 ? av : ['PA System'],
                status:
                  h.status === 'issue' || h.status === 'maintenance' || h.status === 'standby'
                    ? h.status
                    : 'operational',
              });
            });
          }

          const rawSessions = Array.isArray(parsed.sessions)
            ? parsed.sessions
            : Array.isArray(parsed.agenda)
            ? parsed.agenda
            : [];
          rawSessions.forEach((rawSession, idx) => {
            if (!rawSession || typeof rawSession !== 'object') return;
            const s = rawSession as Record<string, unknown>;
            const sTitle = String(s.title || '').trim();
            if (!sTitle) {
              warnings.push(`Session ${idx + 1}: missing title.`);
              return;
            }
            importedAgenda.push({
              id: `ag-imp-${Date.now()}-${idx}`,
              time: String(s.time || s.startTime || '10:00 AM'),
              endTime: s.endTime ? String(s.endTime) : undefined,
              day: s.day ? String(s.day) : 'Day 1',
              title: sTitle,
              speaker: String(s.speaker || 'TBA'),
              stage: String(s.stage || s.hall || importedHalls[0]?.name || 'Main Auditorium'),
              status:
                s.status === 'live' ||
                s.status === 'completed' ||
                s.status === 'delayed' ||
                s.status === 'cancelled'
                  ? s.status
                  : 'upcoming',
              durationMinutes: Number(s.durationMinutes || s.duration || 45) || 45,
              track: s.track ? String(s.track) : undefined,
              description: s.description ? String(s.description) : undefined,
            });
          });

          if (Array.isArray(parsed.speakers)) {
            parsed.speakers.forEach((rawSpk, idx) => {
              if (!rawSpk || typeof rawSpk !== 'object') return;
              const sp = rawSpk as Record<string, unknown>;
              const name = String(sp.name || '').trim();
              if (!name) {
                warnings.push(`Speaker ${idx + 1}: missing name.`);
                return;
              }
              const validStatus =
                sp.status === 'confirmed' ||
                sp.status === 'pending' ||
                sp.status === 'delayed' ||
                sp.status === 'unavailable' ||
                sp.status === 'declined'
                  ? sp.status
                  : 'confirmed';
              importedSpeakers.push({
                id: `spk-imp-${Date.now()}-${idx}`,
                name,
                title: String(sp.title || 'Speaker'),
                company: String(sp.company || 'Independent'),
                bio: sp.bio ? String(sp.bio) : undefined,
                email: String(sp.email || ''),
                phone: String(sp.phone || ''),
                sessionTitle: String(sp.sessionTitle || sp.session || 'Keynote Session'),
                timeSlot: String(sp.timeSlot || 'Day 1 · 10:00 AM'),
                stage: String(sp.stage || sp.hall || importedHalls[0]?.name || 'Main Auditorium'),
                status: validStatus,
              });
            });
          }

          if (Array.isArray(parsed.faqs)) {
            parsed.faqs.forEach((rawFaq, idx) => {
              if (!rawFaq || typeof rawFaq !== 'object') return;
              const f = rawFaq as Record<string, unknown>;
              const q = String(f.question || '').trim();
              const a = String(f.answer || '').trim();
              if (!q || !a) {
                warnings.push(`FAQ ${idx + 1}: requires both question and answer.`);
                return;
              }
              const cat =
                f.category === 'schedule' ||
                f.category === 'wifi' ||
                f.category === 'venue' ||
                f.category === 'rules' ||
                f.category === 'mentors' ||
                f.category === 'food'
                  ? f.category
                  : 'venue';
              importedFaqs.push({ question: q, answer: a, category: cat });
            });
          }

          if (Array.isArray(parsed.sponsors)) {
            parsed.sponsors.forEach((rawSponsor, idx) => {
              if (!rawSponsor || typeof rawSponsor !== 'object') return;
              const sp = rawSponsor as Record<string, unknown>;
              const name = String(sp.name || '').trim();
              if (!name) {
                warnings.push(`Sponsor ${idx + 1}: missing name.`);
                return;
              }
              const tier =
                sp.tier === 'title' ||
                sp.tier === 'platinum' ||
                sp.tier === 'gold' ||
                sp.tier === 'partner' ||
                sp.tier === 'community'
                  ? sp.tier
                  : 'partner';
              importedSponsors.push({
                id: `spon-imp-${Date.now()}-${idx}`,
                name,
                tier,
                boothLocation: sp.boothLocation ? String(sp.boothLocation) : undefined,
                description: sp.description ? String(sp.description) : undefined,
              });
            });
          }

          if (Array.isArray(parsed.policies)) {
            importedPolicies = parsed.policies
              .map((p) => String(p).trim())
              .filter(Boolean);
          }
        }
      } else {
        // CSV Parser
        const rows = parseCsvRows(raw);
        if (rows.length < 2) {
          setImportFeedback({
            status: 'error',
            summary: 'CSV file needs a header row and at least one data row.',
            warnings: [],
          });
          return;
        }

        const headers = rows[0].map(normalizeHeader);
        const colIdx = (aliases: string[]): number =>
          headers.findIndex((h) => aliases.includes(h));

        const recordTypeIdx = colIdx(['record_type', 'recordtype', 'kind', 'entity']);

        for (let r = 1; r < rows.length; r++) {
          const cells = rows[r];
          const get = (aliases: string[]): string => {
            const idx = colIdx(aliases);
            return idx >= 0 ? (cells[idx] || '').trim() : '';
          };

          const rawType = recordTypeIdx >= 0 ? (cells[recordTypeIdx] || '').toLowerCase() : 'session';

          if (rawType === 'hall') {
            const name = get(['name_or_title', 'name', 'hall', 'stage']);
            if (!name) {
              warnings.push(`Line ${r + 1}: Hall row missing name.`);
              continue;
            }
            const avRaw = get(['secondary', 'av', 'av_equipment']);
            importedHalls.push({
              id: `hall-csv-${Date.now()}-${r}`,
              name,
              capacity: Number(get(['email_or_capacity', 'capacity'])) || 200,
              zone: get(['phone_or_zone', 'zone']) || 'Main Venue',
              avEquipment: avRaw
                ? avRaw.split(/[;|]/).map((s) => s.trim()).filter(Boolean)
                : ['PA System'],
              status: 'operational',
            });
          } else if (rawType === 'speaker') {
            const name = get(['name_or_title', 'name', 'speaker']);
            if (!name) {
              warnings.push(`Line ${r + 1}: Speaker row missing name.`);
              continue;
            }
            const secondary = get(['secondary', 'title', 'role']);
            const [rolePart, companyPart] = secondary.includes('@')
              ? secondary.split('@').map((s) => s.trim())
              : [secondary || 'Speaker', get(['company']) || 'Guest Organization'];
            importedSpeakers.push({
              id: `spk-csv-${Date.now()}-${r}`,
              name,
              title: rolePart || 'Speaker',
              company: companyPart || 'Independent',
              bio: get(['notes_or_answer', 'bio']) || undefined,
              email: get(['email_or_capacity', 'email']),
              phone: get(['phone_or_zone', 'phone']),
              sessionTitle: get(['end_time', 'session', 'session_title']) || 'Conference Talk',
              timeSlot: get(['time_or_tier', 'time_slot', 'time']) || 'Day 1 · 10:00 AM',
              stage: get(['stage_or_booth', 'stage', 'hall']) || 'Main Auditorium',
              status:
                get(['status']).toLowerCase() === 'pending'
                  ? 'pending'
                  : get(['status']).toLowerCase() === 'delayed'
                  ? 'delayed'
                  : 'confirmed',
            });
          } else if (rawType === 'faq') {
            const question = get(['name_or_title', 'question']);
            const answer = get(['notes_or_answer', 'answer', 'status']);
            if (!question || !answer) {
              warnings.push(`Line ${r + 1}: FAQ row needs question and answer.`);
              continue;
            }
            const cat = get(['day_or_category', 'category']).toLowerCase();
            importedFaqs.push({
              question,
              answer,
              category:
                cat === 'schedule' ||
                cat === 'wifi' ||
                cat === 'venue' ||
                cat === 'rules' ||
                cat === 'mentors' ||
                cat === 'food'
                  ? cat
                  : 'venue',
            });
          } else if (rawType === 'sponsor') {
            const name = get(['name_or_title', 'name', 'sponsor']);
            if (!name) {
              warnings.push(`Line ${r + 1}: Sponsor row missing name.`);
              continue;
            }
            const tierRaw = get(['time_or_tier', 'tier']).toLowerCase();
            importedSponsors.push({
              id: `spon-csv-${Date.now()}-${r}`,
              name,
              tier:
                tierRaw === 'title' ||
                tierRaw === 'platinum' ||
                tierRaw === 'gold' ||
                tierRaw === 'partner' ||
                tierRaw === 'community'
                  ? tierRaw
                  : 'partner',
              boothLocation: get(['stage_or_booth', 'booth', 'booth_location']) || undefined,
              description: get(['secondary', 'description']) || undefined,
            });
          } else if (rawType === 'policy') {
            const policyText = get(['name_or_title', 'policy', 'text']);
            if (policyText) importedPolicies.push(policyText);
          } else {
            // Session row (either record_type === 'session' or generic schedule CSV)
            const sTitle = get(['name_or_title', 'title', 'session', 'session_title']);
            if (!sTitle) {
              warnings.push(`Line ${r + 1}: Session row missing title.`);
              continue;
            }
            const stage = get(['stage_or_booth', 'stage', 'hall']) || 'Main Auditorium';
            const speaker = get(['secondary', 'speaker']) || 'TBA';
            importedAgenda.push({
              id: `ag-csv-${Date.now()}-${r}`,
              time: get(['time_or_tier', 'time', 'start_time']) || '10:00 AM',
              endTime: get(['end_time', 'endtime']) || undefined,
              day: get(['day_or_category', 'day']) || 'Day 1',
              title: sTitle,
              speaker,
              stage,
              status: 'upcoming',
              durationMinutes: Number(get(['email_or_capacity', 'duration', 'duration_minutes'])) || 45,
              track: get(['phone_or_zone', 'track']) || undefined,
            });
          }
        }
      }

      // Auto-extract halls referenced by imported sessions if halls weren't explicitly imported
      const existingHallNames = new Set(importedHalls.map((h) => h.name.toLowerCase()));
      for (const session of importedAgenda) {
        if (session.stage && !existingHallNames.has(session.stage.toLowerCase())) {
          existingHallNames.add(session.stage.toLowerCase());
          importedHalls.push({
            id: `hall-auto-${Date.now()}-${importedHalls.length}`,
            name: session.stage,
            capacity: 300,
            zone: 'Main Venue',
            avEquipment: ['PA System', 'Display'],
            status: 'operational',
          });
        }
      }

      // Auto-extract speakers from sessions if no explicit speaker rows were provided
      if (importedSpeakers.length === 0 && importedAgenda.length > 0) {
        const seenSpeakers = new Set<string>();
        importedAgenda.forEach((s, idx) => {
          const clean = s.speaker.trim();
          if (clean && clean !== 'TBA' && !seenSpeakers.has(clean.toLowerCase())) {
            seenSpeakers.add(clean.toLowerCase());
            importedSpeakers.push({
              id: `spk-auto-${Date.now()}-${idx}`,
              name: clean,
              title: 'Featured Speaker',
              company: 'Guest Speaker',
              email: '',
              phone: '',
              sessionTitle: s.title,
              timeSlot: `${s.day || 'Day 1'} · ${s.time}`,
              stage: s.stage,
              status: 'confirmed',
            });
          }
        });
      }

      // Link hallId on agenda
      const hallMap = new Map(importedHalls.map((h) => [h.name.toLowerCase(), h.id]));
      importedAgenda = importedAgenda.map((item) => ({
        ...item,
        hallId: hallMap.get(item.stage.toLowerCase()) || item.hallId,
      }));

      if (importedHalls.length > 0) setHalls(importedHalls);
      if (importedAgenda.length > 0) setAgenda(importedAgenda);
      if (importedSpeakers.length > 0) setSpeakers(importedSpeakers);
      if (importedFaqs.length > 0) setFaqs(importedFaqs);
      if (importedSponsors.length > 0) setSponsors(importedSponsors);
      if (importedPolicies.length > 0) setPolicies(importedPolicies);

      if (importedHalls[0]?.name) {
        setSessionStage(importedHalls[0].name);
        setSpkStage(importedHalls[0].name);
      }

      const totalImported =
        importedHalls.length +
        importedAgenda.length +
        importedSpeakers.length +
        importedFaqs.length +
        importedSponsors.length +
        importedPolicies.length;

      if (totalImported === 0) {
        setImportFeedback({
          status: 'error',
          summary: 'No valid event records found in this file.',
          warnings,
        });
        return;
      }

      const summary = `Imported ${importedHalls.length} hall(s), ${importedAgenda.length} session(s), ${importedSpeakers.length} speaker(s), ${importedFaqs.length} FAQ(s), ${importedSponsors.length} sponsor(s).`;
      setImportFeedback({
        status: warnings.length > 0 ? 'warning' : 'success',
        summary,
        warnings,
      });
      toast({
        title: 'Event data imported',
        description: summary,
        variant: warnings.length > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      setImportFeedback({
        status: 'error',
        summary:
          err instanceof Error
            ? `Failed to parse file: ${err.message}`
            : 'Invalid JSON or CSV file.',
        warnings: [],
      });
    }
  };

  // Add item handlers
  const handleAddSponsor = () => {
    if (!sponsorName.trim()) return;
    setSponsors((prev) => [
      ...prev,
      {
        id: `spon-${Date.now().toString(36)}`,
        name: sponsorName.trim(),
        tier: sponsorTier,
        boothLocation: sponsorBooth.trim() || undefined,
        description: sponsorDesc.trim() || undefined,
      },
    ]);
    setSponsorName('');
    setSponsorBooth('');
    setSponsorDesc('');
  };

  const handleAddPolicy = () => {
    if (!policyInput.trim()) return;
    setPolicies((prev) => [...prev, policyInput.trim()]);
    setPolicyInput('');
  };

  const handleAddHall = () => {
    if (!hallName.trim()) return;
    const nextHall: EventHall = {
      id: `hall-${Date.now().toString(36)}`,
      name: hallName.trim(),
      capacity: Math.max(10, Number(hallCapacity) || 200),
      zone: hallZone.trim() || 'Main Venue',
      avEquipment: hallAv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      status: 'operational',
    };
    setHalls((prev) => [...prev, nextHall]);
    setSessionStage(nextHall.name);
    setSpkStage(nextHall.name);
    setHallName('');
    setHallZone('');
  };

  const handleAddSession = () => {
    if (!sessionTitle.trim()) return;
    const matchedHall = halls.find((h) => h.name === sessionStage);
    setAgenda((prev) => [
      ...prev,
      {
        id: `ag-${Date.now().toString(36)}`,
        day: sessionDay.trim() || 'Day 1',
        time: sessionTime.trim() || '10:00 AM',
        endTime: sessionEndTime.trim() || undefined,
        title: sessionTitle.trim(),
        speaker: sessionSpeaker.trim() || 'TBA',
        stage: sessionStage || halls[0]?.name || 'Main Auditorium',
        hallId: matchedHall?.id,
        status: 'upcoming',
        durationMinutes: Math.max(10, Number(sessionDuration) || 45),
        track: sessionTrack.trim() || undefined,
      },
    ]);
    setSessionTitle('');
    setSessionSpeaker('');
  };

  const handleAddSpeaker = () => {
    if (!spkName.trim()) return;
    setSpeakers((prev) => [
      ...prev,
      {
        id: `spk-${Date.now().toString(36)}`,
        name: spkName.trim(),
        title: spkTitle.trim() || 'Speaker',
        company: spkCompany.trim() || 'Independent',
        bio: spkBio.trim() || undefined,
        email: spkEmail.trim(),
        phone: spkPhone.trim(),
        sessionTitle: spkSession.trim() || agenda[0]?.title || 'Featured Session',
        timeSlot: spkTimeSlot.trim() || 'Day 1 · 10:00 AM',
        stage: spkStage || halls[0]?.name || 'Main Auditorium',
        status: spkStatus,
      },
    ]);
    setSpkName('');
    setSpkTitle('');
    setSpkCompany('');
    setSpkBio('');
    setSpkEmail('');
    setSpkPhone('');
    setSpkSession('');
  };

  const handleAddFaq = () => {
    if (!faqQuestion.trim() || !faqAnswer.trim()) return;
    setFaqs((prev) => [
      ...prev,
      {
        question: faqQuestion.trim(),
        answer: faqAnswer.trim(),
        category: faqCategory,
      },
    ]);
    setFaqQuestion('');
    setFaqAnswer('');
  };

  // Step 6: Audio Test handlers
  const handleStartMicTest = async () => {
    if (micTesting) {
      stopMicCheck();
      return;
    }
    setMicError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone API is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current = stream;
      setMicPermission('granted');
      setHasMicrophone(true);
      setMicTesting(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const updateVu = () => {
        if (!micStreamRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const val = (data[i] - 128) / 128;
          sum += val * val;
        }
        const rms = Math.sqrt(sum / data.length);
        setVuLevel(Math.min(100, Math.round(rms * 280)));
        rafRef.current = requestAnimationFrame(updateVu);
      };
      updateVu();
    } catch (err) {
      setMicPermission('denied');
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. You can still launch and use typed stage cues.'
      );
    }
  };

  const handleRunSpeakerChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      playTone(523.25, now, 0.22); // C5
      playTone(659.25, now + 0.18, 0.32); // E5
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 800);

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          `${title.trim() || 'EchoFrame'} audio check complete. Speaker output ready.`
        );
        utter.lang = hostLanguage;
        window.speechSynthesis.speak(utter);
      }

      setSpeakerTested(true);
      toast({
        title: 'Speaker test chime played',
        description: 'Audio output verified for stage announcements.',
        variant: 'success',
      });
    } catch {
      toast({
        title: 'Web Audio blocked',
        description: 'Unmute browser audio or interact with the page and try again.',
        variant: 'warning',
      });
    }
  };

  // Preview project for Step 7 Launch Checklist
  const previewProject = useMemo<Project>(() => {
    const mergedPolicies = hostingNotes.trim()
      ? [...policies, `AI Stage Host Note: ${hostingNotes.trim()}`]
      : policies;
    return {
      id: 'preview-onboarding',
      ownerId: auth?.user?.id,
      type: projectType,
      title: title.trim(),
      description: description.trim(),
      date: date.trim() || 'TBD',
      locationOrPlatform: venueName.trim() || 'TBD',
      status: 'planning',
      lifecycleStatus: 'Preparing',
      assignedAgentIds: agents
        .filter((a) => a.domain === projectType || a.domain === 'shared')
        .map((a) => a.id),
      metrics: {
        progressPercent: 25,
        tasksTotal: 1,
        tasksCompleted: 0,
        speakersOrGuestsCount: speakers.length,
        registeredAttendeesCount: 0,
        callsMadeCount: 0,
      },
      halls,
      speakers,
      agenda,
      venueDetails: {
        venueName: venueName.trim() || 'TBD',
        address: venueAddress.trim() || venueName.trim() || 'TBD',
        wifiSsid: wifiSsid.trim(),
        wifiPassword: wifiPassword.trim() || undefined,
        emergencyContact: emergencyContact.trim() || undefined,
        registrationLocation: registrationLocation.trim() || undefined,
        cafeteriaLocation: cafeteriaLocation.trim() || undefined,
        helpDeskLocation: helpDeskLocation.trim() || undefined,
        eventTimings: eventTimings.trim() || undefined,
        rules: mergedPolicies,
      },
      faqs,
      sponsors,
      policies: mergedPolicies,
      tags: tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
  }, [
    auth?.user?.id,
    projectType,
    title,
    description,
    date,
    venueName,
    venueAddress,
    agents,
    speakers,
    halls,
    agenda,
    wifiSsid,
    wifiPassword,
    emergencyContact,
    registrationLocation,
    cafeteriaLocation,
    helpDeskLocation,
    eventTimings,
    policies,
    hostingNotes,
    faqs,
    sponsors,
    tagsInput,
  ]);

  const checklist = useMemo(
    () =>
      evaluateHostLaunchChecklist({
        project: previewProject,
        micPermission,
        hasMicrophone,
        speakerTested,
        sarvamConfigured: Boolean(sarvamSettings.apiKey?.trim()),
      }),
    [previewProject, micPermission, hasMicrophone, speakerTested, sarvamSettings.apiKey]
  );

  const handleLaunchWorkspace = () => {
    if (!title.trim()) {
      setStep(1);
      toast({
        title: 'Event name required',
        description: 'Enter an event title in Step 1 before launching.',
        variant: 'danger',
      });
      return;
    }

    stopMicCheck();
    saveSarvamSettings({
      defaultLanguage: hostLanguage,
      defaultVoiceId: hostVoiceId,
    });

    const created = createProject({
      ...previewProject,
      ownerId: auth?.user?.id || 'demo-organizer',
      isDemo: Boolean(auth?.user?.isDemo),
      publicSlug: slugifyTitle(title),
      status: 'active',
      lifecycleStatus: 'Preparing',
    });

    setSelectedProjectId(created.id);
    toast({
      title: 'Event workspace launched',
      description: `${created.title} is ready with ${agenda.length} session(s) and ${speakers.length} speaker(s).`,
      variant: 'success',
    });
    onCompleted?.(created);
    onClose();
  };

  const stepJumpMap: Record<string, number> = {
    'event-info': 1,
    schedule: 2,
    speakers: 3,
    'audio-permissions': 6,
    microphone: 6,
    'audio-output': 6,
    'sarvam-config': 5,
    'event-context': 4,
  };

  const currentVoices =
    VOICE_OPTIONS_BY_LANGUAGE[hostLanguage] || VOICE_OPTIONS_BY_LANGUAGE['en-IN'];

  return (
    <Dialog
      open={open}
      onClose={() => {
        stopMicCheck();
        onClose();
      }}
      size="xl"
      title="Guided Event Onboarding & CSV/JSON Import"
      description="Configure event details, import schedules or speakers, verify audio hardware, and launch your workspace."
      footer={
        <div className="flex w-full items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={step === 1}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Previous
            </Button>
            <span className="text-xs font-medium" style={{ color: 'var(--text-tertiary)' }}>
              Step {step} of {STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                stopMicCheck();
                onClose();
              }}
            >
              Cancel
            </Button>
            {step < STEPS.length ? (
              <Button
                variant="primary"
                size="sm"
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
              >
                Next: {STEPS[step]?.label}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Rocket className="h-3.5 w-3.5" />}
                onClick={handleLaunchWorkspace}
              >
                Launch Workspace
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Stepper Bar */}
        <nav aria-label="Onboarding steps" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
          {STEPS.map((item) => {
            const isCurrent = step === item.id;
            const isDone = step > item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id)}
                className="rounded-[8px] px-2.5 py-2 text-left transition-default cursor-pointer"
                style={{
                  background: isCurrent
                    ? 'var(--accent-subtle)'
                    : isDone
                    ? 'var(--status-success-bg)'
                    : 'var(--bg-surface-0)',
                  border: `1px solid ${
                    isCurrent
                      ? 'var(--accent-border)'
                      : isDone
                      ? 'var(--status-success-border)'
                      : 'var(--border-subtle)'
                  }`,
                }}
              >
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{
                    color: isCurrent
                      ? 'var(--accent)'
                      : isDone
                      ? 'var(--status-success)'
                      : 'var(--text-tertiary)',
                  }}
                >
                  Step {item.id}
                </div>
                <div
                  className="text-xs font-semibold truncate mt-0.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item.label}
                </div>
              </button>
            );
          })}
        </nav>

        {/* STEP 1: Event Details */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Event Name"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Think for Bharat AI Summit 2026"
              />
              <Select
                label="Production Type"
                value={projectType}
                onChange={(e) => setProjectType(e.target.value as ProjectType)}
              >
                <option value="event">Conference / Hackathon / Live Event</option>
                <option value="podcast">Podcast / Live Show</option>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Event Date(s)"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="e.g. Nov 20 - 21, 2026"
              />
              <Input
                label="Venue Name & City"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. Bharat Mandapam, New Delhi"
              />
              <Input
                label="Daily Timings"
                value={eventTimings}
                onChange={(e) => setEventTimings(e.target.value)}
                placeholder="09:00 AM - 06:00 PM IST"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Venue Street Address"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Pragati Maidan, New Delhi 110001"
              />
              <Input
                label="Tags (comma-separated)"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Sarvam AI, Multilingual, Summit"
              />
            </div>

            <Textarea
              label="Event Description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize the event mission, tracks, and audience..."
            />

            {/* Sponsors Builder */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Sponsors ({sponsors.length})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <Input
                  placeholder="Sponsor name"
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                />
                <Select
                  value={sponsorTier}
                  onChange={(e) => setSponsorTier(e.target.value as EventSponsor['tier'])}
                >
                  <option value="title">Title</option>
                  <option value="platinum">Platinum</option>
                  <option value="gold">Gold</option>
                  <option value="partner">Partner</option>
                  <option value="community">Community</option>
                </Select>
                <Input
                  placeholder="Booth location"
                  value={sponsorBooth}
                  onChange={(e) => setSponsorBooth(e.target.value)}
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddSponsor}
                >
                  Add Sponsor
                </Button>
              </div>
              <Input
                placeholder="Sponsor description (optional)"
                value={sponsorDesc}
                onChange={(e) => setSponsorDesc(e.target.value)}
              />

              {sponsors.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {sponsors.map((sp) => (
                    <div
                      key={sp.id}
                      className="inline-flex items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-xs"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border: '1px solid var(--border-default)',
                      }}
                    >
                      <Badge variant="accent" size="sm" className="uppercase">
                        {sp.tier}
                      </Badge>
                      <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {sp.name}
                      </span>
                      {sp.boothLocation && (
                        <span style={{ color: 'var(--text-tertiary)' }}>· {sp.boothLocation}</span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setSponsors((prev) => prev.filter((item) => item.id !== sp.id))
                        }
                        aria-label={`Remove ${sp.name}`}
                        className="cursor-pointer hover:opacity-80"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Policies Builder */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span className="text-xs font-semibold block" style={{ color: 'var(--text-primary)' }}>
                Attendee Policies &amp; Rules ({policies.length})
              </span>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Add an event policy or rule..."
                  value={policyInput}
                  onChange={(e) => setPolicyInput(e.target.value)}
                  containerClassName="flex-1"
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddPolicy}
                >
                  Add Policy
                </Button>
              </div>
              {policies.length > 0 && (
                <div className="space-y-1.5">
                  {policies.map((pol, idx) => (
                    <div
                      key={`${pol}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-xs"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span style={{ color: 'var(--text-secondary)' }}>{pol}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPolicies((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove policy"
                        className="cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: Halls & Sessions + CSV/JSON Import */}
        {step === 2 && (
          <div className="space-y-4">
            {/* CSV/JSON Import Card */}
            <div
              className="rounded-[10px] p-4 space-y-3"
              style={{
                background: 'var(--accent-subtle)',
                border: '1px solid var(--accent-border)',
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <FileSpreadsheet className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <span>Bulk Import from CSV or JSON</span>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Upload a JSON event bundle or CSV sheet to auto-populate halls, sessions,
                    speakers, FAQs, sponsors, and policies.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => handleDownloadTemplate('json')}
                  >
                    Sample JSON
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => handleDownloadTemplate('csv')}
                  >
                    Sample CSV
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Upload className="h-3.5 w-3.5" />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Upload CSV / JSON
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                    aria-label="Import event data from JSON or CSV"
                  />
                </div>
              </div>

              {importFeedback && (
                <div
                  role="status"
                  className="rounded-[8px] p-3 text-xs space-y-1"
                  style={{
                    background:
                      importFeedback.status === 'error'
                        ? 'var(--status-danger-bg)'
                        : importFeedback.status === 'warning'
                        ? 'var(--status-warning-bg)'
                        : 'var(--status-success-bg)',
                    border: `1px solid ${
                      importFeedback.status === 'error'
                        ? 'var(--status-danger-border)'
                        : importFeedback.status === 'warning'
                        ? 'var(--status-warning-border)'
                        : 'var(--status-success-border)'
                    }`,
                    color: 'var(--text-primary)',
                  }}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    {importFeedback.status === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5" style={{ color: 'var(--status-danger)' }} />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                    )}
                    <span>{importFeedback.summary}</span>
                  </div>
                  {importFeedback.warnings.length > 0 && (
                    <ul className="list-disc list-inside text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {importFeedback.warnings.slice(0, 5).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Halls Section */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Building2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Halls &amp; Stages ({halls.length})</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <Input
                  placeholder="Hall name"
                  value={hallName}
                  onChange={(e) => setHallName(e.target.value)}
                />
                <Input
                  placeholder="Capacity"
                  type="number"
                  value={hallCapacity}
                  onChange={(e) => setHallCapacity(e.target.value)}
                />
                <Input
                  placeholder="Zone / Floor"
                  value={hallZone}
                  onChange={(e) => setHallZone(e.target.value)}
                />
                <Input
                  placeholder="AV equipment (comma)"
                  value={hallAv}
                  onChange={(e) => setHallAv(e.target.value)}
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddHall}
                >
                  Add Hall
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {halls.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-[8px] p-2.5 flex items-center justify-between gap-2 text-xs"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {h.name}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {h.zone} · Cap {h.capacity} · {h.avEquipment.join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHalls((prev) => prev.filter((item) => item.id !== h.id))}
                      aria-label={`Remove ${h.name}`}
                      className="cursor-pointer flex-shrink-0"
                      style={{ color: 'var(--status-danger)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Sessions Section */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Clock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Run-of-Show Sessions ({agenda.length})</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <Input
                  placeholder="Session title"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  containerClassName="sm:col-span-2"
                />
                <Input
                  placeholder="Speaker name"
                  value={sessionSpeaker}
                  onChange={(e) => setSessionSpeaker(e.target.value)}
                />
                <Select
                  value={sessionStage}
                  onChange={(e) => setSessionStage(e.target.value)}
                >
                  {halls.map((h) => (
                    <option key={h.id} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                  {halls.length === 0 && <option value="Main Auditorium">Main Auditorium</option>}
                </Select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <Input
                  placeholder="Day (e.g. Day 1)"
                  value={sessionDay}
                  onChange={(e) => setSessionDay(e.target.value)}
                />
                <Input
                  placeholder="Start (10:00 AM)"
                  value={sessionTime}
                  onChange={(e) => setSessionTime(e.target.value)}
                />
                <Input
                  placeholder="End (10:45 AM)"
                  value={sessionEndTime}
                  onChange={(e) => setSessionEndTime(e.target.value)}
                />
                <Input
                  type="number"
                  placeholder="Minutes"
                  value={sessionDuration}
                  onChange={(e) => setSessionDuration(e.target.value)}
                />
                <Input
                  placeholder="Track"
                  value={sessionTrack}
                  onChange={(e) => setSessionTrack(e.target.value)}
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddSession}
                >
                  Add Session
                </Button>
              </div>

              {agenda.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {agenda.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[8px] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold mr-2" style={{ color: 'var(--accent)' }}>
                          {item.day ? `${item.day} · ` : ''}
                          {item.time}
                        </span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {item.title}
                        </span>
                        <span className="ml-2" style={{ color: 'var(--text-secondary)' }}>
                          ({item.speaker} · {item.stage})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAgenda((prev) => prev.filter((a) => a.id !== item.id))}
                        aria-label={`Remove ${item.title}`}
                        className="cursor-pointer flex-shrink-0"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: Speakers */}
        {step === 3 && (
          <div className="space-y-4">
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Users className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Add Speaker ({speakers.length} added)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Input
                  label="Full Name"
                  placeholder="Dr. Aravind Sharma"
                  value={spkName}
                  onChange={(e) => setSpkName(e.target.value)}
                />
                <Input
                  label="Role / Title"
                  placeholder="Chief AI Scientist"
                  value={spkTitle}
                  onChange={(e) => setSpkTitle(e.target.value)}
                />
                <Input
                  label="Organization / Company"
                  placeholder="Bharat AI Labs"
                  value={spkCompany}
                  onChange={(e) => setSpkCompany(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Input
                  label="Email"
                  type="email"
                  placeholder="speaker@org.in"
                  value={spkEmail}
                  onChange={(e) => setSpkEmail(e.target.value)}
                />
                <Input
                  label="Phone"
                  placeholder="+91 98100 00000"
                  value={spkPhone}
                  onChange={(e) => setSpkPhone(e.target.value)}
                />
                <Select
                  label="Confirmation Status"
                  value={spkStatus}
                  onChange={(e) => setSpkStatus(e.target.value as EventSpeaker['status'])}
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                  <option value="delayed">Delayed</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <Input
                  label="Session Title"
                  placeholder="Keynote talk title"
                  value={spkSession}
                  onChange={(e) => setSpkSession(e.target.value)}
                />
                <Input
                  label="Time Slot"
                  placeholder="Day 1 · 10:00 AM"
                  value={spkTimeSlot}
                  onChange={(e) => setSpkTimeSlot(e.target.value)}
                />
                <Select
                  label="Stage / Hall"
                  value={spkStage}
                  onChange={(e) => setSpkStage(e.target.value)}
                >
                  {halls.map((h) => (
                    <option key={h.id} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                  {halls.length === 0 && <option value="Main Auditorium">Main Auditorium</option>}
                </Select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                <Textarea
                  label="Speaker Bio (used by AI Stage Host for introductions)"
                  rows={2}
                  value={spkBio}
                  onChange={(e) => setSpkBio(e.target.value)}
                  placeholder="Brief speaker bio and talk highlights..."
                  containerClassName="flex-1"
                />
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddSpeaker}
                >
                  Add Speaker
                </Button>
              </div>
            </div>

            {speakers.length > 0 && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {speakers.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-[10px] p-3 flex items-start justify-between gap-3"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {sp.name}
                        </span>
                        <Badge
                          variant={
                            sp.status === 'confirmed'
                              ? 'success'
                              : sp.status === 'pending' || sp.status === 'delayed'
                              ? 'warning'
                              : 'danger'
                          }
                          size="sm"
                        >
                          {sp.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {sp.title} · {sp.company} — {sp.sessionTitle} ({sp.stage} · {sp.timeSlot})
                      </p>
                      {sp.bio && (
                        <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {sp.bio}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSpeakers((prev) => prev.filter((item) => item.id !== sp.id))}
                      aria-label={`Remove ${sp.name}`}
                      className="cursor-pointer flex-shrink-0"
                      style={{ color: 'var(--status-danger)' }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 4: FAQs & Facilities */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Registration Desk Location"
                value={registrationLocation}
                onChange={(e) => setRegistrationLocation(e.target.value)}
                placeholder="Ground Floor Main Foyer"
              />
              <Input
                label="Cafeteria / Dining Location"
                value={cafeteriaLocation}
                onChange={(e) => setCafeteriaLocation(e.target.value)}
                placeholder="Dining Lawn & Food Court"
              />
              <Input
                label="Help Desk Location"
                value={helpDeskLocation}
                onChange={(e) => setHelpDeskLocation(e.target.value)}
                placeholder="Central Atrium Desk"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Venue Wi-Fi SSID"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                placeholder="Event_5G_Guest"
              />
              <Input
                label="Wi-Fi Password"
                value={wifiPassword}
                onChange={(e) => setWifiPassword(e.target.value)}
                placeholder="Optional if open network"
              />
              <Input
                label="Emergency Contact"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="+91 11 2337 9900"
              />
            </div>

            {/* Custom FAQs */}
            <div
              className="rounded-[10px] p-3.5 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <HelpCircle className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>Event FAQs ({faqs.length})</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input
                  placeholder="Question (e.g. Where is parking?)"
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  containerClassName="sm:col-span-2"
                />
                <Select
                  value={faqCategory}
                  onChange={(e) => setFaqCategory(e.target.value as EventFaq['category'])}
                >
                  <option value="venue">Venue</option>
                  <option value="schedule">Schedule</option>
                  <option value="wifi">Wi-Fi</option>
                  <option value="food">Food &amp; Dining</option>
                  <option value="rules">Rules</option>
                  <option value="mentors">Mentors</option>
                </Select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <Textarea
                  rows={2}
                  placeholder="Clear, accurate answer for attendees and AI Concierge..."
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  containerClassName="flex-1"
                />
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={handleAddFaq}
                >
                  Add FAQ
                </Button>
              </div>

              {faqs.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {faqs.map((faq, idx) => (
                    <div
                      key={`${faq.question}-${idx}`}
                      className="rounded-[8px] p-2.5 flex items-start justify-between gap-2 text-xs"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="neutral" size="sm" className="uppercase">
                            {faq.category}
                          </Badge>
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {faq.question}
                          </span>
                        </div>
                        <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {faq.answer}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove FAQ"
                        className="cursor-pointer flex-shrink-0"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: Configure AI Host */}
        {step === 5 && (
          <div className="space-y-4">
            <div
              className="rounded-[10px] p-4 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Radio className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span>Autonomous AI Stage Host Defaults</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Default Host Language"
                  value={hostLanguage}
                  onChange={(e) => handleLanguageChange(e.target.value as IndicLanguageCode)}
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </Select>

                <Select
                  label="Sarvam Bulbul Voice"
                  value={hostVoiceId}
                  onChange={(e) => setHostVoiceId(e.target.value)}
                >
                  {currentVoices.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </Select>
              </div>

              <Textarea
                label="Hosting Notes & Pronunciation Cues"
                rows={3}
                value={hostingNotes}
                onChange={(e) => setHostingNotes(e.target.value)}
                placeholder="e.g. Greet attendees with 'Namaste Bengaluru', emphasize Sarvam AI title sponsor booth, keep transitions under 45 seconds..."
              />

              <div
                className="rounded-[8px] p-3 text-xs flex items-start gap-2"
                style={{
                  background: 'var(--status-info-bg)',
                  border: '1px solid var(--status-info-border)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Sparkles className="h-4 w-4 flex-shrink-0 mt-0.5" style={{ color: 'var(--status-info)' }} />
                <span>
                  {sarvamSettings.apiKey?.trim()
                    ? 'Sarvam API key detected in Integrations. Live Bulbul TTS, Saarika STT, and Sarvam 105B are active.'
                    : 'No Sarvam API key configured yet — local deterministic host + browser Web Speech fallback is ready for zero-cost testing.'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: Mic & Speaker Test */}
        {step === 6 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Microphone Check */}
            <div
              className="rounded-[10px] p-4 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Mic className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span>Microphone Input Check</span>
                </div>
                <StatusIndicator
                  status={
                    micPermission === 'granted'
                      ? 'success'
                      : micPermission === 'denied'
                      ? 'danger'
                      : 'warning'
                  }
                  label={
                    micPermission === 'granted'
                      ? 'Granted'
                      : micPermission === 'denied'
                      ? 'Blocked'
                      : 'Not Tested'
                  }
                />
              </div>

              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Verify browser mic permission and live voice input level for Autonomous AI Stage
                Host turns.
              </p>

              {/* VU Meter */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  <span>Live Input Level</span>
                  <span className="font-mono">{vuLevel}%</span>
                </div>
                <div
                  className="h-3 w-full rounded-full overflow-hidden"
                  style={{
                    background: 'var(--bg-surface-2)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${vuLevel}%`,
                      background: vuLevel > 75 ? 'var(--status-warning)' : 'var(--status-success)',
                    }}
                  />
                </div>
              </div>

              {micError && (
                <p className="text-xs" style={{ color: 'var(--status-danger)' }}>
                  {micError}
                </p>
              )}

              <Button
                variant={micTesting ? 'danger' : 'primary'}
                size="sm"
                leftIcon={micTesting ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                onClick={handleStartMicTest}
              >
                {micTesting ? 'Stop Mic Monitor' : 'Test Microphone'}
              </Button>
            </div>

            {/* Speaker Chime Check */}
            <div
              className="rounded-[10px] p-4 space-y-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Volume2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span>PA / Speaker Output Check</span>
                </div>
                <StatusIndicator
                  status={speakerTested ? 'success' : 'warning'}
                  label={speakerTested ? 'Verified' : 'Pending'}
                />
              </div>

              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Play a clean Web Audio dual-tone chime and voice check over your laptop speaker or
                connected venue mixer line-out.
              </p>

              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                onClick={handleRunSpeakerChime}
              >
                Play Speaker Test Chime
              </Button>
            </div>
          </div>
        )}

        {/* STEP 7: Event Launch Checklist */}
        {step === 7 && (
          <div className="space-y-4">
            <div
              className="rounded-[10px] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Calendar className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {title.trim() || 'Untitled Event'}
                  </span>
                  <Badge variant="info" size="sm">
                    {halls.length} Halls · {agenda.length} Sessions · {speakers.length} Speakers
                  </Badge>
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {date || 'Date TBD'} · {venueName || 'Venue TBD'} · Host Language: {hostLanguage}
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Rocket className="h-3.5 w-3.5" />}
                onClick={handleLaunchWorkspace}
              >
                Launch Workspace
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {checklist.map((item) => {
                const variant: BadgeVariant =
                  item.status === 'ready'
                    ? 'success'
                    : item.status === 'warning'
                    ? 'warning'
                    : 'danger';
                const targetStep = stepJumpMap[item.id];

                return (
                  <div
                    key={item.id}
                    className="rounded-[10px] p-3 space-y-1.5"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {item.label}
                      </span>
                      <Badge variant={variant} size="sm">
                        {item.status.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {item.detail}
                    </p>
                    {item.actionHint && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {item.actionHint}
                        </span>
                        {targetStep && (
                          <button
                            type="button"
                            onClick={() => setStep(targetStep)}
                            className="text-[11px] font-semibold hover:underline cursor-pointer flex-shrink-0"
                            style={{ color: 'var(--accent)' }}
                          >
                            Fix in Step {targetStep}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
