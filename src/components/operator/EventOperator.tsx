'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEchoFrame } from '@/lib/store';
import { ConversationMessage, EventBrief } from '@/lib/types';
import { Badge, Button, Card, StatusIndicator, useToast } from '@/components/ui';
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Globe,
  Layers,
  MapPin,
  Mic,
  Mic2,
  MicOff,
  PhoneCall,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';

interface QuickPrompt {
  lang: string;
  badge: string;
  text: string;
}

const EXAMPLE_PROMPTS: QuickPrompt[] = [
  {
    lang: 'Think for Bharat',
    badge: 'BHARAT',
    text: 'Host Think for Bharat 1.0 hackathon at Bharat Mandapam with 2400 attendees, stage mic announcements, and personal AI companions for all participants.',
  },
  {
    lang: 'English',
    badge: 'EN',
    text: "I'm organizing a 3-day AI conference in San Francisco with 500 attendees and 20 speakers. I need to confirm speakers, send reminders, and set up an attendee hotline.",
  },
  {
    lang: 'हिन्दी',
    badge: 'HI',
    text: '2 दिन का टेक फेस्ट दिल्ली में, 1000 छात्र, 15 कॉलेज, स्पॉन्सर और चीफ गेस्ट कोऑर्डिनेशन चाहिए',
  },
  {
    lang: 'தமிழ்',
    badge: 'TA',
    text: 'சென்னையில் 1 நாள் இசை திருவிழா, 300 பேர், 5 கலைஞர்கள், டிக்கெட் மற்றும் வரவேற்பு',
  },
  {
    lang: 'Podcast',
    badge: 'POD',
    text: 'Weekly AI founders podcast series: need guest technical soundcheck calls, dossier research, and post-production show notes.',
  },
];

let idCounter = 0;
function nextId(prefix: string) {
  idCounter += 1;
  return `${prefix}-${idCounter}-${Math.random().toString(36).substring(2, 7)}`;
}

export function formatMessageContent(content: string): string {
  if (!content) return '';
  const trimmed = content.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"message"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.message === 'string') {
        return parsed.message;
      }
    } catch {
      const match = trimmed.match(/"message"\s*:\s*"((?:\\.|[^"\\])*)"/);
      if (match) return match[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
  }
  return content;
}

