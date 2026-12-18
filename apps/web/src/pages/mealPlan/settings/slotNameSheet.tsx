import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { maxSlotNameLength } from "@risu/shared/mealPlan";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { isSlotNameValid } from "../utils/slotList";

const FORM_ID = "slot-name-form";

interface SlotNameSheetProps {
  /** The name to start from; unset for a new slot */
  name?: string;
  isPending: boolean;
  /** Answers whether it was saved; the sheet closes then */
  onSave: (name: string) => Promise<boolean>;
  onClose: () => void;
}

/** Sheet with the name of a meal slot, to add one or rename one. */
export const SlotNameSheet: FC<SlotNameSheetProps> = ({ name, isPending, onSave, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const [text, setText] = useState(name ?? "");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending || !isSlotNameValid(text)) return;
    if (await onSave(text.trim())) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t(name === undefined ? "settings.slots.newTitle" : "settings.slots.renameTitle")}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} onSubmit={handleSubmit}>
          <TextField fullWidth autoFocus isRequired maxLength={maxSlotNameLength} value={text} onChange={setText} validate={(value) => (isSlotNameValid(value) ? null : t("settings.slots.nameRequired"))}>
            <Label>{t("settings.slots.name")}</Label>
            <Input placeholder={t("settings.slots.namePlaceholder")} />
            <FieldError />
          </TextField>
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="ghost" onPress={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>
          {t("settings.slots.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
