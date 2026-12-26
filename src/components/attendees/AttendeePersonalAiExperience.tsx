'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import type { EventAttendee, IndicLanguageCode } from '@/lib/types';
import { speechService } from '@/lib/speech-service';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  EmptyState,
  Input,
  SearchFilterBar,
  Select,
  StatusIndicator,
  TabPanel,
  Tabs,
  useToast,
} from '@/components/ui';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  HelpCircle,
  MapPin,
  Megaphone,
  Mic,
  Plus,
  Send,
  Shield,
  Sparkles,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  sender: 'ai' | 'attendee';
  text: string;
  timestamp: string;
  sourcesUsed?: string[];
  redirectToOrganizer?: boolean;
  suggestedFollowUps?: string[];
  provider?: string;
}

const LANGUAGE_OPTIONS: { value: IndicLanguageCode; label: string }[] = [
  { value: 'en-IN', label: 'English (IN)' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { value: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { value: 'te-IN', label: 'తెలుగు (Telugu)' },
  { value: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { value: 'bn-IN', label: 'বাংলা (Bengali)' },
  { value: 'mr-IN', label: 'मराठी (Marathi)' },
];

const TTS_SPEAKER_BY_LANG: Record<IndicLanguageCode, string> = {
  'en-IN': 'shubh_en_narration',
  'hi-IN': 'simran_hi_conversation',
  'ta-IN': 'gokul_ta_narration',
  'te-IN': 'kavitha_te_conversation',
  'kn-IN': 'chaitra_kn_conversation',
  'bn-IN': 'roopa_bn_conversational',
  'mr-IN': 'ishita_mr_conversational',
};

const QUICK_INQUIRIES = [
  {
    label: 'Happening Now',
    icon: Clock,
    query: 'What is happening right now and what is the next session?',
  },
  {
    label: 'Schedule Changes',
    icon: Megaphone,
    query: 'Has the schedule changed or are there any latest announcements?',
  },
  {
    label: 'Speakers & Sessions',
    icon: Sparkles,
    query: 'Who is speaking today and where are the sessions located?',
  },
  {
    label: 'Registration & Badge',
    icon: Compass,
    query: 'Where is registration and what are the event timings?',
  },
  {
    label: 'Cafeteria & Food',
    icon: Utensils,
    query: 'Where is the cafeteria and when is lunch served?',
  },
  {
    label: 'Wi-Fi & Rules',
    icon: Wifi,
    query: 'What are the Wi-Fi credentials and event rules?',
  },
  {
    label: 'Get Help',
    icon: HelpCircle,
    query: 'Where can I get help or contact the organizers?',
  },
];

function mapAttendeeLang(pref?: EventAttendee['languagePref']): IndicLanguageCode {
  switch (pref) {
    case 'hi':
      return 'hi-IN';
    case 'ta':
      return 'ta-IN';
    case 'te':
      return 'te-IN';
    case 'kn':
      return 'kn-IN';
    case 'bn':
      return 'bn-IN';
    case 'mr':
      return 'mr-IN';
    default:
      return 'en-IN';
  }
}

export function AttendeePersonalAiExperience() {
  const {
    projects,
    announcements,
    sarvamSettings,
    selectedProjectId,
    setSelectedProjectId,
    activeAttendeeId,
    setActiveAttendeeId,
    addAttendee,
    updateAttendee,
    addActivityLog,
  } = useEchoFrame();
  const { toast } = useToast();

  const eventProjects = useMemo(() => projects.filter((p) => p.type === 'event'), [projects]);
  const activeEvent =
    eventProjects.find((p) => p.id === selectedProjectId) ||
    eventProjects.find((p) => p.id === 'proj-bharat-2026') ||
    eventProjects[0] ||
    projects[0];

  const attendees = useMemo(() => activeEvent?.attendees || [], [activeEvent]);
  const agenda = useMemo(() => activeEvent?.agenda || [], [activeEvent]);
  const venue = activeEvent?.venueDetails;

  // Strictly expose ONLY approved or played announcements to the audience
  const publicAnnouncements = useMemo(
    () =>
      announcements.filter(
        (a) =>
          a.projectId === activeEvent?.id &&
          (a.status === 'approved' || a.status === 'played')
      ),
    [announcements, activeEvent?.id]
  );

  // Build sanitized public project snapshot (never exposing volunteers, vendors, or private speaker contact info)
  const sanitizedPublicProject = useMemo(() => {
    if (!activeEvent) return null;
    return {
      ...activeEvent,
      volunteers: undefined,
      vendors: undefined,
      attendees: undefined,
      speakers: activeEvent.speakers?.map((s) => ({
        ...s,
        email: '',
        phone: '',
        notes: undefined,
        lastAgentContact: undefined,
      })),
    };
  }, [activeEvent]);

  const selectedAttendee: EventAttendee = attendees.find((a) => a.id === activeAttendeeId) ||
    attendees[0] || {
      id: 'att-guest',
      name: 'Event Guest',
      email: 'guest@event.local',
      phone: '',
      role: 'attendee',
      badgeCode: 'GUEST-01',
      languagePref: 'en',
      checkInStatus: 'checked_in',
    };

  const [activeSubTab, setActiveSubTab] = useState<'roster' | 'assistant'>('roster');

  // --- Roster & Check-in Filters ---
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [checkInFilter, setCheckInFilter] = useState<'all' | EventAttendee['checkInStatus']>('all');

  // --- Add Attendee Dialog ---
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('+91 ');
  const [newRole, setNewRole] = useState<EventAttendee['role']>('hacker');
  const [newTrack, setNewTrack] = useState('Multilingual Voice AI & Indic LLMs');
  const [newTeam, setNewTeam] = useState('');
  const [newLang, setNewLang] = useState<'en' | 'hi' | 'ta' | 'te' | 'kn' | 'bn' | 'mr'>('hi');

  // --- Audience Assistant Preview State ---
  const profileKey = `${activeEvent?.id || 'default'}::${selectedAttendee.id}`;
  const [langOverrides, setLangOverrides] = useState<Record<string, IndicLanguageCode>>({});
  const audioVoiceLang =
    langOverrides[profileKey] || mapAttendeeLang(selectedAttendee.languagePref);
  const setAudioVoiceLang = (lang: IndicLanguageCode) => {
    setLangOverrides((prev) => ({ ...prev, [profileKey]: lang }));
  };

  const [autoSpeakReplies, setAutoSpeakReplies] = useState(true);
  const [messagesByProfile, setMessagesByProfile] = useState<Record<string, ChatMessage[]>>({});
  const welcomeMessage: ChatMessage = useMemo(
    () => ({
      id: `msg-welcome-${activeEvent?.id || 'default'}-${selectedAttendee.id}`,
      sender: 'ai',
      text: `Namaste ${selectedAttendee.name}! Welcome to ${
        activeEvent?.title || 'our event'
      }. I answer strictly from the live event schedule, venue guide, FAQs, and approved stage announcements. Ask me what is happening now, speaker details, Wi-Fi, food, or schedule updates!`,
      timestamp: 'Just now',
      sourcesUsed: ['event_overview'],
    }),
    [activeEvent?.id, activeEvent?.title, selectedAttendee.id, selectedAttendee.name]
  );
  const messages = useMemo(
    () => messagesByProfile[profileKey] || [welcomeMessage],
    [messagesByProfile, profileKey, welcomeMessage]
  );
  const appendMessage = (msg: ChatMessage, targetKey = profileKey, baseList = messages) => {
    setMessagesByProfile((prev) => ({
      ...prev,
      [targetKey]: [...(prev[targetKey] || baseList), msg],
    }));
  };

  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micStatusMsg, setMicStatusMsg] = useState<string | null>(null);

  const msgSeqRef = useRef(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<unknown>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      speechService.stopSpeaking();
    };
  }, []);

  const playAiVoice = async (text: string, langOverride?: IndicLanguageCode) => {
    const lang = langOverride || audioVoiceLang;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      speechService.stopSpeaking();
      setIsSpeaking(true);

      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language_code: lang,
          speaker: TTS_SPEAKER_BY_LANG[lang] || 'shubh_en_narration',
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.audioDataUri) {
        const audio = new Audio(data.audioDataUri);
        audioRef.current = audio;
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        await audio.play();
      } else {
        speechService.speak(text, {
          rate: 1.0,
          onEnd: () => setIsSpeaking(false),
        });
      }
    } catch {
      speechService.speak(text, {
        rate: 1.0,
        onEnd: () => setIsSpeaking(false),
      });
    }
  };

  const stopAiVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    speechService.stopSpeaking();
    setIsSpeaking(false);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? inputText).trim();
    if (!query || !sanitizedPublicProject || isProcessing) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    msgSeqRef.current += 1;
    appendMessage({
      id: `msg-user-${msgSeqRef.current}`,
      sender: 'attendee',
      text: query,
      timestamp: nowTime,
    });
    if (!textToSend) setInputText('');
    setIsProcessing(true);

    try {
      const res = await fetch('/api/intelligence/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          project: sanitizedPublicProject,
          announcements: publicAnnouncements,
          language: audioVoiceLang,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();

      const answerText =
        res.ok && data.success && data.answer
          ? data.answer
          : `I could not reach the live assistant right now. Please check with ${
              venue?.helpDeskLocation || 'the Event Help Desk'
            } for assistance.`;

      msgSeqRef.current += 1;
      const aiMsg: ChatMessage = {
        id: `msg-ai-${msgSeqRef.current}`,
        sender: 'ai',
        text: answerText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : [],
        redirectToOrganizer: Boolean(data.redirectToOrganizer || data.available === false),
        suggestedFollowUps: Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [],
        provider: data.provider === 'sarvam_ai' ? 'Sarvam 105B' : 'Grounded Guide',
      };

      appendMessage(aiMsg);
      if (autoSpeakReplies) {
        void playAiVoice(answerText);
      }

      addActivityLog({
        agentId: 'agent-atlas',
        agentName: 'Atlas Reid',
        agentRole: 'attendee_support',
        domain: 'event',
        projectId: sanitizedPublicProject.id,
        projectTitle: sanitizedPublicProject.title,
        type: 'task_created',
        message: `Audience Assistant answered ${selectedAttendee.name}: "${query.slice(0, 50)}"`,
      });
    } catch {
      const helpDesk = venue?.helpDeskLocation || 'the Event Help Desk';
      msgSeqRef.current += 1;
      appendMessage({
        id: `msg-err-${msgSeqRef.current}`,
        sender: 'ai',
        text: `Unable to reach the assistant service right now. Please visit ${helpDesk} for verified event information.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        redirectToOrganizer: true,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const startBrowserSpeechFallback = () => {
    const Win = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = Win.SpeechRecognition || Win.webkitSpeechRecognition;
    if (!SR) {
      setMicStatusMsg('Speech input not supported in this browser. Please type your question.');
      setIsRecording(false);
      return;
    }
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = audioVoiceLang;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setInputText(transcript);
        void handleSendMessage(transcript);
      }
      setIsRecording(false);
      setMicStatusMsg(null);
    };
    rec.onerror = () => {
      setIsRecording(false);
      setMicStatusMsg('Browser speech recognition could not capture audio.');
    };
    rec.onend = () => setIsRecording(false);
    recognitionRef.current = rec;
    setIsRecording(true);
    setMicStatusMsg(`Listening via browser speech (${audioVoiceLang})…`);
    rec.start();
  };

  const toggleVoiceRecording = async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      const sr = recognitionRef.current as { stop?: () => void } | null;
      if (sr?.stop) sr.stop();
      setIsRecording(false);
      return;
    }

    setMicStatusMsg(null);
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recordedChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setIsRecording(false);
          const blob = new Blob(recordedChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          if (blob.size < 100) return;

          setMicStatusMsg('Transcribing via Sarvam STT…');
          try {
            const fd = new FormData();
            fd.append('audio', blob, 'audience-query.webm');
            fd.append('language_code', audioVoiceLang);
            if (sarvamSettings.apiKey) fd.append('apiKey', sarvamSettings.apiKey);

            const res = await fetch('/api/sarvam/stt', { method: 'POST', body: fd });
            const data = await res.json();
            if (res.ok && data.success && data.transcript) {
              setMicStatusMsg(null);
              setInputText(data.transcript);
              void handleSendMessage(data.transcript);
            } else {
              setMicStatusMsg(
                data.error ||
                  'Sarvam STT unavailable without API key — please type your question.'
              );
            }
          } catch {
            setMicStatusMsg('Could not reach Sarvam STT endpoint.');
          }
        };

        recorder.start();
        setIsRecording(true);
        setMicStatusMsg(`Recording (${audioVoiceLang}) — tap mic again to transcribe`);
        return;
      } catch {
        // fallback to Web Speech API
      }
    }
    startBrowserSpeechFallback();
  };

  const handleSendConciergeGreeting = (attendee: EventAttendee) => {
    const lang = mapAttendeeLang(attendee.languagePref);
    const nextKey = `${activeEvent?.id || 'default'}::${attendee.id}`;
    setActiveAttendeeId(attendee.id);
    setLangOverrides((prev) => ({ ...prev, [nextKey]: lang }));
    setActiveSubTab('assistant');

    const liveSess = agenda.find((a) => a.status === 'live');
    const greeting = `Namaste ${attendee.name} (${attendee.badgeCode})! Welcome to ${
      activeEvent?.title || 'the event'
    }.${
      liveSess ? ` Live right now: "${liveSess.title}" in ${liveSess.stage}.` : ''
    } Ask me about the schedule, venue, or approved announcements anytime.`;

    toast({
      title: 'Audience Assistant Preview opened',
      description: `Playing greeting for ${attendee.name} (${attendee.badgeCode}).`,
      variant: 'info',
    });
    msgSeqRef.current += 1;
    appendMessage(
      {
        id: `msg-concierge-${msgSeqRef.current}`,
        sender: 'ai',
        text: greeting,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sourcesUsed: ['event_overview', 'agenda'],
        provider: 'Sarvam TTS Concierge',
      },
      nextKey,
      [
        {
          id: `msg-welcome-${activeEvent?.id || 'default'}-${attendee.id}`,
          sender: 'ai',
          text: `Namaste ${attendee.name}! Welcome to ${
            activeEvent?.title || 'our event'
          }. I answer strictly from the live event schedule, venue guide, FAQs, and approved stage announcements.`,
          timestamp: 'Just now',
          sourcesUsed: ['event_overview'],
        },
      ]
    );
    void playAiVoice(greeting, lang);
  };

  const handleCreateAttendee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !activeEvent) return;

    const added = addAttendee(activeEvent.id, {
      name: newName.trim(),
      email: newEmail.trim(),
      phone: newPhone.trim() || '+91 99000 00000',
      role: newRole,
      track: newTrack,
      teamName:
        newTeam.trim() ||
        (newRole === 'hacker' ? `Team ${newName.trim().split(' ')[0]}` : undefined),
      ticketTier:
        newRole === 'hacker'
          ? 'Hacker Pass (24h Access)'
          : newRole === 'mentor'
          ? 'Mentor VIP Pass'
          : 'All-Access Pass',
      languagePref: newLang,
      checkInStatus: 'checked_in',
    });

    setActiveAttendeeId(added.id);
    setShowAddModal(false);
    setNewName('');
    setNewEmail('');
    setNewTeam('');
    toast({
      title: 'Attendee registered',
      description: `${added.name} (${added.badgeCode}) checked in.`,
      variant: 'success',
    });
  };

  const handleToggleCheckIn = (att: EventAttendee) => {
    if (!activeEvent) return;
    const nextStatus: EventAttendee['checkInStatus'] =
      att.checkInStatus === 'checked_in' ? 'registered' : 'checked_in';
    updateAttendee(activeEvent.id, {
      ...att,
      checkInStatus: nextStatus,
    });
    toast({
      title: `${att.name} ${nextStatus === 'checked_in' ? 'checked in' : 'marked registered'}`,
      variant: nextStatus === 'checked_in' ? 'success' : 'info',
      durationMs: 2500,
    });
  };

  const filteredAttendees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendees.filter((a) => {
      const matchesSearch =
        !q ||
        a.name.toLowerCase().includes(q) ||
        (a.teamName && a.teamName.toLowerCase().includes(q)) ||
        a.badgeCode.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || a.role === roleFilter;
      const matchesCheckIn = checkInFilter === 'all' || a.checkInStatus === checkInFilter;
      return matchesSearch && matchesRole && matchesCheckIn;
    });
  }, [attendees, searchQuery, roleFilter, checkInFilter]);

  const checkedInCount = useMemo(
    () => attendees.filter((a) => a.checkInStatus === 'checked_in').length,
    [attendees]
  );

  const liveSessions = agenda.filter((a) => a.status === 'live');
  const upcomingSessions = agenda
    .filter((a) => a.status === 'upcoming' || a.status === 'delayed')
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-heading flex items-center gap-2">
              <Users className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Attendees</span>
            </h1>
            <Badge variant="success" size="sm">
              {checkedInCount} / {attendees.length} Checked In
            </Badge>
          </div>
          <p className="text-body mt-1 max-w-2xl">
            Manage attendee check-ins and badge codes, or preview the mobile-friendly Audience Assistant grounded strictly in public schedules, venue info, FAQs, and approved announcements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Select Event"
            value={activeEvent?.id || ''}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            options={eventProjects.map((p) => ({ value: p.id, label: p.title }))}
            containerClassName="min-w-[210px]"
          />

          <Button
            variant="primary"
            size="md"
            onClick={() => setShowAddModal(true)}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
          >
            Add Attendee
          </Button>
        </div>
      </div>

      {/* Focused 2-Sub-View Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          value={activeSubTab}
          onChange={(id) => setActiveSubTab(id as typeof activeSubTab)}
          ariaLabel="Attendees views"
          items={[
            {
              id: 'roster',
              label: 'Attendee Roster',
              badge: attendees.length,
              icon: <Users className="h-3.5 w-3.5" />,
            },
            {
              id: 'assistant',
              label: 'Audience Assistant Preview',
              icon: <Sparkles className="h-3.5 w-3.5" />,
            },
          ]}
        />

        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
            Preview as:
          </span>
          <Select
            aria-label="Active Attendee Profile"
            value={selectedAttendee.id}
            onChange={(e) => setActiveAttendeeId(e.target.value)}
            options={
              attendees.length > 0
                ? attendees.map((att) => ({
                    value: att.id,
                    label: `${att.name} (${att.badgeCode})`,
                  }))
                : [{ value: 'att-guest', label: 'Event Guest (GUEST-01)' }]
            }
            containerClassName="w-56"
          />
        </div>
      </div>

      {/* SUB-VIEW 1: ATTENDEE ROSTER */}
      <TabPanel id="roster" activeValue={activeSubTab} className="space-y-4">
        <SearchFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Search name, team, badge code, email..."
          ariaLabel="Search attendees"
          resultCount={filteredAttendees.length}
          filters={
            <>
              <Select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All Roles' },
                  { value: 'hacker', label: 'Hacker' },
                  { value: 'mentor', label: 'Mentor' },
                  { value: 'judge', label: 'Judge' },
                  { value: 'vip', label: 'VIP' },
                  { value: 'organizer', label: 'Organizer' },
                  { value: 'attendee', label: 'Attendee' },
                ]}
              />
              <Select
                aria-label="Filter by check-in status"
                value={checkInFilter}
                onChange={(e) =>
                  setCheckInFilter(e.target.value as 'all' | EventAttendee['checkInStatus'])
                }
                options={[
                  { value: 'all', label: 'All Check-In Statuses' },
                  { value: 'checked_in', label: 'Checked In' },
                  { value: 'registered', label: 'Registered' },
                  { value: 'pending', label: 'Pending' },
                ]}
              />
            </>
          }
        />

        {filteredAttendees.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No matching attendees"
            description="Adjust search or filters, or register a new attendee."
            action={
              <Button variant="primary" size="sm" onClick={() => setShowAddModal(true)}>
                Add Attendee
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAttendees.map((att) => {
              const isSelected = selectedAttendee.id === att.id;
              const checkInVariant =
                att.checkInStatus === 'checked_in'
                  ? 'success'
                  : att.checkInStatus === 'registered'
                  ? 'warning'
                  : 'neutral';

              return (
                <Card
                  key={att.id}
                  padding="sm"
                  className="flex flex-col justify-between gap-3"
                  style={{
                    borderColor: isSelected ? 'var(--accent)' : undefined,
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="accent" size="sm">
                        {att.role.toUpperCase()}
                      </Badge>
                      <div className="flex items-center gap-2">
                        <Badge variant={checkInVariant} size="sm" dot>
                          {att.checkInStatus.replace('_', ' ')}
                        </Badge>
                        <span
                          className="font-mono text-xs font-semibold"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {att.badgeCode}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div
                        className="h-9 w-9 rounded-full flex items-center justify-center font-semibold text-sm flex-shrink-0"
                        style={{
                          background: 'var(--accent-subtle)',
                          color: 'var(--accent)',
                          border: '1px solid var(--accent-border)',
                        }}
                      >
                        {att.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h3
                          className="text-sm font-semibold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {att.name}
                        </h3>
                        <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                          {att.teamName || 'Individual'} · {att.email}
                        </p>
                        <p
                          className="text-[11px] font-mono mt-0.5"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          {att.phone}
                        </p>
                      </div>
                    </div>

                    <div
                      className="rounded-[8px] px-2.5 py-2 text-xs space-y-1"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <div className="truncate">
                        <strong style={{ color: 'var(--text-primary)' }}>Track:</strong>{' '}
                        {att.track || 'General'}
                      </div>
                      {att.lastAiInteraction && (
                        <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                          Last inquiry: &ldquo;{att.lastAiInteraction}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    className="pt-2.5 flex flex-wrap items-center justify-between gap-2"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                  >
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setActiveAttendeeId(att.id);
                        setActiveSubTab('assistant');
                      }}
                      leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                      className="flex-1"
                    >
                      Preview AI
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleSendConciergeGreeting(att)}
                      leftIcon={<Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                      title="Play Sarvam TTS Greeting"
                    >
                      Voice
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleCheckIn(att)}
                      leftIcon={
                        att.checkInStatus === 'checked_in' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                        ) : (
                          <Shield className="h-3.5 w-3.5" />
                        )
                      }
                      title="Toggle Check-in Status"
                    >
                      {att.checkInStatus === 'checked_in' ? 'Checked In' : 'Check In'}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </TabPanel>

      {/* SUB-VIEW 2: AUDIENCE ASSISTANT PREVIEW */}
      <TabPanel id="assistant" activeValue={activeSubTab}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Public Schedule, Approved Announcements & Venue Guide */}
          <div className="lg:col-span-4 space-y-4">
            <Card padding="sm">
              <CardHeader
                icon={<Calendar className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                title="Live Schedule"
                action={
                  <Badge variant="success" size="sm">
                    Public
                  </Badge>
                }
              />
              <CardContent>
                {liveSessions.length > 0 && (
                  <div className="space-y-2">
                    {liveSessions.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-[8px] p-2.5 space-y-0.5"
                        style={{
                          background: 'var(--status-success-bg)',
                          border: '1px solid var(--status-success-border)',
                        }}
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <StatusIndicator status="success" label="LIVE NOW" pulse />
                          <span style={{ color: 'var(--text-secondary)' }}>{s.time}</span>
                        </div>
                        <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {s.title}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {s.speaker} · {s.stage}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                    Upcoming
                  </div>
                  {upcomingSessions.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                      No upcoming sessions listed.
                    </p>
                  ) : (
                    upcomingSessions.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-[8px] p-2.5 text-xs space-y-0.5"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                            {s.time}
                          </span>
                          <Badge variant={s.status === 'delayed' ? 'warning' : 'neutral'} size="sm">
                            {s.status}
                          </Badge>
                        </div>
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {s.title}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {s.speaker} · {s.stage}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card padding="sm">
              <CardHeader
                icon={<Megaphone className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                title={`Official Updates (${publicAnnouncements.length})`}
                subtitle="Approved & played stage announcements only"
              />
              <CardContent>
                {publicAnnouncements.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                    No public announcements issued yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {publicAnnouncements.slice(0, 5).map((ann) => (
                      <div
                        key={ann.id}
                        className="rounded-[8px] p-2.5 text-xs space-y-1"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span style={{ color: 'var(--accent)' }}>
                            {ann.hallName || 'All Zones'}
                          </span>
                          <span style={{ color: 'var(--text-tertiary)' }}>
                            {ann.playedAt || ann.approvedAt || ann.createdAt}
                          </span>
                        </div>
                        <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                          {ann.script}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {venue && (
              <Card padding="sm">
                <CardHeader
                  icon={<MapPin className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                  title="Venue & Help Guide"
                />
                <CardContent className="text-xs space-y-2">
                  {venue.wifiSsid && (
                    <div
                      className="rounded-[8px] p-2.5 font-mono space-y-0.5"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ color: 'var(--text-primary)' }}>
                        Wi-Fi: <strong>{venue.wifiSsid}</strong>
                      </div>
                      {venue.wifiPassword && (
                        <div style={{ color: 'var(--accent)' }}>
                          Pass: <strong>{venue.wifiPassword}</strong>
                        </div>
                      )}
                    </div>
                  )}
                  {venue.registrationLocation && (
                    <div style={{ color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Registration:</strong>{' '}
                      {venue.registrationLocation}
                    </div>
                  )}
                  {venue.cafeteriaLocation && (
                    <div style={{ color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Cafeteria:</strong>{' '}
                      {venue.cafeteriaLocation}
                    </div>
                  )}
                  {venue.helpDeskLocation && (
                    <div style={{ color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Help Desk:</strong>{' '}
                      {venue.helpDeskLocation}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Mobile-Friendly Audience Assistant Chat */}
          <div className="lg:col-span-8">
            <Card padding="none" className="flex flex-col overflow-hidden" style={{ minHeight: '580px' }}>
              {/* Assistant Header */}
              <div
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5"
                style={{
                  background: 'var(--bg-surface-0)',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-8 w-8 rounded-[8px] flex items-center justify-center"
                    style={{
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Audience Assistant Preview
                      </span>
                      <StatusIndicator status="success" label="Grounded" pulse />
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      Public schedule, FAQs &amp; approved announcements only
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label="Assistant Language"
                    value={audioVoiceLang}
                    onChange={(e) => setAudioVoiceLang(e.target.value as IndicLanguageCode)}
                    options={LANGUAGE_OPTIONS}
                    containerClassName="w-36"
                  />

                  <Button
                    variant={autoSpeakReplies ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setAutoSpeakReplies((v) => !v)}
                  >
                    Auto-Speak: {autoSpeakReplies ? 'ON' : 'OFF'}
                  </Button>

                  {isSpeaking && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={stopAiVoice}
                      leftIcon={<VolumeX className="h-3.5 w-3.5" />}
                    >
                      Stop Voice
                    </Button>
                  )}
                </div>
              </div>

              {/* Chat Feed */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3.5 max-h-[420px]">
                {messages.map((m) => {
                  const isAi = m.sender === 'ai';
                  return (
                    <div
                      key={m.id}
                      className={`flex items-start gap-2.5 ${
                        isAi ? 'justify-start' : 'justify-end'
                      }`}
                    >
                      {isAi && (
                        <div
                          className="h-7 w-7 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5"
                          style={{
                            background: 'var(--accent-subtle)',
                            color: 'var(--accent)',
                            border: '1px solid var(--accent-border)',
                          }}
                        >
                          AI
                        </div>
                      )}

                      <div
                        className="rounded-[12px] px-4 py-3 max-w-[88%] text-xs leading-relaxed whitespace-pre-line"
                        style={
                          isAi
                            ? {
                                background: 'var(--bg-surface-0)',
                                border: '1px solid var(--border-default)',
                                color: 'var(--text-primary)',
                              }
                            : {
                                background: 'var(--accent)',
                                color: 'var(--text-inverse)',
                              }
                        }
                      >
                        <div>{m.text}</div>

                        {isAi && m.redirectToOrganizer && (
                          <div
                            className="mt-2 rounded-[8px] p-2 text-[11px] flex items-center gap-1.5"
                            style={{
                              background: 'var(--status-warning-bg)',
                              border: '1px solid var(--status-warning-border)',
                              color: 'var(--status-warning)',
                            }}
                          >
                            <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                            <span>
                              Not listed in official event guide — please check with{' '}
                              {venue?.helpDeskLocation || 'the Event Help Desk'}.
                            </span>
                          </div>
                        )}

                        {isAi && m.sourcesUsed && m.sourcesUsed.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            {m.sourcesUsed.map((src) => (
                              <Badge key={src} variant="neutral" size="sm">
                                {src}
                              </Badge>
                            ))}
                            {m.provider && (
                              <span
                                className="text-[10px] font-mono ml-1"
                                style={{ color: 'var(--text-tertiary)' }}
                              >
                                · {m.provider}
                              </span>
                            )}
                          </div>
                        )}

                        {isAi && m.suggestedFollowUps && m.suggestedFollowUps.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {m.suggestedFollowUps.map((fq) => (
                              <button
                                key={fq}
                                type="button"
                                onClick={() => void handleSendMessage(fq)}
                                className="text-[11px] px-2.5 py-1 rounded-[6px] transition-default cursor-pointer"
                                style={{
                                  background: 'var(--bg-surface-1)',
                                  border: '1px solid var(--border-default)',
                                  color: 'var(--accent)',
                                }}
                              >
                                {fq}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="mt-1.5 flex items-center justify-between text-[10px] opacity-80">
                          <span>{m.timestamp}</span>
                          {isAi && (
                            <button
                              type="button"
                              onClick={() => void playAiVoice(m.text)}
                              className="flex items-center gap-1 font-medium ml-3 cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Volume2 className="h-3 w-3" />
                              <span>Play Voice</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isProcessing && (
                  <StatusIndicator
                    status="accent"
                    label="Checking live event schedule & approved announcements…"
                    pulse
                  />
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Quick Inquiries */}
              <div
                className="px-4 py-2.5 flex items-center gap-1.5 overflow-x-auto"
                style={{
                  background: 'var(--bg-surface-0)',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                {QUICK_INQUIRIES.map((q) => {
                  const Icon = q.icon;
                  return (
                    <Button
                      key={q.label}
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleSendMessage(q.query)}
                      leftIcon={<Icon className="h-3 w-3" style={{ color: 'var(--accent)' }} />}
                    >
                      {q.label}
                    </Button>
                  );
                })}
              </div>

              {micStatusMsg && (
                <div
                  className="px-4 py-1.5 text-xs font-mono"
                  style={{
                    background: 'var(--status-warning-bg)',
                    color: 'var(--status-warning)',
                    borderTop: '1px solid var(--status-warning-border)',
                  }}
                >
                  {micStatusMsg}
                </div>
              )}

              {/* Input Bar */}
              <div
                className="p-3 flex items-center gap-2"
                style={{
                  background: 'var(--bg-surface-0)',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <Button
                  variant={isRecording ? 'danger' : 'secondary'}
                  size="md"
                  onClick={() => void toggleVoiceRecording()}
                  aria-label={isRecording ? 'Stop recording' : 'Speak your question'}
                  title={isRecording ? 'Stop recording' : 'Speak your question'}
                >
                  <Mic className="h-4 w-4" />
                </Button>

                <Input
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSendMessage();
                  }}
                  placeholder="Ask about current session, speaker, cafeteria, Wi-Fi, rules..."
                  containerClassName="flex-1"
                />

                <Button
                  variant="primary"
                  size="md"
                  onClick={() => void handleSendMessage()}
                  disabled={!inputText.trim() || isProcessing}
                  leftIcon={<Send className="h-3.5 w-3.5" />}
                >
                  Ask
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </TabPanel>

      {/* ADD ATTENDEE DIALOG */}
      <Dialog
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        size="md"
        title={`Register Attendee — ${activeEvent?.title || 'Event'}`}
        description="Creates an attendee badge and activates their Audience Assistant profile."
        footer={
          <div className="flex items-center justify-between w-full gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setNewName('Divya Balakrishnan');
                setNewEmail('divya.b@techchennai.dev');
                setNewPhone('+91 98402 33441');
                setNewRole('hacker');
                setNewTrack('Multilingual Voice AI & Indic LLMs');
                setNewTeam('Team TamilVoice');
                setNewLang('ta');
              }}
            >
              Fill Sample Profile
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowAddModal(false)}>
                Cancel
              </Button>
              <Button type="submit" form="add-attendee-form" variant="primary" size="sm">
                Confirm &amp; Activate
              </Button>
            </div>
          </div>
        }
      >
        <form id="add-attendee-form" onSubmit={handleCreateAttendee} className="space-y-3.5">
          <Input
            label="Full Name"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Vikramaditya Rathore"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              type="email"
              label="Email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="vikram@bharatai.org"
            />
            <Input
              label="Phone Number"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="+91 98000 00000"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as EventAttendee['role'])}
              options={[
                { value: 'hacker', label: 'Hacker / Builder' },
                { value: 'mentor', label: 'Technical Mentor' },
                { value: 'judge', label: 'Grand Jury Judge' },
                { value: 'vip', label: 'Dignitary / VIP' },
                { value: 'organizer', label: 'Organizer' },
                { value: 'attendee', label: 'General Attendee' },
              ]}
            />
            <Select
              label="Language Preference"
              value={newLang}
              onChange={(e) =>
                setNewLang(e.target.value as 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'bn' | 'mr')
              }
              options={[
                { value: 'hi', label: 'हिन्दी (Hindi)' },
                { value: 'en', label: 'English (Indian)' },
                { value: 'ta', label: 'தமிழ் (Tamil)' },
                { value: 'te', label: 'తెలుగు (Telugu)' },
                { value: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
                { value: 'bn', label: 'বাংলা (Bengali)' },
                { value: 'mr', label: 'मराठी (Marathi)' },
              ]}
            />
          </div>

          <Input
            label="Track"
            value={newTrack}
            onChange={(e) => setNewTrack(e.target.value)}
          />

          <Input
            label="Team Name (Optional)"
            value={newTeam}
            onChange={(e) => setNewTeam(e.target.value)}
            placeholder="e.g. Team BharatSpeech"
          />
        </form>
      </Dialog>
    </div>
  );
}
