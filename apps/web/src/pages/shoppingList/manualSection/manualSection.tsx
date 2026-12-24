import type { MergedLine } from "@risu/shared/shoppingMerge";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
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
    <Section label={t("manual.title")}>
      <Card className="list-card">
        {lines.map((line) => (
          <ManualLineRow key={line.key} line={line} onToggle={onToggle} onEdit={onEdit} />
        ))}
      </Card>
    </Section>
  );
};
