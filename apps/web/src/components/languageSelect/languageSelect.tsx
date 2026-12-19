import type { FC, Key } from "react";
import type { Language } from "../../i18n/languages";
import { Label, ListBox, Select } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { chooseLanguage, currentLanguage } from "../../i18n/i18n";
import { LANGUAGE_IDS, LANGUAGES } from "../../i18n/languages";

interface LanguageSelectProps {
  className?: string;
  /** A language other than the app's (the instance default), with the change handler; shown with this visible label */
  choice?: { value: string; onChange: (language: string) => void; label: string };
  /** Called after the app language changed (to save it with the account) */
  onChanged?: (language: Language) => void;
}

/** The app language by default; kept on this device and used instead of the browser's. */
export const LanguageSelect: FC<LanguageSelectProps> = ({ className, choice, onChanged }) => {
  const { t } = useTranslation();
  return (
    <Select
      className={className}
      aria-label={choice ? undefined : t("language")}
      value={choice ? choice.value : currentLanguage()}
      onChange={(key: Key | null) => {
        if (key === null) return;
        if (choice) {
          choice.onChange(String(key));
        } else {
          void chooseLanguage(String(key));
          onChanged?.(String(key) as Language);
        }
      }}
    >
      {choice && <Label>{choice.label}</Label>}
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {LANGUAGE_IDS.map((id: Language) => (
            // Each language is named in itself, so it can be found from any other
            <ListBox.Item key={id} id={id} textValue={LANGUAGES[id]} lang={id}>
              {LANGUAGES[id]}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
};
