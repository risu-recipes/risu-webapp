import type { FC } from "react";
import { Card, Description, Label, Switch } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface ShowPastDaysCardProps {
  showPastDays: boolean;
  isDisabled: boolean;
  onChange: (show: boolean) => void;
}

/** Whether the plan shows days before today and goes back to earlier weeks and months. */
export const ShowPastDaysCard: FC<ShowPastDaysCardProps> = ({ showPastDays, isDisabled, onChange }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <Card>
      <Switch className="switch--row" isSelected={showPastDays} isDisabled={isDisabled} onChange={onChange}>
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Label>{t("settings.past.label")}</Label>
        </Switch.Content>
        <Description>{t("settings.past.hint")}</Description>
      </Switch>
    </Card>
  );
};
