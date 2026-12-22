import type { PublicUser } from "@risu/shared/user";
import { isApiRequestError, request } from "./client";
import { downloadFile } from "./download";

/** The signed-in user, or null without a session */
export async function getMe(): Promise<PublicUser | null> {
  try {
    return (await request<{ user: PublicUser }>("/me")).user;
  } catch (error) {
    if (isApiRequestError(error) && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export type Preferences = Partial<Pick<PublicUser, "units" | "theme" | "showNutrition" | "locale" | "timezone">>;

export async function updatePreferences(patch: Preferences): Promise<PublicUser> {
  return (await request<{ user: PublicUser }>("/me/preferences", { method: "PATCH", body: patch })).user;
}

export async function updateProfile(patch: { displayName?: string; bio?: string; username?: string }): Promise<PublicUser> {
  return (await request<{ user: PublicUser }>("/me/profile", { method: "PATCH", body: patch })).user;
}

/** Replaces the avatar; the answer is its new URL */
export async function uploadAvatar(image: Blob): Promise<string> {
  return (await request<{ image: string }>("/me/avatar", { method: "PUT", body: image })).image;
}

export async function removeAvatar(): Promise<void> {
  await request("/me/avatar", { method: "DELETE" });
}

/** Adds a password to an account that signs in through a provider only */
export async function setPassword(newPassword: string): Promise<void> {
  await request("/me/password", { method: "POST", body: { newPassword } });
}

/** Deletes the signed-in account; `password` proves it for an account that has one */
export async function deleteAccount(password?: string): Promise<void> {
  await request("/me/delete", { method: "POST", body: password ? { password } : {} });
}

/** Saves everything the signed-in user owns as one zip (export.json and the pictures) */
export function exportMyData(): Promise<void> {
  return downloadFile("/me/export", "risu-export.zip");
}
