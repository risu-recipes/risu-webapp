import { z } from "zod";

export const minUsernameLength = 3;
export const maxUsernameLength = 30;

/** Reserved for deleted users' public recipes */
export const deletedUsername = "deleted-user";

/** Top-level paths (may share URLs), deleted-user placeholder, official-looking names */
export const reservedUsernames: readonly string[] = [
  "add-recipe",
  "admin",
  "administrator",
  "api",
  "assets",
  "auth",
  "calendar",
  "categories",
  "collections",
  deletedUsername,
  "discover",
  "edit",
  "forgot-password",
  "health",
  "help",
  "household",
  "invite",
  "login",
  "logout",
  "mcp",
  "me",
  "meal-plan",
  "moderator",
  "notifications",
  "null",
  "openapi",
  "recipe",
  "recipes",
  "register",
  "reset-password",
  "root",
  "s",
  "settings",
  "setup",
  "shared",
  "shopping-list",
  "support",
  "system",
  "u",
  "undefined",
  "users",
];

/** Translation key; "" = fine */
export type UsernameIssue = "" | "tooShort" | "tooLong" | "invalid" | "reserved";

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

/** Format of a normalized name; uniqueness is the server's job */
export function usernameIssue(username: string): UsernameIssue {
  if (username.length < minUsernameLength) return "tooShort";
  if (username.length > maxUsernameLength) return "tooLong";
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(username)) return "invalid";
  return reservedUsernames.includes(username) ? "reserved" : "";
}

const issueMessages: Record<Exclude<UsernameIssue, "">, string> = {
  tooShort: `Use at least ${minUsernameLength} characters`,
  tooLong: `Use at most ${maxUsernameLength} characters`,
  invalid: "Use lowercase letters, digits, _ and -, starting with a letter or digit",
  reserved: "This username is reserved",
};

/** Trimmed, lower-cased, checked */
export const usernameSchema = z
  .string()
  .max(100)
  .transform(normalizeUsername)
  .superRefine((value, ctx) => {
    const issue = usernameIssue(value);
    if (issue) ctx.addIssue({ code: "custom", message: issueMessages[issue] });
  });

// Letters whose usual spelling without the mark is not the bare letter (German first)
const spelledOut: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d" };

function trimSeparators(value: string): string {
  return value.replace(/^[-_]+|[-_]+$/g, "");
}

/** "Jürgen Müller" -> "juergen-mueller"; "" if nothing usable; short get "user-". Reserved and taken not checked. */
export function usernameFromName(name: string): string {
  const slug = trimSeparators(
    name
      .toLowerCase()
      .replace(/[äöüßæœøłđ]/g, (letter) => spelledOut[letter] ?? letter)
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9_]+/g, "-")
  );
  const cut = trimSeparators(slug.slice(0, maxUsernameLength));
  if (cut.length === 0) return "";
  return cut.length < minUsernameLength ? `user-${cut}` : cut;
}

export interface UsernameAvailability {
  /** As stored */
  username: string;
  available: boolean;
  /** Null when available */
  reason: Exclude<UsernameIssue, ""> | "taken" | null;
}

export const usernameAvailabilityQuerySchema = z.object({ username: z.string().max(100) });
