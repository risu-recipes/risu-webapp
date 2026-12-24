import type { FC, ReactNode } from "react";
import type { Tick } from "./tickState";
import { Checkbox } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface TickRowProps {
  name: string;
  icon?: ReactNode;
  tick: Tick;
  /** How many of the recipes have it, out of how many */
  holding: number;
  total: number;
  onTap: () => void;
}

/** A category, label or collection: ticked when all recipes have it, a dash when only some do, and how many at the end. */
export const TickRow: FC<TickRowProps> = ({ name, icon, tick, holding, total, onTap }) => {
  const { t } = useTranslation("selection");
  const share = tick === "some" ? t("sheet.some", { holding, total }) : total === 2 ? t("sheet.both") : t("sheet.all", { total });
  return (
    <Checkbox className="checkbox--option" isSelected={tick === "all"} isIndeterminate={tick === "some"} onChange={onTap}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        {icon}
        <span className="row-title min-w-0 flex-1 truncate">{name}</span>
        {tick !== "none" && total > 1 && <span className="row-value shrink-0">{share}</span>}
      </Checkbox.Content>
    </Checkbox>
  );
};
