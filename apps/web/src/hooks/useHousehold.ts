import { getHousehold, listReceivedInvites } from "../api/household";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

/** The viewer's household (null without one, undefined while loading); it loads again when a member changed something. */
export function useHousehold() {
  const { household: live } = useLive();
  const { data, error, retry, reload } = useAsync(getHousehold, live);
  return { household: data, error, retry, reload };
}

/** The invites other people sent to the viewer; they load again when one arrives, is withdrawn or the household changes. */
export function useReceivedInvites() {
  const { householdInvites, household } = useLive();
  const { data, error, retry, reload } = useAsync(listReceivedInvites, householdInvites + household);
  return { invites: data, error, retry, reload };
}
