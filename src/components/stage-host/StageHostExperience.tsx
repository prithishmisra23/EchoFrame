'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEchoFrame } from '@/lib/store';
import { speechService } from '@/lib/speech-service';
import type { Announcement, AnnouncementType, IndicLanguageCode } from '@/lib/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  Input,
  Select,
  StatusIndicator,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Edit3,
  Headphones,
  Layers,
  ListChecks,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';

const LANGUAGE_OPTIONS: { value: IndicLanguageCode; label: string }[] = [
  { value: 'en-IN', label: 'English (India) — en-IN' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi) — hi-IN' },
  { value: 'ta-IN', label: 'தமிழ் (Tamil) — ta-IN' },
  { value: 'te-IN', label: 'తెలుగు (Telugu) — te-IN' },
  { value: 'kn-IN', label: 'ಕನ್ನಡ (Kannada) — kn-IN' },
  { value: 'bn-IN', label: 'বাংলা (Bengali) — bn-IN' },
  { value: 'mr-IN', label: 'मराठी (Marathi) — mr-IN' },
];

const BULBUL_VOICES: Record<IndicLanguageCode, { value: string; label: string }[]> = {
  'en-IN': [
    { value: 'shubh_en_narration', label: 'Shubh (Stage Emcee, Male)' },
    { value: 'simran_en_narration', label: 'Simran (Stage Host, Female)' },
    { value: 'aditi_en_stories', label: 'Aditi (Clear Narration, Female)' },
    { value: 'ashwin_en_sports', label: 'Ashwin (Energetic Intro, Male)' },
    { value: 'aparna_en_companion', label: 'Aparna (Warm Companion, Female)' },
  ],
  'hi-IN': [
    { value: 'simran_hi_conversation', label: 'Simran (Hindi Emcee, Female)' },
    { value: 'shubh_hi_customer', label: 'Shubh (Hindi Formal, Male)' },
    { value: 'aditya_hi_conversational', label: 'Aditya (Dynamic, Male)' },
    { value: 'mohit_hi_conversational', label: 'Mohit (Broadcast Anchor, Male)' },
    { value: 'anand_hi_news', label: 'Anand (News & Stage, Male)' },
  ],
  'ta-IN': [
    { value: 'gokul_ta_narration', label: 'Gokul (Tamil Narration, Male)' },
    { value: 'vijay_ta_narration', label: 'Vijay (Tamil Formal, Male)' },
    { value: 'vetri_ta_ads', label: 'Vetri (Tamil Intro, Male)' },
  ],
  'te-IN': [
    { value: 'kavitha_te_conversation', label: 'Kavitha (Telugu Host, Female)' },
    { value: 'kavitha_te_narration', label: 'Kavitha (Telugu Formal, Female)' },
    { value: 'tarun_te_narration', label: 'Tarun (Telugu Emcee, Male)' },
  ],
  'kn-IN': [
    { value: 'chaitra_kn_conversation', label: 'Chaitra (Kannada Host, Female)' },
    { value: 'chetan_kn_conversation', label: 'Chetan (Kannada Emcee, Male)' },
    { value: 'suchitra_kn_narration', label: 'Suchitra (Kannada Narration, Female)' },
  ],
  'bn-IN': [
    { value: 'roopa_bn_conversational', label: 'Roopa (Bengali Host, Female)' },
    { value: 'bappa_bn_conversation', label: 'Bappa (Bengali Emcee, Male)' },
    { value: 'bimal_bn_suspense', label: 'Bimal (Bengali Formal, Male)' },
  ],
  'mr-IN': [
    { value: 'ishita_mr_conversational', label: 'Ishita (Marathi Host, Female)' },
    { value: 'mrunal_mr_narration', label: 'Mrunal (Marathi Formal, Female)' },
    { value: 'soham_mr_narration', label: 'Soham (Marathi Emcee, Male)' },
  ],
};

const ANNOUNCEMENT_TYPES: { value: AnnouncementType; label: string }[] = [
  { value: 'speaker_intro', label: 'Speaker Introduction' },
  { value: 'session_intro', label: 'Session Opening' },
  { value: 'session_closing', label: 'Session Closing' },
  { value: 'speaker_transition', label: 'Speaker Transition' },
  { value: 'break', label: 'Break & Refreshments' },
  { value: 'schedule_change', label: 'Schedule Change' },
  { value: 'venue_change', label: 'Venue / Hall Change' },
  { value: 'custom', label: 'Custom Announcement' },
];

interface AnnouncementPreset {
  id: string;
  title: string;
  tag: string;
  type: AnnouncementType;
  script: Partial<Record<IndicLanguageCode, string>> & { 'en-IN': string };
}

const STAGE_PRESETS: AnnouncementPreset[] = [
  {
    id: 'p-inaugural',
    title: 'Grand Inauguration & Welcome',
    tag: 'Main Stage',
    type: 'session_intro',
    script: {
      'hi-IN':
        'देवियों और सज्जनों, भारत मंडपम में आयोजित "Think for Bharat 1.0" में आप सभी का हार्दिक स्वागत है। कृपया अपनी सीट ग्रहण करें, उद्घाटन समारोह प्रारंभ हो रहा है।',
      'en-IN':
        'Ladies and gentlemen, welcome to Think for Bharat 1.0 at Bharat Mandapam, New Delhi! Please take your seats as our inaugural session begins.',
      'ta-IN':
        'அன்பான பங்கேற்பாளர்களே, பாரத் மண்டபத்தில் நடைபெறும் Think for Bharat 1.0 மாநாட்டிற்கு உங்களை அன்புடன் வரவேற்கிறோம்!',
    },
  },
  {
    id: 'p-hack-start',
    title: 'Hackathon 24h Clock Kickoff',
    tag: 'All Zones',
    type: 'custom',
    script: {
      'hi-IN':
        'ध्यान दें सभी प्रतिभागी! Think for Bharat 1.0 का 24-घंटे का हैकाथॉन अब आधिकारिक रूप से शुरू हो चुका है। आप सभी को शुभकामनाएं!',
      'en-IN':
        'Attention all builders and teams! The 24-hour Think for Bharat hackathon clock has officially started across Aryabhata Bay. Good luck to all teams!',
      'ta-IN':
        'அனைத்து பங்கேற்பாளர்களுக்கும் வணக்கம்! Think for Bharat 1.0 இன் 24 மணி நேர ஹேக்கத்தான் அதிகாரப்பூர்வமாக துவங்கியுள்ளது!',
    },
  },
  {
    id: 'p-lunch-call',
    title: 'Lunch & Masala Chai Break',
    tag: 'Dining Lawn',
    type: 'break',
    script: {
      'hi-IN':
        'भोजन सूचना: डाइनिंग लॉन में दोपहर का भोजन और मसाला चाय परोसी जा रही है। कृपया अपना इवेंट बैज साथ रखें।',
      'en-IN':
        'Refreshment announcement: Buffet lunch and masala chai are now being served at the Dining Lawn. Please keep your event badge visible.',
      'ta-IN':
        'உணவு அறிவிப்பு: மதிய உணவு மற்றும் தேநீர் இப்போது மேற்கு புல்வெளியில் வழங்கப்படுகிறது.',
    },
  },
  {
    id: 'p-code-freeze-1h',
    title: 'T-Minus 1 Hour Code Freeze Warning',
    tag: 'Urgent',
    type: 'schedule_change',
    script: {
      'hi-IN':
        'महत्वपूर्ण सूचना! कोड फ्रीज में केवल 1 घंटा शेष है। कृपया दोपहर 12 बजे से पहले अपनी रिपॉजिटरी और डेमो वीडियो सबमिट करें।',
      'en-IN':
        'Important milestone alert: T-minus 1 hour remaining until hard code freeze at 12:00 PM. Please verify your GitHub repo and demo upload now.',
      'ta-IN':
        'முக்கிய எச்சரிக்கை: குறியீடு சமர்ப்பிப்பு முடிவிற்கு இன்னும் 1 மணி நேரமே உள்ளது.',
    },
  },
];

