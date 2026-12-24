import type { FC, FormEvent } from "react";
import type { ManualItemInput } from "@/api/shoppingList";
import { Button, Card, Form, Input, Label, ListBox, TextField } from "@heroui/react";
import { recipeLimits } from "@risu/shared/recipe";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { manualItemChange, manualItemText } from "../utils/manualItemText";

const FORM_ID = "edit-item-form";

interface EditItemSheetProps {
  item: ManualItemInput;
  /** Answers whether the change was saved; the sheet closes only then */
  onSave: (item: ManualItemInput) => Promise<boolean>;
  onRemove: () => void;
  onClose: () => void;
}

/** Sheet of an item typed in by hand: the same text as when adding it ("2 l Milk"), and the red row that removes it. */
export const EditItemSheet: FC<EditItemSheetProps> = ({ item, onSave, onRemove, onClose }) => {
  const { t } = useTranslation(["shopping", "common"]);
  const [text, setText] = useState(() => manualItemText(item));
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving || !text.trim()) return;
    const change = manualItemChange(item, text);
    if (!change) return onClose();
    setIsSaving(true);
    try {
      if (await onSave(change)) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("manual.editTitle")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <Form id={FORM_ID} onSubmit={handleSubmit}>
          <TextField fullWidth autoFocus value={text} onChange={setText}>
            <Label>{t("manual.item")}</Label>
            <Input maxLength={recipeLimits.ingredientName} />
          </TextField>
        </Form>
        <Card className="list-card">
          <ListBox aria-label={t("manual.remove")}>
            <SettingsRow
              id="remove"
              variant="danger"
              icon={<Trash2 />}
              title={t("manual.remove")}
              onPress={() => {
                onClose();
                onRemove();
              }}
            />
          </ListBox>
        </Card>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button type="submit" form={FORM_ID} variant="primary" isDisabled={!text.trim()} isPending={isSaving}>
          {t("common:actions.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
