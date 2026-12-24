import type { FC, FormEvent } from "react";
import type { ManualItemInput } from "@/api/shoppingList";
import { Button, Input, Label, TextField } from "@heroui/react";
import { recipeLimits } from "@risu/shared/recipe";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { parseManualItem } from "../utils/manualItem";

interface AddItemFormProps {
  /** Answers whether the item was saved; the input is cleared only then */
  onAdd: (item: ManualItemInput) => Promise<boolean>;
}

/** Input for items that belong to no recipe ("milk", "2 l milk"). */
export const AddItemForm: FC<AddItemFormProps> = ({ onAdd }) => {
  const { t } = useTranslation("shopping");
  const [text, setText] = useState("");
  // A second Enter while the first item is still saving would add it twice
  const [isAdding, setIsAdding] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const item = parseManualItem(text);
    if (!item || isAdding) return;
    setIsAdding(true);
    try {
      if (await onAdd(item)) setText("");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <form className="flex gap-2" onSubmit={handleSubmit}>
      <TextField fullWidth className="min-w-0 flex-1" value={text} onChange={setText}>
        <Label className="sr-only">{t("addItem.label")}</Label>
        <Input placeholder={t("addItem.placeholder")} maxLength={recipeLimits.ingredientName} />
      </TextField>
      <Button type="submit" variant="primary" isIconOnly aria-label={t("addItem.submit")} isDisabled={!text.trim()} isPending={isAdding}>
        <Plus />
      </Button>
    </form>
  );
};
