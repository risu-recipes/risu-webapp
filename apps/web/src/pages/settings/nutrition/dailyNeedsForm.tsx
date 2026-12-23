import type { FC } from "react";
import type { useDailyNeedsForm } from "./useDailyNeedsForm";
import { Card, Description, Form, Label, Switch } from "@heroui/react";
import { nutritionFormulas, nutritionGoals, ownKcalRange } from "@risu/shared/nutrition/profile";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { ActivityField } from "./activityField";
import { BodyFields } from "./bodyFields";
import { DayResult } from "./dayResult";
import { UnitNumberField } from "./unitNumberField";

export const dailyNeedsFormId = "daily-needs-form";

interface DailyNeedsFormProps {
  form: ReturnType<typeof useDailyNeedsForm>;
  imperial: boolean;
  onSubmit: () => void;
  onExplain: () => void;
}

/** Formula, year of birth, height, weight, activity and goal, or an own number, and the day they give */
export const DailyNeedsForm: FC<DailyNeedsFormProps> = ({ form, imperial, onSubmit, onExplain }) => {
  const { t } = useTranslation("settings");
  const { draft, errors, live, change } = form;
  const errorOf = (field: "formula" | "activity" | "goal") => errors[field] && t(`nutrition.errors.${field}.required`);

  return (
    <Form
      id={dailyNeedsFormId}
      validationBehavior="aria"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Card className="w-full gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="field-label">{t("nutrition.formula")}</p>
          <SegmentedControl
            label={t("nutrition.formula")}
            options={nutritionFormulas.map((id) => ({ id, label: t(`nutrition.formulas.${id}`) }))}
            value={draft.formula}
            onChange={(formula) => change({ formula })}
          />
          {errorOf("formula") ? <p role="alert" className="text-danger text-xs">{errorOf("formula")}</p> : <p className="hint text-xs">{t("nutrition.formulaHint")}</p>}
        </div>
        <BodyFields draft={draft} errors={errors} imperial={imperial} onChange={change} />
        <ActivityField value={draft.activity} onChange={(activity) => change({ activity })} error={errorOf("activity")} />
        <div className="flex flex-col gap-1.5">
          <p className="field-label">{t("nutrition.goal")}</p>
          <SegmentedControl
            label={t("nutrition.goal")}
            options={nutritionGoals.map((id) => ({ id, label: t(`nutrition.goals.${id}`) }))}
            value={draft.goal}
            onChange={(goal) => change({ goal })}
          />
          {errorOf("goal") ? <p role="alert" className="text-danger text-xs">{errorOf("goal")}</p> : <p className="hint text-xs">{t("nutrition.goalHint")}</p>}
        </div>
        <DayResult needs={live?.needs ?? null} goal={draft.goal} onExplain={onExplain} />
        <Switch className="switch--row" isSelected={draft.useOwn} onChange={(useOwn) => change({ useOwn })}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Label>{t("nutrition.useOwn")}</Label>
          </Switch.Content>
          <Description>{t("nutrition.useOwnHint")}</Description>
        </Switch>
        {draft.useOwn && (
          <UnitNumberField
            label={t("nutrition.ownKcal")}
            value={draft.ownKcal}
            onChange={(ownKcal) => change({ ownKcal })}
            unit={t("nutrition.unit.kcal")}
            error={errors.ownKcal && t(`nutrition.errors.ownKcal.${errors.ownKcal}`, ownKcalRange)}
          />
        )}
      </Card>
    </Form>
  );
};
