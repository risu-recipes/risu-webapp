import type { InviteState } from "@/utils/auth/authViews";
import { useCallback } from "react";
import { checkInvite } from "@/api/invites";
import { useAsync } from "@/hooks/useAsync";

const noInvite = () => Promise.resolve(null);

/** `check` is "none" without a token; a failed request (server away) counts as invalid */
export function useInvite(token: string | null) {
  const load = useCallback(() => (token ? checkInvite(token) : noInvite()), [token]);
  const { data, error, isLoading } = useAsync(load);
  let check: InviteState = "none";
  if (token) {
    check = isLoading ? "loading" : data?.valid && error === undefined ? "valid" : "invalid";
  }
  return { check, email: data?.email ?? null, invitedBy: data?.invitedBy ?? null };
}
