'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEchoFrame } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { deriveEventLifecycleStatus } from '@/lib/selectors';
import { speechService } from '@/lib/speech-service';
import type {
  Announcement,
  IndicLanguageCode,
  Project,
  QaQuestion,
} from '@/lib/types';
import {
  Badge,
  BadgeVariant,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Input,
  Select,
  StatusIndicator,
  TabPanel,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  HelpCircle,
  MapPin,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';

interface PublicAiMessage {
  id: string;
  sender: 'ai' | 'attendee';
  text: string;
  timestamp: string;
  sourcesUsed?: string[];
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

const QUICK_AI_PROMPTS = [
  'What is happening right now and what is next?',
  'Have there been any schedule changes or announcements?',
  'What is the Wi-Fi network and password?',
  'Where is registration and the cafeteria?',
];

function buildPublicProjectPayload(project: Project): Project {
  return {
    id: project.id,
    type: project.type,
    title: project.title,
    description: project.description,
    date: project.date,
    locationOrPlatform: project.locationOrPlatform,
    status: project.status,
    lifecycleStatus: project.lifecycleStatus,
    publicSlug: project.publicSlug,
    assignedAgentIds: [],
    metrics: {
      progressPercent: project.metrics.progressPercent,
      tasksTotal: 0,
      tasksCompleted: 0,
      speakersOrGuestsCount: project.speakers?.length || 0,
      callsMadeCount: 0,
    },
    halls: project.halls,
    agenda: project.agenda,
    venueDetails: project.venueDetails,
    faqs: project.faqs,
    sponsors: project.sponsors,
    policies: project.policies,
    tags: project.tags,
    speakers: (project.speakers || []).map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      company: s.company,
      bio: s.bio,
      email: '',
      phone: '',
      sessionTitle: s.sessionTitle,
      timeSlot: s.timeSlot,
      stage: s.stage,
      status: s.status,
      delayMinutes: s.delayMinutes,
    })),
    volunteers: undefined,
    vendors: undefined,
    attendees: undefined,
    guests: undefined,
  };
}

function getSessionStatusBadge(status: string): { variant: BadgeVariant; label: string } {
  switch (status) {
    case 'live':
      return { variant: 'success', label: 'Live Now' };
    case 'delayed':
      return { variant: 'warning', label: 'Delayed' };
    case 'completed':
      return { variant: 'neutral', label: 'Completed' };
    case 'cancelled':
      return { variant: 'danger', label: 'Cancelled' };
    default:
      return { variant: 'info', label: 'Upcoming' };
  }
}

