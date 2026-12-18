import type { Label } from "@risu/shared/label";
import { listLabels } from "../api/labels";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

/** The labels the admin defined, in their order; they load again when the admin changes them. */
export function useLabels(): { labels: Label[]; isLoading: boolean } {
  const { labels: version } = useLive();
  const { data, isLoading } = useAsync(listLabels, version);
  return { labels: data ?? [], isLoading };
}
