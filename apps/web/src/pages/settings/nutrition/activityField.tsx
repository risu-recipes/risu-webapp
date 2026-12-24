import type { ActivityLevel } from "@risu/shared/nutrition/profile";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { activityLevels } from "@risu/shared/nutrition/profile";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceSheet } from "../../../components/choiceSheet/choiceSheet";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";

interface ActivityFieldProps {
  value: ActivityLevel | null;
  onChange: (activity: ActivityLevel) => void;
  error?: string;
}

/** "Activity": the chosen level as a row; its sheet asks "How active are you?" and says what each level means */
export const ActivityField: FC<ActivityFieldProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation("settings");
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <Card variant="secondary" className="list-card">
        <ListBox aria-label={t("nutrition.activity")}>
          <SettingsRow
            id="activity"
            title={t("nutrition.activity")}
            end={<span className="row-value">{value ? t(`nutrition.activities.${value}`) : t("nutrition.activityChoose")}</span>}
            onPress={() => setIsOpen(true)}
          />
        </ListBox>
      </Card>
      {error && <p role="alert" className="text-danger text-xs">{error}</p>}
      <ChoiceSheet
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t("nutrition.activityTitle")}
        options={activityLevels.map((id) => ({ id, label: t(`nutrition.activities.${id}`), description: t(`nutrition.activityHints.${id}`) }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
};
