import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { EditList } from "../../../components/editList/editList";
import { labelVisual } from "../../../utils/recipeUtils/labelVisual";

interface LabelListProps {
  labels: Label[];
  onSelect: (label: Label) => void;
  onNew: () => void;
}

/** Card with a row per label, alphabetically (its icon in its colour, without a tile, and its text), and the button for a new one. */
export const LabelList: FC<LabelListProps> = ({ labels, onSelect, onNew }) => {
  const { t } = useTranslation("labels");
  const items = labels.map((label) => {
    const visual = labelVisual(label.icon);
    return {
      id: label.id,
      name: label.text,
      icon: (
        <span className="list-icon" data-tint={label.color} aria-hidden>
          <visual.icon />
        </span>
      ),
      editLabel: t("edit", { text: label.text }),
    };
  });
  return (
    <EditList
      label={t("listLabel")}
      items={items}
      onSelect={(id) => {
        const label = labels.find((entry) => entry.id === id);
        if (label) onSelect(label);
      }}
      newLabel={t("newLabel")}
      onNew={onNew}
    />
  );
};
