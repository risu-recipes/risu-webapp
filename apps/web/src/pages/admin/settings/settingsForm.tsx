import type { AdminSettings } from "@risu/shared/instance";
import type { FC } from "react";
import { Button, Card, FieldError, Input, Label, TextField } from "@heroui/react";
import { maxInstanceNameLength, registrationModes } from "@risu/shared/instance";
import { useTranslation } from "react-i18next";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { LanguageSelect } from "@/components/fields/languageSelect/languageSelect";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { useFormGuard } from "@/hooks/useFormGuard";
import { SmtpCard } from "./smtpCard";
import { useAdminSettings } from "./useAdminSettings";

interface SettingsFormProps {
  saved: AdminSettings;
  onSaved: (settings: AdminSettings) => void;
}

/** The editable instance settings with the save bar. The draft starts from `saved`; remount it to start over. */
export const SettingsForm: FC<SettingsFormProps> = ({ saved, onSaved }) => {
  const { t } = useTranslation("admin");
  const { draft, update, isDirty, isPending, nameError, discard, save, sendTest } = useAdminSettings(saved, onSaved);
  const guard = useFormGuard(isDirty);

  return (
    <SubPage
      title={t("settings.title")}
      backTo="/admin"
      footer={(
        <ActionFooter>
          <Button variant="secondary" className="flex-1" isDisabled={!isDirty || isPending} onPress={discard}>
            {t("settings.discard")}
          </Button>
          <Button variant="primary" className="flex-1" isDisabled={!isDirty} isPending={isPending} onPress={() => void save()}>
            {t("settings.save")}
          </Button>
        </ActionFooter>
      )}
    >
      <TextField fullWidth value={draft.instanceName} onChange={(instanceName) => update({ instanceName })} isInvalid={!!nameError}>
        <Label>{t("settings.name")}</Label>
        <Input maxLength={maxInstanceNameLength} />
        <FieldError>{nameError}</FieldError>
      </TextField>

      <LanguageSelect choice={{ value: draft.defaultLanguage, onChange: (defaultLanguage) => update({ defaultLanguage }), label: t("settings.language") }} />

      <div className="flex flex-col gap-2">
        <p className="field-label">{t("settings.registration")}</p>
        <SegmentedControl
          label={t("settings.registration")}
          options={registrationModes.map((id) => ({ id, label: t(`settings.registrationModes.${id}`) }))}
          value={draft.registration}
          onChange={(registration) => update({ registration })}
        />
        <ul className="hint flex flex-col gap-0.5">
          {registrationModes.map((id) => (
            <li key={id}>{t(`settings.registrationHelp.${id}`)}</li>
          ))}
        </ul>
      </div>

      <Card>
        <Card.Content>
          <SwitchRow
            label={t("settings.publicContent")}
            description={t("settings.publicContentText")}
            isSelected={draft.publicContent}
            onChange={(publicContent) => update({ publicContent })}
          />
        </Card.Content>
      </Card>

      <Section label={t("settings.smtp")}>
        <SmtpCard smtp={saved.smtp} isPending={isPending} onSendTest={sendTest} />
      </Section>
      <LeaveDialog guard={guard} />
    </SubPage>
  );
};
