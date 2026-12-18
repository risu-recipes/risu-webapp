import { z } from "zod";

export const minUsernameLength = 3;
export const maxUsernameLength = 30;

/** Username of the reserved account that public recipes of deleted users move to */
export const deletedUsername = "deleted-user";

/**
 * Names nobody can take: the app's top-level paths (a username may one day sit next to them in a URL),
 * the placeholder for deleted users, and names that would look official
 */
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

/** What is wrong with a username, as a key the web translates; "" when it is fine */
export type UsernameIssue = "" | "tooShort" | "tooLong" | "invalid" | "reserved";

/** Usernames are compared and stored in lower case */
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

/** Checks the format of an already normalized username (uniqueness is the server's job) */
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

/** A username in a request body: trimmed and lower-cased, then checked */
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

/**
 * A username suggested by a person's name ("Jürgen Müller" becomes "juergen-mueller"); "" when the name has
 * nothing usable. Short ones get a "user-" prefix. It is not checked against reserved or taken names.
 */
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

/** What `GET /api/v1/users/username-available` answers */
export interface UsernameAvailability {
  /** The username as it would be stored */
  username: string;
  available: boolean;
  /** Why not; null when available */
  reason: Exclude<UsernameIssue, ""> | "taken" | null;
}

/** Query of `GET /api/v1/users/username-available` */
export const usernameAvailabilityQuerySchema = z.object({ username: z.string().max(100) });
