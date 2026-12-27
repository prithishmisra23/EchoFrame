import { SarvamAIClient } from 'sarvamai';

export const SUPPORTED_SARVAM_LANGUAGES = [
  'en-IN',
  'hi-IN',
  'ta-IN',
  'te-IN',
  'kn-IN',
  'bn-IN',
  'mr-IN',
  'gu-IN',
  'ml-IN',
  'pa-IN',
  'od-IN',
] as const;

export type SupportedSarvamLanguage = (typeof SUPPORTED_SARVAM_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<string, string> = {
  'en-IN': 'English (India)',
  'hi-IN': 'Hindi (हिन्दी)',
  'ta-IN': 'Tamil (தமிழ்)',
  'te-IN': 'Telugu (తెలుగు)',
  'kn-IN': 'Kannada (ಕನ್ನಡ)',
  'bn-IN': 'Bengali (বাংলা)',
  'mr-IN': 'Marathi (मराठी)',
  'gu-IN': 'Gujarati (ગુજરાતી)',
  'ml-IN': 'Malayalam (മലയാളം)',
  'pa-IN': 'Punjabi (ਪੰਜਾਬੀ)',
  'od-IN': 'Odia (ଓଡ଼ିଆ)',
};

export interface SarvamTtsOptions {
  text: string;
  language_code?: string;
  speaker?: string;
  pace?: number;
  speech_sample_rate?: number;
  model?: string;
  overrideApiKey?: string;
}

export interface SarvamTtsResult {
  success: boolean;
  audioBase64?: string;
  audioDataUri?: string;
  requestId?: string;
  provider: 'sarvam_ai' | 'simulation';
  isConfigured: boolean;
  error?: string;
}

export interface SarvamSttOptions {
  file: Blob;
  filename?: string;
  language_code?: string;
  model?: 'saarika:v2.5' | 'saaras:v3' | string;
  mode?: 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix';
  overrideApiKey?: string;
}

export interface SarvamSttResult {
  success: boolean;
  transcript: string;
  language_code: string;
  language_probability?: number;
  requestId?: string;
  provider: 'sarvam_ai' | 'simulation';
  isConfigured: boolean;
  error?: string;
}

export interface SarvamChatOptions {
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  model?: 'sarvam-105b' | 'sarvam-105b-conversations';
  temperature?: number;
  max_tokens?: number;
  overrideApiKey?: string;
  jsonMode?: boolean;
}

export interface SarvamChatResult {
  success: boolean;
  content?: string;
  provider: 'sarvam_ai' | 'fallback';
  isConfigured: boolean;
  error?: string;
}

const VALID_V4_SPEAKERS = new Set([
  // English (en-IN)
  'shubh_en_narration', 'simran_en_narration', 'simran_en_conversation', 'aditi_en_stories',
  'aparna_en_companion', 'ashwin_en_sports', 'dev_en_conversational', 'ishita_en_customer',
  'neha_en_customer', 'ritu_en_edtech', 'roopa_en_conversational', 'sanchita_en_companion',
  'sarang_en_narration', 'shubh_enhi_companion', 'shubh_enhi_ads', 'simran_enhi_companion',
  // Hindi (hi-IN)
  'aayan_hi_conversational', 'amit_hi_conversational', 'ashutosh_hi_conversational',
  'kabir_hi_conversational', 'kavya_hi_conversational', 'manan_hi_conversational',
  'rahul_hi_conversational', 'sumit_hi_conversational', 'aditya_hi_conversational',
  'aparna_hi_customer', 'mohit_hi_conversational', 'priya_hi_recovery',
  'ritu_hi_conversation', 'roopa_hi_companion', 'sanchita_hi_assistant',
  'shubh_hi_customer', 'simran_hi_conversation', 'simran_hi_narration',
  'anand_hi_news', 'shreya_hi_news',
  // Tamil (ta-IN)
  'gokul_ta_narration', 'vetri_ta_ads', 'vijay_ta_narration',
  // Telugu (te-IN)
  'kavitha_te_conversation', 'kavitha_te_narration', 'pooja_te_conversation', 'tarun_te_narration',
  // Kannada (kn-IN)
  'chaitra_kn_conversation', 'chaitra_kn_narration', 'chetan_kn_conversation', 'suchitra_kn_narration',
  // Bengali (bn-IN)
  'bappa_bn_conversation', 'roopa_bn_conversational', 'bimal_bn_suspense',
  // Marathi (mr-IN)
  'ishita_mr_conversational', 'mrunal_mr_narration', 'nilesh_mr_conversation', 'ritu_mr_narration', 'soham_mr_narration',
  // Gujarati (gu-IN)
  'bhavik_gu_conversation', 'pooja_gu_conversational', 'pooja_gu_customer',
  // Punjabi (pa-IN)
  'anand_pa_conversation', 'harpreet_pa_narration',
]);

const DEFAULT_SPEAKER_BY_LANG: Record<string, string> = {
  'en-IN': 'shubh_en_narration',
  'hi-IN': 'simran_hi_conversation',
  'ta-IN': 'gokul_ta_narration',
  'te-IN': 'kavitha_te_conversation',
  'kn-IN': 'chaitra_kn_conversation',
  'bn-IN': 'roopa_bn_conversational',
  'mr-IN': 'ishita_mr_conversational',
  'gu-IN': 'pooja_gu_conversational',
  'pa-IN': 'harpreet_pa_narration',
  'ml-IN': 'shubh_enhi_companion',
  'od-IN': 'shubh_enhi_companion',
};

const SHORT_SPEAKER_TO_V4: Record<string, Record<string, string>> = {
  shubh: {
    'en-IN': 'shubh_en_narration',
    'hi-IN': 'shubh_hi_customer',
  },
  simran: {
    'en-IN': 'simran_en_conversation',
    'hi-IN': 'simran_hi_conversation',
  },
  ritu: {
    'en-IN': 'ritu_en_edtech',
    'hi-IN': 'ritu_hi_conversation',
    'mr-IN': 'ritu_mr_narration',
  },
  ishita: {
    'en-IN': 'ishita_en_customer',
    'mr-IN': 'ishita_mr_conversational',
  },
  roopa: {
    'en-IN': 'roopa_en_conversational',
    'hi-IN': 'roopa_hi_companion',
    'bn-IN': 'roopa_bn_conversational',
  },
  gokul: { 'ta-IN': 'gokul_ta_narration' },
  vijay: { 'ta-IN': 'vijay_ta_narration' },
  kavitha: { 'te-IN': 'kavitha_te_conversation' },
  chaitra: { 'kn-IN': 'chaitra_kn_conversation' },
  pooja: { 'gu-IN': 'pooja_gu_conversational', 'te-IN': 'pooja_te_conversation' },
  soham: { 'mr-IN': 'soham_mr_narration' },
  anand: { 'hi-IN': 'anand_hi_news', 'pa-IN': 'anand_pa_conversation' },
};

export function resolveSarvamLanguageCode(lang?: string): string {
  if (!lang) return 'en-IN';
  const normalized = lang.trim();
  if ((SUPPORTED_SARVAM_LANGUAGES as readonly string[]).includes(normalized)) {
    return normalized;
  }
  const lower = normalized.toLowerCase();
  const shortMap: Record<string, string> = {
    en: 'en-IN',
    'en-us': 'en-IN',
    'en-gb': 'en-IN',
    english: 'en-IN',
    hi: 'hi-IN',
    hindi: 'hi-IN',
    ta: 'ta-IN',
    tamil: 'ta-IN',
    te: 'te-IN',
    telugu: 'te-IN',
    kn: 'kn-IN',
    kannada: 'kn-IN',
    bn: 'bn-IN',
    bengali: 'bn-IN',
    mr: 'mr-IN',
    marathi: 'mr-IN',
    gu: 'gu-IN',
    gujarati: 'gu-IN',
    ml: 'ml-IN',
    malayalam: 'ml-IN',
    pa: 'pa-IN',
    punjabi: 'pa-IN',
    od: 'od-IN',
    odia: 'od-IN',
    or: 'od-IN',
  };
  return shortMap[lower] || 'en-IN';
}

export function resolveSarvamTtsSpeaker(speaker: string | undefined, languageCode: string): string {
  const clean = speaker?.trim().toLowerCase() || '';
  if (VALID_V4_SPEAKERS.has(clean)) {
    return clean;
  }
  if (clean && SHORT_SPEAKER_TO_V4[clean]) {
    const langMatch = SHORT_SPEAKER_TO_V4[clean][languageCode];
    if (langMatch) return langMatch;
  }
  return DEFAULT_SPEAKER_BY_LANG[languageCode] || 'shubh_en_narration';
}

export function isSarvamMocked(): boolean {
  return process.env.ECHOFRAME_MOCK_SARVAM === 'true';
}

export function getSarvamApiKey(overrideApiKey?: string): string {
  if (isSarvamMocked()) {
    return '';
  }
  // In production, never honor client-supplied override keys; use server env only.
  if (process.env.NODE_ENV === 'production') {
    return (process.env.SARVAM_API_KEY || '').trim();
  }
  return (overrideApiKey || process.env.SARVAM_API_KEY || '').trim();
}

export async function synthesizeSarvamSpeech(options: SarvamTtsOptions): Promise<SarvamTtsResult> {
  if (process.env.ECHOFRAME_MOCK_SARVAM === 'true') {
    return {
      success: false,
      provider: 'simulation',
      isConfigured: false,
      error: 'Sarvam calls disabled by ECHOFRAME_MOCK_SARVAM.',
    };
  }

  const apiKey = getSarvamApiKey(options.overrideApiKey);
  const isConfigured = apiKey.length > 0;

  if (!isConfigured) {
    return {
      success: false,
      provider: 'simulation',
      isConfigured: false,
      error: 'Sarvam API key is not configured. Set SARVAM_API_KEY in environment or Settings.',
    };
  }

  const endpoint = 'https://api.sarvam.ai/text-to-speech';
  const languageCode = resolveSarvamLanguageCode(options.language_code);
  const speaker = resolveSarvamTtsSpeaker(options.speaker, languageCode);
  const model = options.model || 'bulbul:v4-flash';
  const pace = typeof options.pace === 'number' ? Math.min(2.0, Math.max(0.5, options.pace)) : 1.0;

  // Sarvam bulbul:v4-flash supports up to 2500 characters per call
  const truncatedText = options.text.slice(0, 2450);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: truncatedText,
        language_code: languageCode,
        model,
        speaker,
        pace,
        speech_sample_rate: options.speech_sample_rate || 22050,
        output_audio_codec: 'wav',
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        success: false,
        provider: 'sarvam_ai',
        isConfigured: true,
        error: `Sarvam TTS error (HTTP ${res.status}): ${errText || res.statusText}`,
      };
    }

    const data = await res.json();
    const audioBase64 = data.audios?.[0];

    if (!audioBase64) {
      return {
        success: false,
        provider: 'sarvam_ai',
        isConfigured: true,
        error: 'Sarvam TTS succeeded but returned an empty audio payload.',
      };
    }

    return {
      success: true,
      audioBase64,
      audioDataUri: `data:audio/wav;base64,${audioBase64}`,
      requestId: data.request_id,
      provider: 'sarvam_ai',
      isConfigured: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      success: false,
      provider: 'sarvam_ai',
      isConfigured: true,
      error: `Network error reaching Sarvam TTS: ${message}`,
    };
  }
}

