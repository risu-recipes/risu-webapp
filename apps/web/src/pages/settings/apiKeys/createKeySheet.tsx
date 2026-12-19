import type { ApiKeyScope, CreatedApiKey } from "@risu/shared/apiKey";
import type { FC } from "react";
import { FieldError, Input, Label, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AccessFields } from "../../../components/accessPicker/accessFields";
import { useAccessChoice } from "../../../components/accessPicker/useAccessChoice";
import { CopyField } from "../../../components/copyField/copyField";
import { defaultKeyAccess, validateKeyName } from "../../../utils/integrations/apiKeyForm";
import { SecretSheet } from "../secretSheet/secretSheet";

interface CreateKeySheetProps {
  isPending: boolean;
  /** The key just made; the sheet shows its secret then */
  created: CreatedApiKey | null;
  /** Resolves with whether the key was made */
  onCreate: (name: string, scopes: ApiKeyScope[], days: number) => Promise<boolean>;
  onClose: () => void;
}

/** Name, permissions and lifetime of a new API key, then the key to copy, in the same sheet. */
export const CreateKeySheet: FC<CreateKeySheetProps> = ({ isPending, created, onCreate, onClose }) => {
  const { t } = useTranslation("integrations");
  const [name, setName] = useState("");
  const choice = useAccessChoice({ access: defaultKeyAccess, ends: 0 });
  const [error, setError] = useState<ReturnType<typeof validateKeyName>>(null);

  const submit = async () => {
    const found = validateKeyName(name);
    setError(found);
    if (found || !choice.isValid) return;
    await onCreate(name, choice.scopes, choice.days ?? 0);
  };

  return (
    <SecretSheet
      title={t("apiKeys.newTitle")}
      revealTitle={t("apiKeys.createdTitle")}
      submitLabel={t("apiKeys.submit")}
      warning={t("apiKeys.createdWarning")}
      isPending={isPending}
      isSubmitDisabled={!choice.isValid}
      reveal={created && <CopyField value={created.secret} label={t("apiKeys.createdTitle")} copyLabel={t("copy")} messages={{ success: t("copied"), failure: t("copyFailed") }} />}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField fullWidth value={name} onChange={setName} isInvalid={error !== null}>
        <Label>{t("apiKeys.name")}</Label>
        <Input placeholder={t("apiKeys.namePlaceholder")} />
        <FieldError>{error ? t(`apiKeys.errors.${error}`) : ""}</FieldError>
      </TextField>
      <AccessFields choice={choice} label={t("apiKeys.permissions")} isDisabled={isPending} />
    </SecretSheet>
  );
};