function PublicEventPageContent() {
  const params = useParams<{ id: string }>();
  const rawId = typeof params?.id === 'string' ? decodeURIComponent(params.id) : '';

  const { projects, announcements, qaQuestions, submitQaQuestion } = useEchoFrame();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const project = useMemo(() => {
    if (!rawId) return null;
    return (
      projects.find((p) => p.id === rawId || p.publicSlug === rawId) || null
    );
  }, [projects, rawId]);

  // Strict public announcements: ONLY approved or played
  const publicAnnouncements = useMemo<Announcement[]>(() => {
    if (!project) return [];
    return announcements.filter(
      (a) =>
        a.projectId === project.id &&
        (a.status === 'approved' || a.status === 'played')
    );
  }, [announcements, project]);

  // Strict public Q&A: ONLY approved or answered
  const publicQaList = useMemo<QaQuestion[]>(() => {
    if (!project) return [];
    return qaQuestions
      .filter(
        (q) =>
          q.projectId === project.id &&
          (q.status === 'approved' || q.status === 'answered')
      )
      .sort((a, b) => {
        const rank = { pinned: 0, high: 1, normal: 2 };
        return rank[a.priority] - rank[b.priority];
      });
  }, [qaQuestions, project]);

  const publicProjectPayload = useMemo(
    () => (project ? buildPublicProjectPayload(project) : null),
    [project]
  );

  // Navigation tabs for venue info / AI / Q&A
  const [infoTab, setInfoTab] = useState<'schedule' | 'venue' | 'faqs' | 'sponsors'>('schedule');
  const [faqSearch, setFaqSearch] = useState('');

  // Ask Event AI state
  const [language, setLanguage] = useState<IndicLanguageCode>('en-IN');
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [messages, setMessages] = useState<PublicAiMessage[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const msgCounterRef = useRef(0);

  // Live Q&A submission state
  const [qaName, setQaName] = useState('');
  const [qaSessionId, setQaSessionId] = useState('');
  const [qaText, setQaText] = useState('');
  const [qaSubmitting, setQaSubmitting] = useState(false);
  const [qaNotice, setQaNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      speechService.stopListening();
      speechService.stopSpeaking();
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
    };
  }, []);

  const stopAudioPlayback = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    speechService.stopSpeaking();
    setIsSpeaking(false);
  };

  const speakText = async (text: string, lang: IndicLanguageCode = language) => {
    stopAudioPlayback();
    setIsSpeaking(true);

    try {
      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language_code: lang,
          speaker: TTS_SPEAKER_BY_LANG[lang] || 'shubh_en_narration',
        }),
      });
      const data = await res.json();

      if (res.ok && data.success && data.audioDataUri && data.provider === 'sarvam_ai') {
        const audio = new Audio(data.audioDataUri);
        activeAudioRef.current = audio;
        audio.onended = () => {
          setIsSpeaking(false);
          activeAudioRef.current = null;
        };
        audio.onerror = () => {
          setIsSpeaking(false);
          activeAudioRef.current = null;
          speechService.speak(text, { onEnd: () => setIsSpeaking(false) });
        };
        await audio.play();
        return;
      }
    } catch {
      // Fallback to Web Speech below
    }

    speechService.speak(text, {
      onEnd: () => setIsSpeaking(false),
    });
  };

  const handleAskAi = async (customQuery?: string) => {
    const queryText = (customQuery ?? aiInput).trim();
    if (!queryText || !publicProjectPayload || aiLoading) return;

    if (!customQuery) setAiInput('');

    msgCounterRef.current += 1;
    const userMsgId = `pub-usr-${msgCounterRef.current}`;
    const userMsg: PublicAiMessage = {
      id: userMsgId,
      sender: 'attendee',
      text: queryText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setAiLoading(true);

    try {
      const res = await fetch('/api/intelligence/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryText,
          project: publicProjectPayload,
          announcements: publicAnnouncements,
          language,
        }),
      });
      const data = await res.json();
      const answerText =
        data.answer ||
        `I could not find that detail in the published guide for ${publicProjectPayload.title}. Please check with the help desk.`;

      msgCounterRef.current += 1;
      const aiMsg: PublicAiMessage = {
        id: `pub-ai-${msgCounterRef.current}`,
        sender: 'ai',
        text: answerText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : undefined,
        suggestedFollowUps: Array.isArray(data.suggestedFollowUps)
          ? data.suggestedFollowUps
          : undefined,
        provider: data.provider,
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (voiceEnabled) {
        void speakText(answerText, language);
      }
    } catch {
      msgCounterRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `pub-err-${msgCounterRef.current}`,
          sender: 'ai',
          text: 'Unable to reach the Event AI assistant right now. Please try again in a moment.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      speechService.stopListening();
      setIsListening(false);
      return;
    }

    if (!speechService.isSpeechRecognitionSupported()) {
      toast({
        title: 'Voice input unavailable in this browser',
        description: 'Type your question below or switch to Chrome/Edge for voice input.',
        variant: 'warning',
      });
      return;
    }

    speechService.startListening({
      onStart: () => setIsListening(true),
      onResult: (transcript, isFinal) => {
        setAiInput(transcript);
        if (isFinal && transcript.trim()) {
          speechService.stopListening();
          setIsListening(false);
          void handleAskAi(transcript.trim());
        }
      },
      onError: () => {
        setIsListening(false);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  };

  const handleSubmitQa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !qaText.trim() || qaSubmitting) return;

    setQaSubmitting(true);
    setQaNotice(null);
    const selectedSession = (project.agenda || []).find((s) => s.id === qaSessionId);

    try {
      const res = await fetch('/api/intelligence/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: qaText.trim(),
          existingQuestions: publicQaList,
          sessionTitle: selectedSession?.title,
        }),
      });
      const data = await res.json();

      submitQaQuestion({
        projectId: project.id,
        sessionId: selectedSession?.id,
        sessionTitle: selectedSession?.title,
        attendeeName: qaName.trim() || 'Guest Attendee',
        questionText: qaText.trim(),
        category: res.ok && data.category ? data.category : 'general',
        duplicateGroupId:
          res.ok && data.duplicateGroupId ? data.duplicateGroupId : undefined,
        priority:
          res.ok && data.suggestedPriority ? data.suggestedPriority : 'normal',
        status: 'pending',
      });

      setQaText('');
      setQaNotice('Your question has been submitted for moderator review.');
      toast({
        title: 'Question submitted',
        description: 'Moderators will review it before displaying on the stage Q&A feed.',
        variant: 'success',
      });
    } catch {
      submitQaQuestion({
        projectId: project.id,
        sessionId: selectedSession?.id,
        sessionTitle: selectedSession?.title,
        attendeeName: qaName.trim() || 'Guest Attendee',
        questionText: qaText.trim(),
        category: 'general',
        status: 'pending',
      });
      setQaText('');
      setQaNotice('Your question has been queued for moderator review.');
    } finally {
      setQaSubmitting(false);
    }
  };

  if (!project) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-6"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title="Public Event Not Found"
            description="This event link may be invalid or the event is only stored in another browser session."
            action={
              <Link href="/login">
                <Button variant="primary" size="sm">
                  Go to EchoFrame Sign In
                </Button>
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const lifecycle = deriveEventLifecycleStatus(project);
  const liveSessions = (project.agenda || []).filter((a) => a.status === 'live');
  const upcomingOrDelayedSessions = (project.agenda || []).filter(
    (a) => a.status === 'upcoming' || a.status === 'delayed'
  );
  const completedSessions = (project.agenda || []).filter(
    (a) => a.status === 'completed' || a.status === 'cancelled'
  );
  const orderedAgenda = [...liveSessions, ...upcomingOrDelayedSessions, ...completedSessions];

  const publicSpeakers = project.speakers || [];
  const halls = project.halls || [];
  const sponsors = project.sponsors || [];
  const policies = Array.from(
    new Set([...(project.policies || []), ...(project.venueDetails?.rules || [])])
  );
  const faqs = (project.faqs || []).filter((faq) => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q) ||
      faq.category.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Public Portal Header */}
      <header
        className="sticky top-0 z-30"
        style={{
          background: 'var(--bg-surface-1)',
          borderBottom: '1px solid var(--border-default)',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[8px]"
              style={{ background: 'var(--accent)', color: 'var(--text-inverse)' }}
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                {project.title}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                Public Attendee Guide · No sign-in required
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Badge
              variant={
                lifecycle === 'Live'
                  ? 'success'
                  : lifecycle === 'Preparing'
                  ? 'warning'
                  : 'info'
              }
              size="sm"
              dot
            >
              {lifecycle}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleTheme}
              aria-label="Toggle Light or Dark theme"
              leftIcon={
                resolvedTheme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )
              }
            >
              {resolvedTheme === 'dark' ? 'Light' : 'Dark'}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 space-y-6">
        {/* Hero / Event Overview */}
        <Card padding="lg">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="accent" size="sm">
                  Official Attendee Portal
                </Badge>
                {project.tags.slice(0, 4).map((tag) => (
                  <Badge key={tag} variant="neutral" size="sm">
                    {tag}
                  </Badge>
                ))}
              </div>
              <h1
                className="text-xl sm:text-2xl font-bold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {project.title}
              </h1>
              {project.description && (
                <p className="text-sm max-w-3xl leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {project.description}
                </p>
              )}
              <div
                className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs pt-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  {project.date}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  {project.venueDetails?.venueName || project.locationOrPlatform}
                </span>
                {project.venueDetails?.eventTimings && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    {project.venueDetails.eventTimings}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 flex-shrink-0">
              <div
                className="rounded-[10px] px-3 py-2.5 text-center"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  Live Now
                </div>
                <div className="text-base font-bold" style={{ color: 'var(--status-success)' }}>
                  {liveSessions.length}
                </div>
              </div>
              <div
                className="rounded-[10px] px-3 py-2.5 text-center"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  Sessions
                </div>
                <div className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {orderedAgenda.length}
                </div>
              </div>
              <div
                className="rounded-[10px] px-3 py-2.5 text-center"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  Halls
                </div>
                <div className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {halls.length}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* Approved / Played Announcements Banner */}
        {publicAnnouncements.length > 0 && (
          <Card
            padding="md"
            style={{
              borderColor: 'var(--accent-border)',
              background: 'var(--accent-subtle)',
            }}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  <Megaphone className="h-4 w-4" aria-hidden="true" />
                  <span>Latest Official Announcements ({publicAnnouncements.length})</span>
                </div>
                {isSpeaking && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<VolumeX className="h-3.5 w-3.5" />}
                    onClick={stopAudioPlayback}
                  >
                    Stop Audio
                  </Button>
                )}
              </div>

              <div className="space-y-2">
                {publicAnnouncements.slice(0, 3).map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-[10px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    style={{
                      background: 'var(--bg-surface-1)',
                      border: '1px solid var(--border-default)',
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="success" size="sm">
                          {ann.status === 'played' ? 'Broadcasted' : 'Confirmed Update'}
                        </Badge>
                        {ann.hallName && (
                          <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                            {ann.hallName}
                          </span>
                        )}
                        <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {ann.playedAt || ann.approvedAt || ann.createdAt}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        {ann.script}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Volume2 className="h-3.5 w-3.5" />}
                      onClick={() => void speakText(ann.script, ann.language)}
                      className="flex-shrink-0 self-start sm:self-center"
                    >
                      Listen
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        )}

        {/* Main Interactive Grid: Schedule & Event Info (Left) + Ask Event AI & Q&A (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Schedule, Speakers, Venue/Halls, FAQs, Sponsors & Policies */}
          <div className="lg:col-span-7 space-y-5">
            <Tabs
              value={infoTab}
              onChange={(id) => setInfoTab(id as typeof infoTab)}
              ariaLabel="Public event information sections"
              items={[
                {
                  id: 'schedule',
                  label: `Schedule (${orderedAgenda.length})`,
                  icon: <Clock className="h-3.5 w-3.5" />,
                },
                {
                  id: 'venue',
                  label: `Halls & Facilities (${halls.length})`,
                  icon: <Building2 className="h-3.5 w-3.5" />,
                },
                {
                  id: 'faqs',
                  label: `FAQs (${project.faqs?.length || 0})`,
                  icon: <HelpCircle className="h-3.5 w-3.5" />,
                },
                {
                  id: 'sponsors',
                  label: `Sponsors & Rules (${sponsors.length})`,
                  icon: <Award className="h-3.5 w-3.5" />,
                },
              ]}
            />

            {/* Tab 1: Live & Upcoming Schedule + Public Speakers */}
            <TabPanel id="schedule" activeValue={infoTab} className="space-y-4">
              <Card padding="md">
                <CardHeader
                  title="Live & Upcoming Schedule"
                  subtitle="Automatically reflects approved stage and timing updates."
                  icon={<Clock className="h-4 w-4" />}
                />
                <CardContent>
                  {orderedAgenda.length === 0 ? (
                    <EmptyState
                      title="Schedule coming soon"
                      description="Sessions will appear here once published by the organizers."
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {orderedAgenda.map((item) => {
                        const badge = getSessionStatusBadge(item.status);
                        return (
                          <div
                            key={item.id}
                            className="rounded-[10px] p-3.5 space-y-1.5"
                            style={{
                              background: 'var(--bg-surface-0)',
                              border: `1px solid ${
                                item.status === 'live'
                                  ? 'var(--status-success-border)'
                                  : item.status === 'delayed'
                                  ? 'var(--status-warning-border)'
                                  : 'var(--border-subtle)'
                              }`,
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className="text-xs font-mono font-semibold"
                                    style={{ color: 'var(--accent)' }}
                                  >
                                    {item.day ? `${item.day} · ` : ''}
                                    {item.time}
                                    {item.endTime ? ` – ${item.endTime}` : ''}
                                  </span>
                                  {item.track && (
                                    <Badge variant="neutral" size="sm">
                                      {item.track}
                                    </Badge>
                                  )}
                                </div>
                                <h3
                                  className="text-sm font-semibold mt-0.5"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {item.title}
                                </h3>
                              </div>
                              <StatusIndicator
                                status={badge.variant}
                                label={badge.label}
                                pulse={item.status === 'live'}
                                className="flex-shrink-0"
                              />
                            </div>
                            <div
                              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <span>Stage: {item.stage}</span>
                              <span>Speaker: {item.speaker}</span>
                              <span>{item.durationMinutes} min</span>
                            </div>
                            {item.description && (
                              <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                                {item.description}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Public Speakers Directory */}
              {publicSpeakers.length > 0 && (
                <Card padding="md">
                  <CardHeader
                    title="Featured Speakers"
                    subtitle="Session speakers and public biographies."
                    icon={<Users className="h-4 w-4" />}
                  />
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {publicSpeakers.map((spk) => (
                        <div
                          key={spk.id}
                          className="rounded-[10px] p-3 space-y-1"
                          style={{
                            background: 'var(--bg-surface-0)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {spk.name}
                            </span>
                            {spk.status === 'delayed' && (
                              <Badge variant="warning" size="sm">
                                Delayed
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {spk.title} · {spk.company}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--accent)' }}>
                            {spk.sessionTitle} ({spk.stage})
                          </p>
                          {spk.bio && (
                            <p
                              className="text-[11px] leading-relaxed pt-0.5"
                              style={{ color: 'var(--text-tertiary)' }}
                            >
                              {spk.bio}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabPanel>

            {/* Tab 2: Halls & Facilities */}
            <TabPanel id="venue" activeValue={infoTab} className="space-y-4">
              <Card padding="md">
                <CardHeader
                  title="Venue Facilities & Essentials"
                  subtitle={project.venueDetails?.address || project.locationOrPlatform}
                  icon={<Compass className="h-4 w-4" />}
                />
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {project.venueDetails?.wifiSsid && (
                    <div
                      className="rounded-[8px] p-3 space-y-1"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                        <Wifi className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span>Event Wi-Fi</span>
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }}>
                        Network: <span className="font-mono">{project.venueDetails.wifiSsid}</span>
                      </div>
                      {project.venueDetails.wifiPassword && (
                        <div style={{ color: 'var(--text-secondary)' }}>
                          Password:{' '}
                          <span className="font-mono">{project.venueDetails.wifiPassword}</span>
                        </div>
                      )}
                    </div>
                  )}
                  {project.venueDetails?.registrationLocation && (
                    <div
                      className="rounded-[8px] p-3 space-y-1"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Registration &amp; Badges
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }}>
                        {project.venueDetails.registrationLocation}
                      </div>
                    </div>
                  )}
                  {project.venueDetails?.cafeteriaLocation && (
                    <div
                      className="rounded-[8px] p-3 space-y-1"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                        <Utensils className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span>Dining &amp; Cafeteria</span>
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }}>
                        {project.venueDetails.cafeteriaLocation}
                      </div>
                    </div>
                  )}
                  {(project.venueDetails?.helpDeskLocation ||
                    project.venueDetails?.emergencyContact) && (
                    <div
                      className="rounded-[8px] p-3 space-y-1"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Help Desk &amp; Emergency
                      </div>
                      {project.venueDetails?.helpDeskLocation && (
                        <div style={{ color: 'var(--text-secondary)' }}>
                          {project.venueDetails.helpDeskLocation}
                        </div>
                      )}
                      {project.venueDetails?.emergencyContact && (
                        <div style={{ color: 'var(--text-secondary)' }}>
                          Emergency: {project.venueDetails.emergencyContact}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card padding="md">
                <CardHeader
                  title="Halls & Stages"
                  subtitle="Capacity and zone guide across the venue."
                  icon={<Building2 className="h-4 w-4" />}
                />
                <CardContent>
                  {halls.length === 0 ? (
                    <EmptyState
                      title="No halls listed"
                      description="Hall information will appear once configured."
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {halls.map((hall) => (
                        <div
                          key={hall.id}
                          className="rounded-[10px] p-3 space-y-1.5"
                          style={{
                            background: 'var(--bg-surface-0)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {hall.name}
                            </span>
                            <Badge
                              variant={
                                hall.status === 'operational'
                                  ? 'success'
                                  : hall.status === 'issue'
                                  ? 'warning'
                                  : 'neutral'
                              }
                              size="sm"
                            >
                              {hall.status === 'operational' ? 'Open' : hall.status}
                            </Badge>
                          </div>
                          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {hall.zone} · Capacity {hall.capacity.toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabPanel>

            {/* Tab 3: FAQs */}
            <TabPanel id="faqs" activeValue={infoTab}>
              <Card padding="md">
                <CardHeader
                  title="Frequently Asked Questions"
                  subtitle="Verified answers for attendees."
                  icon={<HelpCircle className="h-4 w-4" />}
                />
                <CardContent className="space-y-3">
                  <Input
                    type="search"
                    placeholder="Search Wi-Fi, food, registration, rules..."
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    aria-label="Search FAQs"
                  />

                  {faqs.length === 0 ? (
                    <EmptyState
                      title="No matching FAQs"
                      description="Ask the Event AI Concierge on the right if you have a specific question."
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {faqs.map((faq, idx) => (
                        <div
                          key={`${faq.question}-${idx}`}
                          className="rounded-[10px] p-3 space-y-1"
                          style={{
                            background: 'var(--bg-surface-0)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="neutral" size="sm" className="uppercase">
                              {faq.category}
                            </Badge>
                            <h4
                              className="text-xs font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {faq.question}
                            </h4>
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {faq.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabPanel>

            {/* Tab 4: Sponsors & Policies */}
            <TabPanel id="sponsors" activeValue={infoTab} className="space-y-4">
              <Card padding="md">
                <CardHeader
                  title="Event Sponsors & Partners"
                  subtitle="Visit sponsor booths in the exhibition zone."
                  icon={<Award className="h-4 w-4" />}
                />
                <CardContent>
                  {sponsors.length === 0 ? (
                    <EmptyState
                      title="No sponsors listed"
                      description="Partner details have not been published for this event yet."
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sponsors.map((sp) => (
                        <div
                          key={sp.id}
                          className="rounded-[10px] p-3 space-y-1"
                          style={{
                            background: 'var(--bg-surface-0)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {sp.name}
                            </span>
                            <Badge variant="accent" size="sm" className="uppercase">
                              {sp.tier}
                            </Badge>
                          </div>
                          {sp.boothLocation && (
                            <p className="text-xs" style={{ color: 'var(--accent)' }}>
                              {sp.boothLocation}
                            </p>
                          )}
                          {sp.description && (
                            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                              {sp.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card padding="md">
                <CardHeader
                  title="Attendee Guidelines & Policies"
                  subtitle="Code of conduct and venue guidelines."
                  icon={<ShieldCheck className="h-4 w-4" />}
                />
                <CardContent>
                  {policies.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Standard venue safety and badge rules apply.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {policies.map((pol, idx) => (
                        <li
                          key={`${pol}-${idx}`}
                          className="flex items-start gap-2 rounded-[8px] p-2.5"
                          style={{
                            background: 'var(--bg-surface-0)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5 flex-shrink-0 mt-0.5"
                            style={{ color: 'var(--status-success)' }}
                          />
                          <span>{pol}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </TabPanel>
          </div>

          {/* Right 5 cols: Ask Event AI + Live Q&A */}
          <div className="lg:col-span-5 space-y-5">
            {/* Ask Event AI */}
            <Card padding="md">
              <CardHeader
                title="Ask Event AI"
                subtitle="Grounded multilingual voice & text assistant powered by Sarvam AI."
                icon={<Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (voiceEnabled) stopAudioPlayback();
                      setVoiceEnabled((v) => !v);
                    }}
                    leftIcon={
                      voiceEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )
                    }
                  >
                    {voiceEnabled ? 'Voice On' : 'Muted'}
                  </Button>
                }
              />
              <CardContent className="space-y-3">
                <Select
                  label="Preferred Language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>

                {/* Quick Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_AI_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleAskAi(prompt)}
                      className="rounded-[6px] px-2.5 py-1 text-[11px] font-medium transition-default cursor-pointer hover:bg-[var(--bg-surface-2)]"
                      style={{
                        background: 'var(--bg-surface-0)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Conversation */}
                <div
                  className="rounded-[10px] p-3 space-y-2.5 max-h-64 overflow-y-auto"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {messages.length === 0 ? (
                    <p className="text-xs text-center py-6" style={{ color: 'var(--text-tertiary)' }}>
                      Ask about live sessions, Wi-Fi, hall directions, sponsors, or official
                      announcements in English or Indian languages.
                    </p>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-[8px] p-2.5 text-xs space-y-1"
                        style={{
                          background:
                            msg.sender === 'attendee'
                              ? 'var(--accent-subtle)'
                              : 'var(--bg-surface-1)',
                          border: `1px solid ${
                            msg.sender === 'attendee'
                              ? 'var(--accent-border)'
                              : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {msg.sender === 'attendee' ? 'You' : 'Event AI Concierge'}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                            {msg.timestamp}
                          </span>
                        </div>
                        <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                          {msg.text}
                        </p>
                        {msg.sender === 'ai' && (
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                              {msg.sourcesUsed?.length
                                ? `Sources: ${msg.sourcesUsed.join(', ')}`
                                : 'Grounded public guide'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void speakText(msg.text, language)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:underline"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Volume2 className="h-3 w-3" />
                              Play
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Ask Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskAi();
                  }}
                  className="flex items-center gap-2"
                >
                  <Input
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    placeholder="Ask anything about the event..."
                    aria-label="Ask Event AI"
                    containerClassName="flex-1"
                  />
                  <Button
                    type="button"
                    variant={isListening ? 'danger' : 'secondary'}
                    size="md"
                    onClick={handleToggleVoiceInput}
                    aria-label={isListening ? 'Stop voice input' : 'Ask with voice'}
                    title={isListening ? 'Stop listening' : 'Speak question'}
                  >
                    {isListening ? (
                      <MicOff className="h-4 w-4" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={aiLoading}
                    aria-label="Send question to AI"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Live Q&A */}
            <Card padding="md">
              <CardHeader
                title="Live Audience Q&A"
                subtitle="Submit a question for the stage speaker or browse approved Q&A."
                icon={<MessageSquare className="h-4 w-4" />}
                action={
                  <Badge variant="info" size="sm">
                    {publicQaList.length} Published
                  </Badge>
                }
              />
              <CardContent className="space-y-4">
                <form onSubmit={handleSubmitQa} className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      placeholder="Your name (optional)"
                      value={qaName}
                      onChange={(e) => setQaName(e.target.value)}
                      aria-label="Your name"
                    />
                    <Select
                      value={qaSessionId}
                      onChange={(e) => setQaSessionId(e.target.value)}
                      aria-label="Select session for question"
                    >
                      <option value="">General Event Question</option>
                      {orderedAgenda.map((sess) => (
                        <option key={sess.id} value={sess.id}>
                          {sess.title}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <Textarea
                    rows={2}
                    required
                    placeholder="Ask a question for the speaker or panel..."
                    value={qaText}
                    onChange={(e) => setQaText(e.target.value)}
                    aria-label="Question text"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                      Reviewed by moderators before stage display
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={qaSubmitting}
                      leftIcon={<Send className="h-3.5 w-3.5" />}
                    >
                      Submit Question
                    </Button>
                  </div>

                  {qaNotice && (
                    <div
                      role="status"
                      className="rounded-[8px] px-3 py-2 text-xs"
                      style={{
                        background: 'var(--status-success-bg)',
                        border: '1px solid var(--status-success-border)',
                        color: 'var(--status-success)',
                      }}
                    >
                      {qaNotice}
                    </div>
                  )}
                </form>

                {/* Approved / Answered Questions Feed */}
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {publicQaList.length === 0 ? (
                    <p className="text-xs text-center py-4" style={{ color: 'var(--text-tertiary)' }}>
                      No approved audience questions yet. Be the first to ask!
                    </p>
                  ) : (
                    publicQaList.map((q) => (
                      <div
                        key={q.id}
                        className="rounded-[8px] p-2.5 space-y-1 text-xs"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge
                              variant={q.status === 'answered' ? 'success' : 'info'}
                              size="sm"
                            >
                              {q.status === 'answered' ? 'Answered' : 'Approved'}
                            </Badge>
                            {q.priority === 'pinned' && (
                              <Badge variant="accent" size="sm">
                                Pinned
                              </Badge>
                            )}
                            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                              {q.attendeeName}
                            </span>
                          </div>
                          <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                            {q.category}
                          </span>
                        </div>
                        <p style={{ color: 'var(--text-primary)' }}>{q.questionText}</p>
                        {q.sessionTitle && (
                          <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                            Session: {q.sessionTitle}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <footer
        className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{
          color: 'var(--text-tertiary)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <span>{project.title} · Powered by EchoFrame &amp; Sarvam AI</span>
        <Link href="/login" className="hover:underline" style={{ color: 'var(--text-secondary)' }}>
          Organizer Sign In
        </Link>
      </footer>
    </div>
  );
}

export default function PublicEventPage() {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-screen flex items-center justify-center p-6 text-sm"
          style={{ background: 'var(--bg-app)', color: 'var(--text-secondary)' }}
        >
          Loading public event portal...
        </div>
      }
    >
      <PublicEventPageContent />
    </Suspense>
  );
}
