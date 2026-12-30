import type { FC } from "react";
import type { DateRange } from "../utils/planRange";
import { buttonVariants } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { listRules } from "@/api/mealPlan";
import { AsyncButton } from "@/components/buttons/asyncButton/asyncButton";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { useAsync } from "@/hooks/useAsync";
import { rangeLabel } from "@/utils/dates/dayLabels";
import { FillWithAi } from "./fillWithAi";

interface FillDialogProps {
  /** The days to fill, none before today; null when the month shown is over */
  range: DateRange | null;
  isPending: boolean;
  /** Answers whether it worked; the dialog closes then */
  onFill: (range: DateRange, regenerate: boolean) => Promise<boolean>;
  onClose: () => void;
}

/** Without rules it leads to making one */
export const FillDialog: FC<FillDialogProps> = ({ range, isPending, onFill, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  // Without rules nothing can fill the plan; until they are known (or when they cannot be loaded) filling is offered
  const { data: rules } = useAsync(listRules);

  const fill = async (regenerate: boolean) => {
    if (range && (await onFill(range, regenerate))) onClose();
  };

  if (rules?.length === 0) {
    return (
      <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("fill.title")}>
        <ResponsiveDialog.Body className="flex flex-col gap-3">
          <p>{t("rules.empty")}</p>
          <FillWithAi />
        </ResponsiveDialog.Body>
        <ResponsiveDialog.Footer className="footer-split">
          <ResponsiveDialog.Cancel onPress={onClose} />
          <Link to="/meal-plan/rules/new" className={buttonVariants({ variant: "primary" })}>
            {t("rules.new")}
          </Link>
        </ResponsiveDialog.Footer>
      </ResponsiveDialog>
    );
  }

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("fill.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <p>{range ? t("fill.range", { range: rangeLabel(range.from, range.to) }) : t("fill.past")}</p>
        <p className="hint">{t("fill.hint")}</p>
        <FillWithAi />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-main-below">
        <ResponsiveDialog.Cancel onPress={onClose} />
        <AsyncButton variant="secondary" isDisabled={!range || isPending} onPress={() => fill(true)}>
          {t("fill.regenerate")}
        </AsyncButton>
        <AsyncButton variant="primary" isDisabled={!range || isPending} onPress={() => fill(false)}>
          {t("fill.fillEmpty")}
        </AsyncButton>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
