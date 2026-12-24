import type { HaveStatus } from "@risu/shared/foods/pantry";
import type { FC } from "react";
import { Check, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { aisleIcons } from "../../../utils/foods/aisleIcons";

const icons = { have: Check, staple: aisleIcons.pantry, missing: Plus } as const;

/** The circle at the start of an ingredient row: you have it, it is one of the pantry basics, or it is missing */
export const HaveMarker: FC<{ status: Exclude<HaveStatus, "neutral"> }> = ({ status }) => {
  const { t } = useTranslation("recipe");
  const Icon = icons[status];
  const label = { have: t("have.statusHave"), staple: t("have.statusStaple"), missing: t("have.statusMissing") }[status];
  return (
    <span role="img" aria-label={label} className="have-marker" data-status={status}>
      <Icon aria-hidden />
    </span>
  );
};
