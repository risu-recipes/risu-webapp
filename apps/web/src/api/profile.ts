import type { UserProfile } from "@risu/shared/user";
import type { UsernameAvailability } from "@risu/shared/username";
import { request } from "./client";

export const profilePageSize = 12;

/** The public profile of a user by username; `page` is one page of `pageSize` of their public recipes */
export function getUserProfile(username: string, page: number, pageSize: number, signal?: AbortSignal): Promise<UserProfile> {
  return request(`/users/by-username/${encodeURIComponent(username)}/profile`, { query: { page, pageSize }, signal });
}

/** Whether a username is free; signed in, the own one counts as free */
export function checkUsername(username: string, signal?: AbortSignal): Promise<UsernameAvailability> {
  return request("/users/username-available", { query: { username }, signal });
}
