import type { AdminFood } from "@risu/shared/foods/foodApi";
import type { UsdaFood } from "@risu/shared/foods/foodData";
import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { FC, FormEvent } from "react";
import type { FoodForm } from "../utils/foodForm";
import { Button, Form } from "@heroui/react";
import { fallbackFoodLanguage } from "@risu/shared/foods/foodLanguage";
import { foodNameIn } from "@risu/shared/foods/search";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { Notice } from "@/components/states/notice/notice";
import { useFormGuard } from "@/hooks/useFormGuard";
import { undoToast } from "@/utils/undoToast";
import { toFoodInput, usdaSource } from "../utils/foodForm";
import { hasName } from "../utils/foodNamesForm";
import { DetailSections } from "./detailSections";
import { KindCard } from "./kindCard";
import { NamesCard } from "./namesCard";
import { UsdaSheet } from "./usdaSheet";
import { useFoodEditor } from "./useFoodEditor";
import { useFoodNames } from "./useFoodNames";

const FORM_ID = "food-form";

interface FoodEditFormProps {
  food?: AdminFood;
  initial: FoodForm;
  language: FoodLanguageCode;
  newIn?: FoodLanguageCode;
  onReplaced: (food: AdminFood) => void;
}

export const FoodEditForm: FC<FoodEditFormProps> = ({ food, initial, language, newIn, onReplaced }) => {
  const { t } = useTranslation("foods");
  const [form, setForm] = useState(initial);
  const [dialog, setDialog] = useState<"delete" | "reset" | "usda">();
  const foodId = food?.food.id;
  const update = (patch: Partial<FoodForm>) => setForm((current) => ({ ...current, ...patch }));
  const names = useFoodNames({ names: form.names, language, inlineLanguage: newIn, onChange: (next) => update({ names: next }) });
  // Compared as sent, so an empty weight row is no change
  const [start] = useState(() => JSON.stringify(toFoodInput(initial)));
  const guard = useFormGuard(JSON.stringify(toFoodInput(form)) !== start);
  const editor = useFoodEditor(foodId, { onNameTaken: names.showTaken, onReplaced, beforeLeaving: guard.allowLeaving });
  const shownName = food ? foodNameIn(food.food, language) : "";
  const isBuiltIn = food !== undefined && food.status !== "own";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (names.check()) void editor.save(form);
  };

  const fillFromUsda = (result: UsdaFood) => {
    const previous = { nutrition: form.nutrition, source: form.source };
    update({ nutrition: { ...result.nutrition }, source: usdaSource(result.id) });
    setDialog(undefined);
    undoToast(t("edit.nutrition.filled", { name: result.name }), () => update(previous));
  };

  const footer = (
    <ActionFooter>
      {food && !food.deleted && (
        <Button variant="danger-soft" onPress={() => setDialog("delete")}>
          <Trash2 />
          {t("edit.delete")}
        </Button>
      )}
      <Button type="submit" form={FORM_ID} variant="primary" className="flex-1" isPending={editor.isPending}>
        {t("edit.save")}
      </Button>
    </ActionFooter>
  );

  return (
    <SubPage pageFooter={false} title={food ? shownName : t("edit.newTitle")} backTo="/admin/foods" footer={footer}>
      {food?.deleted && (
        <div className="flex flex-col gap-2">
          <Notice status="warning">{t("edit.deletedNotice")}</Notice>
          <Button variant="secondary" className="self-start" isPending={editor.isPending} onPress={() => void editor.restore()}>
            <RotateCcw />
            {t("edit.restore")}
          </Button>
        </div>
      )}
      {isBuiltIn && !food.deleted && (
        <div className="flex flex-col gap-2">
          <Notice>{t("edit.builtInNotice")}</Notice>
          {food.status === "changed" && (
            <Button variant="secondary" className="self-start" onPress={() => setDialog("reset")}>
              <RotateCcw />
              {t("edit.reset")}
            </Button>
          )}
        </div>
      )}
      <Form id={FORM_ID} className="flex flex-col gap-6" validationBehavior="aria" onSubmit={handleSubmit}>
        <NamesCard editor={names} language={language} />
        <KindCard
          foodId={foodId}
          foodName={hasName(form.names) ? foodNameIn(form, language) : undefined}
          parent={form.parent}
          savedParent={food?.parent ?? null}
          aisle={form.aisle}
          contains={form.contains}
          builtInContents={food?.builtIn?.contains ?? null}
          onChange={update}
        />
        <DetailSections form={form} onChange={update} onFillFromUsda={() => setDialog("usda")} />
      </Form>
      <DeleteDialog isOpen={dialog === "delete"} onClose={() => setDialog(undefined)} onDelete={editor.remove} title={t("edit.deleteTitle", { name: shownName })} description={t(isBuiltIn ? "edit.deleteBuiltIn" : "edit.deleteOwn")} />
      <ConfirmDialog
        isOpen={dialog === "reset"}
        onClose={() => setDialog(undefined)}
        title={t("edit.resetTitle", { name: shownName })}
        confirmLabel={t("edit.reset")}
        status="warning"
        confirmVariant="primary"
        isPending={editor.isPending}
        onConfirm={async () => {
          await editor.reset();
          setDialog(undefined);
        }}
      >
        <p>{t("edit.resetDescription")}</p>
      </ConfirmDialog>
      <LeaveDialog guard={guard} />
      {dialog === "usda" && <UsdaSheet initialText={hasName(form.names) ? foodNameIn(form, fallbackFoodLanguage) : ""} onPick={fillFromUsda} onClose={() => setDialog(undefined)} />}
    </SubPage>
  );
};
