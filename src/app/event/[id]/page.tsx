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
  DecorationRequirement,
  IndicLanguageCode,
  Project,
  PublicPortalConfig,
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
  LoadingState,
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
  Info,
  MapPin,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Palette,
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

interface PublicSpeakerSummary {
  id: string;
  name: string;
  title: string;
  company: string;
  bio?: string;
  sessionTitle: string;
  timeSlot: string;
  stage: string;
  status: string;
}

interface PublicDecorationPreview {
  id: string;
  areaName: string;
  title: string;
  theme?: string;
  colorPalette?: string[];
  status: DecorationRequirement['status'];
}

interface PublicEventViewModel {
  id: string;
  title: string;
  description: string;
  type: Project['type'];
  accountScope?: Project['accountScope'];
  eventCategory?: Project['eventCategory'];
  date: string;
  locationOrPlatform: string;
  status: Project['status'];
  lifecycleStatus?: Project['lifecycleStatus'];
  publicSlug?: string;
  publicConfig: PublicPortalConfig;
  halls: NonNullable<Project['halls']>;
  agenda: NonNullable<Project['agenda']>;
  speakers: PublicSpeakerSummary[];
  venueDetails?: {
    venueName: string;
    address: string;
    wifiSsid: string;
    wifiPassword?: string;
    registrationLocation?: string;
    cafeteriaLocation?: string;
    eventTimings?: string;
    rules?: string[];
    helpDeskLocation?: string;
    zones?: NonNullable<Project['venueDetails']>['zones'];
  };
  faqs: NonNullable<Project['faqs']>;
  sponsors: NonNullable<Project['sponsors']>;
  policies: NonNullable<Project['policies']>;
  decorationsPreview?: PublicDecorationPreview[];
  approvedAnnouncements: Announcement[];
  qaQuestions: Array<Omit<QaQuestion, 'moderatorNote'>>;
  tags: string[];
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
  'What is the event venue and timings?',
  'What are the important guest instructions?',
];

function getEffectivePublicConfig(raw?: Partial<PublicPortalConfig>): PublicPortalConfig {
  return {
    publicEnabled: raw?.publicEnabled ?? true,
    showSchedule: raw?.showSchedule ?? true,
    showSpeakers: raw?.showSpeakers ?? true,
    showVenue: raw?.showVenue ?? true,
    showWifi: raw?.showWifi ?? false,
    showAnnouncements: raw?.showAnnouncements ?? true,
    showQa: raw?.showQa ?? true,
    showAssistant: raw?.showAssistant ?? true,
    showDecorationsPreview: raw?.showDecorationsPreview ?? false,
    showSponsors: raw?.showSponsors ?? true,
    showPolicies: raw?.showPolicies ?? true,
    customWelcomeBanner: raw?.customWelcomeBanner,
  };
}

