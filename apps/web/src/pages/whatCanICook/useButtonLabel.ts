import type { Offer } from "./offer";
import type { FindStart } from "@/utils/whatCanICook/findParams";
import { useTranslation } from "react-i18next";
import { useOfferLabel } from "./useOfferLabel";

export interface FindButton {
  /** The count, or why there is nothing to show */
  label: string;
  canShow: boolean;
  /** The recipes for the picks are being counted */
  isLoading: boolean;
  /** The count as screen readers hear it once it is known, empty until then */
  announcement: string;
}

interface Search {
  /** Undefined while the first search runs, null when there is nothing to show */
  offer: Offer | null | undefined;
  isCurrent: boolean;
  error: unknown;
}

/**
 * What the picker's button says: the count, or what is missing for one. It stays on the last count while a new one loads.
 * `picked` is undefined while it is not known what is picked.
 */
export function useButtonLabel(start: FindStart, picked: number | undefined, { offer, isCurrent, error }: Search): FindButton {
  const { t } = useTranslation("find");
  const labelOf = useOfferLabel(start);
  const key = start === "foods" ? "have" : "like";
  if (picked === 0) return { label: t(`${key}.pickOne`), canShow: false, isLoading: false, announcement: "" };
  // The results say what went wrong and offer to try again
  if (error !== undefined) return { label: t(`${key}.show`), canShow: true, isLoading: false, announcement: "" };
  if (offer === undefined || picked === undefined) return { label: t(`${key}.show`), canShow: false, isLoading: true, announcement: "" };
  const label = offer ? labelOf(offer) : t(`${key}.nothing`);
  return { label, canShow: offer !== null, isLoading: !isCurrent, announcement: isCurrent ? label : "" };
}
