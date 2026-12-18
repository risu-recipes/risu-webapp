import { useState } from "react";
import { getHousehold, listReceivedInvites } from "../../../api/household";
import { useLive } from "../../../contexts/liveContext";
import { useAsync } from "../../../hooks/useAsync";

/** The viewer's household (null without one, undefined while loading); it loads again when a member changed something. */
export function useHousehold() {
  const { household: live } = useLive();
  const [version, setVersion] = useState(0);
  const { data, error, retry } = useAsync(getHousehold, live + version);
  return { household: data, error, retry, reload: () => setVersion((count) => count + 1) };
}

/** The invites other people sent to the viewer; they load again when one arrives, is withdrawn or the household changes. */
export function useReceivedInvites() {
  const { householdInvites, household } = useLive();
  const [version, setVersion] = useState(0);
  const { data, error, retry } = useAsync(listReceivedInvites, householdInvites + household + version);
  return { invites: data, error, retry, reload: () => setVersion((count) => count + 1) };
}
