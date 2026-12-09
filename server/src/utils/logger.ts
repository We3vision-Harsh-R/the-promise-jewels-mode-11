/**
 * Console logger that never writes a credential.
 *
 * Database errors quote the connection string in places, and a stack trace can
 * carry a URL with a password in it. Everything that reaches the log passes
 * through redact() first, so a deploy log that is pasted into a ticket or a
 * chat does not leak the database password, a JWT, or a Supabase key.
 */
const SECRET_PATTERNS: Array<[RegExp, string]> = [
  // postgresql://user:password@host/db?x=y  ->  postgresql://***@host/db
  [/\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`@]*@/gi, "$1://***@"],
  // Bearer tokens and JWTs (three base64url parts)
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer ***"],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, "***jwt***"],
  // Supabase secret keys
  [/\bsb_(?:secret|publishable)_[A-Za-z0-9_-]+/g, "sb_***"],
  // key=value / key: value for anything named like a secret
  [/((?:password|passwd|secret|token|api[_-]?key|authorization)["']?\s*[:=]\s*["']?)[^\s"'&,;]+/gi, "$1***"],
];

export function redact(value: unknown): unknown {
  if (typeof value === "string") {
    return SECRET_PATTERNS.reduce((text, [re, to]) => text.replace(re, to), value);
  }
  if (value instanceof Error) {
    const copy = new Error(redact(value.message) as string);
    copy.name = value.name;
    copy.stack = value.stack ? (redact(value.stack) as string) : undefined;
    return copy;
  }
  return value;
}

const clean = (args: unknown[]) => args.map(redact);

export const logger = {
  info: (...args: unknown[]) => console.log("[INFO]", ...clean(args)),

  warn: (...args: unknown[]) => console.warn("[WARN]", ...clean(args)),

  error: (...args: unknown[]) => console.error("[ERROR]", ...clean(args)),
};
