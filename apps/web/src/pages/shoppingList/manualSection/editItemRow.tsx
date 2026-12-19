import type { FC, FormEvent } from "react";
import type { ManualItemInput } from "../../../api/shoppingList";
import { Button, Input, Label, TextField } from "@heroui/react";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { manualItemChange, manualItemText } from "../utils/manualItemText";

interface EditItemRowProps {
  item: ManualItemInput;
  /** Answers whether the change was saved; the row closes only then */
  onSave: (item: ManualItemInput) => Promise<boolean>;
  onCancel: () => void;
}

/** An item typed in by hand, changed in place: the same text as when adding it ("2 l Milk"). */
export const EditItemRow: FC<EditItemRowProps> = ({ item, onSave, onCancel }) => {
  const { t } = useTranslation(["shopping", "common"]);
  const [text, setText] = useState(() => manualItemText(item));
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving || !text.trim()) return;
    const change = manualItemChange(item, text);
    if (!change) return onCancel();
    setIsSaving(true);
    try {
      if (await onSave(change)) onCancel();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="flex items-center gap-2 px-3 py-2" onSubmit={handleSubmit} onKeyDown={(event) => event.key === "Escape" && onCancel()}>
      <TextField fullWidth autoFocus className="min-w-0 flex-1" value={text} onChange={setText}>
        <Label className="sr-only">{t("manual.editLabel", { name: item.name })}</Label>
        <Input maxLength={200} />
      </TextField>
      <Button type="submit" variant="primary" isIconOnly aria-label={t("manual.save")} isDisabled={!text.trim()} isPending={isSaving}>
        <Check />
      </Button>
      <Button isIconOnly variant="ghost" aria-label={t("common:actions.cancel")} onPress={onCancel}>
        <X />
      </Button>
    </form>
  );
};
