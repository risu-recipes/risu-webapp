import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LabelBadge } from "../../../components/labelBadge/labelBadge";

interface LabelListProps {
  labels: Label[];
  onSelect: (label: Label) => void;
  onNew: () => void;
}

/** Card with a row per label, alphabetically, and the button for a new label. */
export const LabelList: FC<LabelListProps> = ({ labels, onSelect, onNew }) => {
  const { t } = useTranslation("labels");
  return (
    <Card className="list-card" role="list" aria-label={t("listLabel")}>
      {labels.map((label) => (
        <div key={label.id} role="listitem" className="list-row py-1 pr-2 pl-1">
          <Button variant="ghost" className="min-w-0 flex-1 justify-between" aria-label={t("edit", { text: label.text })} onPress={() => onSelect(label)}>
            <LabelBadge label={label} />
            <Pencil aria-hidden />
          </Button>
        </div>
      ))}
      <div className="p-2">
        <Button fullWidth variant="secondary" onPress={onNew}>
          <Plus />
          {t("newLabel")}
        </Button>
      </div>
    </Card>
  );
};
