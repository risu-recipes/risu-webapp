import type { ActivityLevel } from "@risu/shared/nutrition/profile";
import type { FC } from "react";
import { Description, FieldError, Label, Radio, RadioGroup } from "@heroui/react";
import { activityFactors } from "@risu/shared/nutrition/dailyNeeds";
import { activityLevels } from "@risu/shared/nutrition/profile";
import { useTranslation } from "react-i18next";
import { formatFactor } from "../../../utils/numberUtils";

interface ActivityFieldProps {
  value: ActivityLevel | null;
  onChange: (activity: ActivityLevel) => void;
  error?: string;
}

/** "How active are you?": four levels with what they mean and their factor */
export const ActivityField: FC<ActivityFieldProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation("settings");
  return (
    <RadioGroup value={value} onChange={(next) => onChange(next as ActivityLevel)} isInvalid={!!error} className="flex flex-col gap-1.5">
      <Label className="field-label">{t("nutrition.activity")}</Label>
      <div className="activity-list">
        {activityLevels.map((level) => (
          <Radio key={level} value={level}>
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label className="flex-1">{t(`nutrition.activities.${level}`)}</Label>
              <span className="hint text-sm" aria-hidden>{t("nutrition.factor", { factor: formatFactor(activityFactors[level]) })}</span>
            </Radio.Content>
            <Description>{t(`nutrition.activityHints.${level}`)}</Description>
          </Radio>
        ))}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </RadioGroup>
  );
};
