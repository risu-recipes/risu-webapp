import type { FC } from "react";
import type { RangePreset } from "../utils/rangeToList";
import { Button, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface RangeFieldsProps {
  from: string;
  to: string;
  isValid: boolean;
  onFrom: (date: string) => void;
  onTo: (date: string) => void;
  onPreset: (preset: RangePreset) => void;
}

const presets: RangePreset[] = ["restOfWeek", "next7Days"];

/** The first and last day to shop for, and shortcuts for the usual ranges. */
export const RangeFields: FC<RangeFieldsProps> = ({ from, to, isValid, onFrom, onTo, onPreset }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <TextField value={from} onChange={onFrom} isInvalid={!isValid}>
          <Label>{t("list.from")}</Label>
          <Input type="date" />
        </TextField>
        <TextField value={to} onChange={onTo} isInvalid={!isValid}>
          <Label>{t("list.to")}</Label>
          <Input type="date" />
        </TextField>
      </div>
      {!isValid && <p className="text-danger text-sm">{t("list.invalidRange")}</p>}
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <Button key={preset} size="sm" variant="secondary" onPress={() => onPreset(preset)}>
            {t(`list.presets.${preset}`)}
          </Button>
        ))}
      </div>
    </div>
  );
};
