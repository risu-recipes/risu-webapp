import type { FC } from "react";
import type { PickedRecipe } from "@/pages/mealPlan/useEntryActions";
import { Button, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { slotLabel } from "@/pages/mealPlan/utils/planEntries";
import { useAddToMealPlan } from "./useAddToMealPlan";

interface AddToMealPlanSheetProps extends PickedRecipe {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export const AddToMealPlanSheet: FC<AddToMealPlanSheetProps> = ({ recipeId, serverKey, isOpen, onOpenChange }) => {
  const { t } = useTranslation("recipe");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("addToPlan.title")}>
      {isOpen && <AddToMealPlanContent picked={{ recipeId, serverKey }} onDone={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
};

const AddToMealPlanContent: FC<{ picked: PickedRecipe; onDone: () => void }> = ({ picked, onDone }) => {
  const { t } = useTranslation(["recipe", "common"]);
  const plan = useAddToMealPlan(picked);

  const handleAdd = async () => {
    if (await plan.add()) onDone();
  };

  return (
    <>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <TextField fullWidth value={plan.date} onChange={plan.setDate} isInvalid={!plan.isValid}>
          <Label>{t("addToPlan.day")}</Label>
          <Input type="date" />
        </TextField>
        {plan.error !== undefined && plan.slots.length === 0 ? (
          <SectionError message={t("addToPlan.loadFailed")} onRetry={plan.retry} variant="plain" />
        ) : (
          <ChipGroup
            selectionMode="single"
            label={t("addToPlan.slot")}
            options={plan.slots.map((slot) => ({ id: slot.id, label: slotLabel(slot) }))}
            value={plan.slotId ?? ""}
            onChange={plan.setSlotId}
          />
        )}
        {plan.occupant && <p className="hint">{t("addToPlan.replaces", { title: plan.occupant.title })}</p>}
        {plan.isShared && <p className="hint">{t("addToPlan.sharedHint")}</p>}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onDone} />
        <Button variant="primary" isDisabled={!plan.isValid || plan.slotId === null} isPending={plan.isPending} onPress={() => void handleAdd()}>
          {t("addToPlan.add")}
        </Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
