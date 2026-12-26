import { NextResponse } from 'next/server';
import { synthesizeSarvamSpeech, resolveSarvamLanguageCode } from '@/lib/server/sarvam';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { text, language_code, speaker, pace, speech_sample_rate, model, apiKey } = body;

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
      overrideApiKey: typeof apiKey === 'string' ? apiKey : undefined,
    });

    if (!result.success && result.isConfigured) {
      return NextResponse.json(
        { success: false, error: result.error, provider: result.provider, isConfigured: true },
        { status: 502 }
      );
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      { success: false, error: `Internal server error: ${message}` },
      { status: 500 }
    );
  }
}
