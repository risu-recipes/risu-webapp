export const redacted = "[redacted]";

const maxDepth = 5;
const maxStringLength = 2000;
const maxArrayLength = 50;

// Anywhere in the name: apiToken, x-auth-token, smtpPassword, set-cookie, Authorization, clientSecret
const secretAnywhere = /password|passwd|secret|token|cookie|authorization|credential|signature|apikey|privatekey|backupcode|recoverycode|verificationcode/;
// As a word of its own (inside other words they mean something else, as "otp" in "footprint")
const secretWords = new Set(["otp", "totp", "pwd"]);
// Only as the last word, so ids and counts stay readable (key and accessKey go, keyId and keyCount stay).
// Bodies and payloads can hold mail text, recipe content or webhook data; addresses are not logged either
const secretLastWords = new Set(["key", "keys", "codes", "body", "html", "payload", "content", "email", "emails"]);

function wordsOf(name: string): string[] {
  return name
    .replaceAll(/([a-z\d])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z\d]+/)
    .filter(Boolean);
}

/** Whether a field with this name may hold a secret or private content, so its value is never written */
export function isSecretField(name: string): boolean {
  const words = wordsOf(name);
  return secretAnywhere.test(words.join("")) || words.some((word) => secretWords.has(word)) || secretLastWords.has(words.at(-1) ?? "");
}

function serializeError(error: Error): Record<string, unknown> {
  return { name: error.name, message: error.message, ...(error.stack ? { stack: error.stack } : {}) };
}

function clean(value: unknown, depth: number): unknown {
  if (value instanceof Error) {
    return clean(serializeError(value), depth);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return value.length > maxStringLength ? `${value.slice(0, maxStringLength)}…` : value;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "function" || typeof value === "symbol") {
    return undefined;
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (depth >= maxDepth) {
    return "[nested]";
  }
  if (Array.isArray(value)) {
    return value.slice(0, maxArrayLength).map((item) => clean(item, depth + 1));
  }
  const result: Record<string, unknown> = {};
  for (const [name, item] of Object.entries(value)) {
    const cleaned = isSecretField(name) ? redacted : clean(item, depth + 1);
    if (cleaned !== undefined) {
      result[name] = cleaned;
    }
  }
  return result;
}

/**
 * A copy of the fields that is safe to print and store: values of secret-looking names are replaced with
 * "[redacted]" at any depth, errors become name, message and stack, long strings and lists are cut.
 */
export function redactFields(fields: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!fields) {
    return {};
  }
  return clean(fields, 0) as Record<string, unknown>;
}
