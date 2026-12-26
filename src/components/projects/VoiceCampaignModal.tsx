'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Project, IndicLanguageCode } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { speechService } from '@/lib/speech-service';
import {
  Badge,
  Button,
  Dialog,
  Input,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import {
  CheckCircle2,
  Megaphone,
  Radio,
  Square,
  Volume2,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface VoiceCampaignModalProps {
  project: Project;
  onClose: () => void;
}

const LANGUAGE_OPTIONS: { code: IndicLanguageCode; label: string }[] = [
  { code: 'en-IN', label: 'English (en-IN)' },
  { code: 'hi-IN', label: 'Hindi (hi-IN)' },
  { code: 'ta-IN', label: 'Tamil (ta-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
  { code: 'kn-IN', label: 'Kannada (kn-IN)' },
  { code: 'bn-IN', label: 'Bengali (bn-IN)' },
  { code: 'mr-IN', label: 'Marathi (mr-IN)' },
];

export function VoiceCampaignModal({ project, onClose }: VoiceCampaignModalProps) {
  const {
    agents,
    sarvamSettings,
    createTask,
    createAnnouncement,
    addActivityLog,
  } = useEchoFrame();

  const { toast } = useToast();
  const isEvent = project.type === 'event';
  const defaultAgent =
    agents.find((a) => a.role === (isEvent ? 'speaker_coordination' : 'guest_coordination')) ||
    agents[0];

  const [selectedAgentId, setSelectedAgentId] = useState(defaultAgent.id);
  const [language, setLanguage] = useState<IndicLanguageCode>(
    sarvamSettings.defaultLanguage || 'en-IN'
  );
  const [briefingTitle, setBriefingTitle] = useState(
    isEvent
      ? `Speaker & Stage Briefing Dispatch — ${project.title}`
      : `Podcast Guest Audio Briefing — ${project.title}`
  );
  const [audienceType, setAudienceType] = useState<'speakers_pending' | 'speakers_all' | 'attendees'>(
    'speakers_pending'
  );
  const [stageAnnouncementToo, setStageAnnouncementToo] = useState(isEvent);
  const [scriptTemplate, setScriptTemplate] = useState(
    isEvent
      ? `Namaste {name}, this is {agent} from ${project.title}. Please verify your 16:9 presentation slides and arrive at {stage} 20 minutes prior to your slot.`
      : `Hello {name}, this is {agent} from ${project.title}. Your technical soundcheck and episode dossier are ready for tomorrow's recording.`
  );
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<{
    current: number;
    total: number;
    logs: string[];
    audioDataUri?: string;
    sampleScript?: string;
  } | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      speechService.stopSpeaking();
    };
  }, []);

  const speakersOrGuests = isEvent ? project.speakers || [] : project.guests || [];
  const attendees = project.attendees || [];

  const activeTargets =
    audienceType === 'attendees'
      ? attendees
      : audienceType === 'speakers_pending'
      ? speakersOrGuests.filter(
          (t) => t.status !== 'confirmed' && t.status !== 'briefing_ready'
        )
      : speakersOrGuests;

  const renderTemplate = (template: string, name: string, agentName: string, stage: string) =>
    template
      .replace(/\{name\}/g, name)
      .replace(/\{agent\}/g, agentName)
      .replace(/\{stage\}/g, stage || project.locationOrPlatform);

  const handleDispatchBriefings = async () => {
    setIsDispatching(true);
    const agent = agents.find((a) => a.id === selectedAgentId) || defaultAgent;
    const targetsList =
      activeTargets.length > 0
        ? activeTargets
        : [
            {
              id: 'general-1',
              name: isEvent ? 'All Stage Speakers' : 'Podcast Guests',
              stage: project.halls?.[0]?.name || 'Main Stage',
            },
          ];

    const total = targetsList.length;
    const logs: string[] = ['Generating Sarvam AI multilingual briefings & operational tasks...'];
    setDispatchResult({ current: 0, total, logs });

    const firstTarget = targetsList[0] as { name?: string; stage?: string };
    const sampleScript = renderTemplate(
      scriptTemplate,
      firstTarget.name || 'Guest',
      agent.name,
      firstTarget.stage || project.halls?.[0]?.name || 'Main Stage'
    );

    let generatedAudioUri: string | undefined;
    try {
      const ttsRes = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sampleScript,
          language_code: language,
          speaker: agent.voiceConfig.voiceId || sarvamSettings.defaultVoiceId,
          pace: agent.voiceConfig.speed || 1.0,
          model: sarvamSettings.ttsModel || 'bulbul:v4-flash',
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });
      const ttsData = await ttsRes.json();
      if (ttsData.success && ttsData.audioDataUri) {
        generatedAudioUri = ttsData.audioDataUri;
        logs.unshift(`Synthesized Sarvam Bulbul TTS preview (${language}).`);
      } else {
        logs.unshift('Sarvam API key not configured — Web Speech preview ready.');
      }
    } catch {
      logs.unshift('TTS synthesis fallback — Web Speech preview ready.');
    }

    for (let i = 0; i < total; i++) {
      const target = targetsList[i] as { name?: string; stage?: string };
      const targetName = target.name || `Recipient #${i + 1}`;
      const targetStage = target.stage || project.halls?.[0]?.name || project.locationOrPlatform;
      const personalizedScript = renderTemplate(scriptTemplate, targetName, agent.name, targetStage);

      createTask({
        projectId: project.id,
        projectTitle: project.title,
        assignedAgentId: agent.id,
        title: `Briefing Dispatch: ${targetName}`,
        description: personalizedScript,
        priority: 'medium',
        status: 'in_progress',
        lifecycleState: 'executing',
        hall: targetStage,
        requiresApproval: false,
        actionPayload: {
          actionType: 'notification_prep',
          recipient: targetName,
          subject: briefingTitle,
          messageContent: personalizedScript,
        },
      });

      logs.unshift(`Queued briefing task for ${targetName} (${targetStage}).`);
      setDispatchResult({
        current: i + 1,
        total,
        logs: [...logs],
        audioDataUri: generatedAudioUri,
        sampleScript,
      });
    }

    if (stageAnnouncementToo && isEvent) {
      createAnnouncement({
        projectId: project.id,
        hallName: project.halls?.[0]?.name || 'Main Stage',
        type: 'custom',
        language,
        voiceId: agent.voiceConfig.voiceId || sarvamSettings.defaultVoiceId,
        script: sampleScript,
        status: 'draft',
      });
      logs.unshift('Staged draft Stage Host PA announcement for review.');
    }

    addActivityLog({
      agentId: agent.id,
      agentName: agent.name,
      agentRole: agent.role,
      domain: project.type,
      projectId: project.id,
      projectTitle: project.title,
      type: 'task_created',
      message: `Dispatched Sarvam briefing "${briefingTitle}" (${total} operational tasks, ${language}).`,
    });

    try {
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    } catch {
      // ignore
    }

    toast({
      title: 'Briefing batch queued',
      description: `${total} briefing task(s) prepared in ${language}.`,
      variant: 'success',
    });

    setDispatchResult({
      current: total,
      total,
      logs: [...logs],
      audioDataUri: generatedAudioUri,
      sampleScript,
    });
    setIsDispatching(false);
  };

  const handleTogglePreviewAudio = async () => {
    if (isPlayingAudio) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      speechService.stopSpeaking();
      setIsPlayingAudio(false);
      return;
    }

    if (dispatchResult?.audioDataUri) {
      const audio = new Audio(dispatchResult.audioDataUri);
      audioRef.current = audio;
      setIsPlayingAudio(true);
      audio.onended = () => {
        setIsPlayingAudio(false);
        audioRef.current = null;
      };
      await audio.play();
    } else if (dispatchResult?.sampleScript) {
      setIsPlayingAudio(true);
      speechService.speak(dispatchResult.sampleScript, {
        onEnd: () => setIsPlayingAudio(false),
      });
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={project.title}
      description="Speaker & Attendee Briefing Dispatcher powered by Sarvam AI."
      footer={
        !dispatchResult ? (
          <>
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={isDispatching}
              leftIcon={<Megaphone className="h-3.5 w-3.5" />}
              onClick={handleDispatchBriefings}
            >
              Generate Briefings &amp; Tasks
            </Button>
          </>
        ) : !isDispatching ? (
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        ) : null
      }
    >
      {!dispatchResult ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="accent" size="sm">
              Briefing Dispatcher
            </Badge>
            <span className="text-xs font-mono" style={{ color: 'var(--text-tertiary)' }}>
              Sarvam AI Bulbul TTS
            </span>
          </div>

          <Input
            label="Briefing Batch Title"
            value={briefingTitle}
            onChange={(e) => setBriefingTitle(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Coordinating Agent"
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.avatar} {a.name}
                </option>
              ))}
            </Select>

            <Select
              label="Sarvam TTS Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </Select>

            <Select
              label="Target Group"
              value={audienceType}
              onChange={(e) =>
                setAudienceType(
                  e.target.value as 'speakers_pending' | 'speakers_all' | 'attendees'
                )
              }
            >
              <option value="speakers_pending">
                {isEvent ? 'Pending/Delayed Speakers' : 'Pending Guests'}
              </option>
              <option value="speakers_all">
                {isEvent
                  ? `All Speakers (${speakersOrGuests.length})`
                  : `All Guests (${speakersOrGuests.length})`}
              </option>
              {isEvent && (
                <option value="attendees">
                  Registered Attendees ({attendees.length})
                </option>
              )}
            </Select>
          </div>

          <Textarea
            label="Briefing Script Template"
            rows={3}
            value={scriptTemplate}
            onChange={(e) => setScriptTemplate(e.target.value)}
            hint="Variables {name}, {agent}, and {stage} are populated per recipient."
            className="font-mono text-xs"
          />

          {isEvent && (
            <label
              className="flex items-center gap-2.5 cursor-pointer rounded-[8px] p-3 text-xs"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <input
                type="checkbox"
                checked={stageAnnouncementToo}
                onChange={(e) => setStageAnnouncementToo(e.target.checked)}
                className="rounded"
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>Also stage a draft Stage &amp; Announcements PA cue for approval</span>
            </label>
          )}
        </div>
      ) : (
        <div className="space-y-4 text-center py-2">
          <div className="flex flex-col items-center justify-center">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-[10px]"
              style={{
                background: 'var(--accent-subtle)',
                color: 'var(--accent)',
                border: '1px solid var(--accent-border)',
              }}
            >
              {isDispatching ? (
                <Radio className="h-5 w-5 animate-pulse" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <h3 className="mt-3 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {isDispatching ? 'Generating Sarvam Briefings…' : 'Briefings & Tasks Queued'}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {dispatchResult.current} of {dispatchResult.total} briefings prepared.
            </p>
          </div>

          <div
            className="h-2 w-full rounded-[6px] overflow-hidden"
            style={{ background: 'var(--bg-surface-2)' }}
          >
            <div
              className="h-full transition-default"
              style={{
                width: `${(dispatchResult.current / Math.max(1, dispatchResult.total)) * 100}%`,
                background: 'var(--accent)',
              }}
            />
          </div>

          {dispatchResult.sampleScript && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleTogglePreviewAudio}
                leftIcon={
                  isPlayingAudio ? (
                    <Square className="h-3.5 w-3.5" style={{ color: 'var(--status-warning)' }} />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  )
                }
              >
                {isPlayingAudio ? 'Stop Audio Preview' : 'Play Synthesized Briefing'}
              </Button>
            </div>
          )}

          <div
            className="rounded-[8px] p-3 max-h-40 overflow-y-auto text-left font-mono text-[11px] space-y-1"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {dispatchResult.logs.map((log, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <span style={{ color: 'var(--accent)' }}>✓</span>
                <span>{log}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Dialog>
  );
}
