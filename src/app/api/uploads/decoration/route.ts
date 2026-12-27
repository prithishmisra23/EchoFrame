import { NextResponse } from 'next/server';
import { verifyServerAuth } from '@/lib/server/auth';
import { sanitizeError } from '@/lib/server/rate-limit';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function sanitizeFilename(rawName: string): string {
  const cleaned = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return (cleaned || 'reference-image').slice(0, 80);
}

function matchesImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

export async function POST(req: Request) {
  try {
    const auth = await verifyServerAuth(req);
    if (!auth.authenticated || !auth.user) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Authentication required.' },
        { status: 401 }
      );
    }

    if (!['owner', 'admin', 'coordinator'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: insufficient role to upload decoration images.' },
        { status: 403 }
      );
    }

    const contentType = req.headers.get('content-type') || '';
    let fileName = 'decoration-ref.png';
    let mimeType = '';
    let buffer: Buffer | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fileEntry = formData.get('file');
      if (!(fileEntry instanceof File)) {
        return NextResponse.json(
          { success: false, error: 'Multipart form field "file" is required.' },
          { status: 400 }
        );
      }

      fileName = sanitizeFilename(fileEntry.name);
      mimeType = (fileEntry.type || '').toLowerCase();

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return NextResponse.json(
          {
            success: false,
            error: 'Unsupported image type. Allowed MIME types: image/png, image/jpeg, image/webp.',
          },
          { status: 400 }
        );
      }

      if (fileEntry.size <= 0 || fileEntry.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            success: false,
            error: `Image size must be between 1 byte and 2MB (received ${fileEntry.size} bytes).`,
          },
          { status: 400 }
        );
      }

      buffer = Buffer.from(await fileEntry.arrayBuffer());
    } else if (contentType.includes('application/json')) {
      const body = (await req.json()) as {
        name?: string;
        mimeType?: string;
        dataUrl?: string;
        base64?: string;
      };

      fileName = sanitizeFilename(body.name || 'decoration-ref');
      let rawBase64 = body.base64 || '';

      if (typeof body.dataUrl === 'string' && body.dataUrl.startsWith('data:')) {
        const match = body.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) {
          return NextResponse.json(
            { success: false, error: 'Invalid base64 image dataUrl format.' },
            { status: 400 }
          );
        }
        mimeType = match[1].toLowerCase();
        rawBase64 = match[2];
      } else {
        mimeType = (body.mimeType || '').toLowerCase();
      }

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return NextResponse.json(
          {
            success: false,
            error: 'Unsupported image type. Allowed MIME types: image/png, image/jpeg, image/webp.',
          },
          { status: 400 }
        );
      }

      if (!rawBase64 || typeof rawBase64 !== 'string') {
        return NextResponse.json(
          { success: false, error: 'Image file or base64 dataUrl is required.' },
          { status: 400 }
        );
      }

      buffer = Buffer.from(rawBase64, 'base64');
    } else {
      return NextResponse.json(
        { success: false, error: 'Expected multipart/form-data or application/json upload.' },
        { status: 400 }
      );
    }

    if (!buffer || buffer.length <= 0 || buffer.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: `Image size must be between 1 byte and 2MB.`,
        },
        { status: 400 }
      );
    }

    if (!matchesImageMagicBytes(buffer, mimeType)) {
      return NextResponse.json(
        {
          success: false,
          error: 'File contents do not match a valid PNG, JPEG, or WEBP image.',
        },
        { status: 400 }
      );
    }

    const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;
    const image = {
      id: `decor-img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: fileName,
      mimeType,
      sizeBytes: buffer.length,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      image,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: sanitizeError(err) },
      { status: 500 }
    );
  }
}
