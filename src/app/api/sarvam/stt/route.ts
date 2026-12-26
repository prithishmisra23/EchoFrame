import { NextResponse } from 'next/server';
import { transcribeSarvamSpeech } from '@/lib/server/sarvam';

export async function POST(req: Request) {
  try {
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
    const overrideApiKey = typeof apiKeyEntry === 'string' ? apiKeyEntry : undefined;

    const result = await transcribeSarvamSpeech({
      file: audioEntry,
      filename,
      language_code,
      model,
      mode,
      overrideApiKey,
    });

    if (!result.success && result.isConfigured) {
      return NextResponse.json(result, { status: 502 });
    }

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      {
        success: false,
        transcript: '',
        language_code: 'en-IN',
        provider: 'simulation',
        isConfigured: false,
        error: `Internal STT error: ${message}`,
      },
      { status: 500 }
    );
  }
}
