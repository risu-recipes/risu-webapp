import type { AdminSettings } from "@risu/shared/instance";
import type { FC } from "react";
import { Button, Card, Description, FieldError, Input, Label, Switch, TextField } from "@heroui/react";
import { maxInstanceNameLength, registrationModes } from "@risu/shared/instance";
import { useTranslation } from "react-i18next";
import { ActionFooter } from "../../../components/actionFooter/actionFooter";
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { SubPage } from "../../../components/subPage/subPage";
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
          <Switch className="switch--row" isSelected={draft.publicContent} onChange={(publicContent) => update({ publicContent })}>
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
              <Label>{t("settings.publicContent")}</Label>
            </Switch.Content>
            <Description>{t("settings.publicContentText")}</Description>
          </Switch>
        </Card.Content>
      </Card>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("settings.smtp")}</p>
        <SmtpCard smtp={saved.smtp} isPending={isPending} onSendTest={sendTest} />
      </section>
    </SubPage>
  );
};
