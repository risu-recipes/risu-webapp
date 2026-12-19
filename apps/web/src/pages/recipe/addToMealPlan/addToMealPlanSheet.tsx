import type { FC } from "react";
import { Button, Input, Label, TextField, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { slotLabel } from "../../mealPlan/utils/planEntries";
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
          <div className="flex flex-col items-start gap-2">
            <p className="hint">{t("addToPlan.loadFailed")}</p>
            <Button variant="secondary" onPress={plan.retry}>
              {t("common:actions.tryAgain")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="section-label">{t("addToPlan.slot")}</p>
            <ToggleButtonGroup
              isDetached
              aria-label={t("addToPlan.slot")}
              selectionMode="single"
              disallowEmptySelection
              className="flex-wrap justify-start"
              selectedKeys={plan.slotId ? [plan.slotId] : []}
              onSelectionChange={(keys) => plan.setSlotId(String([...keys][0] ?? plan.slotId))}
            >
              {plan.slots.map((slot) => (
                <ToggleButton key={slot.id} id={slot.id}>
                  {slotLabel(slot)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>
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
