import { getHousehold, listReceivedInvites } from "../api/household";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

/** Null without one, undefined while loading */
export function useHousehold() {
  const { household: live } = useLive();
  const { data, error, retry, reload } = useAsync(getHousehold, live);
  return { household: data, error, retry, reload };
}

export function useReceivedInvites() {
  const { householdInvites, household } = useLive();
  const { data, error, retry, reload } = useAsync(listReceivedInvites, householdInvites + household);
  return { invites: data, error, retry, reload };
}
