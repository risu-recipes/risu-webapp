import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import type { MoveDirection } from "../../../utils/admin/labelOrder";
import { Button, Card } from "@heroui/react";
import { ChevronDown, ChevronUp, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LabelBadge } from "../../../components/labelBadge/labelBadge";

interface LabelListProps {
  labels: Label[];
  onSelect: (label: Label) => void;
  onMove: (label: Label, direction: MoveDirection) => void;
  onNew: () => void;
}

/** Card with a row per label, in the admin's order, with buttons to move it and the one for a new label. */
export const LabelList: FC<LabelListProps> = ({ labels, onSelect, onMove, onNew }) => {
  const { t } = useTranslation("labels");
  return (
    <Card className="list-card" role="list" aria-label={t("listLabel")}>
      {labels.map((label, index) => (
        <div key={label.id} role="listitem" className="list-row py-1 pr-2 pl-1">
          <div className="flex flex-col">
            <Button isIconOnly size="sm" variant="ghost" aria-label={t("moveUp", { text: label.text })} isDisabled={index === 0} onPress={() => onMove(label, "up")}>
              <ChevronUp />
            </Button>
            <Button isIconOnly size="sm" variant="ghost" aria-label={t("moveDown", { text: label.text })} isDisabled={index === labels.length - 1} onPress={() => onMove(label, "down")}>
              <ChevronDown />
            </Button>
          </div>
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
