'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useEchoFrame } from '@/lib/store';
import { speechService } from '@/lib/speech-service';
import type { Announcement, AnnouncementType, IndicLanguageCode } from '@/lib/types';
import {
  Radio,
  Play,
  Pause,
  Square,
  RotateCcw,
  CheckCircle2,
  Volume2,
  Clock,
  Sparkles,
  Mic,
  MicOff,
  Headphones,
  Layers,
  ChevronRight,
  Download,
  Copy,
  Check,
  AlertTriangle,
  Plus,
  Edit3,
  History,
  ListChecks,
} from 'lucide-react';

const LANGUAGE_OPTIONS: { code: IndicLanguageCode; label: string; short: string }[] = [
  { code: 'en-IN', label: 'English (India)', short: 'EN' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)', short: 'HI' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)', short: 'TA' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)', short: 'TE' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)', short: 'KN' },
  { code: 'bn-IN', label: 'বাংলা (Bengali)', short: 'BN' },
  { code: 'mr-IN', label: 'मराठी (Marathi)', short: 'MR' },
];

const BULBUL_VOICES: Record<IndicLanguageCode, { id: string; label: string }[]> = {
  'en-IN': [
    { id: 'shubh_en_narration', label: 'Shubh (Stage Emcee, Male)' },
    { id: 'simran_en_narration', label: 'Simran (Stage Host, Female)' },
    { id: 'aditi_en_stories', label: 'Aditi (Clear Narration, Female)' },
    { id: 'ashwin_en_sports', label: 'Ashwin (Energetic Intro, Male)' },
    { id: 'aparna_en_companion', label: 'Aparna (Warm Companion, Female)' },
  ],
  'hi-IN': [
    { id: 'simran_hi_conversation', label: 'Simran (Hindi Emcee, Female)' },
    { id: 'shubh_hi_customer', label: 'Shubh (Hindi Formal, Male)' },
    { id: 'aditya_hi_conversational', label: 'Aditya (Dynamic Conversational, Male)' },
    { id: 'mohit_hi_conversational', label: 'Mohit (Broadcast Anchor, Male)' },
    { id: 'anand_hi_news', label: 'Anand (News & Stage Anchor, Male)' },
  ],
  'ta-IN': [
    { id: 'gokul_ta_narration', label: 'Gokul (Tamil Stage Narration, Male)' },
    { id: 'vijay_ta_narration', label: 'Vijay (Tamil Formal, Male)' },
    { id: 'vetri_ta_ads', label: 'Vetri (Tamil Dynamic Intro, Male)' },
  ],
  'te-IN': [
    { id: 'kavitha_te_conversation', label: 'Kavitha (Telugu Host, Female)' },
    { id: 'kavitha_te_narration', label: 'Kavitha (Telugu Formal, Female)' },
    { id: 'tarun_te_narration', label: 'Tarun (Telugu Stage Emcee, Male)' },
  ],
  'kn-IN': [
    { id: 'chaitra_kn_conversation', label: 'Chaitra (Kannada Host, Female)' },
    { id: 'chetan_kn_conversation', label: 'Chetan (Kannada Emcee, Male)' },
    { id: 'suchitra_kn_narration', label: 'Suchitra (Kannada Narration, Female)' },
  ],
  'bn-IN': [
    { id: 'roopa_bn_conversational', label: 'Roopa (Bengali Host, Female)' },
    { id: 'bappa_bn_conversation', label: 'Bappa (Bengali Emcee, Male)' },
    { id: 'bimal_bn_suspense', label: 'Bimal (Bengali Formal, Male)' },
  ],
  'mr-IN': [
    { id: 'ishita_mr_conversational', label: 'Ishita (Marathi Host, Female)' },
    { id: 'mrunal_mr_narration', label: 'Mrunal (Marathi Formal, Female)' },
    { id: 'soham_mr_narration', label: 'Soham (Marathi Stage Emcee, Male)' },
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

export function StageHostExperience() {
  const {
    projects,
    agents,
    announcements,
    sarvamSettings,
    selectedProjectId: globalProjectId,
    setSelectedProjectId: setGlobalProjectId,
    createAnnouncement,
    updateAnnouncement,
    approveAnnouncement,
    markAnnouncementPlayed,
    addActivityLog,
  } = useEchoFrame();

  const hostAgent =
    agents.find((a) => a.role === 'stage_hosting_mc' || a.name.includes('Nova')) || agents[0];

  const eventProjects = useMemo(() => projects.filter((p) => p.type === 'event'), [projects]);
  const fallbackEvent =
    eventProjects.find((p) => p.id === globalProjectId) ||
    eventProjects.find((p) => p.id === 'proj-bharat-2026') ||
    eventProjects[0] ||
    projects[0];

  const [selectedEventId, setSelectedEventId] = useState<string>(fallbackEvent?.id || '');
  useEffect(() => {
    if (globalProjectId && eventProjects.some((p) => p.id === globalProjectId)) {
      setSelectedEventId(globalProjectId);
    }
  }, [globalProjectId, eventProjects]);

  const eventProject =
    eventProjects.find((p) => p.id === selectedEventId) || fallbackEvent;

  const halls = useMemo(() => eventProject?.halls || [], [eventProject]);
  const agenda = useMemo(() => eventProject?.agenda || [], [eventProject]);
  const speakers = useMemo(() => eventProject?.speakers || [], [eventProject]);

  const [selectedHallId, setSelectedHallId] = useState<string>('');
  const [currentSessionIndex, setCurrentSessionIndex] = useState(0);
  const [announcementType, setAnnouncementType] = useState<AnnouncementType>('speaker_intro');
  const [sarvamLanguage, setSarvamLanguage] = useState<IndicLanguageCode>('hi-IN');
  const [sarvamSpeaker, setSarvamSpeaker] = useState<string>(BULBUL_VOICES['hi-IN'][0].id);
  const [customInstructions, setCustomInstructions] = useState('');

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

  // Announcement composer state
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

  // Audio synthesis & playback state (Browser Audio Preview / PA Handoff)
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [playbackTarget, setPlaybackTarget] = useState<'iem' | 'preview'>('preview');
  const [activeAudioAnnId, setActiveAudioAnnId] = useState<string | null>(null);
  const [activeAudioDataUri, setActiveAudioDataUri] = useState<string | null>(null);
  const [audioStatusMsg, setAudioStatusMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<'all' | 'draft' | 'approved' | 'played'>('all');

  // Hardware Mic I/O & IEM Monitor state
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputDeviceId, setSelectedInputDeviceId] = useState<string>('');
  const [isMicConnected, setIsMicConnected] = useState(false);
  const [isMicMonitoring, setIsMicMonitoring] = useState(false);
  const [micVolumeLevel, setMicVolumeLevel] = useState<number>(0);
  const [isInEarMonitorEnabled, setIsInEarMonitorEnabled] = useState(true);
  const [iemStatusMsg, setIemStatusMsg] = useState<string | null>(null);

  const [cachedAudioUris, setCachedAudioUris] = useState<Record<string, string>>({});
  const audioCache = useRef<Map<string, string>>(new Map());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const projectAnnouncements = useMemo(
    () => announcements.filter((a) => a.projectId === eventProject?.id),
    [announcements, eventProject?.id]
  );

  const pendingOrApprovedAnnouncements = useMemo(
    () => projectAnnouncements.filter((a) => a.status === 'draft' || a.status === 'approved'),
    [projectAnnouncements]
  );

  const filteredQueueAnnouncements = useMemo(() => {
    if (queueFilter === 'all') return projectAnnouncements;
    return projectAnnouncements.filter((a) => a.status === queueFilter);
  }, [projectAnnouncements, queueFilter]);

  const stopAudio = useCallback(() => {
    speechService.stopSpeaking();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaybackState('idle');
    setActiveAudioAnnId(null);
  }, []);

  const pauseAudio = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setPlaybackState('paused');
      setAudioStatusMsg('Paused browser audio preview.');
    } else {
      speechService.stopSpeaking();
      setPlaybackState('idle');
    }
  }, []);

  const resumeOrReplayAudio = useCallback(async () => {
    if (audioRef.current && playbackState === 'paused') {
      try {
        await audioRef.current.play();
        setPlaybackState('playing');
        setAudioStatusMsg('Playing Browser Audio Preview (Ready for External PA Handoff).');
        return;
      } catch {
        // fall through
      }
    }
    if (activeAudioDataUri) {
      const audio = new Audio(activeAudioDataUri);
      audioRef.current = audio;
      setPlaybackState('playing');
      audio.onended = () => {
        setPlaybackState('idle');
        setAudioStatusMsg('Playback finished. Ready for External PA Handoff.');
      };
      audio.onerror = () => {
        setPlaybackState('idle');
        setAudioStatusMsg('Browser audio playback failed.');
      };
      await audio.play();
    }
  }, [playbackState, activeAudioDataUri]);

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
        // ignore permission-not-granted yet
      }
    };
    fetchDevices();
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
        audio: selectedInputDeviceId && selectedInputDeviceId !== 'default'
          ? { deviceId: { exact: selectedInputDeviceId } }
          : true,
      });
      micStreamRef.current = stream;
      setIsMicConnected(true);

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
          message: 'Stage Host microphone input connected and VU meter calibrated for IEM rehearsal.',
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
    setIemStatusMsg('Testing In-Ear Monitor (IEM) stereo channel...');
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    setSarvamSpeaker(voices[0].id);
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
          `${data.provider === 'sarvam_ai' ? 'Sarvam 105B' : 'Template Engine'} • ~${data.estimatedDurationSeconds || 25}s`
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
  }) => {
    const cleanText = opts.text.trim();
    if (!cleanText) return;

    stopAudio();
    setPlaybackTarget(opts.target);
    setActiveAudioAnnId(opts.announcementId || null);

    const cacheKey = `${opts.language}__${opts.voiceId}__${cleanText}`;
    const cachedUri = audioCache.current.get(cacheKey);
    if (cachedUri) {
      setActiveAudioDataUri(cachedUri);
      const audio = new Audio(cachedUri);
      audioRef.current = audio;
      setPlaybackState('playing');
      setAudioStatusMsg(
        opts.target === 'iem'
          ? 'Rehearsing cached Sarvam Bulbul audio in IEM earphones.'
          : 'Playing Browser Audio Preview (Ready for External PA Handoff).'
      );
      audio.onended = () => {
        setPlaybackState('idle');
        setAudioStatusMsg('Browser Audio Preview finished — Ready for External PA Handoff.');
      };
      audio.onerror = () => {
        setPlaybackState('idle');
        setAudioStatusMsg('Browser audio playback error.');
      };
      await audio.play();
      return;
    }

    setIsSynthesizing(true);
    setAudioStatusMsg(`Synthesizing Sarvam Bulbul TTS (${opts.language} / ${opts.voiceId})...`);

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
        const audio = new Audio(data.audioDataUri);
        audioRef.current = audio;
        setPlaybackState('playing');
        setAudioStatusMsg(
          opts.target === 'iem'
            ? 'Rehearsing Sarvam Bulbul TTS in IEM earphones.'
            : 'Playing Browser Audio Preview (Ready for External PA Handoff — download WAV or route line-out).'
        );
        audio.onended = () => {
          setPlaybackState('idle');
          setAudioStatusMsg('Browser Audio Preview finished — Ready for External PA Handoff.');
        };
        audio.onerror = () => {
          setPlaybackState('idle');
          setAudioStatusMsg('Browser audio playback failed.');
        };
        await audio.play();
      } else {
        setActiveAudioDataUri(null);
        setPlaybackState('playing');
        setAudioStatusMsg(
          `${data.error || 'Sarvam API key not set'} — Playing Browser Web Speech Preview (WAV export unavailable without Sarvam key).`
        );
        speechService.speak(cleanText, {
          pitch: hostAgent?.voiceConfig?.pitch || 1.0,
          rate: hostAgent?.voiceConfig?.speed || 1.0,
          onEnd: () => {
            setPlaybackState('idle');
            setAudioStatusMsg('Web Speech preview finished.');
          },
        });
      }
    } catch {
      setActiveAudioDataUri(null);
      setPlaybackState('playing');
      setAudioStatusMsg('Network error reaching Sarvam TTS — Playing Browser Web Speech Preview.');
      speechService.speak(cleanText, {
        rate: hostAgent?.voiceConfig?.speed || 1.0,
        onEnd: () => setPlaybackState('idle'),
      });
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
        setAudioStatusMsg(
          approveImmediately
            ? 'Updated & approved announcement for PA handoff.'
            : 'Saved edits to queued announcement.'
        );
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
    setAudioStatusMsg(
      approveImmediately
        ? 'Created and approved announcement in shared store.'
        : 'Staged draft announcement in shared store.'
    );
  };

  const handleLoadAnnouncement = (ann: Announcement) => {
    stopAudio();
    setEditingAnnouncementId(ann.id);
    setAnnouncementType(ann.type);
    setSarvamLanguage(ann.language);
    setSarvamSpeaker(ann.voiceId || BULBUL_VOICES[ann.language]?.[0]?.id || 'shubh_en_narration');
    setAnnouncementText(ann.script);
    if (ann.hallId) setSelectedHallId(ann.hallId);
    if (ann.sessionId) {
      const idx = agenda.findIndex((s) => s.id === ann.sessionId);
      if (idx >= 0) setCurrentSessionIndex(idx);
    }
    const cacheKey = `${ann.language}__${ann.voiceId}__${ann.script.trim()}`;
    setActiveAudioDataUri(audioCache.current.get(cacheKey) || null);
    setAudioStatusMsg(`Loaded "${ann.type.replace('_', ' ')}" (${ann.hallName || 'Stage'}) into composer.`);
  };

  const handleCopyForPa = async (script: string, hallName?: string, id = 'composer') => {
    const formatted = `[PA HANDOFF${hallName ? ` — ${hallName}` : ''}]\n${script}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setAudioStatusMsg('Copy failed — please select and copy the script text manually.');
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
      {/* Top Console Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-display flex items-center gap-2" style={{ fontSize: '1.3rem' }}>
              <Radio className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <span>AI Stage Host &amp; Emcee Console</span>
            </h1>
            <span className="badge badge-accent">Host AI: {hostAgent?.name || 'Nova Thorne'}</span>
            {pendingOrApprovedAnnouncements.length > 0 && (
              <span className="badge badge-warning">
                {pendingOrApprovedAnnouncements.length} Queued PA Cue(s)
              </span>
            )}
          </div>
          <p className="text-body mt-1">
            Multilingual Sarvam Bulbul TTS stage scripting, IEM rehearsal, and transparent external PA handoff for{' '}
            <strong className="text-zinc-200">{eventProject?.title || 'Active Event'}</strong>.
          </p>
        </div>

        {/* Event Selector + Honest PA Handoff Status */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select Event"
            value={eventProject?.id || ''}
            onChange={(e) => {
              setSelectedEventId(e.target.value);
              setGlobalProjectId(e.target.value);
              setCurrentSessionIndex(0);
              setSelectedHallId('');
              setEditingAnnouncementId(null);
            }}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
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

          <div
            className="rounded-lg px-2.5 py-1.5 text-[11px] flex items-center gap-2"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <span
              className="status-dot"
              style={{
                background:
                  playbackState === 'playing'
                    ? '#34d399'
                    : isMicMonitoring
                    ? '#f59e0b'
                    : '#71717a',
              }}
            />
            <span>
              Output Mode:{' '}
              <strong className="text-zinc-100">
                {playbackState === 'playing'
                  ? 'Browser Audio Preview Active'
                  : 'Browser Preview / External PA Handoff'}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Explicit PA Handoff Honesty Notice */}
      <div
        className="rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        style={{
          background: 'rgba(245, 158, 11, 0.06)',
          border: '1px solid rgba(245, 158, 11, 0.25)',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400 flex-shrink-0" />
          <span>
            <strong className="text-amber-300">PA Handoff Policy:</strong> Browser playback runs locally for IEM rehearsal and preview only — it does not automatically transmit to hardware auditorium PA speakers. Use{' '}
            <strong className="text-zinc-200">Download WAV</strong>,{' '}
            <strong className="text-zinc-200">Copy PA Cue</strong>, or a connected audio line-out mixer, then click{' '}
            <strong className="text-zinc-200">Mark as Played</strong> after handoff.
          </span>
        </div>
      </div>

      {/* HARDWARE MIC I/O & IN-EAR MONITOR (IEM) SUITE */}
      <div
        className="rounded-xl p-4"
        style={{
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.05) 0%, rgba(24, 24, 27, 0.95) 100%)',
          border: '1px solid var(--accent-border)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Mic I/O + VU Meter */}
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mic className={`h-4 w-4 ${isMicConnected ? 'text-emerald-400' : 'text-zinc-500'}`} />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Microphone Input &amp; VU Meter
                </span>
                <span className={`badge ${isMicConnected ? 'badge-accent' : 'badge-neutral'} text-[9px]`}>
                  {isMicConnected ? 'Connected' : 'Offline'}
                </span>
              </div>
              {isMicConnected && (
                <span className="text-[11px] font-mono text-zinc-400">Signal: {micVolumeLevel}% VU</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Audio Input Device"
                value={selectedInputDeviceId}
                onChange={(e) => setSelectedInputDeviceId(e.target.value)}
                className="bg-black/50 border border-zinc-800 rounded px-2.5 py-1 text-xs text-zinc-300 max-w-xs"
              >
                {audioInputDevices.length > 0 ? (
                  audioInputDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))
                ) : (
                  <option value="default">Default System Microphone / Headset</option>
                )}
              </select>

              {!isMicConnected ? (
                <button onClick={connectMicrophone} className="btn-primary text-xs" style={{ padding: '4px 10px' }}>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Connect Mic</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button onClick={disconnectMicrophone} className="btn-secondary text-xs" style={{ padding: '4px 10px' }}>
                    <MicOff className="h-3.5 w-3.5" />
                    <span>Disconnect</span>
                  </button>
                  <button
                    onClick={() => setIsMicMonitoring((v) => !v)}
                    className={`px-3 py-1 rounded text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isMicMonitoring
                        ? 'bg-amber-600 text-white'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700'
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    <span>{isMicMonitoring ? 'Stop Local Mic Check' : 'Start Local Mic Check'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <span className="text-[10px] font-mono text-zinc-500 w-6">VU:</span>
              <div className="flex-1 h-2 bg-zinc-900 rounded-full overflow-hidden p-0.5 border border-zinc-800 flex gap-0.5">
                {[...Array(20)].map((_, i) => {
                  const step = (i + 1) * 5;
                  const isActive = isMicConnected && micVolumeLevel >= step;
                  const color = i < 12 ? '#10b981' : i < 16 ? '#f59e0b' : '#ef4444';
                  return (
                    <div
                      key={i}
                      className="flex-1 rounded-sm transition-all"
                      style={{ background: isActive ? color : '#27272a', opacity: isActive ? 1 : 0.3 }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div className="hidden lg:block w-px h-16 bg-zinc-800" />

          {/* In-Ear Monitor (IEM) Rehearsal Channel */}
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Headphones className="h-4 w-4 text-emerald-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  In-Ear Monitor (IEM) Rehearsal
                </span>
                <span className="badge badge-accent text-[9px]">Local Monitor</span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-zinc-400 font-mono">
                <span>IEM Loop:</span>
                <button
                  onClick={() => setIsInEarMonitorEnabled((v) => !v)}
                  className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                    isInEarMonitorEnabled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {isInEarMonitorEnabled ? 'ACTIVE' : 'MUTED'}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-zinc-400">
              Rehearse Sarvam Bulbul scripts privately in your headset before exporting WAV or handing off to external PA.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={handleTestEarphoneAudio}
                className="btn-secondary text-xs flex items-center gap-1.5"
                style={{ padding: '5px 12px' }}
              >
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Test Earphone Audio</span>
              </button>
              {iemStatusMsg && <span className="text-xs text-emerald-400 font-medium">{iemStatusMsg}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left 2 Columns: Host Controls, AI Script Composer, Soundboard */}
        <div className="lg:col-span-2 space-y-4">
          {/* Host Controls & AI Script Synthesizer */}
          <div
            className="rounded-xl p-5 space-y-4"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-strong)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="badge badge-accent font-mono uppercase text-[10px]">Stage Host Controls</span>
                {editingAnn && (
                  <span className="badge badge-warning font-mono text-[10px]">
                    Editing Queue #{editingAnn.id.slice(-6)} ({editingAnn.status.toUpperCase()})
                  </span>
                )}
              </div>
              {editingAnn && (
                <button
                  onClick={() => setEditingAnnouncementId(null)}
                  className="text-[11px] text-zinc-400 hover:text-white underline"
                >
                  Clear Linked Queue Item
                </button>
              )}
            </div>

            {/* Host Context Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="text-label mb-1 block">Target Hall / Zone</label>
                <select
                  aria-label="Select Hall"
                  value={selectedHallId}
                  onChange={(e) => setSelectedHallId(e.target.value)}
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  <option value="">Auto (Session Stage: {currentSession.stage})</option>
                  {halls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.status})
                    </option>
                  ))}
                  <option value="all">All Zones / Venue-Wide PA</option>
                </select>
              </div>

              <div>
                <label className="text-label mb-1 block">Current Session</label>
                <select
                  aria-label="Select Current Session"
                  value={safeSessionIndex}
                  onChange={(e) => setCurrentSessionIndex(Number(e.target.value))}
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {agenda.length > 0 ? (
                    agenda.map((item, idx) => (
                      <option key={item.id} value={idx}>
                        {item.time} — {item.title}
                      </option>
                    ))
                  ) : (
                    <option value={0}>{currentSession.title}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="text-label mb-1 block">Announcement Type</label>
                <select
                  aria-label="Select Announcement Type"
                  value={announcementType}
                  onChange={(e) => setAnnouncementType(e.target.value as AnnouncementType)}
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {ANNOUNCEMENT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-label mb-1 block">Language (Indic)</label>
                <select
                  aria-label="Select Language"
                  value={sarvamLanguage}
                  onChange={(e) => handleLanguageChange(e.target.value as IndicLanguageCode)}
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="text-label mb-1 block">Sarvam Bulbul Voice</label>
                <select
                  aria-label="Select Sarvam Bulbul Voice"
                  value={sarvamSpeaker}
                  onChange={(e) => setSarvamSpeaker(e.target.value)}
                  className="w-full bg-black/50 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white"
                >
                  {(BULBUL_VOICES[sarvamLanguage] || BULBUL_VOICES['en-IN']).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Session & Speaker Context Chip */}
            <div
              className="rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              style={{ background: 'var(--bg-surface-2)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold flex-shrink-0"
                  style={{
                    background: 'var(--accent-subtle)',
                    color: 'var(--accent)',
                    border: '1px solid var(--accent-border)',
                  }}
                >
                  {currentSpeaker.name.charAt(0)}
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">
                    {currentSession.title}{' '}
                    <span className="font-mono text-[10px] text-emerald-400">({currentSession.status})</span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {currentSpeaker.name} • {currentSession.time} • {activeHallName}
                  </div>
                </div>
              </div>
              <span className="badge badge-neutral font-mono text-[10px]">
                Speaker: {currentSpeaker.status}
              </span>
            </div>

            {/* Optional Custom Prompt & AI Script Generation */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="Optional AI cue (e.g. mention 15-min Q&A or Gate 3 exit)..."
                  className="flex-1 bg-black/40 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={handleGenerateAiScript}
                  disabled={isAiGenerating}
                  className="btn-primary text-xs justify-center whitespace-nowrap"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${isAiGenerating ? 'animate-spin' : ''}`} />
                  <span>{isAiGenerating ? 'Generating Script...' : 'Generate AI Script'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between">
                <label className="text-label text-[11px]">Stage Announcement Script</label>
                <div className="flex items-center gap-3">
                  {aiGenMeta && <span className="text-[10px] font-mono text-emerald-400">{aiGenMeta}</span>}
                  <button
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
                    className="text-[11px] text-zinc-400 hover:text-emerald-400 underline"
                  >
                    Load Template
                  </button>
                </div>
              </div>

              <textarea
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                rows={4}
                className="w-full bg-black/40 border border-zinc-800 rounded-lg p-3 text-xs text-white focus:outline-none focus:border-emerald-500 leading-relaxed"
              />

              {audioStatusMsg && (
                <div className="rounded-lg px-3 py-2 text-[11px] font-mono bg-black/40 border border-zinc-800 text-emerald-300">
                  {audioStatusMsg}
                </div>
              )}

              {/* Playback, Synthesis, Queue & PA Handoff Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      synthesizeAndPlay({
                        text: announcementText,
                        language: sarvamLanguage,
                        voiceId: sarvamSpeaker,
                        target: 'iem',
                        announcementId: editingAnnouncementId,
                      })
                    }
                    disabled={isSynthesizing || !announcementText.trim()}
                    className="btn-secondary text-xs"
                  >
                    <Headphones className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{isSynthesizing && playbackTarget === 'iem' ? 'Synthesizing...' : 'Rehearse (IEM)'}</span>
                  </button>

                  <button
                    onClick={() =>
                      synthesizeAndPlay({
                        text: announcementText,
                        language: sarvamLanguage,
                        voiceId: sarvamSpeaker,
                        target: 'preview',
                        announcementId: editingAnnouncementId,
                      })
                    }
                    disabled={isSynthesizing || !announcementText.trim()}
                    className="btn-primary text-xs"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>
                      {isSynthesizing && playbackTarget === 'preview'
                        ? 'Synthesizing...'
                        : 'Browser Audio Preview'}
                    </span>
                  </button>

                  {playbackState === 'playing' && (
                    <button onClick={pauseAudio} className="btn-secondary text-xs">
                      <Pause className="h-3.5 w-3.5 text-amber-400" />
                      <span>Pause</span>
                    </button>
                  )}
                  {playbackState === 'paused' && (
                    <button onClick={resumeOrReplayAudio} className="btn-secondary text-xs">
                      <Play className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Resume</span>
                    </button>
                  )}
                  {playbackState !== 'idle' && (
                    <button onClick={stopAudio} className="btn-secondary text-xs">
                      <Square className="h-3.5 w-3.5 text-rose-400" />
                      <span>Stop</span>
                    </button>
                  )}
                  {activeAudioDataUri && playbackState === 'idle' && (
                    <button onClick={resumeOrReplayAudio} className="btn-secondary text-xs">
                      <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Replay</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleCopyForPa(announcementText, activeHallName, 'composer')}
                    className="btn-secondary text-xs"
                  >
                    {copiedId === 'composer' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedId === 'composer' ? 'Copied for PA' : 'Copy PA Cue'}</span>
                  </button>

                  {activeAudioDataUri && (
                    <button
                      onClick={() => handleDownloadWav(activeAudioDataUri, `pa-${announcementType}`)}
                      className="btn-secondary text-xs border-emerald-500/40 text-emerald-300"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download WAV</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleSaveToQueue(false)}
                    disabled={!announcementText.trim()}
                    className="btn-secondary text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{editingAnnouncementId ? 'Update Draft' : 'Save Draft'}</span>
                  </button>

                  <button
                    onClick={() => handleSaveToQueue(true)}
                    disabled={!announcementText.trim()}
                    className="btn-secondary text-xs text-emerald-300 border-emerald-500/40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Approve for PA Handoff</span>
                  </button>

                  {editingAnn && editingAnn.status !== 'played' && (
                    <button
                      onClick={() => markAnnouncementPlayed(editingAnn.id)}
                      className="btn-primary text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Mark as Played</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* QUEUED & PERSISTED ANNOUNCEMENTS FROM SHARED STORE */}
          <div
            className="rounded-xl p-5 space-y-3.5"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-emerald-400" />
                <h3 className="text-subheading text-sm font-bold text-white">
                  Stage Announcement Queue &amp; History ({projectAnnouncements.length})
                </h3>
              </div>

              <div className="flex items-center gap-1">
                {(['all', 'draft', 'approved', 'played'] as const).map((status) => (
                  <button
                    key={status}
                    onClick={() => setQueueFilter(status)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-default ${
                      queueFilter === status
                        ? 'bg-emerald-600 text-white font-semibold'
                        : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredQueueAnnouncements.length === 0 ? (
              <div className="rounded-lg p-6 text-center text-xs text-zinc-400 bg-black/30 border border-zinc-800/80">
                No {queueFilter === 'all' ? '' : queueFilter} announcements queued for this event yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredQueueAnnouncements.map((ann) => {
                  const cacheKey = `${ann.language}__${ann.voiceId}__${ann.script.trim()}`;
                  const cachedUri = cachedAudioUris[cacheKey];
                  const isThisPlaying = playbackState === 'playing' && activeAudioAnnId === ann.id;
                  const statusBadgeClass =
                    ann.status === 'played'
                      ? 'badge-neutral'
                      : ann.status === 'approved'
                      ? 'badge-accent'
                      : 'badge-warning';

                  return (
                    <div
                      key={ann.id}
                      className="rounded-lg p-3.5 space-y-2.5 bg-zinc-900/70 border border-zinc-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`badge ${statusBadgeClass} uppercase font-mono text-[9px]`}>
                            {ann.status}
                          </span>
                          <span className="badge badge-neutral font-mono text-[9px]">
                            {ann.type.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] font-mono text-emerald-400">
                            {ann.hallName || 'Main Stage'}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500">
                            • {ann.language} • {ann.voiceId}
                          </span>
                          {ann.sourceProposalId && (
                            <span className="badge badge-warning text-[9px]">
                              From Ops Proposal
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-zinc-500">
                          {ann.playedAt
                            ? `Played ${ann.playedAt}`
                            : ann.approvedAt
                            ? `Approved ${ann.approvedAt}`
                            : `Created ${ann.createdAt}`}
                        </span>
                      </div>

                      {ann.sessionTitle && (
                        <div className="text-[11px] text-zinc-400">
                          Session: <strong className="text-zinc-200">{ann.sessionTitle}</strong>
                        </div>
                      )}

                      <p className="text-xs text-zinc-100 leading-relaxed whitespace-pre-line bg-black/30 rounded p-2.5 border border-zinc-800/80">
                        {ann.script}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() => handleLoadAnnouncement(ann)}
                            className="btn-secondary text-[11px]"
                            style={{ padding: '4px 9px' }}
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Load &amp; Edit</span>
                          </button>

                          {isThisPlaying ? (
                            <button
                              onClick={stopAudio}
                              className="btn-secondary text-[11px] text-rose-300"
                              style={{ padding: '4px 9px' }}
                            >
                              <Square className="h-3 w-3" />
                              <span>Stop Preview</span>
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                synthesizeAndPlay({
                                  text: ann.script,
                                  language: ann.language,
                                  voiceId: ann.voiceId,
                                  target: 'preview',
                                  announcementId: ann.id,
                                })
                              }
                              className="btn-secondary text-[11px]"
                              style={{ padding: '4px 9px' }}
                            >
                              <Play className="h-3 w-3 text-emerald-400" />
                              <span>{ann.status === 'played' ? 'Replay Preview' : 'Play Preview'}</span>
                            </button>
                          )}

                          <button
                            onClick={() => handleCopyForPa(ann.script, ann.hallName, ann.id)}
                            className="btn-secondary text-[11px]"
                            style={{ padding: '4px 9px' }}
                          >
                            {copiedId === ann.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedId === ann.id ? 'Copied' : 'Copy PA Cue'}</span>
                          </button>

                          {cachedUri && (
                            <button
                              onClick={() => handleDownloadWav(cachedUri, `pa-${ann.id}`)}
                              className="btn-secondary text-[11px] text-emerald-300"
                              style={{ padding: '4px 9px' }}
                            >
                              <Download className="h-3 w-3" />
                              <span>WAV</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {ann.status === 'draft' && (
                            <button
                              onClick={() => approveAnnouncement(ann.id)}
                              className="btn-secondary text-[11px] text-amber-300 border-amber-500/30"
                              style={{ padding: '4px 9px' }}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Approve</span>
                            </button>
                          )}
                          {ann.status !== 'played' && (
                            <button
                              onClick={() => markAnnouncementPlayed(ann.id)}
                              className="btn-primary text-[11px]"
                              style={{ padding: '4px 10px' }}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Mark as Played</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Soundboard Presets */}
          <div
            className="rounded-xl p-5"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-default)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-400" />
                <h3 className="text-subheading text-sm font-bold text-white">
                  Quick Stage Presets
                </h3>
              </div>
              <span className="text-[11px] text-zinc-400">Load into composer or rehearse in IEM</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STAGE_PRESETS.map((preset) => {
                const scriptText = preset.script[sarvamLanguage] || preset.script['en-IN'];
                return (
                  <div
                    key={preset.id}
                    className="rounded-lg p-3 bg-zinc-900/80 border border-zinc-800 hover:border-emerald-500/40 transition-default flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs text-white">{preset.title}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                          {preset.tag}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 line-clamp-2 italic">&ldquo;{scriptText}&rdquo;</p>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-zinc-800 flex items-center justify-between">
                      <button
                        onClick={() => {
                          setEditingAnnouncementId(null);
                          setAnnouncementType(preset.type);
                          setAnnouncementText(scriptText);
                        }}
                        className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold"
                      >
                        Load into Composer
                      </button>
                      <button
                        onClick={() =>
                          synthesizeAndPlay({
                            text: scriptText,
                            language: sarvamLanguage,
                            voiceId: sarvamSpeaker,
                            target: 'iem',
                          })
                        }
                        className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] flex items-center gap-1"
                      >
                        <Headphones className="h-3 w-3" />
                        <span>IEM Preview</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Up Next, Master Run-of-Show, PA Handoff Log */}
        <div className="space-y-4">
          {nextSession && (
            <div
              className="rounded-xl p-4 space-y-2.5"
              style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between">
                <span className="badge badge-neutral uppercase font-mono text-[9px]">Up Next</span>
                <span className="text-[11px] font-mono text-zinc-400">{nextSession.time}</span>
              </div>
              <h4 className="text-xs font-bold text-white leading-snug">{nextSession.title}</h4>
              <div className="text-[11px] text-zinc-400">
                Speaker: <strong className="text-zinc-200">{nextSession.speaker}</strong>
              </div>
              <div className="text-[11px] text-zinc-400">
                Hall: <span className="font-mono text-emerald-400">{nextSession.stage}</span>
              </div>
              <button
                onClick={() => setCurrentSessionIndex((i) => Math.min(agenda.length - 1, i + 1))}
                className="w-full btn-secondary text-xs flex items-center justify-center gap-1 mt-1"
                style={{ padding: '6px' }}
              >
                <span>Cue This Session</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Master Run-of-Show */}
          <div
            className="rounded-xl p-4 space-y-2.5"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-xs font-bold text-white">Master Run-of-Show</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">{agenda.length} sessions</span>
            </div>

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {agenda.map((item, idx) => {
                const isCur = idx === safeSessionIndex;
                return (
                  <button
                    key={item.id}
                    onClick={() => setCurrentSessionIndex(idx)}
                    className={`w-full text-left p-2 rounded-lg text-xs transition-default flex items-center justify-between ${
                      isCur
                        ? 'bg-emerald-950/60 border border-emerald-500/50 text-white'
                        : 'bg-zinc-900/40 hover:bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-semibold truncate">{item.title}</div>
                      <div className="text-[10px] text-zinc-500 font-mono truncate">
                        {item.time} • {item.stage}
                      </div>
                    </div>
                    <span
                      className={`badge text-[9px] font-mono flex-shrink-0 ${
                        item.status === 'live'
                          ? 'badge-accent'
                          : item.status === 'delayed' || item.status === 'cancelled'
                          ? 'badge-error'
                          : 'badge-neutral'
                      }`}
                    >
                      {item.status.toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Persisted Played Announcement History */}
          <div
            className="rounded-xl p-4 space-y-2.5"
            style={{ background: 'var(--bg-surface-1)', border: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-emerald-400" />
                <span>Played PA History</span>
              </span>
              <span className="text-[10px] font-mono text-zinc-500">
                {projectAnnouncements.filter((a) => a.status === 'played').length} played
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {projectAnnouncements.filter((a) => a.status === 'played').length === 0 ? (
                <div className="text-[11px] text-zinc-500 p-2">No announcements marked as played yet.</div>
              ) : (
                projectAnnouncements
                  .filter((a) => a.status === 'played')
                  .map((a) => (
                    <div
                      key={a.id}
                      className="p-2.5 rounded bg-black/40 border border-zinc-800/80 text-[10px] space-y-1"
                    >
                      <div className="flex items-center justify-between text-emerald-400 font-mono">
                        <span>{a.hallName || 'Main Stage'}</span>
                        <span>{a.playedAt || a.createdAt}</span>
                      </div>
                      <div className="text-zinc-300 line-clamp-2">{a.script}</div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
