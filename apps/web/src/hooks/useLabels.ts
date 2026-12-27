import type { Label } from "@risu/shared/label";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { listLabels } from "../api/labels";
import { useLive } from "../contexts/liveContext";
import { sortLabels } from "../utils/recipeUtils/sortLabels";
import { sharedRequest } from "./sharedRequest";
import { useAsync } from "./useAsync";

const NO_LABELS: Label[] = [];

const sharedLabels = sharedRequest<number, Label[]>(listLabels);

export const refreshLabels = sharedLabels.refresh;

export function useLabels(): { labels: Label[]; isLoading: boolean } {
  const { i18n } = useTranslation();
  const { labels: version } = useLive();
  const { data, isLoading } = useAsync(sharedLabels.load, version);
  // Re-sorted on language switch (umlauts)
  const labels = useMemo(() => (data ? sortLabels(data, i18n.language) : NO_LABELS), [data, i18n.language]);
  return { labels, isLoading };
}
