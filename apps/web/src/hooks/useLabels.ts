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

/** Drops the shared list, so the next read loads the changes (after the admin edited the labels) */
export const refreshLabels = sharedLabels.refresh;

/** The labels the admin defined, alphabetically in the app language; they load again when the admin changes them. */
export function useLabels(): { labels: Label[]; isLoading: boolean } {
  const { i18n } = useTranslation();
  const { labels: version } = useLive();
  const { data, isLoading } = useAsync(sharedLabels.load, version);
  // Sorted by the app language, so a switch sorts again (umlauts)
  const labels = useMemo(() => (data ? sortLabels(data, i18n.language) : NO_LABELS), [data, i18n.language]);
  return { labels, isLoading };
}
