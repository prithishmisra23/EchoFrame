import { NextResponse } from 'next/server';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  backend?: 'upstash_redis' | 'memory_fallback';
}

/**
 * Development / single-instance in-memory sliding-window store.
 * Not shared across serverless/multi-instance deployments; use
 * `checkRateLimitDistributed` with Upstash Redis in production.
 */
const requestWindows = new Map<string, number[]>();
let cleanupCounter = 0;
let warnedMissingDistributedStore = false;

function pruneExpiredKeys(now: number, maxWindowMs: number): void {
  cleanupCounter += 1;
  if (cleanupCounter % 100 !== 0 && requestWindows.size < 2000) {
    return;
  }

  for (const [key, timestamps] of requestWindows.entries()) {
    const latest = timestamps[timestamps.length - 1];
    if (!latest || now - latest >= maxWindowMs) {
      requestWindows.delete(key);
    }
  }
}

/**
 * Development / single-instance in-memory sliding-window rate limiter fallback.
 * Tracks individual request timestamps within [now - windowMs, now].
 * For multi-instance production deployments, prefer `checkRateLimitDistributed`.
 */
export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindowMs = Math.max(1000, Math.floor(windowMs));

  pruneExpiredKeys(now, safeWindowMs);

  const windowStart = now - safeWindowMs;
  const existing = requestWindows.get(key) || [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= safeLimit) {
    requestWindows.set(key, activeTimestamps);
    const oldestInWindow = activeTimestamps[0] ?? now;
    const resetAt = oldestInWindow + safeWindowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
      backend: 'memory_fallback',
    };
  }

  activeTimestamps.push(now);
  requestWindows.set(key, activeTimestamps);

  const oldestInWindow = activeTimestamps[0] ?? now;
  const resetAt = oldestInWindow + safeWindowMs;

  return {
    allowed: true,
    remaining: Math.max(0, safeLimit - activeTimestamps.length),
    resetAt,
    retryAfterSeconds: 0,
    backend: 'memory_fallback',
  };
}

/**
 * Distributed rate limiter using Upstash Redis REST (`UPSTASH_REDIS_REST_URL` +
 * `UPSTASH_REDIS_REST_TOKEN`) when configured, falling back to the single-instance
 * in-memory `checkRateLimit` in local development or if Redis is unreachable.
 */
export async function checkRateLimitDistributed(
  key: string,
  limit = 60,
  windowMs = 60_000
): Promise<RateLimitResult> {
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindowMs = Math.max(1000, Math.floor(windowMs));

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!upstashUrl || !upstashToken) {
    if (process.env.NODE_ENV === 'production' && !warnedMissingDistributedStore) {
      warnedMissingDistributedStore = true;
      console.warn(
        '[rate-limit] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not configured; falling back to single-instance in-memory rate limiter.'
      );
    }
    return checkRateLimit(key, safeLimit, safeWindowMs);
  }

  const redisKey = `echoframe:rl:${key}`;
  const now = Date.now();

  try {
    const pipelineRes = await fetch(`${upstashUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${upstashToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['PTTL', redisKey],
      ]),
      cache: 'no-store',
    });

    if (!pipelineRes.ok) {
      return checkRateLimit(key, safeLimit, safeWindowMs);
    }

    const payload = (await pipelineRes.json()) as Array<{ result?: number | string; error?: string }>;
    const count = Number(payload?.[0]?.result ?? 0);
    let pttl = Number(payload?.[1]?.result ?? -1);

    if (!Number.isFinite(count) || count <= 0) {
      return checkRateLimit(key, safeLimit, safeWindowMs);
    }

    if (count === 1 || !Number.isFinite(pttl) || pttl < 0) {
      await fetch(`${upstashUrl}/pexpire/${encodeURIComponent(redisKey)}/${safeWindowMs}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
        },
        cache: 'no-store',
      }).catch(() => undefined);
      pttl = safeWindowMs;
    }

    const resetAt = now + Math.max(1000, pttl);
    if (count > safeLimit) {
      return {
        allowed: false,
        remaining: 0,
        resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
        backend: 'upstash_redis',
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, safeLimit - count),
      resetAt,
      retryAfterSeconds: 0,
      backend: 'upstash_redis',
    };
  } catch {
    return checkRateLimit(key, safeLimit, safeWindowMs);
  }
}

/**
 * Extracts client IP from standard proxy headers on a Web/Next Request.
 */
export function getClientIp(req: Request): string {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const cfConnectingIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfConnectingIp) return cfConnectingIp;

  return '127.0.0.1';
}

export function buildRateLimitHeaders(result: RateLimitResult, limit: number): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }
  return headers;
}

export function createRateLimitResponse(
  result: RateLimitResult,
  limit: number,
  extraPayload?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: `Too many requests. Please try again in ${result.retryAfterSeconds}s.`,
      retryAfterSeconds: result.retryAfterSeconds,
      ...extraPayload,
    },
    {
      status: 429,
      headers: buildRateLimitHeaders(result, limit),
    }
  );
}

/**
 * Strips API keys, bearer tokens, and raw secret strings from error messages before returning to clients.
 */
export function sanitizeError(
  raw: unknown,
  extraSecrets: Array<string | undefined | null> = []
): string {
  let msg =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'string'
        ? raw
        : 'Unknown error';

  const secretsToRedact = [
    process.env.SARVAM_API_KEY,
    process.env.UPSTASH_REDIS_REST_TOKEN,
    ...extraSecrets,
  ]
    .filter((s): s is string => typeof s === 'string' && s.trim().length >= 4)
    .map((s) => s.trim());

  for (const secret of secretsToRedact) {
    msg = msg.split(secret).join('[REDACTED]');
    try {
      const encoded = encodeURIComponent(secret);
      if (encoded !== secret) {
        msg = msg.split(encoded).join('[REDACTED]');
      }
    } catch {
      // ignore URI encoding issues
    }
  }

  msg = msg
    .replace(
      /((?:api[-_ ]?(?:subscription[-_ ]?)?key|x-api-key|authorization|bearer|secret|token)\s*[:=]\s*['"]?)([^\s'",;}{]+)/gi,
      '$1[REDACTED]'
    )
    .replace(/\b(?:sk|sarvam)[-_][A-Za-z0-9_\-]{8,}\b/gi, '[REDACTED]')
    .replace(/([?&](?:api_?key|key|token|secret)=)([^&\s]+)/gi, '$1[REDACTED]');

  const trimmed = msg.trim() || 'Unknown error';
  return trimmed.length > 400 ? `${trimmed.slice(0, 397)}...` : trimmed;
}