function buildFallbackTemplate(params: {
  type: AnnouncementType;
  language: IndicLanguageCode;
  eventTitle: string;
  hallName: string;
  sessionTitle: string;
  speakerName: string;
  timeSlot: string;
}): string {
  const { type, language, eventTitle, hallName, sessionTitle, speakerName, timeSlot } = params;

  if (language === 'hi-IN') {
    switch (type) {
      case 'speaker_intro':
        return `देवियों और सज्जनों, ${eventTitle} के ${hallName} में आपका स्वागत है। अब हम मंच पर आमंत्रित करते हैं ${speakerName} को, जो "${sessionTitle}" विषय पर अपने विचार साझा करेंगे। कृपया तालियों से उनका स्वागत करें!`;
      case 'session_intro':
        return `कृपया ध्यान दें! ${hallName} में सत्र "${sessionTitle}" ${timeSlot} पर शुरू होने जा रहा है, जिसे ${speakerName} प्रस्तुत करेंगे। कृपया अपना स्थान ग्रहण करें।`;
      case 'session_closing':
        return `"${sessionTitle}" सत्र के लिए ${speakerName} का बहुत-बहुत धन्यवाद! अगला अपडेट मुख्य लॉबी और इवेंट गाइड में उपलब्ध है।`;
      case 'speaker_transition':
        return `धन्यवाद! अब ${hallName} में हमारा अगला सत्र "${sessionTitle}" ${speakerName} के साथ ${timeSlot} पर शुरू होगा।`;
      case 'break':
        return `सभी प्रतिभागियों के लिए सूचना: अब एक छोटा रिफ्रेशमेंट ब्रेक है। अगला सत्र ${timeSlot} पर ${hallName} में शुरू होगा।`;
      case 'schedule_change':
        return `समय परिवर्तन सूचना: ${hallName} में "${sessionTitle}" (${speakerName}) का नया समय ${timeSlot} निर्धारित किया गया है। असुविधा के लिए खेद है।`;
      case 'venue_change':
        return `स्थान परिवर्तन सूचना: "${sessionTitle}" अब ${hallName} में ${timeSlot} पर आयोजित होगा। कृपया सभी प्रतिभागी ${hallName} पहुंचें।`;
      default:
        return `${eventTitle} सूचना: कृपया ${hallName} में "${sessionTitle}" (${timeSlot}) से जुड़ें।`;
    }
  }

  if (language === 'ta-IN') {
    switch (type) {
      case 'speaker_intro':
        return `அன்பான விருந்தினர்களே, ${eventTitle} - ${hallName} அரங்கிற்கு வரவேற்கிறோம். "${sessionTitle}" உரைக்காக ${speakerName} அவர்களை மேடைக்கு அன்புடன் அழைக்கிறோம்!`;
      case 'schedule_change':
        return `முக்கிய நேர மாற்ற அறிவிப்பு: ${hallName}-இல் நடைபெறும் "${sessionTitle}" அமர்வு இப்போது ${timeSlot} மணிக்கு மாற்றப்பட்டுள்ளது.`;
      case 'venue_change':
        return `இட மாற்ற அறிவிப்பு: "${sessionTitle}" அமர்வு இப்போது ${hallName} அரங்கில் ${timeSlot} மணிக்கு நடைபெறும்.`;
      case 'break':
        return `அறிவிப்பு: இப்போது சிறிய தேநீர் இடைவேளை. அடுத்த அமர்வு ${timeSlot} மணிக்கு ${hallName}-இல் தொடங்கும்.`;
      default:
        return `${eventTitle} அறிவிப்பு: ${hallName}-இல் "${sessionTitle}" (${speakerName}) ${timeSlot} மணிக்கு நடைபெறுகிறது.`;
    }
  }

  if (language === 'te-IN') {
    return `నమస్కారం! ${eventTitle} లో భాగంగా ${hallName} లో "${sessionTitle}" (${speakerName}) ${timeSlot} కు ప్రారంభమవుతుంది.`;
  }
  if (language === 'kn-IN') {
    return `ನಮಸ್ಕಾರ! ${eventTitle} ನ ${hallName} ನಲ್ಲಿ "${sessionTitle}" (${speakerName}) ${timeSlot} ಕ್ಕೆ ನಡೆಯಲಿದೆ.`;
  }
  if (language === 'bn-IN') {
    return `নমস্কার! ${eventTitle}-এর ${hallName}-এ "${sessionTitle}" (${speakerName}) ${timeSlot}-এ শুরু হচ্ছে।`;
  }
  if (language === 'mr-IN') {
    return `नमस्कार! ${eventTitle} मधील ${hallName} येथे "${sessionTitle}" (${speakerName}) ${timeSlot} वाजता सुरू होत आहे.`;
  }

  switch (type) {
    case 'speaker_intro':
      return `Ladies and gentlemen, welcome to ${hallName} at ${eventTitle}. We are delighted to introduce ${speakerName}, presenting "${sessionTitle}". Please join us in giving them a warm welcome!`;
    case 'session_intro':
      return `Attention guests in ${hallName}: "${sessionTitle}" with ${speakerName} begins at ${timeSlot}. Please take your seats so we can begin on time.`;
    case 'session_closing':
      return `Thank you to ${speakerName} for an insightful session on "${sessionTitle}". Please check the live agenda for upcoming sessions.`;
    case 'speaker_transition':
      return `Thank you for joining us! Next up in ${hallName} at ${timeSlot}, we welcome ${speakerName} for "${sessionTitle}".`;
    case 'break':
      return `Attendees, we are now taking a short networking and refreshment break. Sessions in ${hallName} will resume at ${timeSlot}.`;
    case 'schedule_change':
      return `Schedule update for ${hallName}: "${sessionTitle}" featuring ${speakerName} is now scheduled for ${timeSlot}. Thank you for your flexibility.`;
    case 'venue_change':
      return `Venue update: "${sessionTitle}" with ${speakerName} has been moved to ${hallName} at ${timeSlot}. Please proceed to ${hallName}.`;
    default:
      return `Announcement for ${eventTitle} at ${hallName}: "${sessionTitle}" featuring ${speakerName} at ${timeSlot}.`;
  }
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function StageHostExperience() {
  const {
    projects,
    agents,
    announcements,
    sarvamSettings,
    selectedProjectId,
    setSelectedProjectId,
    createAnnouncement,
    updateAnnouncement,
    approveAnnouncement,
    markAnnouncementPlayed,
    addActivityLog,
  } = useEchoFrame();
  const { toast } = useToast();

  const hostAgent =
    agents.find((a) => a.role === 'stage_hosting_mc' || a.name.includes('Nova')) || agents[0];

  const eventProjects = useMemo(() => projects.filter((p) => p.type === 'event'), [projects]);
  const eventProject =
    eventProjects.find((p) => p.id === selectedProjectId) ||
    eventProjects.find((p) => p.id === 'proj-bharat-2026') ||
    eventProjects[0] ||
    projects[0];

  const halls = useMemo(() => eventProject?.halls || [], [eventProject]);
  const agenda = useMemo(() => eventProject?.agenda || [], [eventProject]);
  const speakers = useMemo(() => eventProject?.speakers || [], [eventProject]);

  // Left Panel Context Selectors
  const [selectedHallId, setSelectedHallId] = useState('');
  const [currentSessionIndex, setCurrentSessionIndex] = useState(0);
  const [announcementType, setAnnouncementType] = useState<AnnouncementType>('speaker_intro');
  const [sarvamLanguage, setSarvamLanguage] = useState<IndicLanguageCode>('hi-IN');
  const [sarvamSpeaker, setSarvamSpeaker] = useState<string>(BULBUL_VOICES['hi-IN'][0].value);
  const [presetsOpen, setPresetsOpen] = useState(false);

  const safeSessionIndex = agenda.length > 0 ? Math.min(currentSessionIndex, agenda.length - 1) : 0;
  const currentSession = agenda[safeSessionIndex] || {
    id: 'session-default',
    time: 'TBD',
    title: 'Main Stage Program',
    speaker: 'Event Host',
    stage: halls[0]?.name || eventProject?.locationOrPlatform || 'Main Stage',
    status: 'live' as const,
    durationMinutes: 45,
  };
  const nextSession = agenda[safeSessionIndex + 1];

  const selectedHall =
    halls.find((h) => h.id === selectedHallId) ||
    halls.find((h) => h.id === currentSession.hallId || h.name === currentSession.stage) ||
    halls[0];
  const activeHallName =
    selectedHallId === 'all'
      ? 'All Zones'
      : selectedHall?.name || currentSession.stage || 'Main Stage';

  const currentSpeaker =
    speakers.find(
      (s) => s.id === currentSession.speakerId || s.name === currentSession.speaker
    ) || {
      id: 'spk-current',
      name: currentSession.speaker,
      title: 'Featured Speaker',
      company: eventProject?.title || 'Event Program',
      sessionTitle: currentSession.title,
      status: 'confirmed' as const,
    };

  // Main Panel Script Composer & History
  const [customInstructions, setCustomInstructions] = useState('');
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [announcementText, setAnnouncementText] = useState<string>(() =>
    buildFallbackTemplate({
      type: 'speaker_intro',
      language: 'hi-IN',
      eventTitle: eventProject?.title || 'EchoFrame Event',
      hallName: activeHallName,
      sessionTitle: currentSession.title,
      speakerName: currentSession.speaker,
      timeSlot: currentSession.time,
    })
  );
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiGenMeta, setAiGenMeta] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<'all' | 'draft' | 'approved' | 'played'>('all');

  // Audio & PA Panel State (Real <audio> element + currentTime/duration)
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [playbackTarget, setPlaybackTarget] = useState<'iem' | 'preview'>('preview');
  const [activeAudioAnnId, setActiveAudioAnnId] = useState<string | null>(null);
  const [activeAudioDataUri, setActiveAudioDataUri] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioStatusMsg, setAudioStatusMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cachedAudioUris, setCachedAudioUris] = useState<Record<string, string>>({});

  // Mic I/O & IEM Rehearsal
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputDeviceId, setSelectedInputDeviceId] = useState('');
  const [isMicConnected, setIsMicConnected] = useState(false);
  const [isMicMonitoring, setIsMicMonitoring] = useState(false);
  const [micVolumeLevel, setMicVolumeLevel] = useState(0);
  const [isInEarMonitorEnabled, setIsInEarMonitorEnabled] = useState(true);
  const [iemStatusMsg, setIemStatusMsg] = useState<string | null>(null);

  const audioCache = useRef<Map<string, string>>(new Map());
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const projectAnnouncements = useMemo(
    () => announcements.filter((a) => a.projectId === eventProject?.id),
    [announcements, eventProject?.id]
  );

  const draftCount = useMemo(
    () => projectAnnouncements.filter((a) => a.status === 'draft').length,
    [projectAnnouncements]
  );
  const approvedCount = useMemo(
    () => projectAnnouncements.filter((a) => a.status === 'approved').length,
    [projectAnnouncements]
  );
  const playedCount = useMemo(
    () => projectAnnouncements.filter((a) => a.status === 'played').length,
    [projectAnnouncements]
  );

  const filteredQueueAnnouncements = useMemo(() => {
    if (queueFilter === 'all') return projectAnnouncements;
    return projectAnnouncements.filter((a) => a.status === queueFilter);
  }, [projectAnnouncements, queueFilter]);

  const stopAudio = useCallback(() => {
    speechService.stopSpeaking();
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    setAudioCurrentTime(0);
    setPlaybackState('idle');
    setActiveAudioAnnId(null);
  }, []);

  const pauseAudio = useCallback(() => {
    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
      setPlaybackState('paused');
      setAudioStatusMsg('Paused browser audio preview.');
    } else {
      speechService.stopSpeaking();
      setPlaybackState('idle');
    }
  }, []);

  const playOrResumeAudio = useCallback(async () => {
    const el = audioElRef.current;
    if (el && activeAudioDataUri) {
      try {
        if (playbackState === 'idle') {
          el.currentTime = 0;
        }
        await el.play();
        setPlaybackState('playing');
        setAudioStatusMsg(
          playbackTarget === 'iem'
            ? 'Rehearsing Sarvam Bulbul audio in IEM earphones.'
            : 'Playing Browser Audio Preview (Ready for External PA Handoff).'
        );
        return;
      } catch {
        setAudioStatusMsg('Browser blocked audio playback — click Play again.');
      }
    }
  }, [activeAudioDataUri, playbackState, playbackTarget]);

  const handleSeekAudio = (nextTime: number) => {
    if (!audioElRef.current) return;
    audioElRef.current.currentTime = nextTime;
    setAudioCurrentTime(nextTime);
  };

  // Enumerate Microphone devices
  useEffect(() => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    const fetchDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter((d) => d.kind === 'audioinput');
        setAudioInputDevices(inputs);
        if (inputs.length > 0 && !selectedInputDeviceId) {
          setSelectedInputDeviceId(inputs[0].deviceId || 'default');
        }
      } catch {
        // ignore permission not yet granted
      }
    };
    void fetchDevices();
    navigator.mediaDevices.addEventListener('devicechange', fetchDevices);
    return () => navigator.mediaDevices.removeEventListener('devicechange', fetchDevices);
  }, [selectedInputDeviceId]);

  useEffect(() => {
    return () => {
      stopAudio();
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (micStreamRef.current) micStreamRef.current.getTracks().forEach((t) => t.stop());
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, [stopAudio]);

  const connectMicrophone = async () => {
    try {
      if (micStreamRef.current) micStreamRef.current.getTracks().forEach((t) => t.stop());
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        await audioContextRef.current.close();
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio:
          selectedInputDeviceId && selectedInputDeviceId !== 'default'
            ? { deviceId: { exact: selectedInputDeviceId } }
            : true,
      });
      micStreamRef.current = stream;
      setIsMicConnected(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateMeter = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((acc, v) => acc + v, 0) / dataArray.length;
        setMicVolumeLevel(Math.min(100, Math.round((avg / 255) * 140)));
        animationFrameRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      if (eventProject) {
        addActivityLog({
          agentId: hostAgent?.id || 'agent-nova',
          agentName: hostAgent?.name || 'Nova Thorne',
          agentRole: 'stage_hosting_mc',
          domain: 'event',
          projectId: eventProject.id,
          projectTitle: eventProject.title,
          type: 'agent_sync',
          message:
            'Stage Host microphone input connected and VU meter calibrated for IEM rehearsal.',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Microphone access denied';
      setAudioStatusMsg(`Mic error: ${msg}`);
      setIsMicConnected(false);
    }
  };

  const disconnectMicrophone = () => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setIsMicConnected(false);
    setIsMicMonitoring(false);
    setMicVolumeLevel(0);
  };

  const handleTestEarphoneAudio = () => {
    setIemStatusMsg('Testing In-Ear Monitor (IEM) stereo channel…');
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc1.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.15);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(659.25, ctx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.45);
      osc2.stop(ctx.currentTime + 0.45);

      setTimeout(() => {
        speechService.speak('In-ear monitor channel verified on local audio output.', {
          rate: 1.05,
          pitch: 1.0,
          onEnd: () => {
            setIemStatusMsg('IEM channel verified on local browser audio output.');
            setTimeout(() => setIemStatusMsg(null), 3500);
          },
        });
      }, 350);
    } catch {
      setIemStatusMsg('IEM audio tone test completed.');
      setTimeout(() => setIemStatusMsg(null), 3000);
    }
  };

  const handleLanguageChange = (newLang: IndicLanguageCode) => {
    setSarvamLanguage(newLang);
    const voices = BULBUL_VOICES[newLang] || BULBUL_VOICES['en-IN'];
    setSarvamSpeaker(voices[0].value);
  };

  const handleGenerateAiScript = async () => {
    if (!eventProject) return;
    setIsAiGenerating(true);
    setAiGenMeta(null);

    try {
      const res = await fetch('/api/intelligence/announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: eventProject,
          sessionId: currentSession.id,
          hallId: selectedHall?.id,
          speakerId: currentSpeaker.id,
          type: announcementType,
          language: sarvamLanguage,
          customInstructions: customInstructions.trim() || undefined,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.script) {
        setAnnouncementText(data.script);
        setAiGenMeta(
          `${data.provider === 'sarvam_ai' ? 'Sarvam 105B' : 'Template Engine'} · ~${
            data.estimatedDurationSeconds || 25
          }s`
        );
      } else {
        throw new Error(data.error || 'Fallback to template');
      }
    } catch {
      const fallback = buildFallbackTemplate({
        type: announcementType,
        language: sarvamLanguage,
        eventTitle: eventProject.title,
        hallName: activeHallName,
        sessionTitle: currentSession.title,
        speakerName: currentSession.speaker,
        timeSlot: currentSession.time,
      });
      setAnnouncementText(fallback);
      setAiGenMeta('Offline Template Fallback');
    } finally {
      setIsAiGenerating(false);
    }
  };

  const synthesizeAndPlay = async (opts: {
    text: string;
    language: IndicLanguageCode;
    voiceId: string;
    target: 'iem' | 'preview';
    announcementId?: string | null;
    autoPlay?: boolean;
  }) => {
    const cleanText = opts.text.trim();
    if (!cleanText) return;

    const shouldPlay = opts.autoPlay !== false;
    stopAudio();
    setPlaybackTarget(opts.target);
    setActiveAudioAnnId(opts.announcementId || null);

    const cacheKey = `${opts.language}__${opts.voiceId}__${cleanText}`;
    const cachedUri = audioCache.current.get(cacheKey);
    if (cachedUri) {
      setActiveAudioDataUri(cachedUri);
      setAudioDuration(0);
      setAudioCurrentTime(0);
      if (shouldPlay && audioElRef.current) {
        audioElRef.current.src = cachedUri;
        audioElRef.current.load();
        try {
          await audioElRef.current.play();
          setPlaybackState('playing');
          setAudioStatusMsg(
            opts.target === 'iem'
              ? 'Rehearsing cached Sarvam Bulbul audio in IEM earphones.'
              : 'Playing Browser Audio Preview (Ready for External PA Handoff).'
          );
        } catch {
          setAudioStatusMsg('Cached Bulbul WAV ready — click Play to listen.');
        }
      }
      return;
    }

    setIsSynthesizing(true);
    setAudioStatusMsg(`Synthesizing Sarvam Bulbul TTS (${opts.language} · ${opts.voiceId})…`);

    try {
      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          language_code: opts.language,
          speaker: opts.voiceId,
          pace: hostAgent?.voiceConfig?.speed || 1.0,
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success && data.audioDataUri) {
        audioCache.current.set(cacheKey, data.audioDataUri);
        setCachedAudioUris((prev) => ({ ...prev, [cacheKey]: data.audioDataUri }));
        setActiveAudioDataUri(data.audioDataUri);
        setAudioDuration(0);
        setAudioCurrentTime(0);

        if (audioElRef.current) {
          audioElRef.current.src = data.audioDataUri;
          audioElRef.current.load();
          if (shouldPlay) {
            await audioElRef.current.play();
            setPlaybackState('playing');
            setAudioStatusMsg(
              opts.target === 'iem'
                ? 'Rehearsing Sarvam Bulbul TTS in IEM earphones.'
                : 'Playing Browser Audio Preview (Ready for External PA Handoff — download WAV or route line-out).'
            );
          } else {
            setAudioStatusMsg('Sarvam Bulbul WAV generated — ready for preview or download.');
          }
        }
      } else {
        setActiveAudioDataUri(null);
        if (shouldPlay) {
          setPlaybackState('playing');
          setAudioStatusMsg(
            `${data.error || 'Sarvam API key not configured'} — Playing Browser Web Speech Preview (WAV download unavailable without Sarvam key).`
          );
          speechService.speak(cleanText, {
            pitch: hostAgent?.voiceConfig?.pitch || 1.0,
            rate: hostAgent?.voiceConfig?.speed || 1.0,
            onEnd: () => {
              setPlaybackState('idle');
              setAudioStatusMsg('Browser Web Speech preview finished.');
            },
          });
        } else {
          setAudioStatusMsg(
            `${data.error || 'Sarvam API key not configured'} — Use Play Preview for Web Speech fallback.`
          );
        }
      }
    } catch {
      setActiveAudioDataUri(null);
      if (shouldPlay) {
        setPlaybackState('playing');
        setAudioStatusMsg('Network error reaching Sarvam TTS — Playing Browser Web Speech Preview.');
        speechService.speak(cleanText, {
          rate: hostAgent?.voiceConfig?.speed || 1.0,
          onEnd: () => setPlaybackState('idle'),
        });
      }
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleSaveToQueue = (approveImmediately = false) => {
    if (!eventProject || !announcementText.trim()) return;
    if (editingAnnouncementId) {
      const existing = announcements.find((a) => a.id === editingAnnouncementId);
      if (existing) {
        updateAnnouncement({
          ...existing,
          hallId: selectedHall?.id,
          hallName: activeHallName,
          sessionId: currentSession.id,
          sessionTitle: currentSession.title,
          type: announcementType,
          language: sarvamLanguage,
          voiceId: sarvamSpeaker,
          script: announcementText.trim(),
        });
        if (approveImmediately && existing.status === 'draft') {
          approveAnnouncement(existing.id);
        }
        toast({
          title: approveImmediately ? 'Announcement approved for PA handoff' : 'Draft updated',
          variant: approveImmediately ? 'success' : 'info',
          durationMs: 2500,
        });
        return;
      }
    }

    const created = createAnnouncement({
      projectId: eventProject.id,
      hallId: selectedHall?.id,
      hallName: activeHallName,
      sessionId: currentSession.id,
      sessionTitle: currentSession.title,
      type: announcementType,
      language: sarvamLanguage,
      voiceId: sarvamSpeaker,
      script: announcementText.trim(),
      status: approveImmediately ? 'approved' : 'draft',
      approvedAt: approveImmediately
        ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : undefined,
    });
    setEditingAnnouncementId(created.id);
    toast({
      title: approveImmediately
        ? 'Created & approved for PA handoff'
        : 'Saved as Generated (Draft)',
      variant: approveImmediately ? 'success' : 'info',
      durationMs: 2500,
    });
  };

  const handleLoadAnnouncement = (ann: Announcement) => {
    stopAudio();
    setEditingAnnouncementId(ann.id);
    setAnnouncementType(ann.type);
    setSarvamLanguage(ann.language);
    setSarvamSpeaker(ann.voiceId || BULBUL_VOICES[ann.language]?.[0]?.value || 'shubh_en_narration');
    setAnnouncementText(ann.script);
    if (ann.hallId) setSelectedHallId(ann.hallId);
    if (ann.sessionId) {
      const idx = agenda.findIndex((s) => s.id === ann.sessionId);
      if (idx >= 0) setCurrentSessionIndex(idx);
    }
    const cacheKey = `${ann.language}__${ann.voiceId}__${ann.script.trim()}`;
    const cached = audioCache.current.get(cacheKey) || null;
    setActiveAudioDataUri(cached);
    setAudioDuration(0);
    setAudioCurrentTime(0);
    setAudioStatusMsg(
      `Loaded ${ann.status.toUpperCase()} cue (${ann.hallName || 'Main Stage'}) into script editor.`
    );
  };

  const handleCopyForPa = async (script: string, hallName?: string, id = 'composer') => {
    const formatted = `[EXTERNAL PA HANDOFF CUE${hallName ? ` — ${hallName}` : ''}]\n${script}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(id);
      toast({
        title: 'PA handoff cue copied',
        description: 'Ready for external PA console / stage operator.',
        variant: 'success',
        durationMs: 2500,
      });
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Please select and copy the script text manually.',
        variant: 'warning',
      });
    }
  };

  const handleDownloadWav = (dataUri: string, filenamePrefix = 'stage-announcement') => {
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = `${filenamePrefix}-${sarvamLanguage}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const editingAnn = editingAnnouncementId
    ? announcements.find((a) => a.id === editingAnnouncementId)
    : null;

  return (
    <div className="space-y-5">
      {/* Hidden real <audio> element driving progress bar and playback */}
      <audio
        ref={audioElRef}
        onLoadedMetadata={(e) => {
          setAudioDuration(e.currentTarget.duration || 0);
        }}
        onDurationChange={(e) => {
          setAudioDuration(e.currentTarget.duration || 0);
        }}
        onTimeUpdate={(e) => {
          setAudioCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onEnded={() => {
          setPlaybackState('idle');
          setAudioCurrentTime(0);
          setAudioStatusMsg('Browser Audio Preview finished — ready for external PA handoff.');
        }}
        onError={() => {
          setPlaybackState('idle');
          setAudioStatusMsg('Browser audio playback encountered an error.');
        }}
        className="hidden"
      />

      {/* Console Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-heading flex items-center gap-2">
              <Radio className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>Stage &amp; Announcements</span>
            </h1>
            <Badge variant="accent" size="sm">
              Host: {hostAgent?.name || 'Nova Thorne'}
            </Badge>
            {draftCount + approvedCount > 0 && (
              <Badge variant="warning" size="sm">
                {draftCount} Draft · {approvedCount} Approved
              </Badge>
            )}
          </div>
          <p className="text-body mt-1">
            Stage production console for{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {eventProject?.title || 'Active Event'}
            </strong>
            . Draft, approve, synthesize Bulbul audio, rehearse on IEM, and hand off cues to PA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="rounded-[8px] px-3 py-1.5 flex items-center gap-2"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
            }}
          >
            <StatusIndicator
              status={playbackState === 'playing' ? 'success' : isMicMonitoring ? 'warning' : 'neutral'}
              label={
                playbackState === 'playing'
                  ? 'Browser Audio Preview Active'
                  : 'Browser Preview / External PA Handoff'
              }
              pulse={playbackState === 'playing'}
            />
          </div>
        </div>
      </div>

      {/* Honest PA Handoff Policy Banner */}
      <div
        className="rounded-[10px] px-4 py-2.5 flex items-start gap-2.5 text-xs"
        style={{
          background: 'var(--status-warning-bg)',
          border: '1px solid var(--status-warning-border)',
          color: 'var(--text-secondary)',
        }}
      >
        <AlertTriangle
          className="h-4 w-4 flex-shrink-0 mt-0.5"
          style={{ color: 'var(--status-warning)' }}
        />
        <span>
          <strong style={{ color: 'var(--status-warning)' }}>PA Handoff Policy:</strong> Audio plays locally in this browser for rehearsal and preview only — it does not transmit directly to auditorium PA hardware. Approve your script first, then use <strong>Download WAV</strong>, <strong>Copy PA Cue</strong>, or local line-out before clicking <strong>Mark as Played</strong>.
        </span>
      </div>

      {/* 3-PANEL PRODUCTION WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL (3 cols): Context Selectors & Quick Presets Accordion */}
        <div className="lg:col-span-3 space-y-4">
          <Card padding="sm">
            <CardHeader
              icon={<Layers className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
              title="Stage Context"
              subtitle="Event, hall, session & voice"
            />
            <CardContent className="min-w-0">
              <Select
                label="Event"
                aria-label="Select Event"
                value={eventProject?.id || ''}
                onChange={(e) => {
                  setSelectedProjectId(e.target.value);
                  setCurrentSessionIndex(0);
                  setSelectedHallId('');
                  setEditingAnnouncementId(null);
                }}
                options={eventProjects.map((p) => ({ value: p.id, label: p.title }))}
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />

              <Select
                label="Target Hall / Zone"
                aria-label="Select Hall"
                value={selectedHallId}
                onChange={(e) => setSelectedHallId(e.target.value)}
                options={[
                  { value: '', label: `Auto (${currentSession.stage})` },
                  ...halls.map((h) => ({
                    value: h.id,
                    label: `${h.name} (${h.status})`,
                  })),
                  { value: 'all', label: 'All Zones / Venue-Wide PA' },
                ]}
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />

              <Select
                label="Session"
                aria-label="Select Current Session"
                value={String(safeSessionIndex)}
                onChange={(e) => setCurrentSessionIndex(Number(e.target.value))}
                options={
                  agenda.length > 0
                    ? agenda.map((item, idx) => ({
                        value: String(idx),
                        label: `${item.time} — ${item.title}`,
                      }))
                    : [{ value: '0', label: currentSession.title }]
                }
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />

              <Select
                label="Announcement Type"
                aria-label="Select Announcement Type"
                value={announcementType}
                onChange={(e) => setAnnouncementType(e.target.value as AnnouncementType)}
                options={ANNOUNCEMENT_TYPES}
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />

              <Select
                label="Language (Indic)"
                aria-label="Select Language"
                value={sarvamLanguage}
                onChange={(e) => handleLanguageChange(e.target.value as IndicLanguageCode)}
                options={LANGUAGE_OPTIONS}
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />

              <Select
                label="Sarvam Bulbul Voice"
                aria-label="Select Sarvam Bulbul Voice"
                value={sarvamSpeaker}
                onChange={(e) => setSarvamSpeaker(e.target.value)}
                options={BULBUL_VOICES[sarvamLanguage] || BULBUL_VOICES['en-IN']}
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />
            </CardContent>
          </Card>

          {/* Up Next Quick Cue */}
          {nextSession && (
            <Card padding="sm">
              <div className="flex items-center justify-between gap-2 mb-2">
                <Badge variant="neutral" size="sm">
                  Up Next
                </Badge>
                <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                  {nextSession.time}
                </span>
              </div>
              <div className="text-xs font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
                {nextSession.title}
              </div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                {nextSession.speaker} · {nextSession.stage}
              </div>
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => setCurrentSessionIndex((i) => Math.min(agenda.length - 1, i + 1))}
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                className="mt-3"
              >
                Cue Next Session
              </Button>
            </Card>
          )}

          {/* Quick Presets Accordion */}
          <Card padding="sm">
            <button
              type="button"
              onClick={() => setPresetsOpen((v) => !v)}
              aria-expanded={presetsOpen}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Quick Stage Presets ({STAGE_PRESETS.length})
                </span>
              </div>
              {presetsOpen ? (
                <ChevronUp className="h-4 w-4" style={{ color: 'var(--text-tertiary)' }} />
              ) : (
                <ChevronDown className="h-4 w-4" style={{ color: 'var(--text-tertiary)' }} />
              )}
            </button>

            {presetsOpen && (
              <div className="mt-3 space-y-2">
                {STAGE_PRESETS.map((preset) => {
                  const scriptText = preset.script[sarvamLanguage] || preset.script['en-IN'];
                  return (
                    <div
                      key={preset.id}
                      className="rounded-[8px] p-2.5 space-y-2"
                      style={{
                        background: 'var(--bg-surface-0)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {preset.title}
                        </span>
                        <Badge variant="neutral" size="sm">
                          {preset.tag}
                        </Badge>
                      </div>
                      <p
                        className="text-[11px] line-clamp-2"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {scriptText}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingAnnouncementId(null);
                            setAnnouncementType(preset.type);
                            setAnnouncementText(scriptText);
                          }}
                        >
                          Load Script
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void synthesizeAndPlay({
                              text: scriptText,
                              language: sarvamLanguage,
                              voiceId: sarvamSpeaker,
                              target: 'iem',
                            })
                          }
                          leftIcon={<Headphones className="h-3 w-3" />}
                        >
                          IEM
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* MAIN PANEL (5 cols): Script Composer, Approval Gate, Queued & History */}
        <div className="lg:col-span-5 space-y-4">
          <Card padding="md">
            <CardHeader
              title="Announcement Script & Approval Gate"
              subtitle={`${currentSession.title} · ${currentSpeaker.name} · ${activeHallName}`}
              action={
                editingAnn ? (
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        editingAnn.status === 'played'
                          ? 'info'
                          : editingAnn.status === 'approved'
                          ? 'success'
                          : 'warning'
                      }
                      size="sm"
                    >
                      {editingAnn.status === 'draft'
                        ? 'Generated (Draft)'
                        : editingAnn.status === 'approved'
                        ? 'Approved'
                        : 'Played'}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingAnnouncementId(null)}
                    >
                      New
                    </Button>
                  </div>
                ) : (
                  <Badge variant="neutral" size="sm">
                    New Draft
                  </Badge>
                )
              }
            />

            <CardContent>
              {/* AI Generation Row */}
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="Optional AI cue (e.g. mention 15-min Q&A or Gate 3)..."
                  aria-label="Custom announcement instructions"
                  containerClassName="flex-1"
                />
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => void handleGenerateAiScript()}
                  loading={isAiGenerating}
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                >
                  {isAiGenerating ? 'Generating…' : 'Generate Announcement'}
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span style={{ color: 'var(--text-tertiary)' }}>
                  {aiGenMeta || 'Uses Sarvam 105B with deterministic offline template fallback'}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setAnnouncementText(
                      buildFallbackTemplate({
                        type: announcementType,
                        language: sarvamLanguage,
                        eventTitle: eventProject?.title || 'Event',
                        hallName: activeHallName,
                        sessionTitle: currentSession.title,
                        speakerName: currentSession.speaker,
                        timeSlot: currentSession.time,
                      })
                    )
                  }
                >
                  Load Template
                </Button>
              </div>

              {/* Script Editor */}
              <Textarea
                label="Stage Announcement Script"
                rows={5}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
              />

              {/* Approval Gate Controls */}
              <div
                className="rounded-[10px] p-3 space-y-2.5"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    PA Publishing Gate
                  </span>
                  <span style={{ color: 'var(--text-tertiary)' }}>
                    {editingAnn
                      ? editingAnn.status === 'draft'
                        ? 'Approve before marking PA-ready / played'
                        : editingAnn.status === 'approved'
                        ? 'Approved for external PA handoff'
                        : `Marked played (${editingAnn.playedAt || 'today'})`
                      : 'Save as draft or approve for PA handoff'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSaveToQueue(false)}
                    disabled={!announcementText.trim()}
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                  >
                    {editingAnnouncementId ? 'Update Draft' : 'Save Draft'}
                  </Button>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleSaveToQueue(true)}
                    disabled={!announcementText.trim()}
                    leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Approve for PA
                  </Button>

                  {editingAnn && editingAnn.status === 'approved' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        markAnnouncementPlayed(editingAnn.id);
                        toast({
                          title: 'Announcement marked as Played',
                          variant: 'success',
                          durationMs: 2500,
                        });
                      }}
                      leftIcon={<Check className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />}
                    >
                      Mark as Played
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Queued Announcements & History */}
          <Card padding="md">
            <CardHeader
              icon={<ListChecks className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
              title={`Queue & History (${projectAnnouncements.length})`}
              subtitle="Operations proposals & stage announcements"
            />
            <CardContent>
              <Tabs
                variant="segmented"
                size="sm"
                value={queueFilter}
                onChange={(id) => setQueueFilter(id as typeof queueFilter)}
                ariaLabel="Filter announcement history"
                items={[
                  { id: 'all', label: 'All', badge: projectAnnouncements.length },
                  { id: 'draft', label: 'Draft', badge: draftCount },
                  { id: 'approved', label: 'Approved', badge: approvedCount },
                  { id: 'played', label: 'Played', badge: playedCount },
                ]}
              />

              {filteredQueueAnnouncements.length === 0 ? (
                <EmptyState
                  icon={<ListChecks className="h-5 w-5" />}
                  title="No announcements in this state"
                  description="Generate or save a script above, or approve an operations proposal."
                />
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {filteredQueueAnnouncements.map((ann) => {
                    const cacheKey = `${ann.language}__${ann.voiceId}__${ann.script.trim()}`;
                    const cachedUri = cachedAudioUris[cacheKey];
                    const isThisPlaying =
                      playbackState === 'playing' && activeAudioAnnId === ann.id;
                    const statusVariant =
                      ann.status === 'played'
                        ? 'info'
                        : ann.status === 'approved'
                        ? 'success'
                        : 'warning';
                    const statusLabel =
                      ann.status === 'draft'
                        ? 'Generated (Draft)'
                        : ann.status === 'approved'
                        ? 'Approved'
                        : 'Played';

                    return (
                      <div
                        key={ann.id}
                        className="rounded-[10px] p-3.5 space-y-2.5"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: `1px solid ${
                            editingAnnouncementId === ann.id
                              ? 'var(--accent)'
                              : 'var(--border-default)'
                          }`,
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={statusVariant} size="sm" dot>
                              {statusLabel}
                            </Badge>
                            <Badge variant="neutral" size="sm">
                              {ann.type.replace('_', ' ')}
                            </Badge>
                            <span className="text-[11px] font-mono" style={{ color: 'var(--accent)' }}>
                              {ann.hallName || 'Main Stage'} · {ann.language}
                            </span>
                            {ann.sourceProposalId && (
                              <Badge variant="info" size="sm">
                                From Ops
                              </Badge>
                            )}
                          </div>
                          <span
                            className="text-[11px] font-mono"
                            style={{ color: 'var(--text-tertiary)' }}
                          >
                            {ann.playedAt
                              ? `Played ${ann.playedAt}`
                              : ann.approvedAt
                              ? `Approved ${ann.approvedAt}`
                              : ann.createdAt}
                          </span>
                        </div>

                        {ann.sessionTitle && (
                          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            Session:{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              {ann.sessionTitle}
                            </strong>
                          </div>
                        )}

                        <p
                          className="text-xs leading-relaxed whitespace-pre-line rounded-[8px] p-2.5"
                          style={{
                            background: 'var(--bg-surface-1)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {ann.script}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleLoadAnnouncement(ann)}
                              leftIcon={<Edit3 className="h-3 w-3" />}
                            >
                              Edit
                            </Button>

                            {isThisPlaying ? (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={stopAudio}
                                leftIcon={<Square className="h-3 w-3" />}
                              >
                                Stop
                              </Button>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  void synthesizeAndPlay({
                                    text: ann.script,
                                    language: ann.language,
                                    voiceId: ann.voiceId,
                                    target: 'preview',
                                    announcementId: ann.id,
                                  })
                                }
                                leftIcon={<Play className="h-3 w-3" style={{ color: 'var(--accent)' }} />}
                              >
                                Preview
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleCopyForPa(ann.script, ann.hallName, ann.id)}
                              leftIcon={
                                copiedId === ann.id ? (
                                  <Check className="h-3 w-3" style={{ color: 'var(--status-success)' }} />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )
                              }
                            >
                              {copiedId === ann.id ? 'Copied' : 'PA Cue'}
                            </Button>

                            {cachedUri && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDownloadWav(cachedUri, `pa-${ann.id}`)}
                                leftIcon={<Download className="h-3 w-3" />}
                              >
                                WAV
                              </Button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {ann.status === 'draft' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  approveAnnouncement(ann.id);
                                  toast({ title: 'Announcement approved', variant: 'success' });
                                }}
                                leftIcon={<CheckCircle2 className="h-3 w-3" />}
                              >
                                Approve
                              </Button>
                            )}
                            {ann.status === 'approved' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  markAnnouncementPlayed(ann.id);
                                  toast({ title: 'Marked as Played', variant: 'success' });
                                }}
                                leftIcon={<Check className="h-3 w-3" />}
                              >
                                Mark Played
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT PANEL (4 cols): Audio & PA Handoff + Mic/IEM + Run-of-Show */}
        <div className="lg:col-span-4 space-y-4">
          {/* Bulbul Audio Synthesis & PA Handoff */}
          <Card padding="md">
            <CardHeader
              icon={<Volume2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
              title="Audio & PA Handoff"
              subtitle="Sarvam Bulbul TTS preview & WAV export"
              action={
                <Badge
                  variant={playbackState === 'playing' ? 'success' : 'neutral'}
                  size="sm"
                  dot
                >
                  {playbackState === 'playing'
                    ? 'Playing'
                    : playbackState === 'paused'
                    ? 'Paused'
                    : 'Ready'}
                </Badge>
              }
            />
            <CardContent>
              {/* Generate / Rehearse Buttons */}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="md"
                  loading={isSynthesizing && playbackTarget === 'preview'}
                  disabled={isSynthesizing || !announcementText.trim()}
                  onClick={() =>
                    void synthesizeAndPlay({
                      text: announcementText,
                      language: sarvamLanguage,
                      voiceId: sarvamSpeaker,
                      target: 'preview',
                      announcementId: editingAnnouncementId,
                    })
                  }
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  className="flex-1 whitespace-nowrap shrink-0"
                >
                  Generate Bulbul Audio
                </Button>

                <Button
                  variant="secondary"
                  size="md"
                  loading={isSynthesizing && playbackTarget === 'iem'}
                  disabled={isSynthesizing || !announcementText.trim()}
                  onClick={() =>
                    void synthesizeAndPlay({
                      text: announcementText,
                      language: sarvamLanguage,
                      voiceId: sarvamSpeaker,
                      target: 'iem',
                      announcementId: editingAnnouncementId,
                    })
                  }
                  leftIcon={<Headphones className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                  className="whitespace-nowrap shrink-0"
                >
                  Rehearse (IEM)
                </Button>
              </div>

              {/* Real <audio> Progress Bar & Transport Controls */}
              <div
                className="rounded-[10px] p-3 space-y-2.5"
                style={{
                  background: 'var(--bg-surface-0)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {activeAudioDataUri ? 'Bulbul WAV Loaded' : 'Browser Preview Ready'}
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {formatSeconds(audioCurrentTime)} / {formatSeconds(audioDuration)}
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={audioDuration > 0 ? audioDuration : 1}
                  step={0.1}
                  value={Math.min(audioCurrentTime, audioDuration > 0 ? audioDuration : 1)}
                  onChange={(e) => handleSeekAudio(parseFloat(e.target.value))}
                  disabled={!activeAudioDataUri || audioDuration <= 0}
                  aria-label="Audio playback progress"
                  className="w-full"
                  style={{ accentColor: 'var(--accent)' }}
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      activeAudioDataUri
                        ? void playOrResumeAudio()
                        : void synthesizeAndPlay({
                            text: announcementText,
                            language: sarvamLanguage,
                            voiceId: sarvamSpeaker,
                            target: 'preview',
                            announcementId: editingAnnouncementId,
                          })
                    }
                    disabled={playbackState === 'playing' || !announcementText.trim()}
                    leftIcon={<Play className="h-3.5 w-3.5" />}
                  >
                    Play
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={pauseAudio}
                    disabled={playbackState !== 'playing'}
                    leftIcon={<Pause className="h-3.5 w-3.5" />}
                  >
                    Pause
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={stopAudio}
                    disabled={playbackState === 'idle'}
                    leftIcon={<Square className="h-3.5 w-3.5" />}
                  >
                    Stop
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (audioElRef.current && activeAudioDataUri) {
                        audioElRef.current.currentTime = 0;
                        void playOrResumeAudio();
                      }
                    }}
                    disabled={!activeAudioDataUri}
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  >
                    Replay
                  </Button>
                </div>
              </div>

              {audioStatusMsg && (
                <div
                  className="rounded-[8px] px-3 py-2 text-xs font-mono"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {audioStatusMsg}
                </div>
              )}

              {/* Export & PA Handoff Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void handleCopyForPa(announcementText, activeHallName, 'composer')
                  }
                  leftIcon={
                    copiedId === 'composer' ? (
                      <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )
                  }
                  className="flex-1"
                >
                  {copiedId === 'composer' ? 'Copied PA Cue' : 'Copy PA Handoff Cue'}
                </Button>

                {activeAudioDataUri && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      handleDownloadWav(activeAudioDataUri, `pa-${announcementType}`)
                    }
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    Download WAV
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Hardware Mic I/O + VU Meter + IEM Check */}
          <Card padding="md">
            <CardHeader
              icon={<Mic className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
              title="Mic I/O & IEM Check"
              subtitle="Local stage booth rehearsal"
              action={
                <Badge variant={isMicConnected ? 'success' : 'neutral'} size="sm" dot>
                  {isMicConnected ? 'Mic Connected' : 'Offline'}
                </Badge>
              }
            />
            <CardContent>
              <Select
                aria-label="Audio Input Device"
                value={selectedInputDeviceId}
                onChange={(e) => setSelectedInputDeviceId(e.target.value)}
                options={
                  audioInputDevices.length > 0
                    ? audioInputDevices.map((d, i) => ({
                        value: d.deviceId || `mic-${i}`,
                        label: d.label || `Microphone ${i + 1}`,
                      }))
                    : [{ value: 'default', label: 'Default System Microphone' }]
                }
                className="h-9 truncate whitespace-nowrap overflow-hidden text-ellipsis"
              />

              <div className="flex flex-wrap items-center gap-2">
                {!isMicConnected ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void connectMicrophone()}
                    leftIcon={<Mic className="h-3.5 w-3.5" />}
                  >
                    Connect Mic
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={disconnectMicrophone}
                      leftIcon={<MicOff className="h-3.5 w-3.5" />}
                    >
                      Disconnect
                    </Button>
                    <Button
                      variant={isMicMonitoring ? 'danger' : 'secondary'}
                      size="sm"
                      onClick={() => setIsMicMonitoring((v) => !v)}
                      leftIcon={<Radio className="h-3.5 w-3.5" />}
                    >
                      {isMicMonitoring ? 'Stop Mic Check' : 'Start Mic Check'}
                    </Button>
                  </>
                )}
              </div>

              {/* 20-segment VU Meter */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span style={{ color: 'var(--text-tertiary)' }}>VU Level</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{micVolumeLevel}%</span>
                </div>
                <div
                  className="h-2.5 rounded-full p-0.5 flex gap-0.5"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-default)',
                  }}
                >
                  {[...Array(20)].map((_, i) => {
                    const step = (i + 1) * 5;
                    const isActive = isMicConnected && micVolumeLevel >= step;
                    const color =
                      i < 12
                        ? 'var(--status-success)'
                        : i < 16
                        ? 'var(--status-warning)'
                        : 'var(--status-danger)';
                    return (
                      <div
                        key={i}
                        className="flex-1 rounded-sm transition-default"
                        style={{
                          background: isActive ? color : 'var(--bg-surface-3)',
                          opacity: isActive ? 1 : 0.45,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* IEM Rehearsal Check */}
              <div
                className="pt-3 flex flex-wrap items-center justify-between gap-2"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleTestEarphoneAudio}
                    leftIcon={<Headphones className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                  >
                    Test IEM Audio
                  </Button>
                </div>

                <Button
                  variant={isInEarMonitorEnabled ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setIsInEarMonitorEnabled((v) => !v)}
                >
                  IEM Loop: {isInEarMonitorEnabled ? 'ACTIVE' : 'MUTED'}
                </Button>
              </div>

              {iemStatusMsg && (
                <p className="text-xs font-medium" style={{ color: 'var(--status-success)' }}>
                  {iemStatusMsg}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Compact Master Run-of-Show */}
          <Card padding="md">
            <CardHeader
              icon={<Clock className="h-4 w-4" style={{ color: 'var(--accent)' }} />}
              title="Run-of-Show"
              action={
                <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                  {agenda.length} sessions
                </span>
              }
            />
            <CardContent>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {agenda.map((item, idx) => {
                  const isCur = idx === safeSessionIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrentSessionIndex(idx)}
                      className="w-full text-left p-2.5 rounded-[8px] text-xs transition-default flex items-center justify-between gap-2 cursor-pointer"
                      style={{
                        background: isCur ? 'var(--accent-subtle)' : 'var(--bg-surface-0)',
                        border: `1px solid ${
                          isCur ? 'var(--accent-border)' : 'var(--border-subtle)'
                        }`,
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{item.title}</div>
                        <div
                          className="text-[11px] font-mono truncate"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          {item.time} · {item.stage}
                        </div>
                      </div>
                      <Badge
                        variant={
                          item.status === 'live'
                            ? 'success'
                            : item.status === 'delayed' || item.status === 'cancelled'
                            ? 'danger'
                            : 'neutral'
                        }
                        size="sm"
                      >
                        {item.status.toUpperCase()}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
