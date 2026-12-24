import type { FC, KeyboardEvent, PropsWithChildren, ReactNode } from "react";
import type { GroupAdding } from "../utils/useGroups";
import { Button, Input, TextField, useOverlayState } from "@heroui/react";
import { Pencil, Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { RowMenu } from "../rowMenu/rowMenu";
import { isPlainEnter } from "../utils/editorInput";
import { useFocusAfter } from "../utils/useFocusAfter";
import { useLeave } from "../utils/useLeave";

interface EditorGroupProps {
  name: string;
  onNameChange: (name: string) => void;
  index: number;
  count: number;
  onMove: (up: boolean) => void;
  onRemove: () => void;
  /** The name is a field right now: the group was just added, or "Rename group" was chosen */
  isNaming: boolean;
  onNamingChange: (isNaming: boolean) => void;
  /** Without rows, Enter in the name field goes on to the first one, and deleting the group needs no question */
  isEmpty: boolean;
  addLabel: string;
  onAdd: () => void;
  /** Beside the add button (the last group has "Add group" there) */
  end?: ReactNode;
}

/**
 * A group of rows (ingredients or steps): its name with a ⋯ menu, the rows and the add button. A recipe's only group
 * shows no heading until it has a name.
 */
export const EditorGroup: FC<PropsWithChildren<EditorGroupProps>> = ({
  name,
  onNameChange,
  index,
  count,
  onMove,
  onRemove,
  isNaming,
  onNamingChange,
  isEmpty,
  addLabel,
  onAdd,
  end,
  children,
}) => {
  const { t } = useTranslation("editor");
  const groupRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const focusMenu = useFocusAfter(() => groupRef.current?.querySelector("button")?.focus());
  const leave = useLeave(nameRef, () => onNamingChange(false));
  const deleting = useOverlayState();
  const label = name.trim() || t("groups.unnamed", { number: index + 1 });

  useEffect(() => {
    if (isNaming) nameRef.current?.querySelector("input")?.focus();
  }, [isNaming]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (!isPlainEnter(e)) return;
    e.preventDefault();
    if (isEmpty) return onAdd();
    onNamingChange(false);
    focusMenu();
  };

  return (
    <div ref={groupRef} role="group" aria-label={label} className="flex flex-col">
      {isNaming && (
        <div ref={nameRef} className="py-1" onBlur={leave}>
          <TextField aria-label={t("groups.name")} value={name} onChange={onNameChange}>
            <Input placeholder={t("groups.name")} onKeyDown={onKeyDown} />
          </TextField>
        </div>
      )}
      {!isNaming && (count > 1 || name.trim()) && (
        <div className="-me-2 flex items-center justify-between gap-2">
          <RowMenu
            name={label}
            index={index}
            count={count}
            onMove={onMove}
            removeLabel={t("groups.remove")}
            onRemove={count > 1 ? (isEmpty ? onRemove : deleting.open) : undefined}
            actions={[{ id: "rename", title: t("groups.rename"), icon: <Pencil />, onPress: () => onNamingChange(true) }]}
            beforeButton={(open) => (
              <h3 className="group-title" data-unnamed={name.trim() ? undefined : ""}>
                <Button variant="ghost" className="group-title__button" aria-haspopup="dialog" onPress={open}>{label}</Button>
              </h3>
            )}
          />
        </div>
      )}
      {children}
      <div className="flex flex-wrap gap-1 pt-1">
        <Button variant="ghost" size="sm" className="add-row" data-add-row={index} onPress={onAdd}>
          <Plus />
          {addLabel}
        </Button>
        {end}
      </div>
      <ConfirmDialog
        isOpen={deleting.isOpen}
        onClose={deleting.close}
        title={t("groups.confirmRemove.title", { name: label })}
        confirmLabel={t("groups.remove")}
        onConfirm={() => {
          deleting.close();
          onRemove();
        }}
      >
        <p>{t("groups.confirmRemove.text")}</p>
      </ConfirmDialog>
    </div>
  );
};

/** "Add group", beside the last group's add button. When the only group has rows but no name, it asks whether to name that one or to add another. */
export const AddGroupButton: FC<{ adding: GroupAdding }> = ({ adding: { nameOnly, addAnother } }) => {
  const { t } = useTranslation("editor");
  const button = (onPress: () => void) => (
    <Button variant="ghost" size="sm" className="add-row" onPress={onPress}>
      <Plus />
      {t("groups.add")}
    </Button>
  );
  if (nameOnly && addAnother) {
    return (
      <MenuSheet
        label={t("groups.add")}
        title={t("groups.add")}
        trigger={button}
        items={[
          { id: "name", title: t("groups.nameThis"), icon: <Pencil />, onPress: nameOnly },
          { id: "add", title: t("groups.addAnother"), icon: <Plus />, onPress: addAnother },
        ]}
      />
    );
  }
  return button(() => (nameOnly ?? addAnother)?.());
};
