import type { FC, PropsWithChildren, ReactNode } from "react";
import { Button, Input, TextField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RowMenu } from "../rowMenu/rowMenu";

interface EditorGroupProps {
  name: string;
  /** The drag handle that moves the group */
  handle: ReactNode;
  onNameChange: (name: string) => void;
  index: number;
  count: number;
  onMove: (up: boolean) => void;
  onRemove: () => void;
  addLabel: string;
  onAdd: () => void;
}

/** A named group of rows (ingredients or steps) with its menu and add button. */
export const EditorGroup: FC<PropsWithChildren<EditorGroupProps>> = ({
  name,
  handle,
  onNameChange,
  index,
  count,
  onMove,
  onRemove,
  addLabel,
  onAdd,
  children,
}) => {
  const { t } = useTranslation("editor");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        {handle}
        <TextField aria-label={t("groups.name")} className="min-w-0 flex-1" value={name} onChange={onNameChange}>
          <Input placeholder={t("groups.namePlaceholder")} />
        </TextField>
        <RowMenu index={index} count={count} onMove={onMove} onRemove={onRemove} />
      </div>
      {children}
      <Button variant="ghost" size="sm" className="w-fit" onPress={onAdd}>
        <Plus />
        {addLabel}
      </Button>
    </div>
  );
};
