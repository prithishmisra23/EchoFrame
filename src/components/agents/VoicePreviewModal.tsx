'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Agent } from '@/lib/types';
import { useEchoFrame } from '@/lib/store';
import { speechService } from '@/lib/speech-service';
import { X, Play, Square, Loader2 } from 'lucide-react';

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
        setStatusNote(`Playing Sarvam Bulbul TTS (${agent.voiceConfig.language || sarvamSettings.defaultLanguage})`);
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
            ? `Sarvam TTS error — using Web Speech fallback`
            : 'Sarvam API key not set — using Web Speech fallback'
        );
      }
    } catch {
      setIsSynthesizing(false);
      speakWithBrowserFallback('Network unreachable — using Web Speech fallback');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="relative w-full max-w-lg rounded-xl p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200"
        style={{
          background: 'var(--bg-surface-1)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Close Button */}
        <button
          onClick={() => {
            stopAllPlayback();
            onClose();
          }}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
          title="Close preview"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Agent Info Header */}
        <div className="flex items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-lg text-2xl"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-default)',
            }}
          >
            {agent.avatar}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-subheading" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                {agent.name}
              </h2>
              <span
                className="badge badge-accent uppercase font-mono"
                style={{ fontSize: '9px' }}
              >
                {agent.voiceConfig.provider === 'sarvam' ? 'Sarvam AI Engine' : 'Web Speech Engine'}
              </span>
            </div>
            <p className="text-caption mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
              {agent.title}
            </p>
          </div>
        </div>

        {/* Animated Audio Waveform Box */}
        <div
          className="mt-5 rounded-lg p-5 flex flex-col items-center justify-center"
          style={{
            background: 'var(--bg-surface-0)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-center gap-1.5 h-14 w-full">
            {[40, 65, 85, 30, 95, 50, 75, 45, 90, 60, 35, 80, 55, 70].map((h, i) => (
              <div
                key={i}
                className="w-1.5 rounded-full transition-all duration-200"
                style={{
                  height: isPlaying ? `${Math.max(12, h)}%` : '6px',
                  background: isPlaying ? 'var(--accent)' : 'var(--bg-surface-3)',
                }}
              />
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2 text-xs">
            <span
              className="status-dot"
              style={{
                background: isPlaying || isSynthesizing ? 'var(--accent)' : 'var(--text-tertiary)',
                animation: isPlaying || isSynthesizing ? 'statusPulse 1s infinite' : 'none',
              }}
            />
            <span style={{ color: isPlaying || isSynthesizing ? 'var(--accent)' : 'var(--text-tertiary)' }}>
              {statusNote || 'Sarvam Bulbul TTS + Web Speech fallback ready'}
            </span>
          </div>

          {playbackEngine && (
            <span className="mt-1.5 text-[10px] font-mono text-zinc-400">
              Active output: {playbackEngine === 'sarvam' ? 'Sarvam Bulbul Audio' : 'Browser Web Speech'}
            </span>
          )}
        </div>

        {/* Voice Parameters Badge */}
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          <div
            className="rounded-lg p-2"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Speaker ID</div>
            <div className="font-mono text-white truncate mt-0.5 text-[10px]">
              {agent.voiceConfig.voiceId}
            </div>
          </div>
          <div
            className="rounded-lg p-2"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Language</div>
            <div className="font-medium mt-0.5 text-[11px]" style={{ color: 'var(--accent)' }}>
              {agent.voiceConfig.language || sarvamSettings.defaultLanguage}
            </div>
          </div>
          <div
            className="rounded-lg p-2"
            style={{
              background: 'var(--bg-surface-2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>Pace</div>
            <div className="font-medium text-white mt-0.5 text-[11px]">{agent.voiceConfig.speed}x</div>
          </div>
        </div>

        {/* Sample Voice Script textarea */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5 text-caption">
            <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Spoken Test Script:</span>
            <span style={{ color: 'var(--text-tertiary)' }}>Editable Preview</span>
          </div>
          <textarea
            value={samplePhrase}
            onChange={(e) => setSamplePhrase(e.target.value)}
            rows={3}
            className="input-field w-full text-xs resize-none leading-relaxed"
            style={{ borderRadius: 'var(--radius-md)' }}
          />
        </div>

        {/* Actions */}
        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={handlePlayVoice}
            disabled={isSynthesizing}
            className={`flex-1 flex items-center justify-center gap-2 ${
              isPlaying ? 'btn-secondary text-amber-300' : 'btn-primary'
            }`}
            style={{ padding: '8px 16px', fontSize: '12px' }}
          >
            {isSynthesizing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isPlaying ? (
              <Square className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>
              {isSynthesizing
                ? 'Synthesizing…'
                : isPlaying
                ? 'Stop Playback'
                : 'Speak Voice Persona'}
            </span>
          </button>

          <button
            onClick={() => {
              stopAllPlayback();
              onClose();
            }}
            className="btn-secondary"
            style={{ padding: '8px 18px', fontSize: '12px' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
