import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { FC, FormEvent } from "react";
import { Button, Card, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccessFields } from "../../../components/accessPicker/accessFields";
import { useAccessChoice } from "../../../components/accessPicker/useAccessChoice";
import { defaultKeyAccess, validateKeyName } from "../../../utils/integrations/apiKeyForm";

interface CreateKeyFormProps {
  isPending: boolean;
  /** Resolves with whether the key was made, which clears the form */
  onCreate: (name: string, scopes: ApiKeyScope[], days: number) => Promise<boolean>;
}

/** Name, permissions and lifetime of a new API key, with the same area fields as a connected AI. */
export const CreateKeyForm: FC<CreateKeyFormProps> = ({ isPending, onCreate }) => {
  const { t } = useTranslation("integrations");
  const [name, setName] = useState("");
  const choice = useAccessChoice({ access: defaultKeyAccess, ends: 0 });
  const [error, setError] = useState<ReturnType<typeof validateKeyName>>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateKeyName(name);
    setError(found);
    if (found || !choice.isValid) return;
    if (await onCreate(name, choice.scopes, choice.days ?? 0)) setName("");
  };

  return (
    <Card>
      <Form className="flex flex-col gap-4" validationBehavior="aria" onSubmit={handleSubmit}>
        <TextField fullWidth value={name} onChange={setName} isInvalid={error !== null}>
          <Label>{t("apiKeys.name")}</Label>
          <Input placeholder={t("apiKeys.namePlaceholder")} />
          <FieldError>{error ? t(`apiKeys.errors.${error}`) : ""}</FieldError>
        </TextField>
        <AccessFields choice={choice} label={t("apiKeys.permissions")} isDisabled={isPending} />
        <Button type="submit" variant="primary" fullWidth isPending={isPending} isDisabled={!choice.isValid}>
          <Plus />
          {t("apiKeys.submit")}
        </Button>
      </Form>
    </Card>
  );
};
