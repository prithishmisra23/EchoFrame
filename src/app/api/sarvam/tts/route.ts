import { NextResponse } from 'next/server';
import {
  buildRateLimitHeaders,
  checkRateLimitDistributed,
  createRateLimitResponse,
  getClientIp,
  sanitizeError,
} from '@/lib/server/rate-limit';
import { synthesizeSarvamSpeech, resolveSarvamLanguageCode } from '@/lib/server/sarvam';

const TTS_RATE_LIMIT = 30;
const TTS_RATE_WINDOW_MS = 60_000;

export async function POST(req: Request) {
  let overrideApiKey: string | undefined;

  try {
    const rl = await checkRateLimitDistributed(
      `tts:${getClientIp(req)}`,
      TTS_RATE_LIMIT,
      TTS_RATE_WINDOW_MS
    );
    if (!rl.allowed) {
      return createRateLimitResponse(rl, TTS_RATE_LIMIT, {
        provider: 'simulation',
        isConfigured: false,
      });
    }

    const body = await req.json();
    const { text, language_code, speaker, pace, speech_sample_rate, model, apiKey } = body;
    overrideApiKey =
      process.env.NODE_ENV === 'production'
        ? undefined
        : typeof apiKey === 'string'
          ? apiKey
          : undefined;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return NextResponse.json(
        { success: false, error: 'Text prompt is required for TTS synthesis.' },
        { status: 400 }
      );
    }

    const result = await synthesizeSarvamSpeech({
      text: text.trim(),
      language_code: resolveSarvamLanguageCode(typeof language_code === 'string' ? language_code : 'en-IN'),
      speaker: typeof speaker === 'string' ? speaker : undefined,
      pace: typeof pace === 'number' ? pace : 1.0,
      speech_sample_rate: typeof speech_sample_rate === 'number' ? speech_sample_rate : 22050,
      model: typeof model === 'string' ? model : 'bulbul:v4-flash',
      overrideApiKey,
    });

    if (!result.success) {
      const safeResult = {
        ...result,
        error: result.error ? sanitizeError(result.error, [overrideApiKey]) : undefined,
      };
      if (result.isConfigured) {
        return NextResponse.json(
          {
            success: false,
            error: safeResult.error,
            provider: safeResult.provider,
            isConfigured: true,
          },
          { status: 502 }
        );
      }
      return NextResponse.json(safeResult);
    }

    return NextResponse.json(result, { headers: buildRateLimitHeaders(rl, TTS_RATE_LIMIT) });
  } catch (err: unknown) {
    const safeMessage = sanitizeError(err, [overrideApiKey]);
    return NextResponse.json(
      { success: false, error: `Internal server error: ${safeMessage}` },
      { status: 500 }
    );
  }
}
