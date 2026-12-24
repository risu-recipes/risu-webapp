import type { FindStart } from "./findParams";
import type { Offer } from "./offer";
import { useTranslation } from "react-i18next";
import { useOfferLabel } from "./useOfferLabel";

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
export function useButtonLabel(start: FindStart, picked: number | undefined, { offer, isCurrent, error }: Search): { label: string; canShow: boolean; announcement: string } {
  const { t } = useTranslation("find");
  const labelOf = useOfferLabel(start);
  const key = start === "foods" ? "have" : "like";
  if (picked === 0) return { label: t(`${key}.pickOne`), canShow: false, announcement: "" };
  // The results say what went wrong and offer to try again
  if (error !== undefined) return { label: t(`${key}.show`), canShow: true, announcement: "" };
  if (offer === undefined || picked === undefined) return { label: t(`${key}.show`), canShow: false, announcement: "" };
  const label = offer ? labelOf(offer) : t(`${key}.nothing`);
  return { label, canShow: offer !== null, announcement: isCurrent ? label : "" };
}
