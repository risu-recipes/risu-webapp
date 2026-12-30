import type { AiAvailability } from "@risu/shared/ai";
import type { FC } from "react";
import type { PickedFiles } from "./usePickedFiles";
import { Button, Label, TextArea, TextField } from "@heroui/react";
import { aiImportLimits, aiProviderNames } from "@risu/shared/ai";
import { useTranslation } from "react-i18next";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { Notice } from "@/components/states/notice/notice";
import { FilePicker } from "./filePicker";

interface AiFormProps {
  ai: Extract<AiAvailability, { available: true }>;
  picked: PickedFiles;
  text: string;
  onText: (text: string) => void;
  onSubmit: () => void;
}

export const AiForm: FC<AiFormProps> = ({ ai, picked, text, onText, onSubmit }) => {
  const { t } = useTranslation("ai");
  const hasFiles = picked.files.length > 0;
  const isUsedUp = ai.used >= ai.monthlyLimit;
  const textKey = hasFiles ? "extra" : ai.readsImages ? "orText" : "text";
  const receiver = ai.provider === "custom" ? t("form.ownServer") : aiProviderNames[ai.provider];

  return (
    <SubPage
      title={t("import.title")}
      pageFooter={false}
      footer={(
        <ActionFooter>
          <Button variant="primary" fullWidth isDisabled={isUsedUp || (!hasFiles && !text.trim())} onPress={onSubmit}>{t("form.submit")}</Button>
        </ActionFooter>
      )}
    >
      {isUsedUp && <Notice status="warning">{t("limitReached")}</Notice>}
      {ai.readsImages && <FilePicker picked={picked} readsPdf={ai.readsPdf} />}
      <TextField fullWidth value={text} onChange={onText} maxLength={aiImportLimits.textLength}>
        <Label>{t(`form.${textKey}`)}</Label>
        <TextArea rows={hasFiles ? 2 : 4} placeholder={t(hasFiles ? "form.extraPlaceholder" : "form.textPlaceholder")} />
      </TextField>
      <p className="hint px-1">{t(ai.readsImages ? "form.sentTo" : "form.textsSentTo", { receiver })}</p>
    </SubPage>
  );
};
