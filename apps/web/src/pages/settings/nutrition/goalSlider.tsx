import type { FC } from "react";
import { Label, Slider } from "@heroui/react";
import { goalPercentRange, goalPercentSteps } from "@risu/shared/nutrition/profile";
import { useLayoutEffect, useRef } from "react";
import { Trans, useTranslation } from "react-i18next";
import { goalFill, goalPosition, goalStepKey, isOnGoalFill } from "../../../utils/nutrition/goalSteps";

interface GoalSliderProps {
  /** -20 to 20 in steps of 10 */
  value: number;
  onChange: (goalPercent: number) => void;
}

/** "Goal": five steps from 20% less to 20% more than the day, keeping the weight in the middle */
export const GoalSlider: FC<GoalSliderProps> = ({ value, onChange }) => {
  const { t } = useTranslation("settings");
  const inputRef = useRef<HTMLInputElement>(null);
  const key = goalStepKey(value);
  const name = t(`nutrition.goalSteps.${key}`);
  const change = key === "keep" ? null : t(`nutrition.goalChanges.${key}`);
  const valueText = change === null ? name : t("nutrition.goalStepText", { name, change });
  // React Aria reads the slider out as a number; the step's name says what it means
  useLayoutEffect(() => {
    inputRef.current?.setAttribute("aria-valuetext", valueText);
  });
  const fill = goalFill(value);

  return (
    <div className="flex flex-col gap-1.5">
      <Slider
        className="goal-slider"
        minValue={goalPercentRange.min}
        maxValue={goalPercentRange.max}
        step={goalPercentRange.step}
        value={value}
        onChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      >
        <Label className="field-label">{t("nutrition.goal")}</Label>
        <Slider.Output>
          {change === null ? name : <Trans t={t} i18nKey="nutrition.goalStep" values={{ name, change }} components={{ muted: <span className="goal-slider__change" /> }} />}
        </Slider.Output>
        <Slider.Track>
          <div className="goal-slider__fill" style={{ insetInlineStart: `${fill.start}%`, width: `${fill.width}%` }} />
          {goalPercentSteps.map((step) => (
            <span key={step} className="goal-slider__dot" data-filled={isOnGoalFill(step, value) || undefined} style={{ insetInlineStart: `${goalPosition(step)}%` }} aria-hidden />
          ))}
          <Slider.Thumb inputRef={inputRef} />
        </Slider.Track>
        <Slider.Marks aria-hidden>
          <Slider.Mark value={goalPercentRange.min}>{t("nutrition.goalEnds.lose")}</Slider.Mark>
          <Slider.Mark value={0}>{t("nutrition.goalEnds.keep")}</Slider.Mark>
          <Slider.Mark value={goalPercentRange.max}>{t("nutrition.goalEnds.gain")}</Slider.Mark>
        </Slider.Marks>
      </Slider>
      <p className="hint text-xs">{t("nutrition.goalHint")}</p>
    </div>
  );
};