function sanitizeLocalProjectToPublic(
  project: Project,
  announcements: Announcement[],
  qaQuestions: QaQuestion[]
): PublicEventViewModel {
  const publicConfig = getEffectivePublicConfig(project.publicConfig);
  const approvedAnnouncements = publicConfig.showAnnouncements
    ? announcements.filter(
        (a) =>
          a.projectId === project.id &&
          (a.status === 'approved' || a.status === 'played')
      )
    : [];

  const sanitizedQa = publicConfig.showQa
    ? qaQuestions
        .filter(
          (q) =>
            q.projectId === project.id &&
            (q.status === 'approved' || q.status === 'answered')
        )
        .map((q) => ({
          id: q.id,
          projectId: q.projectId,
          sessionId: q.sessionId,
          sessionTitle: q.sessionTitle,
          attendeeName: q.attendeeName,
          questionText: q.questionText,
          category: q.category,
          duplicateGroupId: q.duplicateGroupId,
          similarCount: q.similarCount,
          status: q.status,
          priority: q.priority,
          createdAt: q.createdAt,
        }))
    : [];

  return {
    id: project.id,
    title: project.title,
    description: project.description,
    type: project.type,
    accountScope: project.accountScope,
    eventCategory: project.eventCategory,
    date: project.date,
    locationOrPlatform: project.locationOrPlatform,
    status: project.status,
    lifecycleStatus: project.lifecycleStatus,
    publicSlug: project.publicSlug,
    publicConfig,
    halls: publicConfig.showVenue ? project.halls || [] : [],
    agenda: publicConfig.showSchedule ? project.agenda || [] : [],
    speakers: publicConfig.showSpeakers
      ? (project.speakers || []).map((s) => ({
          id: s.id,
          name: s.name,
          title: s.title,
          company: s.company,
          bio: s.bio,
          sessionTitle: s.sessionTitle,
          timeSlot: s.timeSlot,
          stage: s.stage,
          status: s.status,
        }))
      : [],
    venueDetails:
      publicConfig.showVenue && project.venueDetails
        ? {
            venueName: project.venueDetails.venueName,
            address: project.venueDetails.address,
            wifiSsid: publicConfig.showWifi ? project.venueDetails.wifiSsid : '',
            wifiPassword: publicConfig.showWifi
              ? project.venueDetails.wifiPassword
              : undefined,
            registrationLocation: project.venueDetails.registrationLocation,
            cafeteriaLocation: project.venueDetails.cafeteriaLocation,
            eventTimings: project.venueDetails.eventTimings,
            rules: publicConfig.showPolicies ? project.venueDetails.rules : undefined,
            helpDeskLocation: project.venueDetails.helpDeskLocation,
            zones: project.venueDetails.zones,
          }
        : undefined,
    faqs: project.faqs || [],
    sponsors: publicConfig.showSponsors ? project.sponsors || [] : [],
    policies: publicConfig.showPolicies ? project.policies || [] : [],
    decorationsPreview: publicConfig.showDecorationsPreview
      ? (project.decorationItems || []).map((d) => ({
          id: d.id,
          areaName: d.areaName,
          title: d.title,
          theme: d.theme,
          colorPalette: d.colorPalette,
          status: d.status,
        }))
      : undefined,
    approvedAnnouncements,
    qaQuestions: sanitizedQa,
    tags: project.tags || [],
  };
}

