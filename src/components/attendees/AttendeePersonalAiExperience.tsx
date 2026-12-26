'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import type { EventAttendee, IndicLanguageCode, QaQuestion } from '@/lib/types';
import { speechService } from '@/lib/speech-service';
import {
  Users,
  Sparkles,
  Send,
  Mic,
  Plus,
  Search,
  CheckCircle2,
  Volume2,
  VolumeX,
  Compass,
  Wifi,
  Clock,
  Utensils,
  ShieldCheck,
  HelpCircle,
  MessageSquare,
  X,
  Calendar,
  MapPin,
  Pin,
  Check,
  Ban,
  Shield,
  SlidersHorizontal,
  Megaphone,
  AlertCircle,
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

const LANGUAGE_OPTIONS: { code: IndicLanguageCode; label: string; short: string }[] = [
  { code: 'en-IN', label: 'English (IN)', short: 'EN' },
  { code: 'hi-IN', label: 'हिन्दी', short: 'HI' },
  { code: 'ta-IN', label: 'தமிழ்', short: 'TA' },
  { code: 'te-IN', label: 'తెలుగు', short: 'TE' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ', short: 'KN' },
  { code: 'bn-IN', label: 'বাংলা', short: 'BN' },
  { code: 'mr-IN', label: 'मराठी', short: 'MR' },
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
  { label: 'Happening Now', icon: Clock, query: 'What is happening right now and what is the next session?' },
  { label: 'Schedule Changes', icon: Megaphone, query: 'Has the schedule changed or are there any latest announcements?' },
  { label: 'Speakers & Sessions', icon: Sparkles, query: 'Who is speaking today and where are the sessions located?' },
  { label: 'Registration & Badge', icon: Compass, query: 'Where is registration and what are the event timings?' },
  { label: 'Cafeteria & Food', icon: Utensils, query: 'Where is the cafeteria and when is lunch served?' },
  { label: 'Wi-Fi & Rules', icon: Wifi, query: 'What are the Wi-Fi credentials and event rules?' },
  { label: 'Get Help', icon: HelpCircle, query: 'Where can I get help or contact the organizers?' },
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
    qaQuestions,
    sarvamSettings,
    selectedProjectId,
    setSelectedProjectId,
    activeAttendeeId,
    setActiveAttendeeId,
    addAttendee,
    updateAttendee,
    submitQaQuestion,
    moderateQaQuestion,
    setQaPriority,
    addActivityLog,
  } = useEchoFrame();

  const eventProjects = useMemo(() => projects.filter((p) => p.type === 'event'), [projects]);
  const activeEvent =
    eventProjects.find((p) => p.id === selectedProjectId) ||
    eventProjects.find((p) => p.id === 'proj-bharat-2026') ||
    eventProjects[0] ||
    projects[0];

  const attendees = useMemo(() => activeEvent?.attendees || [], [activeEvent]);
  const agenda = useMemo(() => activeEvent?.agenda || [], [activeEvent]);
  const venue = activeEvent?.venueDetails;

  // Only expose approved or played announcements to the audience
  const publicAnnouncements = useMemo(
    () =>
      announcements.filter(
        (a) => a.projectId === activeEvent?.id && (a.status === 'approved' || a.status === 'played')
      ),
    [announcements, activeEvent?.id]
  );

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

  const [activeSubTab, setActiveSubTab] = useState<'assistant' | 'qa' | 'roster'>('assistant');

  // --- Assistant State ---
  const [audioVoiceLang, setAudioVoiceLang] = useState<IndicLanguageCode>(() =>
    mapAttendeeLang(selectedAttendee.languagePref)
  );
  const [autoSpeakReplies, setAutoSpeakReplies] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micStatusMsg, setMicStatusMsg] = useState<string | null>(null);
  const [conciergeNotice, setConciergeNotice] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<unknown>(null);

  // Reset welcome greeting when event or attendee changes
  useEffect(() => {
    const lang = mapAttendeeLang(selectedAttendee.languagePref);
    setAudioVoiceLang(lang);
    setMessages([
      {
        id: `msg-welcome-${activeEvent?.id}-${selectedAttendee.id}`,
        sender: 'ai',
        text: `Namaste ${selectedAttendee.name}! Welcome to ${
          activeEvent?.title || 'our event'
        }. I answer strictly from the live event schedule, venue guide, and approved stage announcements. Ask me what is happening now, speaker details, Wi-Fi, food, rules, or schedule updates!`,
        timestamp: 'Just now',
        sourcesUsed: ['event_overview'],
      },
    ]);
  }, [activeEvent?.id, activeEvent?.title, selectedAttendee.id, selectedAttendee.name, selectedAttendee.languagePref]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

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
    if (!query || !activeEvent || isProcessing) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-user`,
      sender: 'attendee',
      text: query,
      timestamp: nowTime,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputText('');
    setIsProcessing(true);

    try {
      // Strictly pass only public project context + approved announcements (never private incidents)
      const res = await fetch('/api/intelligence/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          project: activeEvent,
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

      const aiMsg: ChatMessage = {
        id: `msg-${Date.now()}-ai`,
        sender: 'ai',
        text: answerText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : [],
        redirectToOrganizer: Boolean(data.redirectToOrganizer || data.available === false),
        suggestedFollowUps: Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [],
        provider: data.provider === 'sarvam_ai' ? 'Sarvam 105B' : 'Grounded DB',
      };

      setMessages((prev) => [...prev, aiMsg]);
      if (autoSpeakReplies) {
        void playAiVoice(answerText);
      }

      addActivityLog({
        agentId: 'agent-atlas',
        agentName: 'Atlas Reid',
        agentRole: 'attendee_support',
        domain: 'event',
        projectId: activeEvent.id,
        projectTitle: activeEvent.title,
        type: 'task_created',
        message: `Audience Assistant answered ${selectedAttendee.name}: "${query.slice(0, 50)}"`,
      });
    } catch {
      const helpDesk = venue?.helpDeskLocation || 'the Event Help Desk';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-err`,
          sender: 'ai',
          text: `Unable to reach the assistant service right now. Please visit ${helpDesk} for verified event information.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          redirectToOrganizer: true,
        },
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  // Mic Input: MediaRecorder -> /api/sarvam/stt with Web Speech fallback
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
    setMicStatusMsg(`Listening via browser speech (${audioVoiceLang})...`);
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
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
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
          const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 100) return;

          setMicStatusMsg('Transcribing via Sarvam STT...');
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
                data.error || 'Sarvam STT unavailable without API key — type your question or use Chrome speech.'
              );
            }
          } catch {
            setMicStatusMsg('Could not reach Sarvam STT endpoint.');
          }
        };

        recorder.start();
        setIsRecording(true);
        setMicStatusMsg(`Recording (${audioVoiceLang}) — click mic again to transcribe`);
        return;
      } catch {
        // fallback to Web Speech API
      }
    }
    startBrowserSpeechFallback();
  };

  // Internal Concierge Greeting (Sarvam TTS)
  const handleSendConciergeGreeting = (attendee: EventAttendee) => {
    const lang = mapAttendeeLang(attendee.languagePref);
    setActiveAttendeeId(attendee.id);
    setAudioVoiceLang(lang);
    setActiveSubTab('assistant');

    const liveSess = agenda.find((a) => a.status === 'live');
    const greeting = `Namaste ${attendee.name} (${attendee.badgeCode})! Internal concierge sync ready for ${
      activeEvent?.title || 'the event'
    }.${
      liveSess
        ? ` Live right now: "${liveSess.title}" in ${liveSess.stage}.`
        : ''
    } Check your track updates and approved announcements here anytime.`;

    setConciergeNotice(`Internal concierge voice greeting prepared for ${attendee.name} (${attendee.badgeCode}).`);
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-concierge-${Date.now()}`,
        sender: 'ai',
        text: greeting,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sourcesUsed: ['event_overview', 'agenda'],
        provider: 'Sarvam TTS Concierge',
      },
    ]);
    void playAiVoice(greeting, lang);
  };

  // --- Live Q&A State ---
  const [qaSessionId, setQaSessionId] = useState<string>('');
  const [qaAttendeeName, setQaAttendeeName] = useState<string>(selectedAttendee.name);
  const [qaQuestionText, setQaQuestionText] = useState('');
  const [isSubmittingQa, setIsSubmittingQa] = useState(false);
  const [qaFeedback, setQaFeedback] = useState<string | null>(null);
  const [isModeratorMode, setIsModeratorMode] = useState(false);
  const [qaFilterSession, setQaFilterSession] = useState<string>('all');
  const [qaFilterStatus, setQaFilterStatus] = useState<'all' | QaQuestion['status']>('all');

  useEffect(() => {
    setQaAttendeeName(selectedAttendee.name);
  }, [selectedAttendee.name]);

  const projectQaQuestions = useMemo(
    () => qaQuestions.filter((q) => q.projectId === activeEvent?.id),
    [qaQuestions, activeEvent?.id]
  );

  // Count questions sharing a duplicateGroupId
  const duplicateGroupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of projectQaQuestions) {
      if (q.duplicateGroupId) {
        counts.set(q.duplicateGroupId, (counts.get(q.duplicateGroupId) || 0) + 1);
      }
    }
    return counts;
  }, [projectQaQuestions]);

  const sortedPublicQuestions = useMemo(() => {
    const priorityRank = { pinned: 0, high: 1, normal: 2 };
    return projectQaQuestions
      .filter((q) => q.status === 'approved' || q.status === 'answered')
      .filter((q) => qaFilterSession === 'all' || q.sessionId === qaFilterSession)
      .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  }, [projectQaQuestions, qaFilterSession]);

  const moderatorQuestions = useMemo(() => {
    const priorityRank = { pinned: 0, high: 1, normal: 2 };
    return projectQaQuestions
      .filter((q) => qaFilterStatus === 'all' || q.status === qaFilterStatus)
      .filter((q) => qaFilterSession === 'all' || q.sessionId === qaFilterSession)
      .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  }, [projectQaQuestions, qaFilterStatus, qaFilterSession]);

  const pendingQaCount = useMemo(
    () => projectQaQuestions.filter((q) => q.status === 'pending').length,
    [projectQaQuestions]
  );

  const handleSubmitQa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaQuestionText.trim() || !activeEvent || isSubmittingQa) return;

    setIsSubmittingQa(true);
    setQaFeedback(null);
    const selectedSess = agenda.find((s) => s.id === qaSessionId);

    try {
      const res = await fetch('/api/intelligence/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: qaQuestionText.trim(),
          existingQuestions: projectQaQuestions,
          sessionTitle: selectedSess?.title,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();

      const category = res.ok && data.category ? data.category : 'general';
      const duplicateGroupId = res.ok && data.duplicateGroupId ? data.duplicateGroupId : undefined;
      const similarCount = duplicateGroupId
        ? (duplicateGroupCounts.get(duplicateGroupId) || 1) + 1
        : 1;
      const priority: QaQuestion['priority'] =
        res.ok && data.suggestedPriority ? data.suggestedPriority : 'normal';

      submitQaQuestion({
        projectId: activeEvent.id,
        sessionId: selectedSess?.id,
        sessionTitle: selectedSess?.title,
        attendeeName: qaAttendeeName.trim() || 'Anonymous Attendee',
        questionText: qaQuestionText.trim(),
        category,
        duplicateGroupId,
        similarCount,
        priority,
        status: 'pending',
        moderatorNote: data.isDuplicate && data.similarityReason ? data.similarityReason : undefined,
      });

      setQaQuestionText('');
      setQaFeedback(
        data.isDuplicate
          ? `Question submitted for moderator review! Categorized as "${category}" and grouped with ${similarCount - 1} similar question(s).`
          : `Question submitted for moderator review under "${category}".`
      );
    } catch {
      submitQaQuestion({
        projectId: activeEvent.id,
        sessionId: selectedSess?.id,
        sessionTitle: selectedSess?.title,
        attendeeName: qaAttendeeName.trim() || 'Anonymous Attendee',
        questionText: qaQuestionText.trim(),
        category: 'general',
        status: 'pending',
      });
      setQaQuestionText('');
      setQaFeedback('Question submitted to the moderator queue.');
    } finally {
      setIsSubmittingQa(false);
    }
  };

  // --- Roster & Add Attendee State ---
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('+91 ');
  const [newRole, setNewRole] = useState<EventAttendee['role']>('hacker');
  const [newTrack, setNewTrack] = useState('Multilingual Voice AI & Indic LLMs');
  const [newTeam, setNewTeam] = useState('');
  const [newLang, setNewLang] = useState<'en' | 'hi' | 'ta' | 'te' | 'kn' | 'bn' | 'mr'>('hi');

  const handleCreateAttendee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !activeEvent) return;

    const added = addAttendee(activeEvent.id, {
      name: newName.trim(),
      email: newEmail.trim(),
      phone: newPhone.trim() || '+91 99000 00000',
      role: newRole,
      track: newTrack,
      teamName: newTeam.trim() || (newRole === 'hacker' ? `Team ${newName.split(' ')[0]}` : undefined),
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
    setActiveSubTab('assistant');
  };

  const filteredAttendees = attendees.filter((a) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      a.name.toLowerCase().includes(q) ||
      (a.teamName && a.teamName.toLowerCase().includes(q)) ||
      a.badgeCode.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q);
    const matchesRole = roleFilter === 'all' || a.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const liveSessions = agenda.filter((a) => a.status === 'live');
  const upcomingSessions = agenda.filter((a) => a.status === 'upcoming' || a.status === 'delayed').slice(0, 4);

  return (
    <div className="space-y-5">
      {/* Top Event Header */}
      <div
        className="rounded-xl p-5"
        style={{
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(59, 130, 246, 0.06) 100%)',
          border: '1px solid var(--accent-border)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="badge badge-accent uppercase font-mono text-[10px]">
                Audience Experience
              </span>
              <span className="text-caption font-mono" style={{ color: 'var(--text-tertiary)' }}>
                {activeEvent?.locationOrPlatform}
              </span>
            </div>
            <h1 className="text-display text-xl sm:text-2xl">{activeEvent?.title || 'Live Event Portal'}</h1>
            <p className="text-body mt-1 max-w-2xl">
              Grounded multilingual Event Concierge, Live Audience Q&amp;A with duplicate grouping, and Attendee Directory. Schedule updates approved in Operations reflect here automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select Event"
              value={activeEvent?.id || ''}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
              style={{
                background: 'var(--bg-surface-2)',
                color: 'var(--text-primary)',
                border: '1px solid var(--accent-border)',
              }}
            >
              {eventProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>

            <button onClick={() => setShowAddModal(true)} className="btn-primary text-xs">
              <Plus className="h-3.5 w-3.5" />
              <span>Add Attendee</span>
            </button>
          </div>
        </div>

        {conciergeNotice && (
          <div
            className="mt-3 rounded-lg px-3 py-2 text-xs flex items-center justify-between"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--accent-border)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-center gap-2">
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>{conciergeNotice}</span>
            </div>
            <button onClick={() => setConciergeNotice(null)} className="text-zinc-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Sub-Tabs Navigation */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveSubTab('assistant')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-default"
            style={{
              background: activeSubTab === 'assistant' ? 'var(--accent)' : 'var(--bg-surface-2)',
              color: activeSubTab === 'assistant' ? 'var(--text-inverse)' : 'var(--text-secondary)',
              border: `1px solid ${activeSubTab === 'assistant' ? 'var(--accent)' : 'var(--border-subtle)'}`,
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Audience Assistant</span>
          </button>

          <button
            onClick={() => setActiveSubTab('qa')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-default"
            style={{
              background: activeSubTab === 'qa' ? 'var(--accent)' : 'var(--bg-surface-2)',
              color: activeSubTab === 'qa' ? 'var(--text-inverse)' : 'var(--text-secondary)',
              border: `1px solid ${activeSubTab === 'qa' ? 'var(--accent)' : 'var(--border-subtle)'}`,
            }}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Live Q&amp;A ({projectQaQuestions.length})</span>
            {pendingQaCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-black font-bold">
                {pendingQaCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab('roster')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-default"
            style={{
              background: activeSubTab === 'roster' ? 'var(--accent)' : 'var(--bg-surface-2)',
              color: activeSubTab === 'roster' ? 'var(--text-inverse)' : 'var(--text-secondary)',
              border: `1px solid ${activeSubTab === 'roster' ? 'var(--accent)' : 'var(--border-subtle)'}`,
            }}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Attendee Directory &amp; Roster ({attendees.length})</span>
          </button>
        </div>

        {/* Active Profile Picker */}
        <div className="flex items-center gap-2">
          <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Viewing as:
          </span>
          <select
            aria-label="Active Attendee Profile"
            value={selectedAttendee.id}
            onChange={(e) => setActiveAttendeeId(e.target.value)}
            className="rounded px-2.5 py-1.5 text-xs font-medium cursor-pointer max-w-[230px]"
            style={{
              background: 'var(--bg-surface-2)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {attendees.map((att) => (
              <option key={att.id} value={att.id}>
                {att.name} ({att.role.toUpperCase()} • {att.badgeCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SUB-TAB 1: GROUNDED AUDIENCE ASSISTANT */}
      {activeSubTab === 'assistant' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left Column: Live Grounded Schedule, Approved Announcements & Venue Card */}
          <div className="space-y-4">
            {/* Live Now & Upcoming (strictly from live project agenda) */}
            <div
              className="rounded-xl p-4 space-y-3"
              style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Live Schedule Snapshot</span>
                </span>
                <span className="badge badge-accent text-[9px]">Synced</span>
              </div>

              {liveSessions.length > 0 && (
                <div className="space-y-1.5">
                  {liveSessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg p-2.5 bg-emerald-950/40 border border-emerald-500/40 space-y-0.5"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400">
                        <span>● LIVE NOW</span>
                        <span>{s.time}</span>
                      </div>
                      <div className="text-xs font-bold text-white">{s.title}</div>
                      <div className="text-[11px] text-zinc-300">
                        {s.speaker} • {s.stage}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase text-zinc-500">Upcoming / Updated</div>
                {upcomingSessions.length === 0 ? (
                  <div className="text-[11px] text-zinc-500">No upcoming sessions listed.</div>
                ) : (
                  upcomingSessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg p-2 bg-black/30 border border-zinc-800/80 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-zinc-400">{s.time}</span>
                        <span
                          className={`badge text-[9px] ${
                            s.status === 'delayed' ? 'badge-warning' : 'badge-neutral'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <div className="font-semibold text-zinc-100">{s.title}</div>
                      <div className="text-[10px] text-zinc-400">
                        {s.speaker} • {s.stage}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Approved Stage Announcements Feed */}
            <div
              className="rounded-xl p-4 space-y-2.5"
              style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Megaphone className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Official Updates ({publicAnnouncements.length})</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-500">Approved Only</span>
              </div>

              {publicAnnouncements.length === 0 ? (
                <div className="text-[11px] text-zinc-500">No public announcements issued yet.</div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {publicAnnouncements.slice(0, 5).map((ann) => (
                    <div
                      key={ann.id}
                      className="rounded-lg p-2.5 bg-black/30 border border-zinc-800/80 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400">
                        <span>{ann.hallName || 'All Zones'}</span>
                        <span>{ann.playedAt || ann.approvedAt || ann.createdAt}</span>
                      </div>
                      <p className="text-zinc-200 leading-relaxed">{ann.script}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Venue & Help Desk Grounding Card */}
            {venue && (
              <div
                className="rounded-xl p-4 space-y-2.5 text-xs"
                style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 font-bold text-white">
                  <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Venue &amp; Help Guide</span>
                </div>
                <div className="space-y-1.5 text-[11px] text-zinc-300">
                  {venue.wifiSsid && (
                    <div className="rounded p-2 bg-black/40 border border-zinc-800 font-mono">
                      <div>
                        Wi-Fi: <strong className="text-white">{venue.wifiSsid}</strong>
                      </div>
                      {venue.wifiPassword && (
                        <div>
                          Pass: <strong className="text-emerald-400">{venue.wifiPassword}</strong>
                        </div>
                      )}
                    </div>
                  )}
                  {venue.registrationLocation && (
                    <div>
                      <strong className="text-zinc-400">Registration:</strong> {venue.registrationLocation}
                    </div>
                  )}
                  {venue.cafeteriaLocation && (
                    <div>
                      <strong className="text-zinc-400">Cafeteria:</strong> {venue.cafeteriaLocation}
                    </div>
                  )}
                  {venue.helpDeskLocation && (
                    <div>
                      <strong className="text-zinc-400">Help Desk:</strong> {venue.helpDeskLocation}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right 2 Columns: Grounded Conversational Assistant */}
          <div
            className="lg:col-span-2 rounded-xl flex flex-col justify-between overflow-hidden"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
              minHeight: '580px',
            }}
          >
            {/* Assistant Header */}
            <div
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              style={{
                background: 'var(--bg-surface-2)',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg flex items-center justify-center bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Event Audience Assistant</span>
                    <span className="status-dot status-dot-live" />
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                    Strictly grounded in live schedule &amp; approved announcements • Sarvam Bulbul TTS
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Assistant Language"
                  value={audioVoiceLang}
                  onChange={(e) => setAudioVoiceLang(e.target.value as IndicLanguageCode)}
                  className="bg-black/50 border border-zinc-800 rounded px-2 py-1 text-[11px] text-white"
                >
                  {LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => setAutoSpeakReplies((v) => !v)}
                  className={`px-2 py-1 rounded text-[10px] font-mono border ${
                    autoSpeakReplies
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                  }`}
                >
                  Auto-Speak: {autoSpeakReplies ? 'ON' : 'OFF'}
                </button>

                {isSpeaking && (
                  <button
                    onClick={stopAiVoice}
                    className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 text-[10px] flex items-center gap-1"
                  >
                    <VolumeX className="h-3 w-3" />
                    <span>Stop Voice</span>
                  </button>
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
                    className={`flex items-start gap-2.5 ${isAi ? 'justify-start' : 'justify-end'}`}
                  >
                    {isAi && (
                      <div className="h-7 w-7 rounded-full flex items-center justify-center bg-emerald-500/20 text-emerald-400 text-[10px] font-bold flex-shrink-0 mt-0.5">
                        AI
                      </div>
                    )}

                    <div
                      className={`rounded-xl px-4 py-3 max-w-[88%] text-xs leading-relaxed whitespace-pre-line ${
                        isAi
                          ? 'bg-zinc-900 border border-zinc-800 text-zinc-100'
                          : 'bg-emerald-600 text-white font-medium ml-auto'
                      }`}
                    >
                      <div>{m.text}</div>

                      {isAi && m.redirectToOrganizer && (
                        <div className="mt-2 rounded p-2 bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-1.5">
                          <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                          <span>
                            Not listed in official event guide — please check with{' '}
                            {venue?.helpDeskLocation || 'the Event Organizer Help Desk'}.
                          </span>
                        </div>
                      )}

                      {isAi && m.sourcesUsed && m.sourcesUsed.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {m.sourcesUsed.map((src) => (
                            <span
                              key={src}
                              className="px-1.5 py-0.5 rounded bg-black/40 border border-zinc-800 text-[9px] font-mono text-zinc-400"
                            >
                              {src}
                            </span>
                          ))}
                          {m.provider && (
                            <span className="text-[9px] font-mono text-zinc-500 ml-1">
                              • {m.provider}
                            </span>
                          )}
                        </div>
                      )}

                      {isAi && m.suggestedFollowUps && m.suggestedFollowUps.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.suggestedFollowUps.map((fq) => (
                            <button
                              key={fq}
                              onClick={() => void handleSendMessage(fq)}
                              className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border border-zinc-700"
                            >
                              {fq}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="mt-1.5 flex items-center justify-between text-[10px] opacity-70">
                        <span>{m.timestamp}</span>
                        {isAi && (
                          <button
                            onClick={() => void playAiVoice(m.text)}
                            className="hover:opacity-100 flex items-center gap-1 text-emerald-400 font-medium ml-3"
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
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span className="status-dot status-dot-live" />
                  <span>Checking live event schedule &amp; approved announcements...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Inquiries */}
            <div
              className="px-4 py-2 flex items-center gap-1.5 overflow-x-auto text-[11px]"
              style={{
                background: 'var(--bg-surface-0)',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              {QUICK_INQUIRIES.map((q) => {
                const Icon = q.icon;
                return (
                  <button
                    key={q.label}
                    onClick={() => void handleSendMessage(q.query)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full whitespace-nowrap transition-default bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700/60"
                  >
                    <Icon className="h-3 w-3 text-emerald-400" />
                    <span>{q.label}</span>
                  </button>
                );
              })}
            </div>

            {micStatusMsg && (
              <div className="px-4 py-1.5 text-[11px] font-mono text-amber-300 bg-black/50 border-t border-zinc-800">
                {micStatusMsg}
              </div>
            )}

            {/* Input Bar */}
            <div
              className="p-3 flex items-center gap-2"
              style={{
                background: 'var(--bg-surface-2)',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => void toggleVoiceRecording()}
                className={`p-2.5 rounded-lg transition-default flex items-center justify-center ${
                  isRecording
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                }`}
                title={isRecording ? 'Stop recording' : 'Speak your question'}
              >
                <Mic className={`h-4 w-4 ${isRecording ? 'text-white' : 'text-emerald-400'}`} />
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSendMessage();
                }}
                placeholder="Ask about current session, next session, speaker, cafeteria, Wi-Fi, rules, or schedule changes..."
                className="flex-1 bg-black/40 border border-zinc-800 rounded-lg px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />

              <button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={!inputText.trim() || isProcessing}
                className="btn-primary"
                style={{ padding: '8px 16px' }}
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ask</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: LIVE Q&A + MODERATOR REVIEW */}
      {activeSubTab === 'qa' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left: Submit Question Form */}
          <div
            className="rounded-xl p-5 space-y-4 h-fit"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)' }}
          >
            <div>
              <h3 className="text-subheading text-sm font-bold text-white flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span>Ask a Question (Live Q&amp;A)</span>
              </h3>
              <p className="text-[11px] text-zinc-400 mt-1">
                Questions are automatically categorized and checked for duplicates before moderator review.
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmitQa(e)} className="space-y-3">
              <div>
                <label className="text-label mb-1 block">Session (Optional)</label>
                <select
                  aria-label="Select Session for Q&A"
                  value={qaSessionId}
                  onChange={(e) => setQaSessionId(e.target.value)}
                  className="w-full bg-black/40 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="">General Event Q&amp;A</option>
                  {agenda.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.time} — {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-label mb-1 block">Your Name</label>
                <input
                  type="text"
                  required
                  value={qaAttendeeName}
                  onChange={(e) => setQaAttendeeName(e.target.value)}
                  placeholder="Your name or team"
                  className="w-full bg-black/40 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-label mb-1 block">Question</label>
                <textarea
                  required
                  rows={4}
                  value={qaQuestionText}
                  onChange={(e) => setQaQuestionText(e.target.value)}
                  placeholder="Type your question for the speaker or organizers..."
                  className="w-full bg-black/40 border border-zinc-800 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingQa || !qaQuestionText.trim()}
                className="w-full btn-primary justify-center text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSubmittingQa ? 'Categorizing & Submitting...' : 'Submit Question'}</span>
              </button>
            </form>

            {qaFeedback && (
              <div className="rounded-lg p-2.5 text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                {qaFeedback}
              </div>
            )}
          </div>

          {/* Right 2 Cols: Public Q&A Board + Moderator Review Toggle */}
          <div className="lg:col-span-2 space-y-4">
            <div
              className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter Q&A by Session"
                  value={qaFilterSession}
                  onChange={(e) => setQaFilterSession(e.target.value)}
                  className="bg-black/40 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white max-w-[240px]"
                >
                  <option value="all">All Sessions</option>
                  {agenda.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>

                {isModeratorMode && (
                  <select
                    aria-label="Filter Q&A by Status"
                    value={qaFilterStatus}
                    onChange={(e) => setQaFilterStatus(e.target.value as 'all' | QaQuestion['status'])}
                    className="bg-black/40 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending">Pending ({pendingQaCount})</option>
                    <option value="approved">Approved</option>
                    <option value="answered">Answered</option>
                    <option value="rejected">Rejected</option>
                  </select>
                )}
              </div>

              <button
                onClick={() => setIsModeratorMode((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-default ${
                  isModeratorMode
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>
                  {isModeratorMode ? 'Exit Moderator Review' : `Moderator Review (${pendingQaCount} pending)`}
                </span>
              </button>
            </div>

            <div className="space-y-3">
              {(isModeratorMode ? moderatorQuestions : sortedPublicQuestions).length === 0 ? (
                <div
                  className="rounded-xl p-8 text-center text-xs text-zinc-400"
                  style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
                >
                  {isModeratorMode
                    ? 'No Q&A questions match the selected filter.'
                    : 'No approved questions yet. Submit a question on the left!'}
                </div>
              ) : (
                (isModeratorMode ? moderatorQuestions : sortedPublicQuestions).map((q) => {
                  const groupCount = q.duplicateGroupId
                    ? Math.max(q.similarCount || 1, duplicateGroupCounts.get(q.duplicateGroupId) || 1)
                    : q.similarCount || 1;

                  return (
                    <div
                      key={q.id}
                      className="rounded-xl p-4 space-y-2.5"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border:
                          q.priority === 'pinned'
                            ? '1px solid var(--accent-border)'
                            : '1px solid var(--border-default)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {q.priority === 'pinned' && (
                            <span className="badge badge-accent text-[9px] font-mono">
                              <Pin className="h-2.5 w-2.5" /> PINNED
                            </span>
                          )}
                          {q.priority === 'high' && (
                            <span className="badge badge-warning text-[9px] font-mono">HIGH PRIORITY</span>
                          )}
                          <span className="badge badge-neutral text-[9px] font-mono uppercase">
                            {q.category}
                          </span>
                          {groupCount > 1 && (
                            <span className="badge badge-warning text-[9px] font-mono">
                              {groupCount} similar asked
                            </span>
                          )}
                          <span
                            className={`badge text-[9px] font-mono uppercase ${
                              q.status === 'approved'
                                ? 'badge-accent'
                                : q.status === 'answered'
                                ? 'badge-neutral'
                                : q.status === 'rejected'
                                ? 'badge-error'
                                : 'badge-warning'
                            }`}
                          >
                            {q.status}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500">{q.createdAt}</span>
                      </div>

                      <p className="text-sm font-semibold text-white leading-snug">{q.questionText}</p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                        <div>
                          Asked by <strong className="text-zinc-200">{q.attendeeName}</strong>
                          {q.sessionTitle && (
                            <span className="text-zinc-500"> • {q.sessionTitle}</span>
                          )}
                        </div>
                        {q.moderatorNote && (
                          <div className="text-[10px] font-mono text-emerald-400">{q.moderatorNote}</div>
                        )}
                      </div>

                      {isModeratorMode && (
                        <div className="pt-2.5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              onClick={() => moderateQaQuestion(q.id, 'approved')}
                              className="btn-secondary text-[11px] text-emerald-300 border-emerald-500/30"
                              style={{ padding: '4px 9px' }}
                            >
                              <Check className="h-3 w-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              onClick={() => moderateQaQuestion(q.id, 'answered')}
                              className="btn-secondary text-[11px]"
                              style={{ padding: '4px 9px' }}
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                              <span>Mark Answered</span>
                            </button>
                            <button
                              onClick={() => moderateQaQuestion(q.id, 'rejected')}
                              className="btn-secondary text-[11px] text-rose-300 border-rose-500/30"
                              style={{ padding: '4px 9px' }}
                            >
                              <Ban className="h-3 w-3" />
                              <span>Reject</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono text-zinc-500">Priority:</span>
                            {(['normal', 'high', 'pinned'] as const).map((prio) => (
                              <button
                                key={prio}
                                onClick={() => setQaPriority(q.id, prio)}
                                className={`px-2 py-0.5 rounded text-[10px] font-mono capitalize border ${
                                  q.priority === prio
                                    ? 'bg-emerald-600 text-white border-emerald-500 font-bold'
                                    : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                                }`}
                              >
                                {prio}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ATTENDEE DIRECTORY & ROSTER */}
      {activeSubTab === 'roster' && (
        <div className="space-y-4">
          <div
            className="rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)' }}
          >
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, team, badge, email..."
                className="w-full bg-black/40 border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              {['all', 'hacker', 'mentor', 'judge', 'vip', 'attendee'].map((role) => (
                <button
                  key={role}
                  onClick={() => setRoleFilter(role)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap capitalize transition-default ${
                    roleFilter === role
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'bg-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  {role === 'all' ? 'All Roles' : role}
                </button>
              ))}

              <button
                onClick={() => setShowAddModal(true)}
                className="btn-primary text-xs ml-auto sm:ml-2 whitespace-nowrap"
                style={{ padding: '6px 12px' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Attendee</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredAttendees.map((att) => {
              const isSelected = selectedAttendee.id === att.id;
              return (
                <div
                  key={att.id}
                  className={`rounded-xl p-4 transition-all flex flex-col justify-between ${
                    isSelected ? 'ring-2 ring-emerald-500/80' : ''
                  }`}
                  style={{
                    background: 'var(--bg-surface-1)',
                    border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="badge badge-accent uppercase font-mono text-[9px]">{att.role}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`badge text-[9px] font-mono ${
                            att.checkInStatus === 'checked_in'
                              ? 'badge-accent'
                              : att.checkInStatus === 'registered'
                              ? 'badge-warning'
                              : 'badge-neutral'
                          }`}
                        >
                          {att.checkInStatus.replace('_', ' ')}
                        </span>
                        <span className="font-mono text-xs font-bold text-zinc-400">{att.badgeCode}</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div
                        className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0"
                        style={{
                          background: 'var(--accent-subtle)',
                          color: 'var(--accent)',
                          border: '1px solid var(--accent-border)',
                        }}
                      >
                        {att.name.charAt(0)}
                      </div>
                      <div className="overflow-hidden">
                        <h4 className="text-sm font-bold text-white truncate">{att.name}</h4>
                        <div className="text-xs text-zinc-400 truncate">
                          {att.teamName || 'Individual'} • {att.email}
                        </div>
                        <div className="text-[11px] font-mono text-emerald-400 mt-0.5">{att.phone}</div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-zinc-800 text-[11px] space-y-1 text-zinc-400">
                      <div>
                        <strong className="text-zinc-300">Track:</strong> {att.track || 'General'}
                      </div>
                      {att.lastAiInteraction && (
                        <div className="text-[10px] text-zinc-500 truncate italic">
                          Last inquiry: &ldquo;{att.lastAiInteraction}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        setActiveAttendeeId(att.id);
                        setActiveSubTab('assistant');
                      }}
                      className="btn-primary text-xs flex-1 justify-center"
                      style={{ padding: '6px 10px' }}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Open Assistant</span>
                    </button>

                    <button
                      onClick={() => handleSendConciergeGreeting(att)}
                      className="btn-secondary text-[11px]"
                      style={{ padding: '6px 10px' }}
                      title="Play Sarvam TTS Concierge Greeting"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Voice Brief</span>
                    </button>

                    {activeEvent && (
                      <button
                        onClick={() =>
                          updateAttendee(activeEvent.id, {
                            ...att,
                            checkInStatus:
                              att.checkInStatus === 'checked_in' ? 'registered' : 'checked_in',
                          })
                        }
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                        title="Toggle Check-in Status"
                      >
                        <Shield className="h-3.5 w-3.5 text-emerald-400" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ADD ATTENDEE MODAL */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-panel max-w-md w-full p-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-400" />
                <h3 className="text-subheading font-bold text-white">
                  Register Attendee — {activeEvent?.title}
                </h3>
              </div>
              <button onClick={() => setShowAddModal(false)} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAttendee} className="space-y-3.5 mt-4">
              <div>
                <label className="text-label mb-1 block">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Vikramaditya Rathore"
                  className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-label mb-1 block">Email</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="vikram@bharatai.org"
                    className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-label mb-1 block">Phone Number</label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 98000 00000"
                    className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-label mb-1 block">Role</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as EventAttendee['role'])}
                    className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                  >
                    <option value="hacker">Hacker / Builder</option>
                    <option value="mentor">Technical Mentor</option>
                    <option value="judge">Grand Jury Judge</option>
                    <option value="vip">Dignitary / VIP</option>
                    <option value="attendee">General Attendee</option>
                  </select>
                </div>
                <div>
                  <label className="text-label mb-1 block">Language Preference</label>
                  <select
                    value={newLang}
                    onChange={(e) =>
                      setNewLang(e.target.value as 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'bn' | 'mr')
                    }
                    className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                  >
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="en">English (Indian)</option>
                    <option value="ta">தமிழ் (Tamil)</option>
                    <option value="te">తెలుగు (Telugu)</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    <option value="bn">বাংলা (Bengali)</option>
                    <option value="mr">मराठी (Marathi)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-label mb-1 block">Track</label>
                <input
                  type="text"
                  value={newTrack}
                  onChange={(e) => setNewTrack(e.target.value)}
                  className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-label mb-1 block">Team Name (Optional)</label>
                <input
                  type="text"
                  value={newTeam}
                  onChange={(e) => setNewTeam(e.target.value)}
                  placeholder="e.g. Team BharatSpeech"
                  className="w-full bg-black/40 border border-zinc-800 rounded-lg p-2.5 text-xs text-white"
                />
              </div>

              <div className="pt-3 border-t border-zinc-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setNewName('Divya Balakrishnan');
                    setNewEmail('divya.b@techchennai.dev');
                    setNewPhone('+91 98402 33441');
                    setNewRole('hacker');
                    setNewTrack('Multilingual Voice AI & Indic LLMs');
                    setNewTeam('Team TamilVoice');
                    setNewLang('ta');
                  }}
                  className="text-xs text-zinc-400 hover:text-emerald-400 underline"
                >
                  Fill Sample Profile
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary text-xs">
                    Confirm &amp; Activate
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
