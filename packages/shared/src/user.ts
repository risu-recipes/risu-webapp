import type { Page } from "./page";
import type { RecipeSummary } from "./recipe";
import type { UnitSystem } from "./units";
import { z } from "zod";
import { recipeListQuerySchema } from "./recipe";
import { atLeastOneField } from "./schemaParts";
import { unitSystems } from "./units";
import { usernameSchema } from "./username";

export const userRoles = ["admin", "user"] as const;
export type UserRole = (typeof userRoles)[number];

/** Whether someone may use the admin pages and routes; false for a visitor. Suspensions are checked apart */
export function isAdmin(user: { role?: string | null } | null): boolean {
  return user?.role === "admin";
}

/** Password length, for every place a password is set (sign-up, setup, reset, the reset-admin CLI) */
export const minPasswordLength = 8;
export const maxPasswordLength = 128;
export const passwordSchema = z.string().min(minPasswordLength).max(maxPasswordLength);

/** Longest name a person can show to others, counted after trimming */
export const maxDisplayNameLength = 50;

/** Body of `POST /api/v1/me/delete`; an account without a password sends none and needs a recent sign-in instead */
export const deleteAccountSchema = z.strictObject({ password: z.string().max(maxPasswordLength).optional() });

/** Body of `POST /api/v1/me/password`, for an account that signs in through a provider only */
export const setPasswordSchema = z.strictObject({ newPassword: passwordSchema });

/** Id of the reserved account that public recipes of deleted users move to; it has no profile */
export const deletedUserId = "deleted-user";
/** Its name, also in what other people kept of a deleted user (saved entries, copies, reports); the web shows it translated */
export const deletedUserName = "Deleted user";

export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

/** How the meal plan shows: the days from today on, week by week, or a month as a calendar */
export const planViews = ["week", "month"] as const;
export type PlanView = (typeof planViews)[number];

/** Languages of the app, as stored in `locale` */
export const locales = ["en", "de"] as const;
export type AppLocale = (typeof locales)[number];

/** Whether `value` is an IANA time zone name the runtime knows */
export function isTimeZone(value: string): boolean {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone.length > 0;
  } catch {
    return false;
  }
}

/**
 * The name of a time zone as the runtime spells it ("europe/berlin" is "Europe/Berlin"), which is the one to store:
 * the runtime takes any mix of upper and lower case. Null for an unknown zone and for a bare offset ("+01:00").
 */
export function timeZoneName(value: string): string | null {
  if (/^[+-]/.test(value)) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Body of `PATCH /api/v1/me/preferences`; send only what changes. `null` resets locale and timezone to "not set" */
export const preferencesSchema = z
  .strictObject({
    units: z.enum(unitSystems),
    theme: z.enum(themes),
    showNutrition: z.boolean(),
    planView: z.enum(planViews),
    locale: z.enum(locales).nullable(),
    timezone: z
      .string()
      .max(64)
      .refine((value) => timeZoneName(value) !== null, "Unknown time zone")
      .nullable(),
  })
  .partial()
  .refine(...atLeastOneField);

/**
 * What a person is called on screen: the display name when they set one, else the account name, else the username
 * (or the email where the caller has it). Everything that names a person in the API and the web app uses this.
 */
export function shownName(user: { displayName?: string | null; name?: string | null; username?: string | null; email?: string | null }): string {
  return user.displayName?.trim() || user.name?.trim() || user.username || user.email || "";
}

/** Longest bio on a public profile, counted after trimming */
export const maxBioLength = 300;

/** Body of `PATCH /api/v1/me/profile`. An empty text clears the field; a new username frees the old one, and links to it stop working */
export const profileSchema = z
  .strictObject({
    displayName: z.string().trim().max(maxDisplayNameLength).transform((value) => value || null),
    bio: z.string().trim().max(maxBioLength).transform((value) => value || null),
    username: usernameSchema,
  })
  .partial()
  .refine(...atLeastOneField);

/** What `GET /api/v1/me` returns: the signed-in user's own profile */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  /** Unique, lower case; the profile is at `/u/:username` */
  username: string;
  displayName: string | null;
  bio: string | null;
  locale: string | null;
  timezone: string | null;
  units: UnitSystem;
  theme: Theme;
  /** Whether recipe pages show the nutrition estimate to this user */
  showNutrition: boolean;
  /** How the meal plan page was last shown */
  planView: PlanView;
  image: string | null;
  role: UserRole;
  /** Whether the address was confirmed (by the link in the sign-up mail, or by the login provider) */
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
}

/** Query of `GET /api/v1/users/:id/profile` and `GET /api/v1/users/by-username/:username/profile`: which page of the public recipes */
export const profileQuerySchema = recipeListQuerySchema.pick({ sort: true, page: true, pageSize: true });

/** What the profile endpoints return; only what the person chose to make public */
export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  /** Only avatars this server serves; a picture from a login provider is never passed on */
  avatarUrl: string | null;
  bio: string | null;
  /** ISO time the account was created */
  memberSince: string;
  publicRecipeCount: number;
  recipes: Page<RecipeSummary>;
}
