import type {
  Announcement,
  HostBehaviorType,
  HostConversationTurn,
  HostPersonality,
  HostResponseLength,
  IndicLanguageCode,
  Project,
} from './types';

export type HostEngineState =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking'
  | 'paused'
  | 'takeover';

export type MicPermissionState = 'unknown' | 'granted' | 'denied';

export interface AudioDeviceInventory {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  supportsSetSinkId: boolean;
  permission: MicPermissionState;
}

export interface VoiceHostTurnContext {
  project: Project | null;
  approvedAnnouncements: Announcement[];
  conversationHistory: HostConversationTurn[];
  language: IndicLanguageCode;
  personality: HostPersonality;
  responseLength: HostResponseLength;
  voiceId: string;
  pace?: number;
  apiKey?: string;
  inputDeviceId?: string;
  outputDeviceId?: string;
  bargeInEnabled?: boolean;
  speechThreshold?: number;
  silenceTimeoutMs?: number;
}

export interface VoiceHostTurnResult {
  userTurn?: HostConversationTurn;
  hostTurn: HostConversationTurn;
  sarvamConfigured: boolean;
}

export interface VoiceHostEngineCallbacks {
  onStateChange?: (state: HostEngineState) => void;
  onMicLevel?: (level: number) => void;
  onInterimTranscript?: (text: string) => void;
  onTurnComplete?: (result: VoiceHostTurnResult) => void;
  onStatusMessage?: (message: string) => void;
  onError?: (error: string) => void;
  onPermissionChange?: (permission: MicPermissionState) => void;
  onSarvamConfiguredChange?: (configured: boolean) => void;
}

type AudioElementWithSinkId = HTMLAudioElement & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

interface AudioContextWithSinkId extends AudioContext {
  setSinkId?: (sinkId: string) => Promise<void>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

interface WindowWithAudio extends Window {
  AudioContext?: typeof AudioContext;
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
  webkitAudioContext?: typeof AudioContext;
}

export function isSetSinkIdSupported(): boolean {
  if (typeof window === 'undefined' || typeof HTMLAudioElement === 'undefined') {
    return false;
  }
  return 'setSinkId' in HTMLAudioElement.prototype;
}

export async function queryMicrophonePermission(): Promise<MicPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted') return 'granted';
    if (status.state === 'denied') return 'denied';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function enumerateAudioDevices(): Promise<AudioDeviceInventory> {
  const supportsSetSinkId = isSetSinkIdSupported();
  const permission = await queryMicrophonePermission();

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return {
      inputs: [],
      outputs: [],
      supportsSetSinkId,
      permission,
    };
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((d) => d.kind === 'audioinput');
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    return {
      inputs,
      outputs,
      supportsSetSinkId,
      permission,
    };
  } catch {
    return {
      inputs: [],
      outputs: [],
      supportsSetSinkId,
      permission,
    };
  }
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithAudio;
  return window.AudioContext || win.webkitAudioContext || null;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithAudio;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function makeTurnId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export class VoiceHostEngine {
  private callbacks: VoiceHostEngineCallbacks;
  private contextProvider: () => VoiceHostTurnContext;

  private state: HostEngineState = 'idle';
  private active = false;
  private paused = false;
  private muted = false;
  private takeover = false;

  private micStream: MediaStream | null = null;
  private activeInputDeviceId: string | undefined;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private meterRafId: number | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isSubmittingTurn = false;
  private skipNextRecordingSubmit = false;

  private speechDetected = false;
  private speechOnsetFrames = 0;
  private bargeInFrames = 0;
  private lastSpeechAt = 0;
  private turnStartedAt = 0;

  private recognition: BrowserSpeechRecognition | null = null;
  private webSpeechFinal = '';
  private webSpeechInterim = '';

  private audioEl: AudioElementWithSinkId | null = null;
  private isAudioElementPlaying = false;
  private playbackStopResolver: (() => void) | null = null;
  private turnAbortController: AbortController | null = null;

  private lastSpokenText = '';
  private lastSpokenLanguage: IndicLanguageCode = 'en-IN';
  private lastSpokenVoiceId = 'shubh_en_narration';

  constructor(
    contextProvider: () => VoiceHostTurnContext,
    callbacks: VoiceHostEngineCallbacks = {}
  ) {
    this.contextProvider = contextProvider;
    this.callbacks = callbacks;
  }

  setCallbacks(callbacks: VoiceHostEngineCallbacks) {
    this.callbacks = callbacks;
  }

  setContextProvider(contextProvider: () => VoiceHostTurnContext) {
    this.contextProvider = contextProvider;
  }

  getState(): HostEngineState {
    return this.state;
  }

  isActive(): boolean {
    return this.active;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isMuted(): boolean {
    return this.muted;
  }

  isHumanTakeover(): boolean {
    return this.takeover;
  }

  hasLastResponse(): boolean {
    return this.lastSpokenText.trim().length > 0;
  }

  private setState(next: HostEngineState) {
    this.state = next;
    this.callbacks.onStateChange?.(next);
  }

  async requestMicPermission(inputDeviceId?: string): Promise<MicPermissionState> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onPermissionChange?.('denied');
      return 'denied';
    }
    try {
      const stream = await this.acquireUserMedia(inputDeviceId);
      stream.getTracks().forEach((t) => t.stop());
      this.callbacks.onPermissionChange?.('granted');
      return 'granted';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const perm: MicPermissionState =
        name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'denied' : 'unknown';
      this.callbacks.onPermissionChange?.(perm);
      return perm;
    }
  }