function buildPublicProjectPayload(view: PublicEventViewModel): Project {
  return {
    id: view.id,
    type: view.type,
    accountScope: view.accountScope,
    eventCategory: view.eventCategory,
    title: view.title,
    description: view.description,
    date: view.date,
    locationOrPlatform: view.locationOrPlatform,
    status: view.status,
    lifecycleStatus: view.lifecycleStatus,
    publicSlug: view.publicSlug,
    publicConfig: view.publicConfig,
    assignedAgentIds: [],
    metrics: {
      progressPercent: 0,
      tasksTotal: 0,
      tasksCompleted: 0,
      speakersOrGuestsCount: view.speakers.length,
      callsMadeCount: 0,
    },
    halls: view.halls,
    agenda: view.agenda,
    venueDetails: view.venueDetails,
    faqs: view.faqs,
    sponsors: view.sponsors,
    policies: view.policies,
    tags: view.tags,
    speakers: view.speakers.map((s) => ({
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
      status: s.status as Project['speakers'] extends Array<infer U>
        ? U extends { status: infer S }
          ? S
          : never
        : never,
    })),
    volunteers: undefined,
    vendors: undefined,
    attendees: undefined,
    guests: undefined,
    budgetItems: undefined,
    decorationItems: undefined,
    clientId: undefined,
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

  const [remoteEvent, setRemoteEvent] = useState<PublicEventViewModel | null>(null);
  const [remoteStatus, setRemoteStatus] = useState<'loading' | 'loaded' | 'not_found' | 'error'>(
    () => (rawId ? 'loading' : 'not_found')
  );
  const [remoteErrorMsg, setRemoteErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!rawId) {
      return;
    }

    let cancelled = false;

    async function fetchPublicEvent() {
      setRemoteStatus('loading');
      setRemoteErrorMsg(null);
      try {
        const res = await fetch(`/api/public/events/${encodeURIComponent(rawId)}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (cancelled) return;

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setRemoteEvent(null);
          setRemoteStatus(res.status === 404 ? 'not_found' : 'error');
          setRemoteErrorMsg(errData.error || null);
          return;
        }

        const data = (await res.json()) as {
          success?: boolean;
          event?: PublicEventViewModel;
        };
        if (data.success && data.event) {
          setRemoteEvent({
            ...data.event,
            publicConfig: getEffectivePublicConfig(data.event.publicConfig),
          });
          setRemoteStatus('loaded');
        } else {
          setRemoteEvent(null);
          setRemoteStatus('not_found');
        }
      } catch {
        if (!cancelled) {
          setRemoteEvent(null);
          setRemoteStatus('error');
        }
      }
    }

    void fetchPublicEvent();
    return () => {
      cancelled = true;
    };
  }, [rawId]);

  const localProject = useMemo(() => {
    if (!rawId) return null;
    return projects.find((p) => p.id === rawId || p.publicSlug === rawId) || null;
  }, [projects, rawId]);

  const publicEvent = useMemo<PublicEventViewModel | null>(() => {
    if (localProject?.publicConfig?.publicEnabled === false) {
      return null;
    }

    if (remoteEvent) {
      if (!remoteEvent.publicConfig.publicEnabled) {
        return null;
      }
      // Merge any same-browser approved announcements & Q&A not yet synced
      const localSanitized = localProject
        ? sanitizeLocalProjectToPublic(localProject, announcements, qaQuestions)
        : null;

      const annMap = new Map<string, Announcement>();
      for (const a of remoteEvent.approvedAnnouncements || []) annMap.set(a.id, a);
      if (remoteEvent.publicConfig.showAnnouncements && localSanitized) {
        for (const a of localSanitized.approvedAnnouncements) {
          if (!annMap.has(a.id)) annMap.set(a.id, a);
        }
      }

      const qaMap = new Map<string, Omit<QaQuestion, 'moderatorNote'>>();
      for (const q of remoteEvent.qaQuestions || []) qaMap.set(q.id, q);
      if (remoteEvent.publicConfig.showQa && localSanitized) {
        for (const q of localSanitized.qaQuestions) {
          if (!qaMap.has(q.id)) qaMap.set(q.id, q);
        }
      }

      return {
        ...remoteEvent,
        approvedAnnouncements: Array.from(annMap.values()),
        qaQuestions: Array.from(qaMap.values()),
      };
    }

    if (localProject) {
      return sanitizeLocalProjectToPublic(localProject, announcements, qaQuestions);
    }

    return null;
  }, [remoteEvent, localProject, announcements, qaQuestions]);

  const publicAnnouncements = useMemo<Announcement[]>(() => {
    if (!publicEvent || !publicEvent.publicConfig.showAnnouncements) return [];
    return publicEvent.approvedAnnouncements.filter(
      (a) => a.status === 'approved' || a.status === 'played'
    );
  }, [publicEvent]);

  const publicQaList = useMemo<Array<Omit<QaQuestion, 'moderatorNote'>>>(() => {
    if (!publicEvent || !publicEvent.publicConfig.showQa) return [];
    return [...publicEvent.qaQuestions]
      .filter((q) => q.status === 'approved' || q.status === 'answered')
      .sort((a, b) => {
        const rank = { pinned: 0, high: 1, normal: 2 };
        return rank[a.priority] - rank[b.priority];
      });
  }, [publicEvent]);

  const publicProjectPayload = useMemo(
    () => (publicEvent ? buildPublicProjectPayload(publicEvent) : null),
    [publicEvent]
  );

  // Navigation tabs for venue info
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

  const visibleInfoTabs = useMemo(() => {
    if (!publicEvent) return [];
    const cfg = publicEvent.publicConfig;
    const tabs: Array<{ id: 'schedule' | 'venue' | 'faqs' | 'sponsors'; label: string; icon: React.ReactNode }> = [];
    if (cfg.showSchedule) {
      tabs.push({
        id: 'schedule',
        label: `Schedule (${publicEvent.agenda.length})`,
        icon: <Clock className="h-3.5 w-3.5" />,
      });
    }
    if (cfg.showVenue) {
      tabs.push({
        id: 'venue',
        label: `Venue & Halls (${publicEvent.halls.length})`,
        icon: <Building2 className="h-3.5 w-3.5" />,
      });
    }
    tabs.push({
      id: 'faqs',
      label: `FAQs (${publicEvent.faqs.length})`,
      icon: <HelpCircle className="h-3.5 w-3.5" />,
    });
    if (cfg.showSponsors || cfg.showPolicies) {
      tabs.push({
        id: 'sponsors',
        label: cfg.showSponsors
          ? `Partners & Rules (${publicEvent.sponsors.length})`
          : 'Guidelines & Rules',
        icon: <Award className="h-3.5 w-3.5" />,
      });
    }
    return tabs;
  }, [publicEvent]);

  const activeInfoTab = useMemo(() => {
    if (visibleInfoTabs.length === 0) return infoTab;
    return visibleInfoTabs.some((t) => t.id === infoTab) ? infoTab : visibleInfoTabs[0].id;
  }, [visibleInfoTabs, infoTab]);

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
        `I could not find that detail in the published guide for ${publicProjectPayload.title}. Please check with the host or help desk.`;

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
    if (!publicEvent || !qaText.trim() || qaSubmitting) return;

    setQaSubmitting(true);
    setQaNotice(null);
    const selectedSession = publicEvent.agenda.find((s) => s.id === qaSessionId);
    const cleanName = qaName.trim() || 'Guest Attendee';
    const cleanQuestion = qaText.trim();

    let detectedCategory = 'general';
    let duplicateGroupId: string | undefined;
    let suggestedPriority: QaQuestion['priority'] = 'normal';

    try {
      const qaIntelRes = await fetch('/api/intelligence/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: cleanQuestion,
          existingQuestions: publicQaList,
          sessionTitle: selectedSession?.title,
        }),
      });
      if (qaIntelRes.ok) {
        const intelData = await qaIntelRes.json();
        if (intelData.category) detectedCategory = intelData.category;
        if (intelData.duplicateGroupId) duplicateGroupId = intelData.duplicateGroupId;
        if (intelData.suggestedPriority) suggestedPriority = intelData.suggestedPriority;
      }
    } catch {
      // Non-fatal: continue with default classification
    }

    try {
      const postRes = await fetch(
        `/api/public/events/${encodeURIComponent(publicEvent.id)}/qa`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attendeeName: cleanName,
            questionText: cleanQuestion,
            sessionId: selectedSession?.id,
            sessionTitle: selectedSession?.title,
            category: detectedCategory,
          }),
        }
      );

      if (!postRes.ok) {
        const errData = (await postRes.json().catch(() => ({}))) as { error?: string };
        if (postRes.status === 403) {
          toast({
            title: 'Q&A Disabled',
            description: errData.error || 'Public Q&A submissions are disabled for this event.',
            variant: 'warning',
          });
          setQaSubmitting(false);
          return;
        }
      }

      if (localProject) {
        submitQaQuestion({
          projectId: publicEvent.id,
          sessionId: selectedSession?.id,
          sessionTitle: selectedSession?.title,
          attendeeName: cleanName,
          questionText: cleanQuestion,
          category: detectedCategory,
          duplicateGroupId,
          priority: suggestedPriority,
          status: 'pending',
        });
      }

      setQaText('');
      setQaNotice('Your question has been submitted for organizer review.');
      toast({
        title: 'Question submitted',
        description: 'Organizers will review your question before displaying it publicly.',
        variant: 'success',
      });
    } catch {
      if (localProject) {
        submitQaQuestion({
          projectId: publicEvent.id,
          sessionId: selectedSession?.id,
          sessionTitle: selectedSession?.title,
          attendeeName: cleanName,
          questionText: cleanQuestion,
          category: detectedCategory,
          status: 'pending',
        });
        setQaText('');
        setQaNotice('Your question has been queued locally for review.');
      } else {
        toast({
          title: 'Unable to submit question',
          description: 'Please check your connection and try again.',
          variant: 'danger',
        });
      }
    } finally {
      setQaSubmitting(false);
    }
  };

  if (remoteStatus === 'loading' && !publicEvent) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <LoadingState label="Loading public event portal..." />
      </div>
    );
  }

  if (!publicEvent) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-6"
        style={{ background: 'var(--bg-app)', color: 'var(--text-primary)' }}
      >
        <div className="w-full max-w-md">
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title={
              localProject?.publicConfig?.publicEnabled === false
                ? 'Public Guest Portal Disabled'
                : 'Public Event Not Found'
            }
            description={
              localProject?.publicConfig?.publicEnabled === false
                ? 'The event host has currently turned off public portal access for this event.'
                : remoteErrorMsg ||
                  'This event link may be invalid or the public portal is disabled by the organizer.'
            }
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

  const cfg = publicEvent.publicConfig;
  const lifecycle = deriveEventLifecycleStatus(publicProjectPayload);
  const liveSessions = publicEvent.agenda.filter((a) => a.status === 'live');
  const upcomingOrDelayedSessions = publicEvent.agenda.filter(
    (a) => a.status === 'upcoming' || a.status === 'delayed'
  );
  const completedSessions = publicEvent.agenda.filter(
    (a) => a.status === 'completed' || a.status === 'cancelled'
  );
  const orderedAgenda = [...liveSessions, ...upcomingOrDelayedSessions, ...completedSessions];

  const publicSpeakers = cfg.showSpeakers ? publicEvent.speakers : [];
  const halls = cfg.showVenue ? publicEvent.halls : [];
  const sponsors = cfg.showSponsors ? publicEvent.sponsors : [];
  const policies = cfg.showPolicies
    ? Array.from(
        new Set([...(publicEvent.policies || []), ...(publicEvent.venueDetails?.rules || [])])
      )
    : [];
  const faqs = publicEvent.faqs.filter((faq) => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q) ||
      faq.category.toLowerCase().includes(q)
    );
  });

  const showRightColumn = cfg.showAssistant || cfg.showQa;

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
                {publicEvent.title}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                Public Guest Portal · No sign-in required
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
                  {publicEvent.accountScope === 'personal' ? 'Celebration Guest Guide' : 'Official Event Portal'}
                </Badge>
                {publicEvent.tags.slice(0, 4).map((tag) => (
                  <Badge key={tag} variant="neutral" size="sm">
                    {tag}
                  </Badge>
                ))}
              </div>
              <h1
                className="text-xl sm:text-2xl font-bold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {publicEvent.title}
              </h1>
              {publicEvent.description && (
                <p className="text-sm max-w-3xl leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {publicEvent.description}
                </p>
              )}
              <div
                className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs pt-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  {publicEvent.date}
                </span>
                {cfg.showVenue && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    {publicEvent.venueDetails?.venueName || publicEvent.locationOrPlatform}
                  </span>
                )}
                {cfg.showVenue && publicEvent.venueDetails?.eventTimings && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    {publicEvent.venueDetails.eventTimings}
                  </span>
                )}
              </div>
            </div>

            {cfg.showSchedule && (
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
            )}
          </div>
        </Card>

        {/* Important Guest Instructions / Welcome Banner */}
        {cfg.showPolicies && cfg.customWelcomeBanner?.trim() && (
          <Card
            padding="md"
            style={{
              background: 'var(--status-info-bg)',
              borderColor: 'var(--status-info-border)',
            }}
          >
            <div className="flex items-start gap-2.5 text-xs">
              <Info
                className="h-4 w-4 flex-shrink-0 mt-0.5"
                style={{ color: 'var(--status-info)' }}
              />
              <div className="space-y-1">
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Important Guest Instructions
                </div>
                <p className="leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                  {cfg.customWelcomeBanner}
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* Approved / Played Announcements Banner */}
        {cfg.showAnnouncements && publicAnnouncements.length > 0 && (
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
                {publicAnnouncements.slice(0, 4).map((ann) => (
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

        {/* Decoration Theme Preview (Public Swatches Only — No Costs/Internal Notes) */}
        {cfg.showDecorationsPreview &&
          publicEvent.decorationsPreview &&
          publicEvent.decorationsPreview.length > 0 && (
            <Card padding="md">
              <CardHeader
                title="Event Theme & Decor Style"
                subtitle="Visual atmosphere preview for guests."
                icon={<Palette className="h-4 w-4" />}
              />
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {publicEvent.decorationsPreview.map((dec) => (
                  <div
                    key={dec.id}
                    className="rounded-[10px] p-3 space-y-1.5"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {dec.title}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {dec.areaName}
                      </Badge>
                    </div>
                    {dec.theme && (
                      <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        Theme: {dec.theme}
                      </p>
                    )}
                    {dec.colorPalette && dec.colorPalette.length > 0 && (
                      <div className="flex items-center gap-1.5 pt-1">
                        {dec.colorPalette.map((color, idx) => (
                          <span
                            key={`${dec.id}-c-${idx}`}
                            className="h-4 w-4 rounded-full border"
                            style={{ background: color, borderColor: 'var(--border-strong)' }}
                            title={color}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

        {/* Main Interactive Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Schedule, Speakers, Venue/Halls, FAQs, Sponsors & Policies */}
          <div className={`${showRightColumn ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-5`}>
            {visibleInfoTabs.length > 0 && (
              <Tabs
                value={activeInfoTab}
                onChange={(id) => setInfoTab(id as typeof infoTab)}
                ariaLabel="Public event information sections"
                items={visibleInfoTabs}
              />
            )}

            {/* Tab 1: Live & Upcoming Schedule + Public Speakers */}
            {cfg.showSchedule && (
              <TabPanel id="schedule" activeValue={activeInfoTab} className="space-y-4">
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
                                <span>Location: {item.stage}</span>
                                <span>Host/Speaker: {item.speaker}</span>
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
                {cfg.showSpeakers && publicSpeakers.length > 0 && (
                  <Card padding="md">
                    <CardHeader
                      title="Featured Speakers & Hosts"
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
            )}

            {/* Tab 2: Halls & Facilities */}
            {cfg.showVenue && (
              <TabPanel id="venue" activeValue={activeInfoTab} className="space-y-4">
                <Card padding="md">
                  <CardHeader
                    title="Venue Facilities & Essentials"
                    subtitle={publicEvent.venueDetails?.address || publicEvent.locationOrPlatform}
                    icon={<Compass className="h-4 w-4" />}
                  />
                  <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {cfg.showWifi && publicEvent.venueDetails?.wifiSsid && (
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
                          Network: <span className="font-mono">{publicEvent.venueDetails.wifiSsid}</span>
                        </div>
                        {publicEvent.venueDetails.wifiPassword && (
                          <div style={{ color: 'var(--text-secondary)' }}>
                            Password:{' '}
                            <span className="font-mono">{publicEvent.venueDetails.wifiPassword}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {publicEvent.venueDetails?.registrationLocation && (
                      <div
                        className="rounded-[8px] p-3 space-y-1"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          Welcome Desk &amp; Entry
                        </div>
                        <div style={{ color: 'var(--text-secondary)' }}>
                          {publicEvent.venueDetails.registrationLocation}
                        </div>
                      </div>
                    )}
                    {publicEvent.venueDetails?.cafeteriaLocation && (
                      <div
                        className="rounded-[8px] p-3 space-y-1"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                          <Utensils className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                          <span>Dining &amp; Refreshments</span>
                        </div>
                        <div style={{ color: 'var(--text-secondary)' }}>
                          {publicEvent.venueDetails.cafeteriaLocation}
                        </div>
                      </div>
                    )}
                    {publicEvent.venueDetails?.helpDeskLocation && (
                      <div
                        className="rounded-[8px] p-3 space-y-1"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          Guest Help Desk
                        </div>
                        <div style={{ color: 'var(--text-secondary)' }}>
                          {publicEvent.venueDetails.helpDeskLocation}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card padding="md">
                  <CardHeader
                    title="Halls & Event Spaces"
                    subtitle="Capacity and zone guide across the venue."
                    icon={<Building2 className="h-4 w-4" />}
                  />
                  <CardContent>
                    {halls.length === 0 ? (
                      <EmptyState
                        title="Main venue space"
                        description={publicEvent.locationOrPlatform}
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
            )}

            {/* Tab 3: FAQs */}
            <TabPanel id="faqs" activeValue={activeInfoTab}>
              <Card padding="md">
                <CardHeader
                  title="Frequently Asked Questions"
                  subtitle="Verified answers for guests."
                  icon={<HelpCircle className="h-4 w-4" />}
                />
                <CardContent className="space-y-3">
                  <Input
                    type="search"
                    placeholder="Search timings, food, parking, dress code..."
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    aria-label="Search FAQs"
                  />

                  {faqs.length === 0 ? (
                    <EmptyState
                      title="No matching FAQs"
                      description={
                        cfg.showAssistant
                          ? 'Ask the Event AI Concierge on the right if you have a specific question.'
                          : 'Check back soon for updated guest FAQs.'
                      }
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
            {(cfg.showSponsors || cfg.showPolicies) && (
              <TabPanel id="sponsors" activeValue={activeInfoTab} className="space-y-4">
                {cfg.showSponsors && (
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
                )}

                {cfg.showPolicies && (
                  <Card padding="md">
                    <CardHeader
                      title="Guest Guidelines & Policies"
                      subtitle="Important notes and venue guidelines."
                      icon={<ShieldCheck className="h-4 w-4" />}
                    />
                    <CardContent>
                      {policies.length === 0 ? (
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          Standard venue hospitality and safety guidelines apply.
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
                )}
              </TabPanel>
            )}
          </div>

          {/* Right: Ask Event AI + Live Q&A */}
          {showRightColumn && (
            <div className="lg:col-span-5 space-y-5">
              {/* Ask Event AI */}
              {cfg.showAssistant && (
                <Card padding="md">
                  <CardHeader
                    title="Ask Event AI"
                    subtitle="Grounded multilingual voice & text concierge."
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
                          Ask about schedule timings, venue directions, or official updates in
                          English or Indian languages.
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
              )}

              {/* Live Q&A */}
              {cfg.showQa && (
                <Card padding="md">
                  <CardHeader
                    title="Live Guest Q&A"
                    subtitle="Submit a question for the host/speaker or browse approved Q&A."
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
                        placeholder="Ask a question for the host, speaker, or panel..."
                        value={qaText}
                        onChange={(e) => setQaText(e.target.value)}
                        aria-label="Question text"
                      />

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          Reviewed by moderators before public display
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
                          No approved guest questions yet. Be the first to ask!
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
              )}
            </div>
          )}
        </div>
      </main>

      <footer
        className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{
          color: 'var(--text-tertiary)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <span>{publicEvent.title} · Powered by EchoFrame &amp; Sarvam AI</span>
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
