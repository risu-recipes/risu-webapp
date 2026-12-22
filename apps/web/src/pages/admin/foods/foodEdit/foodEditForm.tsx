import type { AdminFood } from "@risu/shared/foods/foodApi";
import type { FoodLanguageCode, FoodNames, UsdaFood } from "@risu/shared/foods/foodData";
import type { FC, FormEvent } from "react";
import type { FoodForm } from "../utils/foodForm";
import { Button, Form, toast } from "@heroui/react";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";
import { DeleteDialog } from "../../../../components/deleteDialog/deleteDialog";
import { Notice } from "../../../../components/notice/notice";
import { SubPage } from "../../../../components/subPage/subPage";
import { hasName, usdaSource } from "../utils/foodForm";
import { DetailSections } from "./detailSections";
import { KindCard } from "./kindCard";
import { NamesCard } from "./namesCard";
import { UsdaSheet } from "./usdaSheet";
import { useFoodEditor } from "./useFoodEditor";

const FORM_ID = "food-form";
const UNDO_TIMEOUT = 6000;

interface FoodEditFormProps {
  /** Unset for a new food */
  food?: AdminFood;
  initial: FoodForm;
  language: FoodLanguageCode;
  onReplaced: (food: AdminFood) => void;
}

/** The fields of a food, with save, delete, and for built-in foods reset or restore */
export const FoodEditForm: FC<FoodEditFormProps> = ({ food, initial, language, onReplaced }) => {
  const { t } = useTranslation("foods");
  const [form, setForm] = useState(initial);
  const [nameError, setNameError] = useState<string>();
  const [dialog, setDialog] = useState<"delete" | "reset" | "usda">();
  const foodId = food?.food.id;
  const editor = useFoodEditor(foodId, { onNameTaken: () => setNameError(t("errors.nameTaken")), onReplaced });
  const update = (patch: Partial<FoodForm>) => setForm((current) => ({ ...current, ...patch }));
  const shownName = initial.names[language].name || initial.names[language === "en" ? "de" : "en"].name;
  const isBuiltIn = food !== undefined && food.status !== "own";

  // The error was about the names; once they change it may no longer hold
  const changeNames = (code: FoodLanguageCode, names: FoodNames) => {
    setNameError(undefined);
    update({ names: { ...form.names, [code]: names } });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!hasName(form)) return setNameError(t("edit.names.required"));
    setNameError(undefined);
    void editor.save(form);
  };

  const fillFromUsda = (result: UsdaFood) => {
    const previous = { nutrition: form.nutrition, source: form.source };
    update({ nutrition: { ...result.nutrition }, source: usdaSource(result.id) });
    setDialog(undefined);
    const id = toast(t("edit.nutrition.filled", { name: result.name }), {
      timeout: UNDO_TIMEOUT,
      actionProps: {
        children: t("edit.nutrition.undo"),
        variant: "ghost",
        onPress: () => {
          toast.close(id);
          update(previous);
        },
      },
    });
  };

  const footer = (
    <div className="action-footer">
      {food && !food.deleted && (
        <Button variant="danger-soft" onPress={() => setDialog("delete")}>
          <Trash2 />
          {t("edit.delete")}
        </Button>
      )}
      <Button type="submit" form={FORM_ID} variant="primary" className="flex-1" isPending={editor.isPending}>
        {t("edit.save")}
      </Button>
    </div>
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
        <NamesCard names={form.names} language={language} error={nameError} onChange={changeNames} />
        <KindCard foodId={foodId} parent={form.parent} savedParent={food?.parent ?? null} aisle={form.aisle} onChange={update} />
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
      {dialog === "usda" && <UsdaSheet initialText={form.names.en.name || form.names.de.name} onPick={fillFromUsda} onClose={() => setDialog(undefined)} />}
    </SubPage>
  );
};
