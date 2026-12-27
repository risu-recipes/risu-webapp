import type { UserProfile } from "@risu/shared/user";
import type { UsernameAvailability } from "@risu/shared/username";
import { request } from "./client";

export const profilePageSize = 12;

export function getUserProfile(username: string, page: number, pageSize: number, signal?: AbortSignal): Promise<UserProfile> {
  return request(`/users/by-username/${encodeURIComponent(username)}/profile`, { query: { page, pageSize }, signal });
}

/** Signed in, the own username counts as free */
export function checkUsername(username: string, signal?: AbortSignal): Promise<UsernameAvailability> {
  return request("/users/username-available", { query: { username }, signal });
}
