const SENSITIVE_KEY_PATTERN =
  /email|phone|passport|document_?number|password|secret|token|authorization|api_?key|signed_?url|cookie|date_?of_?birth|dob|full_?name|first_?name|last_?name|guest_?name|credit|card/i;

export function redactPiiFromString(input: string): string {
  return input
    // Signed URL query parameters
    .replace(
      /([?&](?:token|signature|x-amz-signature|x-amz-credential|x-amz-security-token|key)=)[^&\s"']+/gi,
      '$1[REDACTED]'
    )
    // Bearer tokens
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    // UAE Emirates ID format: 784-YYYY-NNNNNNN-C
    .replace(/\b784-\d{4}-\d{7}-\d\b/g, '[REDACTED_EMIRATES_ID]')
    // Email addresses
    .replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      '[REDACTED_EMAIL]'
    )
    // Phone numbers (+971..., 050..., international 8-15 digits)
    .replace(/(?:\+|00)?\d[\d\s-]{7,15}\d/g, (match) => {
      const digits = match.replace(/\D/g, '');
      // Do not redact ISO dates (YYYY-MM-DD) or short IDs
      if (/^\d{4}-\d{2}-\d{2}$/.test(match.trim()) || digits.length < 9) {
        return match;
      }
      return '[REDACTED_PHONE]';
    });
}

export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 5) {
    return '[TRUNCATED]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return redactPiiFromString(value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactPiiFromString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeForLog(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeForLog(val, depth + 1);
      }
    }
    return out;
  }
  return '[UNSERIALIZABLE]';
}

function writeStructuredLog(
  level: 'info' | 'warn' | 'error',
  event: string,
  context?: Record<string, unknown>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'trustay-ai-concierge',
    event: redactPiiFromString(event),
    ...(context ? (sanitizeForLog(context) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export const safeLog = {
  info(event: string, context?: Record<string, unknown>): void {
    writeStructuredLog('info', event, context);
  },
  warn(event: string, context?: Record<string, unknown>): void {
    writeStructuredLog('warn', event, context);
  },
  error(event: string, context?: Record<string, unknown>): void {
    writeStructuredLog('error', event, context);
  },
};