export interface EventOperatorProps {
  onStartConversation?: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{ 0: { transcript: string } }>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function EventOperator({ onStartConversation }: EventOperatorProps = {}) {
  const {
    eventBrief,
    updateEventBrief,
    conversationMessages,
    addConversationMessage,
    conversationPhase,
    setConversationPhase,
    launchEventFromBrief,
    setActiveTab,
    projects,
    selectedProjectId,
  } = useEchoFrame();

  const { toast } = useToast();
  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const [inputVal, setInputVal] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedLang, setSelectedLang] = useState<'auto' | 'en' | 'hi' | 'ta'>('auto');
  const [isRecording, setIsRecording] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [showBriefPanel, setShowBriefPanel] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [conversationMessages, scrollToBottom]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRec) {
      const timer = setTimeout(() => {
        setSpeechSupported(true);
      }, 0);

      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          setInputVal((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      rec.onerror = () => {
        setIsRecording(false);
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
      return () => {
        clearTimeout(timer);
        try {
          rec.abort();
        } catch {
          // ignore
        }
      };
    }
  }, []);

  useEffect(() => {
    if (!eventBrief?.name && conversationMessages.length > 0) {
      for (const msg of [...conversationMessages].reverse()) {
        if (msg.briefUpdates?.name) {
          updateEventBrief(msg.briefUpdates);
          break;
        }
        if (typeof msg.content === 'string' && msg.content.includes('"name":')) {
          const nameMatch = msg.content.match(/"name"\s*:\s*"([^"]+)"/);
          if (nameMatch) {
            updateEventBrief({ name: nameMatch[1] });
            break;
          }
        }
      }
    }
  }, [conversationMessages, eventBrief?.name, updateEventBrief]);

  const toggleVoiceRecording = () => {
    if (!speechSupported || !recognitionRef.current) {
      toast({
        title: 'Voice input unavailable',
        description: 'Speech recognition is not supported in this browser. Type your event brief below.',
        variant: 'warning',
      });
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        const langCode =
          selectedLang === 'hi' ? 'hi-IN' : selectedLang === 'ta' ? 'ta-IN' : 'en-US';
        recognitionRef.current.lang = langCode;
        recognitionRef.current.start();
        setIsRecording(true);
      } catch {
        toast({
          title: 'Microphone error',
          description: 'Unable to start speech recognition. Check microphone permissions.',
          variant: 'danger',
        });
        setIsRecording(false);
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputVal(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const messageText = (textToSend || inputVal).trim();
    if (!messageText || isLoading) return;

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }

    if (conversationMessages.length === 0) {
      onStartConversation?.();
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ConversationMessage = {
      id: nextId('msg-user'),
      role: 'user',
      content: messageText,
      timestamp: timeStr,
    };

    addConversationMessage(userMsg);
    setInputVal('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setIsLoading(true);
    setConversationPhase('understanding');

    try {
      const allMessages = [...conversationMessages, userMsg];
      const res = await fetch('/api/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: allMessages,
          currentBrief: eventBrief,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to communicate with event orchestrator');
      }

      let cleanContent = data.message;
      let briefUpdates = data.briefUpdates;
      let agentSuggestions = data.agentSuggestions;
      let proposedTasks = data.proposedTasks;
      let readyForPlanning = data.readyForPlanning;

      if (
        typeof cleanContent === 'string' &&
        cleanContent.trim().startsWith('{') &&
        cleanContent.includes('"message"')
      ) {
        try {
          const innerParsed = JSON.parse(cleanContent);
          if (innerParsed.message) cleanContent = innerParsed.message;
          if (innerParsed.briefUpdates && !briefUpdates) briefUpdates = innerParsed.briefUpdates;
          if (innerParsed.agentSuggestions && !agentSuggestions) {
            agentSuggestions = innerParsed.agentSuggestions;
          }
          if (innerParsed.proposedTasks && !proposedTasks) proposedTasks = innerParsed.proposedTasks;
          if (innerParsed.readyForPlanning !== undefined) {
            readyForPlanning = innerParsed.readyForPlanning;
          }
        } catch {
          const msgMatch = cleanContent.match(/"message"\s*:\s*"((?:\\.|[^"\\])*)"/);
          if (msgMatch) cleanContent = msgMatch[1].replace(/\\"/g, '"').replace(/\\n/g, '\n');
          const nameMatch = cleanContent.match(/"name"\s*:\s*"([^"]+)"/);
          if (nameMatch) {
            briefUpdates = { ...(briefUpdates || {}), name: nameMatch[1] };
          }
        }
      }

      if (briefUpdates) {
        updateEventBrief(briefUpdates);
        setShowBriefPanel(true);
      }

      const assistantMsg: ConversationMessage = {
        id: nextId('msg-ast'),
        role: 'assistant',
        content: cleanContent,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        briefUpdates,
        agentSuggestions,
        proposedTasks,
        readyForPlanning,
      };

      addConversationMessage(assistantMsg);

      if (readyForPlanning) {
        setConversationPhase('briefReady');
        setShowBriefPanel(true);
      } else {
        setConversationPhase('clarifying');
      }
    } catch {
      const fallbackMsg: ConversationMessage = {
        id: nextId('msg-ast'),
        role: 'assistant',
        content:
          "I've noted those details. Could you share the target venue, dates, and expected attendance so I can assemble the operational brief?",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      addConversationMessage(fallbackMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLaunchOperations = async () => {
    const latestPlanMsg = [...conversationMessages]
      .reverse()
      .find((m) => m.role === 'assistant' && (m.proposedTasks || m.agentSuggestions));

    const briefToLaunch: EventBrief = {
      id: eventBrief?.id || `brief-${Date.now()}`,
      name: eventBrief?.name || 'Upcoming AI Conference 2026',
      type: eventBrief?.type || 'conference',
      description: eventBrief?.description || 'Event organized via EchoFrame AI Event Operator',
      date: eventBrief?.date || 'Upcoming 2026',
      venue: eventBrief?.venue || 'Main Auditorium',
      expectedAttendance: eventBrief?.expectedAttendance || 500,
      status: 'active',
      createdAt: eventBrief?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const created = await launchEventFromBrief(
      briefToLaunch,
      latestPlanMsg?.proposedTasks,
      latestPlanMsg?.agentSuggestions
    );
    toast({
      title: 'Event launched into Live Operations',
      description: `${created.title} is now active with queued operational tasks.`,
      variant: 'success',
    });
  };

  const latestSuggestions =
    [...conversationMessages]
      .reverse()
      .find((m) => m.agentSuggestions && m.agentSuggestions.length > 0)?.agentSuggestions || [];

  const latestTasks =
    [...conversationMessages]
      .reverse()
      .find((m) => m.proposedTasks && m.proposedTasks.length > 0)?.proposedTasks || [];

  const isBriefReady = conversationPhase === 'briefReady' || latestTasks.length > 0;

  if (conversationMessages.length === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col items-center text-center py-6 sm:py-10 px-2 space-y-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex justify-center">
            <Badge variant="accent" size="md">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AI Event Operator · Multilingual Planning</span>
            </Badge>
          </div>

          <h2
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Describe the event you want to plan
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Share your conference, hackathon, festival, or podcast format in English, Hindi, or Tamil. EchoFrame drafts the operational brief, recommends specialists, and stages launch tasks.
          </p>
        </div>

        {/* Central Input Card */}
        <Card padding="sm" className="w-full max-w-2xl text-left">
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={inputVal}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              aria-label="Describe your event brief"
              placeholder="Tell us what you're bringing to life (English, हिन्दी, தமிழ்)..."
              rows={3}
              className="w-full bg-transparent p-2 text-sm focus:outline-none resize-none leading-relaxed"
              style={{
                minHeight: '84px',
                color: 'var(--text-primary)',
              }}
            />

            {isRecording && (
              <div className="mt-1 flex justify-end">
                <Badge variant="danger" size="sm" dot>
                  Listening...
                </Badge>
              </div>
            )}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div
              className="inline-flex items-center gap-1 p-0.5 rounded-[8px]"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-default)',
              }}
            >
              <Globe className="h-3.5 w-3.5 ml-1.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
              {(['auto', 'en', 'hi', 'ta'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSelectedLang(lang)}
                  className="px-2 py-1 rounded-[6px] text-[11px] font-medium transition-default cursor-pointer"
                  style={{
                    background: selectedLang === lang ? 'var(--bg-surface-1)' : 'transparent',
                    color: selectedLang === lang ? 'var(--text-primary)' : 'var(--text-secondary)',
                    boxShadow: selectedLang === lang ? 'var(--shadow-sm)' : 'none',
                  }}
                >
                  {lang === 'auto' ? 'Auto' : lang === 'en' ? 'EN' : lang === 'hi' ? 'हिन्दी' : 'தமிழ்'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {speechSupported && (
                <Button
                  variant={isRecording ? 'danger' : 'secondary'}
                  size="sm"
                  onClick={toggleVoiceRecording}
                  aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                  leftIcon={isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                >
                  {isRecording ? 'Stop' : 'Voice'}
                </Button>
              )}

              <Button
                variant="primary"
                size="sm"
                disabled={!inputVal.trim() || isLoading}
                onClick={() => void handleSendMessage()}
                rightIcon={<Send className="h-3.5 w-3.5" />}
              >
                Plan Event
              </Button>
            </div>
          </div>
        </Card>

        {/* Active Live Event Banner + Sample Briefs */}
        <div className="w-full max-w-2xl text-left space-y-3">
          {activeProject && (
            <div
              className="p-3 rounded-[10px] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              style={{
                background: 'var(--bg-surface-1)',
                border: '1px solid var(--border-default)',
              }}
            >
              <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <StatusIndicator status="success" label="Active" pulse />
                <span>
                  Currently managing:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>{activeProject.title}</strong>
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Mic2 className="h-3.5 w-3.5" />}
                rightIcon={<ArrowRight className="h-3 w-3" />}
                onClick={() => setActiveTab('voice-inbox')}
              >
                Open Voice Inbox
              </Button>
            </div>
          )}

          <div
            className="text-[11px] font-semibold uppercase tracking-wider px-1"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Or select a sample brief to start:
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {EXAMPLE_PROMPTS.map((prompt, idx) => (
              <Card
                key={idx}
                padding="sm"
                interactive
                onClick={() => void handleSendMessage(prompt.text)}
                className="text-left"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <Badge variant="neutral" size="sm">
                    {prompt.badge}
                  </Badge>
                  <ArrowRight className="h-3.5 w-3.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
                </div>
                <p
                  className="text-xs line-clamp-2 leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {prompt.text}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-4 min-h-[calc(100vh-8rem)]">
      {/* Mode Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-[8px] flex items-center justify-center flex-shrink-0"
            style={{
              background: 'var(--accent)',
              color: 'var(--text-inverse)',
            }}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                AI Event Operator
              </h2>
              <StatusIndicator status="success" label="Planning Session" pulse />
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Interactive event brief drafting and operational task generation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 p-0.5 rounded-[8px]"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
            }}
          >
            <Globe className="h-3.5 w-3.5 ml-1.5" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
            {(['auto', 'en', 'hi', 'ta'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setSelectedLang(lang)}
                className="px-2 py-1 rounded-[6px] text-[11px] font-medium transition-default cursor-pointer"
                style={{
                  background: selectedLang === lang ? 'var(--bg-surface-2)' : 'transparent',
                  color: selectedLang === lang ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {lang === 'auto' ? 'Auto' : lang === 'en' ? 'EN' : lang === 'hi' ? 'हिन्दी' : 'தமிழ்'}
              </button>
            ))}
          </div>

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Mic2 className="h-3.5 w-3.5" />}
            onClick={() => setActiveTab('voice-inbox')}
          >
            Voice Inbox
          </Button>

          {eventBrief && (
            <Button
              variant={showBriefPanel ? 'primary' : 'secondary'}
              size="sm"
              leftIcon={<Layers className="h-3.5 w-3.5" />}
              onClick={() => setShowBriefPanel(!showBriefPanel)}
            >
              Event Brief
            </Button>
          )}
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
        {/* Conversation Column */}
        <Card padding="none" className="flex-1 flex flex-col overflow-hidden min-h-[420px]">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {conversationMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div
                    className="w-8 h-8 rounded-[8px] flex items-center justify-center flex-shrink-0"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--text-inverse)',
                    }}
                  >
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}

                <div
                  className="max-w-[90%] sm:max-w-[78%] rounded-[12px] p-3.5 space-y-3"
                  style={
                    msg.role === 'user'
                      ? {
                          background: 'var(--accent)',
                          color: 'var(--text-inverse)',
                        }
                      : {
                          background: 'var(--bg-surface-0)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-default)',
                        }
                  }
                >
                  <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap">
                    {formatMessageContent(msg.content)}
                  </p>

                  {msg.agentSuggestions && msg.agentSuggestions.length > 0 && (
                    <div
                      className="rounded-[10px] p-3 space-y-2"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        className="flex items-center gap-1.5 text-xs font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Assigned Agent Squad ({msg.agentSuggestions.length})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.agentSuggestions.map((agent, i) => (
                          <div
                            key={i}
                            className="p-2 rounded-[8px] text-xs flex items-start gap-2"
                            style={{
                              background: 'var(--bg-surface-0)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <div
                              className="w-5 h-5 rounded-[6px] flex items-center justify-center text-[10px] font-bold flex-shrink-0"
                              style={{
                                background: 'var(--accent-subtle)',
                                color: 'var(--accent)',
                              }}
                            >
                              {agent.agentName.charAt(0)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div
                                className="font-semibold truncate"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {agent.agentName}
                              </div>
                              <div
                                className="text-[11px] line-clamp-1"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {agent.reason}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.proposedTasks && msg.proposedTasks.length > 0 && (
                    <div
                      className="rounded-[10px] p-3 space-y-3"
                      style={{
                        background: 'var(--bg-surface-1)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className="flex items-center gap-1.5 text-xs font-semibold"
                          style={{ color: 'var(--status-success)' }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Structured Operations Plan ({msg.proposedTasks.length} tasks)</span>
                        </div>
                        <Badge variant="success" size="sm">
                          Ready
                        </Badge>
                      </div>

                      <div className="space-y-1.5">
                        {msg.proposedTasks.map((t, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-[8px] text-xs flex items-center justify-between gap-2"
                            style={{
                              background: 'var(--bg-surface-0)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {t.actionType === 'voice_call' ? (
                                <PhoneCall
                                  className="h-3.5 w-3.5 flex-shrink-0"
                                  style={{ color: 'var(--status-warning)' }}
                                  aria-hidden="true"
                                />
                              ) : (
                                <Clock
                                  className="h-3.5 w-3.5 flex-shrink-0"
                                  style={{ color: 'var(--status-info)' }}
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <div
                                  className="font-medium truncate"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {t.title}
                                </div>
                                <div
                                  className="text-[11px] truncate"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  {t.description}
                                </div>
                              </div>
                            </div>
                            {t.requiresApproval && (
                              <Badge variant="warning" size="sm" className="flex-shrink-0">
                                Approval
                              </Badge>
                            )}
                          </div>
                        ))}
                      </div>

                      <Button
                        variant="primary"
                        fullWidth
                        onClick={() => void handleLaunchOperations()}
                        leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                        rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                      >
                        Approve &amp; Launch Live Operations
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3 justify-start">
                <div
                  className="w-8 h-8 rounded-[8px] flex items-center justify-center flex-shrink-0"
                  style={{ background: 'var(--accent)', color: 'var(--text-inverse)' }}
                >
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </div>
                <div
                  className="rounded-[12px] px-4 py-3 flex items-center gap-2 text-xs"
                  style={{
                    background: 'var(--bg-surface-0)',
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                  <span>EchoFrame is organizing your event brief...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer Footer */}
          <div
            className="p-3 sm:p-4 space-y-2 flex-shrink-0"
            style={{
              background: 'var(--bg-surface-0)',
              borderTop: '1px solid var(--border-default)',
            }}
          >
            <div className="flex items-end gap-2">
              <div
                className="flex-1 rounded-[10px] overflow-hidden"
                style={{
                  border: `1px solid ${
                    isRecording ? 'var(--accent)' : 'var(--border-strong)'
                  }`,
                  background: 'var(--bg-surface-1)',
                }}
              >
                <textarea
                  ref={textareaRef}
                  value={inputVal}
                  onChange={handleInputChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  aria-label="Event planning message"
                  placeholder="Tell us what you're bringing to life (English, हिन्दी, தமிழ்)..."
                  rows={1}
                  className="w-full bg-transparent p-2.5 text-sm focus:outline-none resize-none max-h-48"
                  style={{ minHeight: '42px', color: 'var(--text-primary)' }}
                />
              </div>

              {speechSupported && (
                <Button
                  variant={isRecording ? 'danger' : 'secondary'}
                  size="md"
                  onClick={toggleVoiceRecording}
                  aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                >
                  {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </Button>
              )}

              <Button
                variant="primary"
                size="md"
                disabled={!inputVal.trim() || isLoading}
                onClick={() => void handleSendMessage()}
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>

            <div
              className="flex items-center justify-between text-[11px] px-1"
              style={{ color: 'var(--text-tertiary)' }}
            >
              <span>Press Enter to send, Shift + Enter for new line</span>
              {isBriefReady && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleLaunchOperations()}
                  rightIcon={<ChevronRight className="h-3 w-3" />}
                >
                  Launch Operations
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Event Brief Side Panel */}
        {(showBriefPanel || eventBrief) && (
          <Card
            padding="md"
            className={`w-full lg:w-80 flex-shrink-0 flex flex-col justify-between gap-4 ${
              showBriefPanel ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="space-y-4">
              <div
                className="flex items-center justify-between pb-3"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4" style={{ color: 'var(--accent)' }} aria-hidden="true" />
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Live Event Brief
                  </h3>
                </div>
                <Badge variant="accent" size="sm">
                  {conversationPhase.toUpperCase()}
                </Badge>
              </div>

              <div className="space-y-3">
                <div className="space-y-0.5">
                  <div
                    className="text-[11px] flex items-center gap-1.5"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>Event Name</span>
                  </div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {eventBrief?.name || 'Extracting from conversation...'}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div
                    className="text-[11px] flex items-center gap-1.5"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <Calendar className="h-3 w-3" aria-hidden="true" />
                    <span>Date &amp; Schedule</span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                    {eventBrief?.date || 'To be specified'}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div
                    className="text-[11px] flex items-center gap-1.5"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    <span>Venue / Location</span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                    {eventBrief?.venue || 'Venue or virtual link'}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div
                    className="text-[11px] flex items-center gap-1.5"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <Users className="h-3 w-3" aria-hidden="true" />
                    <span>Expected Scale</span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                    {eventBrief?.expectedAttendance
                      ? `${eventBrief.expectedAttendance} Attendees`
                      : 'Scale TBD'}
                  </div>
                </div>
              </div>

              {latestSuggestions.length > 0 && (
                <div
                  className="pt-3 space-y-2"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    Assigned Agent Squad
                  </div>
                  <div className="space-y-1.5">
                    {latestSuggestions.map((a, i) => (
                      <div
                        key={i}
                        className="p-2 rounded-[8px] text-xs flex items-center justify-between gap-2"
                        style={{
                          background: 'var(--bg-surface-0)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                          {a.agentName}
                        </span>
                        <span className="text-[11px] flex-shrink-0" style={{ color: 'var(--accent)' }}>
                          {a.role.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 space-y-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <Button
                variant="primary"
                fullWidth
                disabled={!isBriefReady && !eventBrief?.name}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                onClick={() => void handleLaunchOperations()}
              >
                Launch Operations Pipeline
              </Button>
              <p className="text-[11px] text-center" style={{ color: 'var(--text-tertiary)' }}>
                Spawns tasks, updates the event schedule, and opens Live Operations.
              </p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
