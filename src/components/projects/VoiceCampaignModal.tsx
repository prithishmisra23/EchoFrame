'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Project, IndicLanguageCode } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { speechService } from '@/lib/speech-service';
import {
  X,
  Megaphone,
  CheckCircle2,
  Radio,
  Volume2,
  Square,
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
      confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
    } catch {
      // ignore
    }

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="relative w-full max-w-xl rounded-xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
          title="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Modal Header */}
        <div
          className="flex items-center gap-3 pb-4"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg"
            style={{
              background: 'var(--accent-subtle)',
              color: 'var(--accent)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <Megaphone className="h-5 w-5" />
          </div>

          <div className="pr-6">
            <div className="flex items-center gap-2">
              <span className="badge badge-accent uppercase font-mono" style={{ fontSize: '9px' }}>
                Speaker &amp; Attendee Briefing Dispatcher
              </span>
              <span className="text-caption font-mono text-zinc-500">• Sarvam AI</span>
            </div>
            <h2 className="mt-1 text-subheading" style={{ fontSize: '1.05rem', fontWeight: 600 }}>
              {project.title}
            </h2>
          </div>
        </div>

        {!dispatchResult ? (
          <div className="mt-4 space-y-3.5">
            <div>
              <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                Briefing Batch Title
              </label>
              <input
                type="text"
                value={briefingTitle}
                onChange={(e) => setBriefingTitle(e.target.value)}
                className="input-field w-full text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Coordinating Agent
                </label>
                <select
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  className="input-field w-full text-xs"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.avatar} {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Sarvam TTS Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as IndicLanguageCode)}
                  className="input-field w-full text-xs"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Target Group
                </label>
                <select
                  value={audienceType}
                  onChange={(e) =>
                    setAudienceType(
                      e.target.value as 'speakers_pending' | 'speakers_all' | 'attendees'
                    )
                  }
                  className="input-field w-full text-xs"
                >
                  <option value="speakers_pending">
                    {isEvent ? 'Pending/Delayed Speakers' : 'Pending Guests'}
                  </option>
                  <option value="speakers_all">
                    {isEvent ? `All Speakers (${speakersOrGuests.length})` : `All Guests (${speakersOrGuests.length})`}
                  </option>
                  {isEvent && (
                    <option value="attendees">
                      Registered Attendees ({attendees.length})
                    </option>
                  )}
                </select>
              </div>
            </div>

            {/* Script Template */}
            <div>
              <label className="text-caption font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                Briefing Script Template
              </label>
              <textarea
                rows={3}
                value={scriptTemplate}
                onChange={(e) => setScriptTemplate(e.target.value)}
                className="input-field w-full font-mono text-xs leading-relaxed resize-none"
              />
              <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                Variables: {'{name}'}, {'{agent}'}, {'{stage}'} are dynamically populated per recipient.
              </span>
            </div>

            {isEvent && (
              <label
                className="flex items-center gap-2 cursor-pointer rounded-lg p-2.5 text-xs"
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
                  className="accent-emerald-500 rounded"
                />
                <span>Also stage a draft Stage Host PA announcement for approval</span>
              </label>
            )}

            {/* Launch Button */}
            <div
              className="pt-3 flex justify-end gap-2"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <button
                onClick={onClose}
                className="btn-secondary"
                style={{ padding: '6px 14px', fontSize: '12px' }}
              >
                Cancel
              </button>
              <button
                onClick={handleDispatchBriefings}
                disabled={isDispatching}
                className="btn-primary flex items-center gap-1.5"
                style={{ padding: '7px 18px', fontSize: '12px' }}
              >
                <Megaphone className="h-3.5 w-3.5" />
                <span>Generate Sarvam Briefings &amp; Tasks</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4 text-center">
            <div className="flex flex-col items-center justify-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-full"
                style={{
                  background: 'var(--accent-subtle)',
                  color: 'var(--accent)',
                  border: '1px solid var(--accent-border)',
                }}
              >
                {isDispatching ? (
                  <Radio className="h-6 w-6 animate-pulse" />
                ) : (
                  <CheckCircle2 className="h-6 w-6" />
                )}
              </div>
              <h3 className="mt-2.5 text-subheading" style={{ fontSize: '1.05rem', fontWeight: 600 }}>
                {isDispatching ? 'Generating Sarvam Briefings…' : 'Briefings & Tasks Queued!'}
              </h3>
              <p className="text-caption mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                {dispatchResult.current} of {dispatchResult.total} briefings prepared.
              </p>
            </div>

            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${(dispatchResult.current / dispatchResult.total) * 100}%` }}
              />
            </div>

            {dispatchResult.sampleScript && (
              <div className="flex justify-center">
                <button
                  onClick={handleTogglePreviewAudio}
                  className="btn-secondary flex items-center gap-1.5 text-xs"
                  style={{ padding: '6px 14px' }}
                >
                  {isPlayingAudio ? (
                    <Square className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  )}
                  <span>{isPlayingAudio ? 'Stop Audio Preview' : 'Play Synthesized Briefing'}</span>
                </button>
              </div>
            )}

            <div
              className="rounded-lg p-3 max-h-36 overflow-y-auto text-left font-mono text-[11px] space-y-1"
              style={{
                background: 'var(--bg-surface-0)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {dispatchResult.logs.map((log, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span style={{ color: 'var(--accent)' }}>✓</span>
                  <span>{log}</span>
                </div>
              ))}
            </div>

            {!isDispatching && (
              <div className="pt-2 flex justify-center">
                <button
                  onClick={onClose}
                  className="btn-primary"
                  style={{ padding: '7px 20px', fontSize: '12px' }}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
