import type { ReceivedHouseholdInvite } from "@risu/shared/household";
import { useCallback } from "react";
import { isApiRequestError } from "../../api/client";
import { lookupInvite } from "../../api/household";
import { useAsync } from "../../hooks/useAsync";

export type InviteLookup =
  | { status: "loading" } |
  { status: "invalid" } |
  /** The invite is for the user's email address, which they have not confirmed yet */
  { status: "unverified" } |
  { status: "error"; retry: () => void } |
  { status: "ready"; invite: ReceivedHouseholdInvite };

/** What the invite link leads to. A link that is unknown, used, expired or for someone else is "invalid" (the server answers 404 for all of them). */
export function useInviteLookup(token: string): InviteLookup {
  const load = useCallback(() => (token ? lookupInvite(token) : Promise.resolve(null)), [token]);
  const { data, error, isLoading, retry } = useAsync(load);
  if (isLoading) return { status: "loading" };
  if (isApiRequestError(error) && error.code === "email_not_verified") return { status: "unverified" };
  if (error !== undefined) return isApiRequestError(error) && error.status === 404 ? { status: "invalid" } : { status: "error", retry };
  return data ? { status: "ready", invite: data } : { status: "invalid" };
}
