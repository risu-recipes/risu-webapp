import type { FC } from "react";
import type { AiModels } from "./useAiModels";
import { useTranslation } from "react-i18next";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";

interface ModelSelectProps {
  models: AiModels;
  /** Empty while none is chosen */
  value: string;
  onChange: (id: string) => void;
  /** An own address, whose models may not read images */
  needsAddress: boolean;
  /** The test of the saved model showed it */
  cannotReadImages: boolean;
  error?: string;
}

export const ModelSelect: FC<ModelSelectProps> = ({ models: { models, isLoading, canAsk }, value, onChange, needsAddress, cannotReadImages, error }) => {
  const { t } = useTranslation("ai");
  const options = models.map(({ id, name }) => ({ id, label: name }));
  // The saved model stays shown while the list loads, or if the provider no longer lists it
  if (value && !models.some(({ id }) => id === value)) options.unshift({ id: value, label: value });
  const waiting = canAsk ? undefined : needsAddress ? "addressFirst" : "keyFirst";
  const placeholder = t(`admin.${waiting ?? (isLoading ? "loadingModels" : options.length === 0 ? "noModels" : "chooseModel")}`);
  const description = cannotReadImages ? t("admin.noImages") : needsAddress ? t("admin.imagesHint") : undefined;

  return (
    <OptionSelect
      label={t("admin.model")}
      options={options}
      value={value || null}
      onChange={onChange}
      placeholder={placeholder}
      description={description}
      isDisabled={options.length === 0}
      error={error}
    />
  );
};
