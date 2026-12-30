import type { AdminAi, AiProvider } from "@risu/shared/ai";
import type { FC } from "react";
import type { AiDraft } from "./aiDraft";
import type { AiModels } from "./useAiModels";
import type { ConnectionErrors } from "./useAiSettings";
import { FieldError, Input, Label, TextField } from "@heroui/react";
import { aiProviderNames, aiProviders } from "@risu/shared/ai";
import { useTranslation } from "react-i18next";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { PasswordField } from "@/components/fields/passwordField/passwordField";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { fieldOfError, hasStoredKey } from "./aiDraft";
import { ModelSelect } from "./modelSelect";

interface ConnectionFieldsProps {
  draft: AiDraft;
  saved: AdminAi["setup"];
  models: AiModels;
  /** Of the last try to save */
  errors: ConnectionErrors;
  onProvider: (provider: AiProvider) => void;
  onChange: (change: Partial<AiDraft>) => void;
}

export const ConnectionFields: FC<ConnectionFieldsProps> = ({ draft, saved, models, errors, onProvider, onChange }) => {
  const { t } = useTranslation("ai");
  const { provider, apiKey, address, model } = draft;
  const isCustom = provider === "custom";
  // A wrong key or address already shows when the models are asked for
  const modelsError = models.error === undefined ? undefined : apiErrorMessage(models.error, t("admin.modelsFailed"));
  const shown: ConnectionErrors = modelsError === undefined ? errors : { [fieldOfError(models.error, provider) ?? "model"]: modelsError, ...errors };

  return (
    <>
      <OptionSelect
        label={t("admin.provider")}
        options={aiProviders.map((id) => ({ id, label: id === "custom" ? t("admin.ownAddress") : aiProviderNames[id] }))}
        value={provider}
        onChange={onProvider}
        description={isCustom ? t("admin.ownAddressHint") : undefined}
      />
      {isCustom && (
        <TextField fullWidth type="url" value={address} onChange={(value) => onChange({ address: value })} isInvalid={!!shown.address} autoComplete="off">
          <Label>{t("admin.address")}</Label>
          <Input inputMode="url" placeholder={t("admin.addressPlaceholder")} />
          <FieldError>{shown.address}</FieldError>
        </TextField>
      )}
      <PasswordField
        label={t("admin.key")}
        value={apiKey}
        onChange={(value) => onChange({ apiKey: value })}
        error={shown.apiKey ?? ""}
        // "off" is ignored for passwords, and the admin's own must not be filled in
        autoComplete="new-password"
        placeholder={hasStoredKey(draft, saved) ? "•".repeat(15) : undefined}
        description={t(isCustom ? "admin.keyOptionalHint" : "admin.keyHint")}
      />
      <ModelSelect
        models={models}
        value={model}
        onChange={(id) => onChange({ model: id })}
        needsAddress={isCustom}
        cannotReadImages={saved !== null && !saved.readsImages && saved.provider === provider && saved.model === model}
        error={shown.model}
      />
    </>
  );
};
