import type { MergedLine } from "@risu/shared/shopping";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ManualLineRow } from "./manualLineRow";

interface ManualSectionProps {
  lines: MergedLine[];
  onToggle: (itemIds: string[], checked: boolean) => void;
  /** Opens the sheet of an item */
  onEdit: (line: MergedLine) => void;
}

/** The items typed in by hand, in a group of their own. */
export const ManualSection: FC<ManualSectionProps> = ({ lines, onToggle, onEdit }) => {
  const { t } = useTranslation("shopping");
  return (
    <section className="flex flex-col gap-2">
      <p className="section-label px-1">{t("manual.title")}</p>
      <Card className="list-card">
        {lines.map((line) => (
          <ManualLineRow key={line.key} line={line} onToggle={onToggle} onEdit={onEdit} />
        ))}
      </Card>
    </section>
  );
};
