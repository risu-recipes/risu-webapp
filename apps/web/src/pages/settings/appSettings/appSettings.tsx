import type { FC } from "react";
import { Card, Description, Label, Switch } from "@heroui/react";
import { unitSystems } from "@risu/shared/units";
import { useTranslation } from "react-i18next";
import { LanguageSelect } from "../../../components/languageSelect/languageSelect";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { usePreferences } from "../../../hooks/usePreferences";
import { ThemeToggle } from "../themeToggle/themeToggle";

/** Language, theme, units and nutrition of the signed-in user; each change is saved with the account. */
export const AppSettings: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const { user, save } = usePreferences();

  return (
    <Card className="gap-4">
      <div className="flex flex-col gap-2">
        <p className="row-title">{t("common:language")}</p>
        <LanguageSelect onChanged={(locale) => void save({ locale })} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="row-title">{t("index.theme")}</p>
        <ThemeToggle onChanged={(theme) => void save({ theme })} />
      </div>
      <div className="flex flex-col gap-2">
        <p className="row-title">{t("index.units")}</p>
        <SegmentedControl
          label={t("units.label")}
          options={unitSystems.map((id) => ({ id, label: t(`units.${id}`) }))}
          value={user?.units ?? "original"}
          onChange={(units) => void save({ units })}
        />
      </div>
      <Switch className="switch--row" isSelected={user?.showNutrition ?? true} onChange={(showNutrition) => void save({ showNutrition })}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Label className="row-title">{t("index.showNutrition")}</Label>
        </Switch.Content>
        <Description>{t("index.showNutritionHint")}</Description>
      </Switch>
    </Card>
  );
};
