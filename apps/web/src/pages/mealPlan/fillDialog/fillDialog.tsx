import type { FC } from "react";
import type { DateRange } from "../utils/planRange";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { rangeLabel } from "../utils/planDates";

interface FillDialogProps {
  /** The days that can be filled: the view from today on; null when it is all in the past */
  range: DateRange | null;
  isPending: boolean;
  /** Answers whether it worked; the dialog closes then */
  onFill: (regenerate: boolean) => Promise<boolean>;
  onClose: () => void;
}

/** Fills the empty slots of the shown days from the rules, or starts over with the slots the rules filled. */
export const FillDialog: FC<FillDialogProps> = ({ range, isPending, onFill, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);

  const fill = async (regenerate: boolean) => {
    if (await onFill(regenerate)) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("fill.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <p>{range ? t("fill.range", { range: rangeLabel(range.from, range.to) }) : t("fill.past")}</p>
        <p className="hint">{t("fill.hint")}</p>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="ghost" onPress={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button variant="secondary" isDisabled={!range || isPending} onPress={() => void fill(true)}>
          {t("fill.regenerate")}
        </Button>
        <Button variant="primary" isDisabled={!range} isPending={isPending} onPress={() => void fill(false)}>
          {t("fill.fillEmpty")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
