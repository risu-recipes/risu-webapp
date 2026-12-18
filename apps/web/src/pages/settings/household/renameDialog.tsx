import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { maxHouseholdNameLength } from "@risu/shared/household";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useHouseholdActions } from "./useHouseholdActions";

interface RenameDialogProps {
  name: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

/** Changes the household's name. */
export const RenameDialog: FC<RenameDialogProps> = ({ name, isOpen, onOpenChange, onChanged }) => {
  const { t } = useTranslation(["household", "common"]);
  const [value, setValue] = useState(name);
  const [error, setError] = useState("");
  const { isPending, rename } = useHouseholdActions(onChanged);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = value.trim();
    setError(trimmed ? "" : t("none.nameRequired"));
    if (trimmed && (trimmed === name || (await rename(trimmed)))) onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("rename.title")}>
      <ResponsiveDialog.Body>
        <Form id="rename-household-form" validationBehavior="aria" onSubmit={handleSubmit}>
          <TextField fullWidth autoFocus value={value} onChange={setValue} isInvalid={!!error} maxLength={maxHouseholdNameLength}>
            <Label>{t("rename.label")}</Label>
            <Input />
            <FieldError>{error}</FieldError>
          </TextField>
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="tertiary" onPress={() => onOpenChange(false)}>
          {t("common:actions.cancel")}
        </Button>
        <Button type="submit" form="rename-household-form" variant="primary" isPending={isPending}>
          {t("rename.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