export async function transcribeSarvamSpeech(options: SarvamSttOptions): Promise<SarvamSttResult> {
  const requestedLang =
    options.language_code === 'unknown'
      ? 'unknown'
      : resolveSarvamLanguageCode(options.language_code);

  if (process.env.ECHOFRAME_MOCK_SARVAM === 'true') {
    return {
      success: false,
      transcript: '',
      language_code: requestedLang === 'unknown' ? 'en-IN' : requestedLang,
      provider: 'simulation',
      isConfigured: false,
      error: 'Sarvam calls disabled by ECHOFRAME_MOCK_SARVAM.',
    };
  }

  const apiKey = getSarvamApiKey(options.overrideApiKey);
  const isConfigured = apiKey.length > 0;

  if (!isConfigured) {
    return {
      success: false,
      transcript: '',
      language_code: requestedLang === 'unknown' ? 'en-IN' : requestedLang,
      provider: 'simulation',
      isConfigured: false,
      error: 'Sarvam API key is not configured. Set SARVAM_API_KEY in environment or Settings.',
    };
  }

  const model = options.model === 'saarika:v2.5' ? 'saarika:v2.5' : 'saaras:v3';
  const endpoint = 'https://api.sarvam.ai/speech-to-text';

  try {
    const formData = new FormData();
    formData.append('file', options.file, options.filename || 'recording.webm');
    formData.append('model', model);
    formData.append('language_code', requestedLang);

    if (model === 'saaras:v3') {
      formData.append('mode', options.mode || 'transcribe');
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        success: false,
        transcript: '',
        language_code: requestedLang === 'unknown' ? 'en-IN' : requestedLang,
        provider: 'sarvam_ai',
        isConfigured: true,
        error: `Sarvam STT error (HTTP ${res.status}): ${errText || res.statusText}`,
      };
    }

    const data = await res.json();
    return {
      success: true,
      transcript: typeof data.transcript === 'string' ? data.transcript : '',
      language_code: data.language_code || (requestedLang === 'unknown' ? 'en-IN' : requestedLang),
      language_probability: typeof data.language_probability === 'number' ? data.language_probability : undefined,
      requestId: data.request_id,
      provider: 'sarvam_ai',
      isConfigured: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      success: false,
      transcript: '',
      language_code: requestedLang === 'unknown' ? 'en-IN' : requestedLang,
      provider: 'sarvam_ai',
      isConfigured: true,
      error: `Network error reaching Sarvam STT: ${message}`,
    };
  }
}

