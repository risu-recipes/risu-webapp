import type { FC } from "react";
import { Label, Slider } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { filterDefaults } from "../utils/ruleForm";
import { OptionalFilter } from "./optionalFilter";

interface TimeFilterProps {
  /** Minutes; null while the filter is off */
  value: number | null;
  onChange: (minutes: number | null) => void;
}

/** Max prep plus cooking time, picked on a slider. */
export const TimeFilter: FC<TimeFilterProps> = ({ value, onChange }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <OptionalFilter label={t("rules.form.maxTime")} isOn={value !== null} onChange={(isOn) => onChange(isOn ? filterDefaults.maxTotalMinutes : null)}>
      <Slider minValue={5} maxValue={180} step={5} value={value ?? filterDefaults.maxTotalMinutes} onChange={(minutes) => onChange(Array.isArray(minutes) ? minutes[0] : minutes)}>
        <div className="flex justify-between">
          <Label className="sr-only">{t("rules.form.maxTime")}</Label>
          <Slider.Output className="text-accent-ink font-bold">{({ state }) => t("rules.chip.maxTime", { minutes: state.values[0] })}</Slider.Output>
        </div>
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>
    </OptionalFilter>
  );
};
