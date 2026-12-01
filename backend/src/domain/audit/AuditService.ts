// AuditService — structured technical logs. Never logs OAuth tokens, exact addresses, or personal data.
// Sensitive keys and inline secret/PII patterns are redacted before writing.

export interface AuditLogEntry {
  timestamp: string;
  event: string;
  metadata: Record<string, unknown>;
}

export type AuditWriter = (entry: AuditLogEntry) => void;

export const REDACTED = "[REDACTED]";

const SENSITIVE_KEY_PATTERN =
  /(?:token|secret|password|passwd|apikey|api_key|authorization|cookie|address|street|email|phone|mobile|fullname|oauth)/i;

const INLINE_SECRET_PATTERNS: readonly RegExp[] = [
  /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:sk|ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_-]{8,}\b/g,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  /(?<!\w)\+?\d[\d\s()-]{7,}\d\b/g,
];

const PLAN_UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_DEPTH = 6;

function redactString(value: string): string {
  let result = value;
  for (const pattern of INLINE_SECRET_PATTERNS) {
    result = result.replace(pattern, REDACTED);
  }
  return result;
}

function sanitizeValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (typeof value === "string") return redactString(value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return redactString(value.message);
  if (depth >= MAX_DEPTH || seen.has(value)) return "[TRUNCATED]";

  seen.add(value);
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1, seen));
  }
  return sanitizeRecord(value as Record<string, unknown>, depth + 1, seen);
}

function sanitizeRecord(
  record: Readonly<Record<string, unknown>>,
  depth = 0,
  seen = new WeakSet<object>(),
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === "planId" && typeof value === "string" && PLAN_UUID.test(value)) {
      output[key] = value;
      continue;
    }
    output[key] = SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : sanitizeValue(value, depth, seen);
  }
  return output;
}

export class AuditService {
  constructor(
    private readonly writer: AuditWriter = (entry) => {
      console.info(JSON.stringify(entry));
    },
  ) {}

  log(event: string, metadata: Readonly<Record<string, unknown>> = {}): AuditLogEntry {
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      event,
      metadata: sanitizeRecord(metadata),
    };
    this.writer(entry);
    return entry;
  }
}
