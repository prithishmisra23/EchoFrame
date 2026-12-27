import { NextResponse } from 'next/server';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import { transcribeSarvamSpeech } from '@/lib/server/sarvam';

const STT_RATE_LIMIT = 30;
const STT_RATE_WINDOW_MS = 60_000;

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `stt:${getClientIp(req)}`,
      STT_RATE_LIMIT,
      STT_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, STT_RATE_LIMIT, {
        transcript: '',
        language_code: 'en-IN',
        provider: 'simulation',
        isConfigured: false,
      });
    }

    const contentType = req.headers.get('content-type') || '';

    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        {
          success: false,
          transcript: '',
          language_code: 'en-IN',
          provider: 'simulation',
          isConfigured: false,
          error: 'Expected multipart/form-data containing an audio file.',
        },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const audioEntry = formData.get('audio') || formData.get('file');
    const languageCodeEntry = formData.get('language_code');
    const modelEntry = formData.get('model');
    const modeEntry = formData.get('mode');
    const apiKeyEntry = formData.get('apiKey');
    overrideApiKey =
      process.env.NODE_ENV === 'production'
        ? undefined
        : typeof apiKeyEntry === 'string'
          ? apiKeyEntry
          : undefined;

    if (!audioEntry || !(audioEntry instanceof Blob)) {
      return NextResponse.json(
        {
          success: false,
          transcript: '',
          language_code: typeof languageCodeEntry === 'string' ? languageCodeEntry : 'en-IN',
          provider: 'simulation',
          isConfigured: false,
          error: 'Audio file field ("audio" or "file") is required.',
        },
        { status: 400 }
      );
    }

    const filename = audioEntry instanceof File && audioEntry.name ? audioEntry.name : 'voice-command.webm';
    const language_code = typeof languageCodeEntry === 'string' && languageCodeEntry.trim()
      ? languageCodeEntry.trim()
      : 'en-IN';
    const model = typeof modelEntry === 'string' && (modelEntry === 'saarika:v2.5' || modelEntry === 'saaras:v3')
      ? modelEntry
      : 'saaras:v3';
    const VALID_MODES = ['transcribe', 'translate', 'verbatim', 'translit', 'codemix'] as const;
    type SttMode = (typeof VALID_MODES)[number];
    const mode: SttMode =
      typeof modeEntry === 'string' && VALID_MODES.includes(modeEntry as SttMode)
        ? (modeEntry as SttMode)
        : 'transcribe';

    const result = await transcribeSarvamSpeech({
      file: audioEntry,
      filename,
      language_code,
      model,
      mode,
      overrideApiKey,
    });

    const safeResult = result.error
      ? { ...result, error: sanitizeError(result.error, [overrideApiKey]) }
      : result;

    if (!safeResult.success && safeResult.isConfigured) {
      return NextResponse.json(safeResult, { status: 502 });
    }

    return NextResponse.json(safeResult, { headers: buildRateLimitHeaders(rl, STT_RATE_LIMIT) });
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      {
        success: false,
        transcript: '',
        language_code: 'en-IN',
        provider: 'simulation',
        isConfigured: false,
        error: `Internal STT error: ${safeMessage}`,
      },
      { status: 500 }
    );
  }
}
