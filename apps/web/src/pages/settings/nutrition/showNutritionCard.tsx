import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { usePreferences } from "@/hooks/usePreferences";

export const ShowNutritionCard: FC = () => {
  const { t } = useTranslation("settings");
  const { user, save } = usePreferences();
  return (
    <Card>
      <SwitchRow
        label={t("nutrition.show")}
        description={t("nutrition.showHint")}
        isSelected={user?.showNutrition ?? true}
        onChange={(showNutrition) => void save({ showNutrition })}
      />
    </Card>
  );
};
