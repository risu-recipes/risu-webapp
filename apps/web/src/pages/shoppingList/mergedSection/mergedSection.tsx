import type { MergedLine } from "@risu/shared/shopping";
import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { amountText } from "../utils/amountText";
import { lineRecipeTitles } from "../utils/shoppingSections";

interface MergedSectionProps {
  lines: MergedLine[];
  system: UnitSystem;
  onToggle: (itemIds: string[], checked: boolean) => void;
}

/** One line per ingredient, with the recipes it comes from when it adds up several. */
export const MergedSection: FC<MergedSectionProps> = ({ lines, system, onToggle }) => {
  const { t } = useTranslation("shopping");
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 px-1">
        <p className="section-label flex-1">{t("merged.title")}</p>
        <span className="hint">{lines.length}</span>
      </div>
      <Card className="list-card">
        {lines.map((line) => {
          const titles = lineRecipeTitles(line);
          return (
            <ShoppingRow
              key={line.key}
              name={line.name}
              amount={amountText(line, system)}
              note={line.itemIds.length > 1 ? t("merged.from", { count: titles.length, titles: titles.join(", ") }) : undefined}
              isChecked={false}
              onToggle={(checked) => onToggle(line.itemIds, checked)}
            />
          );
        })}
      </Card>
    </section>
  );
};
