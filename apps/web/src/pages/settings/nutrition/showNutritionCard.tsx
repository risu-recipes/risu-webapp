import type { FC } from "react";
import { Card, Description, Label, Switch } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { usePreferences } from "../../../hooks/usePreferences";

/** Whether recipe pages show the nutrition estimate; saved at once with the account */
export const ShowNutritionCard: FC = () => {
  const { t } = useTranslation("settings");
  const { user, save } = usePreferences();
  return (
    <Card>
      <Switch className="switch--row" isSelected={user?.showNutrition ?? true} onChange={(showNutrition) => void save({ showNutrition })}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Label className="row-title">{t("nutrition.show")}</Label>
        </Switch.Content>
        <Description>{t("nutrition.showHint")}</Description>
      </Switch>
    </Card>
  );
};
