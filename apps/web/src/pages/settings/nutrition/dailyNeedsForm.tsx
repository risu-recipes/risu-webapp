import type { FC } from "react";
import type { useDailyNeedsForm } from "./useDailyNeedsForm";
import { Card, Form } from "@heroui/react";
import { ownKcalRange } from "@risu/shared/nutrition/profile";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { nutritionModes } from "../../../utils/nutrition/nutritionForm";
import { DayResult } from "./dayResult";
import { DetailsFields } from "./detailsFields";
import { UnitNumberField } from "./unitNumberField";

export const dailyNeedsFormId = "daily-needs-form";

interface DailyNeedsFormProps {
  form: ReturnType<typeof useDailyNeedsForm>;
  imperial: boolean;
  onSubmit: () => void;
  onExplain: () => void;
}

/** How the day is worked out (from the details or an own number), that way's fields, and the day they give */
export const DailyNeedsForm: FC<DailyNeedsFormProps> = ({ form, imperial, onSubmit, onExplain }) => {
  const { t } = useTranslation("settings");
  const { draft, errors, live, change } = form;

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
          <p className="field-label">{t("nutrition.mode")}</p>
          <SegmentedControl
            label={t("nutrition.mode")}
            options={nutritionModes.map((id) => ({ id, label: t(`nutrition.modes.${id}`) }))}
            value={draft.mode}
            onChange={(mode) => change({ mode })}
          />
        </div>
        {draft.mode === "details"
          ? <DetailsFields draft={draft} errors={errors} imperial={imperial} onChange={change} />
          : (
              <UnitNumberField
                label={t("nutrition.ownKcal")}
                value={draft.ownKcal}
                onChange={(ownKcal) => change({ ownKcal })}
                unit={t("nutrition.unit.kcal")}
                hint={t("nutrition.ownKcalHint")}
                error={errors.ownKcal && t(`nutrition.errors.ownKcal.${errors.ownKcal}`, ownKcalRange)}
              />
            )}
        <DayResult needs={live?.needs ?? null} mode={draft.mode} goalPercent={draft.goalPercent} onExplain={onExplain} />
      </Card>
    </Form>
  );
};
