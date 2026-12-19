import type { InviteCheck } from "../utils/auth/authViews";
import { useCallback } from "react";
import { checkInvite } from "../api/invites";
import { useAsync } from "./useAsync";

const noInvite = () => Promise.resolve(null);

/**
 * Checks the invite of a registration link. `check` is "none" without a token; a request that
 * fails (server away) counts as invalid, since nobody can register with it then.
 */
export function useInvite(token: string | null) {
  const load = useCallback(() => (token ? checkInvite(token) : noInvite()), [token]);
  const { data, error, isLoading } = useAsync(load);
  let check: InviteCheck = "none";
  if (token) {
    check = isLoading ? "loading" : data?.valid && error === undefined ? "valid" : "invalid";
  }
  return { check, email: data?.email ?? null, invitedBy: data?.invitedBy ?? null };
}
