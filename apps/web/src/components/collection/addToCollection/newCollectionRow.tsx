import type { FC, FormEvent } from "react";
import { Button, Input, Label, TextField } from "@heroui/react";
import { maxCollectionNameLength } from "@risu/shared/collection";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface NewCollectionRowProps {
  isPending: boolean;
  /** Answers whether it worked */
  onCreate: (name: string) => Promise<boolean>;
  onType?: (name: string) => void;
}

export const NewCollectionRow: FC<NewCollectionRowProps> = ({ isPending, onCreate, onType }) => {
  const { t } = useTranslation("community");
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");

  const type = (next: string) => {
    setName(next);
    onType?.(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || isPending) return;
    if (await onCreate(name.trim())) {
      type("");
      setIsOpen(false);
    }
  };

  if (!isOpen) {
    return (
      <Button variant="ghost" className="justify-start p-3" onPress={() => setIsOpen(true)}>
        <Plus />
        {t("addToCollection.new")}
      </Button>
    );
  }
  return (
    <form className="flex items-end gap-2 p-3" onSubmit={submit}>
      <TextField fullWidth autoFocus maxLength={maxCollectionNameLength} value={name} onChange={type}>
        <Label className="sr-only">{t("addToCollection.nameLabel")}</Label>
        <Input placeholder={t("newSheet.namePlaceholder")} />
      </TextField>
      <Button type="submit" variant="primary" isPending={isPending} isDisabled={!name.trim()}>
        {t("addToCollection.create")}
      </Button>
    </form>
  );
};
