import type { FC } from "react";
import { Description, Label, Switch } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface UseUpSwitchProps {
  useUpIngredients: boolean;
  isDisabled: boolean;
  onChange: (useUp: boolean) => void;
}

/** Whether filling prefers recipes that use fresh ingredients of the days before; in the card of filling */
export const UseUpSwitch: FC<UseUpSwitchProps> = ({ useUpIngredients, isDisabled, onChange }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <Switch className="switch--row" isSelected={useUpIngredients} isDisabled={isDisabled} onChange={onChange}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        <Label>{t("settings.useUp.label")}</Label>
      </Switch.Content>
      <Description>{t("settings.useUp.hint")}</Description>
    </Switch>
  );
};
