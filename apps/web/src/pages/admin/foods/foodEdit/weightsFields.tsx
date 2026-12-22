import type { CountUnitId } from "@risu/shared/units";
import type { FC } from "react";
import type { WeightRow } from "../utils/foodForm";
import { Button, Label, ListBox, Select } from "@heroui/react";
import { COUNT_UNIT_IDS } from "@risu/shared/units";
import { Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { removeAt, replaceAt } from "../../../../utils/listOps";
import { nextWeightUnit } from "../utils/foodForm";
import { OptionalNumberField } from "./optionalNumberField";

interface WeightsFieldsProps {
  weights: WeightRow[];
  density: number | null;
  onChange: (patch: { weights?: WeightRow[]; density?: number | null }) => void;
}

/** Grams per piece, clove, bunch and so on (one row each), and grams per millilitre */
export const WeightsFields: FC<WeightsFieldsProps> = ({ weights, density, onChange }) => {
  const { t } = useTranslation(["foods", "units"]);
  const unitName = (unit: CountUnitId) => t(`units:${unit}`, { count: 1 });
  const nextUnit = nextWeightUnit(weights);
  const replace = (index: number, row: WeightRow) => onChange({ weights: replaceAt(weights, index, row) });

  return (
    <div className="flex flex-col gap-4">
      <p className="hint">{t("edit.weights.hint")}</p>
      {weights.map((row, index) => (
        <div key={row.unit} className="flex items-end gap-2">
          <Select className="flex-1" value={row.unit} onChange={(key) => key && replace(index, { ...row, unit: String(key) as CountUnitId })}>
            <Label>{t("edit.weights.unit")}</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {COUNT_UNIT_IDS.filter((unit) => unit === row.unit || !weights.some((other) => other.unit === unit)).map((unit) => (
                  <ListBox.Item key={unit} id={unit} textValue={unitName(unit)}>
                    {unitName(unit)}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
          <OptionalNumberField className="w-28" label={t("edit.weights.grams")} value={row.grams} onChange={(grams) => replace(index, { ...row, grams })} />
          <Button variant="tertiary" isIconOnly aria-label={t("edit.weights.remove", { unit: unitName(row.unit) })} onPress={() => onChange({ weights: removeAt(weights, index) })}>
            <Trash2 />
          </Button>
        </div>
      ))}
      {nextUnit && (
        <Button variant="secondary" size="sm" className="self-start" onPress={() => onChange({ weights: [...weights, { unit: nextUnit, grams: null }] })}>
          <Plus />
          {t("edit.weights.add")}
        </Button>
      )}
      <OptionalNumberField label={t("edit.weights.density")} hint={t("edit.weights.densityHint")} value={density} onChange={(next) => onChange({ density: next })} />
    </div>
  );
};
