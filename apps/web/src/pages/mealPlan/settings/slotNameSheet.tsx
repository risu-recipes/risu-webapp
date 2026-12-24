import type { FC, FormEvent } from "react";
import { Button, Card, FieldError, Form, Input, Label, ListBox, TextField } from "@heroui/react";
import { maxSlotNameLength } from "@risu/shared/mealPlan";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { isSlotNameValid } from "../utils/slotList";

const FORM_ID = "slot-name-form";

interface SlotNameSheetProps {
  /** The name to start from; unset for a new slot */
  name?: string;
  isPending: boolean;
  /** Shows a red row that removes the slot; the last slot of a plan has it disabled */
  onRemove?: () => void;
  canRemove?: boolean;
  /** Answers whether it was saved; the sheet closes then */
  onSave: (name: string) => Promise<boolean>;
  onClose: () => void;
}

/** Sheet with the name of a meal slot, to add one or rename one; an existing one can be removed from here. */
export const SlotNameSheet: FC<SlotNameSheetProps> = ({ name, isPending, onRemove, canRemove = true, onSave, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const [text, setText] = useState(name ?? "");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isPending || !isSlotNameValid(text)) return;
    if (await onSave(text.trim())) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t(name === undefined ? "settings.slots.newTitle" : "settings.slots.editTitle")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <Form id={FORM_ID} onSubmit={handleSubmit}>
          <TextField fullWidth autoFocus isRequired maxLength={maxSlotNameLength} value={text} onChange={setText} validate={(value) => (isSlotNameValid(value) ? null : t("settings.slots.nameRequired"))}>
            <Label>{t("settings.slots.name")}</Label>
            <Input placeholder={t("settings.slots.namePlaceholder")} />
            <FieldError />
          </TextField>
        </Form>
        {onRemove && (
          <Card className="list-card">
            <ListBox aria-label={t("settings.slots.remove")}>
              <SettingsRow id="remove" variant="danger" icon={<Trash2 />} title={t("settings.slots.remove")} isDisabled={!canRemove} onPress={onRemove} />
            </ListBox>
          </Card>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>
          {t("settings.slots.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
