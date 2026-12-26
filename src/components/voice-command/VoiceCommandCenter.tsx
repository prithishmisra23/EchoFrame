'use client';

import React, { useState, useEffect } from 'react';
import { useEchoFrame } from '@/lib/store';
import { WorkflowPlan } from '@/lib/types';
import { AudioWaveform } from './AudioWaveform';
import { WorkflowPlanner, VoiceIntelligencePanel } from './WorkflowPlanner';
import { speechService } from '@/lib/speech-service';
import {
  Mic,
  MicOff,
  CornerDownLeft,
  AlertCircle,
  Sparkles,
  Workflow,
} from 'lucide-react';

export function VoiceCommandCenter() {
  const { agents, projects, executeWorkflowPlan } = useEchoFrame();

  const [mode, setMode] = useState<'intelligence' | 'workflow'>('intelligence');

  // Legacy Multi-Agent Workflow Orchestrator state
  const [prompt, setPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<WorkflowPlan | null>(null);
  const [createdProject, setCreatedProject] = useState<any>(null);
  const [speechFeedback, setSpeechFeedback] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const workflowSuggestionChips = [
    'Create an AI conference with speaker coordination and schedule tasks',
    'Set up a podcast episode with guest research, soundcheck, and production',
    'Verify speaker presentations & prepare keynote briefings',
    'Deploy 24/7 attendee multilingual concierge across all halls',
  ];

  useEffect(() => {
    return () => {
      speechService.stopListening();
      speechService.stopSpeaking();
    };
  }, []);

  const handleToggleListening = () => {
    if (isListening) {
      speechService.stopListening();
      setIsListening(false);
    } else {
      setErrorMessage(null);
      setIsListening(true);
      speechService.startListening({
        onStart: () => setIsListening(true),
        onResult: (transcript, isFinal) => {
          setPrompt(transcript);
          if (isFinal) {
            speechService.stopListening();
            setIsListening(false);
            void handleInterpretPrompt(transcript);
          }
        },
        onError: (err) => {
          setIsListening(false);
          setErrorMessage(`Speech recognition: ${err}. You can type instructions directly.`);
        },
        onEnd: () => setIsListening(false),
      });
    }
  };

  const handleInterpretPrompt = async (inputPrompt?: string) => {
    const textToRun = inputPrompt || prompt;
    if (!textToRun.trim()) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToRun,
          agents,
          projects,
        }),
      });

      const data = await res.json();

      if (data.success && data.plan) {
        setCurrentPlan(data.plan);
        setCreatedProject(data.createdProject || null);
        setSpeechFeedback(data.speechFeedback || '');

        if (data.speechFeedback) {
          speechService.speak(data.speechFeedback, { pitch: 1.05, rate: 1.0 });
        }
      } else {
        setErrorMessage(data.error || 'Failed to interpret workflow.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error communicating with orchestrator.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeployCurrentPlan = async () => {
    if (!currentPlan) return;
    await executeWorkflowPlan(currentPlan, createdProject);
    setCurrentPlan(null);
    setCreatedProject(null);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="badge badge-accent" style={{ fontSize: '9px', letterSpacing: '0.06em' }}>
            SARVAM VOICE COMMAND &amp; SHARED INTELLIGENCE
          </div>
          <h1 className="text-display mt-2" style={{ fontSize: '1.5rem' }}>
            Talk to <span style={{ color: 'var(--accent)' }}>EchoFrame</span>
          </h1>
          <p className="text-body mt-1">
            Issue multilingual voice reports or orchestrate live event updates across incidents, schedules, and Stage Host announcements.
          </p>
        </div>

        <div
          className="flex items-center gap-1 p-1 rounded-lg self-start"
          style={{
            background: 'var(--bg-surface-1)',
            border: '1px solid var(--border-default)',
          }}
        >
          <button
            type="button"
            onClick={() => setMode('intelligence')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors"
            style={{
              background: mode === 'intelligence' ? 'var(--accent-subtle)' : 'transparent',
              color: mode === 'intelligence' ? 'var(--accent)' : 'var(--text-secondary)',
              border: mode === 'intelligence' ? '1px solid var(--accent-border)' : '1px solid transparent',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Live Command Intelligence</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('workflow')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors"
            style={{
              background: mode === 'workflow' ? 'var(--bg-surface-2)' : 'transparent',
              color: mode === 'workflow' ? 'var(--text-primary)' : 'var(--text-secondary)',
              border: mode === 'workflow' ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            <Workflow className="h-3.5 w-3.5" />
            <span>Workflow Planner</span>
          </button>
        </div>
      </div>

      {mode === 'intelligence' ? (
        <VoiceIntelligencePanel />
      ) : (
        <div className="space-y-6">
          <div
            className="relative rounded-xl p-8 text-center overflow-hidden"
            style={{
              background: 'var(--bg-surface-1)',
              border: '1px solid var(--border-default)',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 rounded-full pointer-events-none"
              style={{
                background: isListening
                  ? 'radial-gradient(circle, rgba(239, 68, 68, 0.06) 0%, transparent 70%)'
                  : 'radial-gradient(circle, rgba(52, 211, 153, 0.04) 0%, transparent 70%)',
                transition: 'background 0.5s ease',
              }}
            />

            <h2 className="text-subheading text-base font-semibold text-white">
              Multi-Agent Workflow Orchestrator
            </h2>
            <p className="text-body mt-1 max-w-md mx-auto">
              Spin up coordinated multi-agent execution graphs across speaker coordination, scheduling, and Sarvam AI voice briefings.
            </p>

            <div className="my-6">
              <AudioWaveform isActive={isListening || isProcessing} />
            </div>

            <div className="flex flex-col items-center justify-center">
              <button
                onClick={handleToggleListening}
                className="group relative flex h-16 w-16 items-center justify-center rounded-full transition-all duration-300"
                style={{
                  background: isListening
                    ? 'var(--status-error)'
                    : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-muted) 100%)',
                  color: isListening ? 'white' : 'var(--text-inverse)',
                  boxShadow: isListening
                    ? '0 4px 20px rgba(239, 68, 68, 0.3)'
                    : '0 4px 20px rgba(52, 211, 153, 0.2)',
                  transform: isListening ? 'scale(1.05)' : 'scale(1)',
                }}
                title={isListening ? 'Stop listening' : 'Start speaking'}
              >
                {isListening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              </button>

              <span className="mt-3 text-caption">
                {isListening ? (
                  <span className="flex items-center gap-1.5" style={{ color: 'var(--status-error)' }}>
                    <span
                      className="status-dot"
                      style={{ background: 'var(--status-error)', animation: 'statusPulse 1s infinite' }}
                    />
                    Listening… speak now
                  </span>
                ) : (
                  'Click microphone or type below'
                )}
              </span>
            </div>

            <div className="mt-6 max-w-xl mx-auto">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleInterpretPrompt();
                }}
                className="relative flex items-center"
              >
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. Verify keynote slides and stage welcome announcements..."
                  className="input-field pr-28"
                  style={{ borderRadius: 'var(--radius-lg)' }}
                />
                <button
                  type="submit"
                  disabled={isProcessing || !prompt.trim()}
                  className="btn-primary absolute right-1.5"
                  style={{ borderRadius: '10px', padding: '7px 14px' }}
                >
                  <span>{isProcessing ? 'Processing…' : 'Orchestrate'}</span>
                  <CornerDownLeft className="h-3 w-3" />
                </button>
              </form>
            </div>

            {errorMessage && (
              <div
                className="mt-3 flex items-center justify-center gap-2 py-2 px-3 rounded-lg max-w-md mx-auto"
                style={{
                  background: 'rgba(245, 158, 11, 0.06)',
                  border: '1px solid rgba(245, 158, 11, 0.15)',
                  fontSize: '11px',
                  color: '#fbbf24',
                }}
              >
                <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="mt-6 max-w-xl mx-auto text-left">
              <span className="text-label block mb-2">Suggested Workflows</span>
              <div className="flex flex-wrap gap-1.5">
                {workflowSuggestionChips.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPrompt(chip);
                      void handleInterpretPrompt(chip);
                    }}
                    className="text-left text-caption px-2.5 py-1.5 rounded-md transition-default"
                    style={{
                      background: 'var(--bg-surface-0)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      fontSize: '10.5px',
                    }}
                  >
                    &ldquo;{chip}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          </div>

          {currentPlan && (
            <WorkflowPlanner
              plan={currentPlan}
              speechFeedback={speechFeedback}
              onDeploy={handleDeployCurrentPlan}
              onDiscard={() => setCurrentPlan(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}
