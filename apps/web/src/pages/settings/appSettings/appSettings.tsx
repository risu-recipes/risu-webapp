import type { FC } from "react";
import type { Language } from "../../../i18n/languages";
import { Card, ListBox, useTheme } from "@heroui/react";
import { unitSystems } from "@risu/shared/units";
import { themes } from "@risu/shared/user";
import { Languages, Ruler, SunMoon } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceSheet } from "../../../components/choiceSheet/choiceSheet";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { usePreferences } from "../../../hooks/usePreferences";
import { chooseLanguage, currentLanguage } from "../../../i18n/i18n";
import { LANGUAGE_IDS, LANGUAGES } from "../../../i18n/languages";

type Theme = (typeof themes)[number];
type Picker = "language" | "theme" | "units";

/**
 * Language, theme and (with an account) units as rows showing their value; each opens a small sheet to choose.
 * Language and theme are kept on this device; with an account every choice is also saved with it.
 */
export const AppSettings: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const { user, save } = usePreferences();
  const { theme, setTheme } = useTheme("system");
  const [open, setOpen] = useState<Picker | null>(null);
  const language = currentLanguage();
  const units = user?.units ?? "original";
  const sheetProps = (picker: Picker) => ({ isOpen: open === picker, onOpenChange: (isOpen: boolean) => setOpen(isOpen ? picker : null) });

  return (
    <>
      <Card className="list-card">
        <ListBox aria-label={t("sections.app")}>
          <SettingsRow id="language" icon={<Languages />} title={t("common:language")} end={<span className="row-value" lang={language}>{LANGUAGES[language]}</span>} onPress={() => setOpen("language")} />
          <SettingsRow id="theme" icon={<SunMoon />} title={t("index.theme")} end={<span className="row-value">{t(`theme.${theme as Theme}`)}</span>} onPress={() => setOpen("theme")} />
          {user && <SettingsRow id="units" icon={<Ruler />} title={t("index.units")} end={<span className="row-value">{t(`units.${units}`)}</span>} onPress={() => setOpen("units")} />}
        </ListBox>
      </Card>
      <ChoiceSheet
        {...sheetProps("language")}
        title={t("common:language")}
        options={LANGUAGE_IDS.map((id) => ({ id, label: LANGUAGES[id], lang: id }))}
        value={language}
        onChange={(locale: Language) => {
          void chooseLanguage(locale);
          void save({ locale });
        }}
      />
      <ChoiceSheet
        {...sheetProps("theme")}
        title={t("theme.label")}
        options={themes.map((id) => ({ id, label: t(`theme.${id}`) }))}
        value={theme as Theme}
        onChange={(next) => {
          setTheme(next);
          void save({ theme: next });
        }}
      />
      {user && (
        <ChoiceSheet
          {...sheetProps("units")}
          title={t("units.label")}
          options={unitSystems.map((id) => ({ id, label: t(`units.${id}`) }))}
          value={units}
          onChange={(next) => void save({ units: next })}
        />
      )}
    </>
  );
};
