import type { Offer } from "./offer";
import type { FindStart } from "@/utils/whatCanICook/findParams";
import { useTranslation } from "react-i18next";

export function useOfferLabel(start: FindStart): (offer: Offer) => string {
  const { t } = useTranslation("find");
  const key = start === "foods" ? "have" : "like";
  return ({ kind, count }) => (kind === "showClosest" ? t("have.showClosest", { count }) : t(`${key}.${kind}`, { count }));
}