export async function callSarvamChatCompletion(options: SarvamChatOptions): Promise<SarvamChatResult> {
  if (process.env.ECHOFRAME_MOCK_SARVAM === 'true') {
    return {
      success: false,
      provider: 'fallback',
      isConfigured: false,
      error: 'Sarvam calls disabled by ECHOFRAME_MOCK_SARVAM.',
    };
  }

  const apiKey = getSarvamApiKey(options.overrideApiKey);
  if (!apiKey) {
    return {
      success: false,
      provider: 'fallback',
      isConfigured: false,
      error: 'SARVAM_API_KEY is not configured.',
    };
  }

  try {
    const client = new SarvamAIClient({
      apiSubscriptionKey: apiKey,
    });

    const response = await client.chat.completions({
      model: options.model || 'sarvam-105b',
      messages: options.messages,
      temperature: options.temperature ?? 0.2,
      max_tokens: options.max_tokens ?? 2048,
      ...(options.jsonMode ? { response_format: { type: 'json_object' as const } } : {}),
    });

    const content = response.choices?.[0]?.message?.content;
    if (!content) {
      return {
        success: false,
        provider: 'sarvam_ai',
        isConfigured: true,
        error: 'Sarvam LLM returned an empty response.',
      };
    }

    return {
      success: true,
      content,
      provider: 'sarvam_ai',
      isConfigured: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown Sarvam LLM error';
    return {
      success: false,
      provider: 'sarvam_ai',
      isConfigured: true,
      error: message,
    };
  }
}
