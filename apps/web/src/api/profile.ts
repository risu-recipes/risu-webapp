import type { UserProfile } from "@risu/shared/user";
import type { UsernameAvailability } from "@risu/shared/username";
import { isApiRequestError, request } from "./client";

export const profilePageSize = 12;

/** The public profile of a user by username; `page` is one page of their public recipes */
export function getUserProfile(username: string, page = 1, signal?: AbortSignal): Promise<UserProfile> {
  return request(`/users/by-username/${encodeURIComponent(username)}/profile`, { query: { page, pageSize: profilePageSize }, signal });
}

/** The same by user id, for profile links from before usernames */
export function getUserProfileById(id: string, signal?: AbortSignal): Promise<UserProfile> {
  return request(`/users/${encodeURIComponent(id)}/profile`, { query: { page: 1, pageSize: profilePageSize }, signal });
}

/**
 * The first page of a profile for the part after `/u/`: a username (any case), or the user id that profile links
 * had before usernames. The caller sends the browser on when `username` differs from what it asked for.
 */
export async function findUserProfile(usernameOrId: string, signal?: AbortSignal): Promise<UserProfile> {
  try {
    return await getUserProfile(usernameOrId, 1, signal);
  } catch (error) {
    if (!isApiRequestError(error) || error.status !== 404) throw error;
    return getUserProfileById(usernameOrId, signal).catch(() => Promise.reject(error));
  }
}

/** Whether a username is free; signed in, the own one counts as free */
export function checkUsername(username: string, signal?: AbortSignal): Promise<UsernameAvailability> {
  return request("/users/username-available", { query: { username }, signal });
}