  private async acquireUserMedia(inputDeviceId?: string): Promise<MediaStream> {
    const baseAudio: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
    };

    if (inputDeviceId && inputDeviceId !== 'default') {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: { ...baseAudio, deviceId: { exact: inputDeviceId } },
          video: false,
        });
      } catch {
        // Fallback if specific deviceId is unavailable or overconstrained
      }
    }

    return navigator.mediaDevices.getUserMedia({
      audio: baseAudio,
      video: false,
    });
  }

  private async ensureMicPipeline(inputDeviceId?: string): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onError?.('Browser microphone capture is unavailable. Use text cue input instead.');
      return false;
    }

    const needsNewStream =
      !this.micStream ||
      this.micStream.getAudioTracks().every((t) => t.readyState === 'ended') ||
      this.activeInputDeviceId !== inputDeviceId;

    if (needsNewStream) {
      this.teardownMicStreamOnly();
      try {
        const stream = await this.acquireUserMedia(inputDeviceId);
        this.micStream = stream;
        this.activeInputDeviceId = inputDeviceId;
        this.callbacks.onPermissionChange?.('granted');

        const AudioCtx = getAudioContextConstructor();
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
          const source = this.audioCtx.createMediaStreamSource(stream);
          const analyser = this.audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.4;
          source.connect(analyser);
          this.analyser = analyser;
          this.startMeterLoop();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Microphone access denied';
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          this.callbacks.onPermissionChange?.('denied');
        }
        this.callbacks.onError?.(`Microphone error: ${msg}`);
        return false;
      }
    } else if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => {});
    }

    return true;
  }

  private startMeterLoop() {
    if (this.meterRafId !== null) {
      cancelAnimationFrame(this.meterRafId);
      this.meterRafId = null;
    }

    const analyser = this.analyser;
    if (!analyser) return;

    const timeData = new Uint8Array(analyser.fftSize);

    const tick = () => {
      if (!this.analyser) return;
      this.analyser.getByteTimeDomainData(timeData);

      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const normalized = (timeData[i] - 128) / 128;
        sumSq += normalized * normalized;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      const level = this.muted ? 0 : Math.min(100, Math.round(rms * 280));
      this.callbacks.onMicLevel?.(level);

      const ctx = this.contextProvider();
      const speechThreshold = ctx.speechThreshold ?? 11;
      const silenceTimeoutMs = ctx.silenceTimeoutMs ?? 1200;
      const now = performance.now();

      if (
        this.active &&
        this.state === 'listening' &&
        !this.paused &&
        !this.muted &&
        !this.takeover &&
        !this.isSubmittingTurn
      ) {
        if (level >= speechThreshold) {
          this.speechOnsetFrames += 1;
          this.lastSpeechAt = now;
          if (!this.speechDetected && this.speechOnsetFrames >= 3) {
            this.speechDetected = true;
          }
        } else {
          this.speechOnsetFrames = 0;
          if (this.speechDetected && now - this.lastSpeechAt >= silenceTimeoutMs) {
            void this.commitVoiceTurn();
          } else if (
            !this.speechDetected &&
            this.turnStartedAt > 0 &&
            now - this.turnStartedAt >= 12000
          ) {
            // Recycle silent buffer every 12s so idle audio does not grow unbounded
            this.restartTurnCapture();
          }
        }

        if (this.speechDetected && this.turnStartedAt > 0 && now - this.turnStartedAt >= 28000) {
          void this.commitVoiceTurn();
        }
      } else if (
        this.active &&
        this.state === 'speaking' &&
        ctx.bargeInEnabled &&
        !this.muted &&
        !this.takeover
      ) {
        const bargeInThreshold = this.isAudioElementPlaying ? 24 : 38;
        if (level >= bargeInThreshold) {
          this.bargeInFrames += 1;
          if (this.bargeInFrames >= 6) {
            this.bargeInFrames = 0;
            void this.interruptAndListen();
          }
        } else {
          this.bargeInFrames = 0;
        }
      }

      this.meterRafId = requestAnimationFrame(tick);
    };

    this.meterRafId = requestAnimationFrame(tick);
  }

  private startWebSpeechRecognition(language: IndicLanguageCode) {
    this.stopWebSpeechRecognition();
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) return;

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language;
      this.webSpeechFinal = '';
      this.webSpeechInterim = '';

      recognition.onresult = (event) => {
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalPart += `${text} `;
          } else {
            interimPart += `${text} `;
          }
        }
        this.webSpeechFinal = finalPart.trim();
        this.webSpeechInterim = interimPart.trim();
        const combined = [this.webSpeechFinal, this.webSpeechInterim].filter(Boolean).join(' ').trim();
        this.callbacks.onInterimTranscript?.(combined);
      };

      recognition.onerror = () => {
        // Non-fatal: Sarvam STT or text input remains available
      };

      recognition.onend = () => {
        if (
          this.active &&
          this.state === 'listening' &&
          !this.paused &&
          !this.muted &&
          !this.takeover &&
          !this.isSubmittingTurn &&
          this.recognition === recognition
        ) {
          try {
            recognition.start();
          } catch {
            // Ignore restart errors if already ending
          }
        }
      };

      recognition.start();
      this.recognition = recognition;
    } catch {
      this.recognition = null;
    }
  }

  private stopWebSpeechRecognition() {
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }

  private startMediaRecorder() {
    this.stopMediaRecorder(true);
    if (!this.micStream || typeof MediaRecorder === 'undefined') return;

    this.recordedChunks = [];
    this.skipNextRecordingSubmit = false;

    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));

    try {
      const recorder = mimeType
        ? new MediaRecorder(this.micStream, { mimeType })
        : new MediaRecorder(this.micStream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };

      recorder.start(250);
      this.mediaRecorder = recorder;
    } catch {
      this.mediaRecorder = null;
    }
  }

  private stopMediaRecorder(discard = false): Promise<Blob | null> {
    return new Promise((resolve) => {
      const recorder = this.mediaRecorder;
      if (!recorder) {
        const fallbackBlob =
          !discard && this.recordedChunks.length > 0
            ? new Blob(this.recordedChunks, { type: 'audio/webm' })
            : null;
        this.recordedChunks = [];
        resolve(fallbackBlob);
        return;
      }

      this.mediaRecorder = null;

      if (discard || this.skipNextRecordingSubmit || recorder.state === 'inactive') {
        try {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        } catch {
          // Ignore stop errors
        }
        const blob =
          !discard && this.recordedChunks.length > 0
            ? new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' })
            : null;
        this.recordedChunks = [];
        resolve(blob);
        return;
      }

      const mimeType = recorder.mimeType || 'audio/webm';
      recorder.onstop = () => {
        const blob =
          this.recordedChunks.length > 0 ? new Blob(this.recordedChunks, { type: mimeType }) : null;
        this.recordedChunks = [];
        resolve(blob);
      };

      try {
        recorder.stop();
      } catch {
        this.recordedChunks = [];
        resolve(null);
      }
    });
  }

  private restartTurnCapture() {
    this.speechDetected = false;
    this.speechOnsetFrames = 0;
    this.lastSpeechAt = 0;
    this.turnStartedAt = performance.now();
    this.webSpeechFinal = '';
    this.webSpeechInterim = '';
    this.callbacks.onInterimTranscript?.('');
    this.startMediaRecorder();
  }

  async startHost(): Promise<boolean> {
    const ctx = this.contextProvider();
    this.active = true;
    this.paused = false;
    this.takeover = false;

    const micReady = await this.ensureMicPipeline(ctx.inputDeviceId);
    if (!micReady) {
      this.active = false;
      this.setState('idle');
      return false;
    }

    if (this.muted) {
      this.setState('paused');
      this.callbacks.onStatusMessage?.('Autonomous Host armed, but microphone is muted. Unmute to listen.');
      return true;
    }

    this.beginListening();
    this.callbacks.onStatusMessage?.('Autonomous AI Host is live and listening for audience or stage prompts.');
    return true;
  }

  stopHost() {
    this.active = false;
    this.paused = false;
    this.takeover = false;
    this.isSubmittingTurn = false;
    this.abortInFlightTurn();
    this.stopPlayback();
    this.stopWebSpeechRecognition();
    void this.stopMediaRecorder(true);
    this.teardownMicStreamOnly();
    this.callbacks.onInterimTranscript?.('');
    this.callbacks.onMicLevel?.(0);
    this.setState('idle');
    this.callbacks.onStatusMessage?.('Autonomous AI Host stopped.');
  }

  emergencyStop() {
    this.active = false;
    this.paused = false;
    this.takeover = false;
    this.isSubmittingTurn = false;
    this.skipNextRecordingSubmit = true;

    this.abortInFlightTurn();
    this.stopPlayback();
    this.stopWebSpeechRecognition();

    if (this.mediaRecorder) {
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch {
        // Ignore
      }
      this.mediaRecorder = null;
      this.recordedChunks = [];
    }

    this.teardownMicStreamOnly();
    this.callbacks.onInterimTranscript?.('');
    this.callbacks.onMicLevel?.(0);
    this.setState('idle');
    this.callbacks.onStatusMessage?.('Emergency stop triggered: microphone, recording, and audio output halted.');
  }

  pauseHost() {
    if (!this.active) return;
    this.paused = true;
    this.stopWebSpeechRecognition();
    void this.stopMediaRecorder(true);
    this.callbacks.onInterimTranscript?.('');
    if (this.state !== 'speaking' && this.state !== 'thinking' && this.state !== 'transcribing') {
      this.setState('paused');
    }
    this.callbacks.onStatusMessage?.('Autonomous AI Host paused.');
  }

  async resumeHost() {
    if (!this.active) {
      await this.startHost();
      return;
    }
    this.paused = false;
    this.takeover = false;
    if (this.muted) {
      this.setState('paused');
      this.callbacks.onStatusMessage?.('Host resumed, waiting for microphone unmute.');
      return;
    }
    const ctx = this.contextProvider();
    const ok = await this.ensureMicPipeline(ctx.inputDeviceId);
    if (ok) {
      this.beginListening();
      this.callbacks.onStatusMessage?.('Autonomous AI Host resumed listening.');
    }
  }

  async setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.callbacks.onMicLevel?.(0);
      if (this.active && this.state === 'listening') {
        this.stopWebSpeechRecognition();
        await this.stopMediaRecorder(true);
        this.callbacks.onInterimTranscript?.('');
        this.setState('paused');
        this.callbacks.onStatusMessage?.('Microphone muted.');
      }
    } else if (this.active && !this.paused && !this.takeover && this.state === 'paused') {
      const ctx = this.contextProvider();
      const ok = await this.ensureMicPipeline(ctx.inputDeviceId);
      if (ok) {
        this.beginListening();
        this.callbacks.onStatusMessage?.('Microphone unmuted — listening resumed.');
      }
    }
  }

  async setHumanTakeover(enabled: boolean) {
    this.takeover = enabled;
    if (enabled) {
      this.abortInFlightTurn();
      this.stopPlayback();
      this.stopWebSpeechRecognition();
      await this.stopMediaRecorder(true);
      this.callbacks.onInterimTranscript?.('');
      this.setState('takeover');
      this.callbacks.onStatusMessage?.('Human Takeover Mode enabled — AI Host muted and standing by.');
    } else {
      if (this.active && !this.paused && !this.muted) {
        const ctx = this.contextProvider();
        const ok = await this.ensureMicPipeline(ctx.inputDeviceId);
        if (ok) {
          this.beginListening();
          this.callbacks.onStatusMessage?.('Returned to Autonomous AI Host mode.');
          return;
        }
      }
      this.setState(this.active && (this.paused || this.muted) ? 'paused' : 'idle');
      this.callbacks.onStatusMessage?.('Human Takeover Mode ended.');
    }
  }

  async interruptAndListen() {
    this.abortInFlightTurn();
    this.stopPlayback();
    if (!this.active) {
      await this.startHost();
      return;
    }
    if (!this.paused && !this.muted && !this.takeover) {
      const ctx = this.contextProvider();
      const ok = await this.ensureMicPipeline(ctx.inputDeviceId);
      if (ok) {
        this.beginListening();
        this.callbacks.onStatusMessage?.('Interrupted playback — listening for new question.');
      }
    }
  }

  async updateInputDevice(inputDeviceId?: string) {
    if (this.active && !this.takeover) {
      const ok = await this.ensureMicPipeline(inputDeviceId);
      if (ok && this.state === 'listening' && !this.paused && !this.muted) {
        this.beginListening();
      }
    }
  }

  private beginListening() {
    if (!this.active || this.paused || this.muted || this.takeover) return;
    const ctx = this.contextProvider();
    this.speechDetected = false;
    this.speechOnsetFrames = 0;
    this.bargeInFrames = 0;
    this.lastSpeechAt = 0;
    this.turnStartedAt = performance.now();
    this.webSpeechFinal = '';
    this.webSpeechInterim = '';
    this.callbacks.onInterimTranscript?.('');
    this.setState('listening');
    this.startMediaRecorder();
    this.startWebSpeechRecognition(ctx.language);
  }

  async commitVoiceTurn() {
    if (this.isSubmittingTurn || this.state !== 'listening') return;
    this.isSubmittingTurn = true;
    const ctx = this.contextProvider();

    this.stopWebSpeechRecognition();
    const capturedWebSpeech = [this.webSpeechFinal, this.webSpeechInterim]
      .filter(Boolean)
      .join(' ')
      .trim();
    const audioBlob = await this.stopMediaRecorder(false);
    this.callbacks.onInterimTranscript?.('');

    const controller = new AbortController();
    this.turnAbortController = controller;

    try {
      this.setState('transcribing');
      const stt = await this.transcribeBlobWithFallback(
        audioBlob,
        capturedWebSpeech,
        ctx.language,
        ctx.apiKey,
        controller.signal
      );

      if (controller.signal.aborted || this.takeover) return;

      if (!stt.transcript) {
        this.callbacks.onStatusMessage?.(
          'No clear speech detected — still listening (or use typed prompt below).'
        );
        this.resumeAfterTurnIfReady();
        return;
      }

      await this.executeHostTurnAndSpeak({
        transcript: stt.transcript,
        sttProvider: stt.provider,
        signal: controller.signal,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Voice turn failed';
        this.callbacks.onError?.(msg);
        this.resumeAfterTurnIfReady();
      }
    } finally {
      if (this.turnAbortController === controller) {
        this.turnAbortController = null;
      }
      this.isSubmittingTurn = false;
    }
  }

  async sendTextTurn(transcript: string, behavior?: HostBehaviorType): Promise<void> {
    const clean = transcript.trim();
    if (!clean || this.isSubmittingTurn) return;

    this.isSubmittingTurn = true;
    this.stopPlayback();
    this.stopWebSpeechRecognition();
    await this.stopMediaRecorder(true);

    const controller = new AbortController();
    this.turnAbortController = controller;

    try {
      await this.executeHostTurnAndSpeak({
        transcript: clean,
        behavior,
        sttProvider: 'browser',
        signal: controller.signal,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Host turn failed';
        this.callbacks.onError?.(msg);
        this.resumeAfterTurnIfReady();
      }
    } finally {
      if (this.turnAbortController === controller) {
        this.turnAbortController = null;
      }
      this.isSubmittingTurn = false;
    }
  }

  async deliverBehaviorCue(behavior: HostBehaviorType, cueLabel?: string): Promise<void> {
    if (this.isSubmittingTurn) return;
    this.isSubmittingTurn = true;
    this.stopPlayback();
    this.stopWebSpeechRecognition();
    await this.stopMediaRecorder(true);

    const controller = new AbortController();
    this.turnAbortController = controller;

    try {
      await this.executeHostTurnAndSpeak({
        transcript: cueLabel || '',
        behavior,
        skipUserBubble: true,
        signal: controller.signal,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Stage cue failed';
        this.callbacks.onError?.(msg);
        this.resumeAfterTurnIfReady();
      }
    } finally {
      if (this.turnAbortController === controller) {
        this.turnAbortController = null;
      }
      this.isSubmittingTurn = false;
    }
  }

  async speakDirectAnnouncement(
    text: string,
    behavior: HostBehaviorType = 'schedule_change'
  ): Promise<void> {
    const clean = text.trim();
    if (!clean || this.isSubmittingTurn) return;

    this.isSubmittingTurn = true;
    this.stopPlayback();
    this.stopWebSpeechRecognition();
    await this.stopMediaRecorder(true);

    const ctx = this.contextProvider();
    const controller = new AbortController();
    this.turnAbortController = controller;

    try {
      this.setState('speaking');
      const playbackProvider = await this.speakText(
        clean,
        ctx.language,
        ctx.voiceId,
        ctx.pace ?? 1.0,
        ctx.outputDeviceId,
        ctx.apiKey,
        controller.signal
      );

      if (controller.signal.aborted) return;

      this.lastSpokenText = clean;
      this.lastSpokenLanguage = ctx.language;
      this.lastSpokenVoiceId = ctx.voiceId;

      const hostTurn: HostConversationTurn = {
        id: makeTurnId('host'),
        role: 'host',
        text: clean,
        language: ctx.language,
        behavior,
        timestamp: formatNowTime(),
        provider: playbackProvider === 'sarvam_ai' ? 'sarvam_ai' : 'browser',
        sourcesUsed: ['announcements'],
      };

      this.callbacks.onTurnComplete?.({
        hostTurn,
        sarvamConfigured: playbackProvider === 'sarvam_ai',
      });
      this.resumeAfterTurnIfReady();
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Announcement playback failed';
        this.callbacks.onError?.(msg);
        this.resumeAfterTurnIfReady();
      }
    } finally {
      if (this.turnAbortController === controller) {
        this.turnAbortController = null;
      }
      this.isSubmittingTurn = false;
    }
  }

  async repeatLastResponse(): Promise<void> {
    if (!this.lastSpokenText.trim() || this.isSubmittingTurn) return;

    this.isSubmittingTurn = true;
    this.stopPlayback();
    this.stopWebSpeechRecognition();
    await this.stopMediaRecorder(true);

    const ctx = this.contextProvider();
    const controller = new AbortController();
    this.turnAbortController = controller;

    try {
      this.setState('speaking');
      this.callbacks.onStatusMessage?.('Repeating last stage host response...');
      await this.speakText(
        this.lastSpokenText,
        this.lastSpokenLanguage,
        this.lastSpokenVoiceId || ctx.voiceId,
        ctx.pace ?? 1.0,
        ctx.outputDeviceId,
        ctx.apiKey,
        controller.signal
      );
      if (!controller.signal.aborted) {
        this.resumeAfterTurnIfReady();
      }
    } finally {
      if (this.turnAbortController === controller) {
        this.turnAbortController = null;
      }
      this.isSubmittingTurn = false;
    }
  }

  private async executeHostTurnAndSpeak(params: {
    transcript: string;
    behavior?: HostBehaviorType;
    sttProvider?: 'sarvam_ai' | 'browser';
    skipUserBubble?: boolean;
    signal: AbortSignal;
  }) {
    const ctx = this.contextProvider();
    const approvedAnnouncements = ctx.approvedAnnouncements.filter(
      (a) => a.status === 'approved' || a.status === 'played'
    );

    const userTurn: HostConversationTurn | undefined =
      !params.skipUserBubble && params.transcript.trim()
        ? {
            id: makeTurnId('user'),
            role: 'user',
            text: params.transcript.trim(),
            language: ctx.language,
            timestamp: formatNowTime(),
            provider: params.sttProvider || 'browser',
          }
        : undefined;

    this.setState('thinking');
    this.callbacks.onStatusMessage?.('Consulting grounded event context...');

    const historyPayload = userTurn
      ? [...ctx.conversationHistory.slice(-15), userTurn]
      : ctx.conversationHistory.slice(-16);

    const res = await fetch('/api/intelligence/host-turn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        transcript: params.transcript || undefined,
        behavior: params.behavior,
        project: ctx.project,
        approvedAnnouncements,
        conversationHistory: historyPayload,
        language: ctx.language,
        personality: ctx.personality,
        responseLength: ctx.responseLength,
        apiKey: ctx.apiKey || undefined,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success || !data.spokenText) {
      throw new Error(data.error || 'Failed to generate stage host response.');
    }

    const sarvamConfigured = Boolean(data.isConfigured);
    this.callbacks.onSarvamConfiguredChange?.(sarvamConfigured);

    if (params.signal.aborted || this.takeover) return;

    const spokenText = String(data.spokenText).trim();
    const responseLang = (data.language || ctx.language) as IndicLanguageCode;
    const responseBehavior = (data.behavior || params.behavior || 'conversational') as HostBehaviorType;
    const hostProvider: HostConversationTurn['provider'] =
      data.provider === 'sarvam_ai' ? 'sarvam_ai' : 'simulation';

    this.lastSpokenText = spokenText;
    this.lastSpokenLanguage = responseLang;
    this.lastSpokenVoiceId = ctx.voiceId;

    const hostTurn: HostConversationTurn = {
      id: makeTurnId('host'),
      role: 'host',
      text: spokenText,
      language: responseLang,
      behavior: responseBehavior,
      timestamp: formatNowTime(),
      provider: hostProvider,
      sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : [],
      unavailable: data.available === false,
    };

    this.callbacks.onTurnComplete?.({
      userTurn,
      hostTurn,
      sarvamConfigured,
    });

    this.setState('speaking');
    this.callbacks.onStatusMessage?.(
      sarvamConfigured
        ? 'Speaking via Sarvam Bulbul TTS...'
        : 'Speaking via Local Browser Web Speech fallback...'
    );

    const playbackProvider = await this.speakText(
      spokenText,
      responseLang,
      ctx.voiceId,
      ctx.pace ?? 1.0,
      ctx.outputDeviceId,
      ctx.apiKey,
      params.signal
    );

    if (!params.signal.aborted) {
      if (playbackProvider === 'sarvam_ai') {
        this.callbacks.onSarvamConfiguredChange?.(true);
      }
      this.resumeAfterTurnIfReady();
    }
  }

  private resumeAfterTurnIfReady() {
    if (!this.active) {
      this.setState('idle');
      return;
    }
    if (this.takeover) {
      this.setState('takeover');
      return;
    }
    if (this.paused || this.muted) {
      this.setState('paused');
      if (this.muted) {
        this.callbacks.onStatusMessage?.('Playback finished — mic is muted. Unmute to continue.');
      }
      return;
    }

    void this.ensureMicPipeline(this.contextProvider().inputDeviceId).then((ok) => {
      if (ok && this.active && !this.paused && !this.muted && !this.takeover) {
        this.beginListening();
        this.callbacks.onStatusMessage?.('Listening for next audience question or stage cue...');
      }
    });
  }

  private async transcribeBlobWithFallback(
    blob: Blob | null,
    webSpeechFallback: string,
    language: IndicLanguageCode,
    apiKey: string | undefined,
    signal: AbortSignal
  ): Promise<{ transcript: string; provider: 'sarvam_ai' | 'browser' }> {
    if (blob && blob.size > 512) {
      try {
        const formData = new FormData();
        const audioFile = new File([blob], 'host-turn.webm', {
          type: blob.type || 'audio/webm',
        });
        formData.append('audio', audioFile);
        formData.append('language_code', language);
        formData.append('model', 'saaras:v3');
        formData.append('mode', 'transcribe');
        if (apiKey) {
          formData.append('apiKey', apiKey);
        }

        const res = await fetch('/api/sarvam/stt', {
          method: 'POST',
          body: formData,
          signal,
        });
        const data = await res.json();
        this.callbacks.onSarvamConfiguredChange?.(Boolean(data.isConfigured));

        if (res.ok && data.success && typeof data.transcript === 'string' && data.transcript.trim()) {
          return {
            transcript: data.transcript.trim(),
            provider: data.provider === 'sarvam_ai' ? 'sarvam_ai' : 'browser',
          };
        }
      } catch (err) {
        if (signal.aborted) throw err;
        // Fall back cleanly to parallel Web Speech transcript
      }
    }

    return {
      transcript: webSpeechFallback.trim(),
      provider: 'browser',
    };
  }

  private async speakText(
    text: string,
    language: IndicLanguageCode,
    voiceId: string,
    pace: number,
    outputDeviceId: string | undefined,
    apiKey: string | undefined,
    signal: AbortSignal
  ): Promise<'sarvam_ai' | 'browser'> {
    try {
      const res = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          text,
          language_code: language,
          speaker: voiceId,
          model: 'bulbul:v4-flash',
          pace,
          apiKey: apiKey || undefined,
        }),
      });

      const data = await res.json();
      if (typeof data.isConfigured === 'boolean') {
        this.callbacks.onSarvamConfiguredChange?.(data.isConfigured);
      }

      if (res.ok && data.success && data.audioDataUri && !signal.aborted) {
        await this.playAudioUri(data.audioDataUri, outputDeviceId, signal);
        return 'sarvam_ai';
      }
    } catch {
      if (signal.aborted) return 'browser';
      // Fall back to browser speechSynthesis
    }

    if (!signal.aborted) {
      await this.speakWithBrowserSynthesis(text, language, pace, signal);
    }
    return 'browser';
  }

  private playAudioUri(
    dataUri: string,
    outputDeviceId: string | undefined,
    signal: AbortSignal
  ): Promise<void> {
    return new Promise(async (resolve) => {
      if (signal.aborted) {
        resolve();
        return;
      }

      this.stopPlayback();

      const audio = new Audio(dataUri) as AudioElementWithSinkId;
      this.audioEl = audio;
      this.isAudioElementPlaying = true;

      if (outputDeviceId && outputDeviceId !== 'default' && typeof audio.setSinkId === 'function') {
        try {
          await audio.setSinkId(outputDeviceId);
        } catch {
          // Ignore sink routing failure and play on default output
        }
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.isAudioElementPlaying = false;
        if (this.audioEl === audio) {
          audio.onended = null;
          audio.onerror = null;
          this.audioEl = null;
        }
        this.playbackStopResolver = null;
        signal.removeEventListener('abort', onAbort);
        resolve();
      };

      const onAbort = () => {
        audio.pause();
        audio.currentTime = 0;
        finish();
      };

      this.playbackStopResolver = finish;
      audio.onended = finish;
      audio.onerror = finish;
      signal.addEventListener('abort', onAbort, { once: true });

      try {
        await audio.play();
      } catch {
        finish();
      }
    });
  }

  private speakWithBrowserSynthesis(
    text: string,
    language: IndicLanguageCode,
    rate: number,
    signal: AbortSignal
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || signal.aborted) {
        resolve();
        return;
      }

      const synth = window.speechSynthesis;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language;
      utterance.rate = Math.min(1.5, Math.max(0.7, rate));
      utterance.pitch = 1.0;

      const voices = synth.getVoices();
      const langPrefix = language.split('-')[0].toLowerCase();
      const matchingVoice =
        voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ||
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(langPrefix) &&
            (v.name.includes('Natural') || v.name.includes('Neural') || v.name.includes('Google'))
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }

      let settled = false;
      const safetyTimer = window.setTimeout(() => finish(), Math.max(8000, text.length * 110));

      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        this.playbackStopResolver = null;
        signal.removeEventListener('abort', onAbort);
        resolve();
      };

      const onAbort = () => {
        synth.cancel();
        finish();
      };

      this.playbackStopResolver = finish;
      utterance.onend = finish;
      utterance.onerror = finish;
      signal.addEventListener('abort', onAbort, { once: true });

      try {
        synth.speak(utterance);
      } catch {
        finish();
      }
    });
  }

  async runSpeakerTest(outputDeviceId?: string): Promise<void> {
    if (typeof window === 'undefined') return;
    const AudioCtx = getAudioContextConstructor();

    if (AudioCtx) {
      try {
        const ctx = new AudioCtx() as AudioContextWithSinkId;
        if (outputDeviceId && outputDeviceId !== 'default' && typeof ctx.setSinkId === 'function') {
          try {
            await ctx.setSinkId(outputDeviceId);
          } catch {
            // Fallback to default output
          }
        }

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc1.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(659.25, ctx.currentTime);
        osc2.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start();
        osc2.start();
        osc1.stop(ctx.currentTime + 0.5);
        osc2.stop(ctx.currentTime + 0.5);

        window.setTimeout(() => {
          ctx.close().catch(() => {});
        }, 700);
      } catch {
        // Ignore chime error and continue to spoken test
      }
    }

    const controller = new AbortController();
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 350);
    });
    await this.speakWithBrowserSynthesis(
      'Stage host speaker output test verified. Ready for live event hosting.',
      'en-IN',
      1.02,
      controller.signal
    );
  }

  private stopPlayback() {
    this.isAudioElementPlaying = false;
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // Ignore
      }
      this.audioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.playbackStopResolver) {
      const resolver = this.playbackStopResolver;
      this.playbackStopResolver = null;
      resolver();
    }
  }

  private abortInFlightTurn() {
    if (this.turnAbortController) {
      this.turnAbortController.abort();
      this.turnAbortController = null;
    }
  }

  private teardownMicStreamOnly() {
    if (this.meterRafId !== null) {
      cancelAnimationFrame(this.meterRafId);
      this.meterRafId = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.activeInputDeviceId = undefined;
  }
}
