'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Agent } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { speechService } from '@/lib/speech-service';
import { Badge, Button, Dialog, StatusIndicator, Textarea } from '@/components/ui';
import { Play, Square } from 'lucide-react';

interface VoicePreviewModalProps {
  agent: Agent;
  onClose: () => void;
}

export function VoicePreviewModal({ agent, onClose }: VoicePreviewModalProps) {
  const { sarvamSettings } = useEchoFrame();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [playbackEngine, setPlaybackEngine] = useState<'sarvam' | 'browser' | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const defaultPhrase =
    agent.domain === 'event'
      ? `Hello, I am ${agent.name}, ${agent.title} for EchoFrame. I am monitoring the live event run-of-show, coordinating stage readiness, and synthesizing multilingual briefings via Sarvam AI.`
      : `Hey there, I am ${agent.name}, ${agent.title} on The Synthetic Frontier podcast. I am testing our studio acoustics and preparing our guest interview dossiers using Sarvam AI voice synthesis.`;

  const [samplePhrase, setSamplePhrase] = useState(defaultPhrase);

  const stopAllPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    speechService.stopSpeaking();
    setIsPlaying(false);
    setIsSynthesizing(false);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      speechService.stopSpeaking();
    };
  }, []);

  const handleClose = () => {
    stopAllPlayback();
    onClose();
  };

  const speakWithBrowserFallback = (reason?: string) => {
    setPlaybackEngine('browser');
    setStatusNote(reason || 'Playing via Browser Web Speech API');
    setIsPlaying(true);
    speechService.speak(samplePhrase, {
      pitch: agent.voiceConfig.pitch,
      rate: agent.voiceConfig.speed,
      onEnd: () => setIsPlaying(false),
    });
  };

  const handlePlayVoice = async () => {
    if (isPlaying || isSynthesizing) {
      stopAllPlayback();
      return;
    }

    if (agent.voiceConfig.provider === 'browser') {
      speakWithBrowserFallback('Browser Web Speech selected for this agent');
      return;
    }

    setIsSynthesizing(true);
    setStatusNote('Synthesizing via Sarvam Bulbul TTS…');

    try {
      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: samplePhrase,
          language_code: agent.voiceConfig.language || sarvamSettings.defaultLanguage || 'en-IN',
          speaker: agent.voiceConfig.voiceId || sarvamSettings.defaultVoiceId || 'shubh_en_narration',
          pace: agent.voiceConfig.speed || 1.0,
          model: sarvamSettings.ttsModel || 'bulbul:v4-flash',
          apiKey: sarvamSettings.apiKey || undefined,
        }),
      });

      const data = await res.json();
      setIsSynthesizing(false);

      if (data.success && data.audioDataUri) {
        const audio = new Audio(data.audioDataUri);
        audioRef.current = audio;
        setPlaybackEngine('sarvam');
        setStatusNote(
          `Playing Sarvam Bulbul TTS (${agent.voiceConfig.language || sarvamSettings.defaultLanguage})`
        );
        setIsPlaying(true);
        audio.onended = () => {
          setIsPlaying(false);
          audioRef.current = null;
        };
        audio.onerror = () => {
          audioRef.current = null;
          speakWithBrowserFallback('Audio playback error — using Web Speech fallback');
        };
        await audio.play();
      } else {
        speakWithBrowserFallback(
          data.isConfigured
            ? 'Sarvam TTS returned an error — using Web Speech fallback'
            : 'Sarvam API key not configured — using Web Speech fallback'
        );
      }
    } catch {
      setIsSynthesizing(false);
      speakWithBrowserFallback('Network unreachable — using Web Speech fallback');
    }
  };

  return (
    <Dialog
      open
      onClose={handleClose}
      size="md"
      title={
        <div className="flex items-center gap-2.5">
          <span>{agent.avatar}</span>
          <span>{agent.name}</span>
          <Badge variant="accent" size="sm">
            {agent.voiceConfig.provider === 'sarvam' ? 'Sarvam AI Engine' : 'Web Speech Engine'}
          </Badge>
        </div>
      }
      description={agent.title}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={handleClose}>
            Done
          </Button>
          <Button
            variant={isPlaying ? 'danger' : 'primary'}
            size="sm"
            loading={isSynthesizing}
            onClick={handlePlayVoice}
            leftIcon={
              isPlaying ? (
                <Square className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )
            }
          >
            {isSynthesizing
              ? 'Synthesizing…'
              : isPlaying
              ? 'Stop Playback'
              : 'Speak Voice Persona'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Waveform Preview Box */}
        <div
          className="rounded-[10px] p-5 flex flex-col items-center justify-center"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-center gap-1.5 h-12 w-full">
            {[40, 65, 85, 30, 95, 50, 75, 45, 90, 60, 35, 80, 55, 70].map((h, i) => (
              <div
                key={i}
                className="w-1.5 rounded-full transition-default"
                style={{
                  height: isPlaying ? `${Math.max(15, h)}%` : '6px',
                  background: isPlaying ? 'var(--accent)' : 'var(--bg-surface-3)',
                }}
              />
            ))}
          </div>

          <div className="mt-3">
            <StatusIndicator
              status={isPlaying || isSynthesizing ? 'accent' : 'neutral'}
              label={statusNote || 'Sarvam Bulbul TTS + Web Speech fallback ready'}
              pulse={isPlaying || isSynthesizing}
            />
          </div>

          {playbackEngine && (
            <span className="mt-1.5 text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
              Active output: {playbackEngine === 'sarvam' ? 'Sarvam Bulbul Audio' : 'Browser Web Speech'}
            </span>
          )}
        </div>

        {/* Voice Parameters */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Speaker ID
            </div>
            <div
              className="font-mono text-xs font-medium truncate mt-0.5"
              style={{ color: 'var(--text-primary)' }}
            >
              {agent.voiceConfig.voiceId}
            </div>
          </div>
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Language
            </div>
            <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--accent)' }}>
              {agent.voiceConfig.language || sarvamSettings.defaultLanguage}
            </div>
          </div>
          <div
            className="rounded-[8px] p-2.5"
            style={{
              background: 'var(--bg-surface-0)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Pace
            </div>
            <div
              className="text-xs font-medium mt-0.5 tabular-nums"
              style={{ color: 'var(--text-primary)' }}
            >
              {agent.voiceConfig.speed}x
            </div>
          </div>
        </div>

        {/* Sample Script */}
        <Textarea
          label="Spoken Test Script"
          hint="Edit script before testing playback"
          value={samplePhrase}
          onChange={(e) => setSamplePhrase(e.target.value)}
          rows={3}
        />
      </div>
    </Dialog>
  );
}
