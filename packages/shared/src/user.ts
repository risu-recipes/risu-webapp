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

/** False for visitors. Suspension is checked separately. */
export function isAdmin(user: { role?: string | null } | null): boolean {
  return user?.role === "admin";
}

/** For every place a password is set */
export const minPasswordLength = 8;
export const maxPasswordLength = 128;
export const passwordSchema = z.string().min(minPasswordLength).max(maxPasswordLength);

/** After trimming */
export const maxDisplayNameLength = 50;

/** Password-less accounts send none and need a recent sign-in */
export const deleteAccountSchema = z.strictObject({ password: z.string().max(maxPasswordLength).optional() });

/** For provider-only accounts */
export const setPasswordSchema = z.strictObject({ newPassword: passwordSchema });

/** Reserved account for deleted users' public recipes; no profile */
export const deletedUserId = "deleted-user";
/** Also kept in others' data; web translates it */
export const deletedUserName = "Deleted user";

export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

/** `week` starts today, `month` is a calendar */
export const planViews = ["week", "month"] as const;
export type PlanView = (typeof planViews)[number];

/** Values of `locale` */
export const locales = ["en", "de"] as const;
export type AppLocale = (typeof locales)[number];

/** IANA zone known to the runtime */
export function isTimeZone(value: string): boolean {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone.length > 0;
  } catch {
    return false;
  }
}

/** Canonical spelling to store (input is case-insensitive); null for unknown or bare offsets */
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

/** Only changes; `null` unsets locale or timezone */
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

/** Display name, name, username, then email. Used everywhere in API and web. */
export function shownName(user: { displayName?: string | null; name?: string | null; username?: string | null; email?: string | null }): string {
  return user.displayName?.trim() || user.name?.trim() || user.username || user.email || "";
}

/** After trimming */
export const maxBioLength = 300;

/** Empty clears; a new username breaks old links */
export const profileSchema = z
  .strictObject({
    displayName: z.string().trim().max(maxDisplayNameLength).transform((value) => value || null),
    bio: z.string().trim().max(maxBioLength).transform((value) => value || null),
    username: usernameSchema,
  })
  .partial()
  .refine(...atLeastOneField);

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  /** Unique, lower case */
  username: string;
  displayName: string | null;
  bio: string | null;
  locale: string | null;
  timezone: string | null;
  units: UnitSystem;
  theme: Theme;
  showNutrition: boolean;
  planView: PlanView;
  image: string | null;
  role: UserRole;
  /** By sign-up link or login provider */
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
}

export const profileQuerySchema = recipeListQuerySchema.pick({ sort: true, page: true, pageSize: true });

/** Only what the person made public */
export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  /** Login provider pictures are never passed on */
  avatarUrl: string | null;
  bio: string | null;
  /** ISO, account creation */
  memberSince: string;
  publicRecipeCount: number;
  recipes: Page<RecipeSummary>;
}
