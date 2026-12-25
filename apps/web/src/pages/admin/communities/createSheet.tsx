import type { AdminCommunity } from "@risu/shared/community";
import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { communityNameMaxLength } from "@risu/shared/peer";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createCommunity } from "@/api/communities";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { useToastAction } from "@/hooks/useToastAction";
import { AddressCheck } from "./addressCheck";

interface CreateSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (community: AdminCommunity) => void;
}

/** The name of a new community, with whether others can reach this server at all. */
export const CreateSheet: FC<CreateSheetProps> = ({ isOpen, onOpenChange, onCreated }) => {
  const { t } = useTranslation("communities");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const { isPending, run } = useToastAction();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    setError(trimmed ? "" : t("create.nameRequired"));
    if (trimmed) await run(async () => onCreated(await createCommunity(trimmed)), { failure: t("create.failed") });
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("create.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <Form id="create-community-form" validationBehavior="aria" onSubmit={handleSubmit}>
          <TextField fullWidth autoFocus value={name} onChange={setName} isInvalid={!!error} maxLength={communityNameMaxLength}>
            <Label>{t("create.name")}</Label>
            <Input placeholder={t("create.placeholder")} />
            <FieldError>{error}</FieldError>
          </TextField>
        </Form>
        <AddressCheck />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button type="submit" form="create-community-form" variant="primary" isPending={isPending}>
          {t("create.submit")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
