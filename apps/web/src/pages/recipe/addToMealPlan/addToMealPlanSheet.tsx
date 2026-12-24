import type { FC } from "react";
import { Button, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { slotLabel } from "@/pages/mealPlan/utils/planEntries";
import { useAddToMealPlan } from "./useAddToMealPlan";

interface AddToMealPlanSheetProps {
  recipeId: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** Sheet from the recipe's menu: pick a day and a slot and the recipe goes into the meal plan there. */
export const AddToMealPlanSheet: FC<AddToMealPlanSheetProps> = ({ recipeId, isOpen, onOpenChange }) => {
  const { t } = useTranslation("recipe");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("addToPlan.title")}>
      {isOpen && <AddToMealPlanContent recipeId={recipeId} onDone={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
};

const AddToMealPlanContent: FC<{ recipeId: string; onDone: () => void }> = ({ recipeId, onDone }) => {
  const { t } = useTranslation(["recipe", "common"]);
  const plan = useAddToMealPlan(recipeId);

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
