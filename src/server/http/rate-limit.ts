export interface RateLimitPolicy {
  tier: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtUnixSeconds: number;
  retryAfterSeconds: number;
}

export const RATE_LIMIT_POLICIES: Record<
  'auth' | 'api' | 'upload' | 'ocr' | 'chat' | 'webhook',
  RateLimitPolicy
> = {
  auth: { tier: 'auth', limit: 15, windowMs: 60_000 },
  ocr: { tier: 'ocr', limit: 10, windowMs: 60_000 },
  upload: { tier: 'upload', limit: 20, windowMs: 60_000 },
  chat: { tier: 'chat', limit: 40, windowMs: 60_000 },
  api: { tier: 'api', limit: 90, windowMs: 60_000 },
  webhook: { tier: 'webhook', limit: 120, windowMs: 60_000 },
};

interface BucketRecord {
  timestamps: number[];
}

const buckets = new Map<string, BucketRecord>();

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }
  return '127.0.0.1';
}

export function checkRateLimit(
  policy: RateLimitPolicy,
  identifier: string,
  nowMs: number = Date.now()
): RateLimitDecision {
  const key = `${policy.tier}:${identifier}`;
  const windowStart = nowMs - policy.windowMs;
  const existing = buckets.get(key) ?? { timestamps: [] };

  const active = existing.timestamps.filter((ts) => ts > windowStart);

  if (active.length >= policy.limit) {
    const oldest = active[0] ?? nowMs;
    const resetAtMs = oldest + policy.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    buckets.set(key, { timestamps: active });
    return {
      allowed: false,
      limit: policy.limit,
      remaining: 0,
      resetAtUnixSeconds: Math.ceil(resetAtMs / 1000),
      retryAfterSeconds,
    };
  }

  active.push(nowMs);
  buckets.set(key, { timestamps: active });

  const oldest = active[0] ?? nowMs;
  const resetAtMs = oldest + policy.windowMs;

  return {
    allowed: true,
    limit: policy.limit,
    remaining: Math.max(0, policy.limit - active.length),
    resetAtUnixSeconds: Math.ceil(resetAtMs / 1000),
    retryAfterSeconds: 0,
  };
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(decision.limit),
    'X-RateLimit-Remaining': String(decision.remaining),
    'X-RateLimit-Reset': String(decision.resetAtUnixSeconds),
  };
  if (!decision.allowed) {
    headers['Retry-After'] = String(decision.retryAfterSeconds);
  }
  return headers;
}

export function resetRateLimiterStore(): void {
  buckets.clear();
}
