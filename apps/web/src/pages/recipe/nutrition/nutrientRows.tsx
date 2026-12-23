import type { NutrientKey } from "@risu/shared/foods/foodData";
import type { TargetKey } from "@risu/shared/nutrition/dailyNeeds";
import type { FC } from "react";
import type { NutrientRow } from "../../../utils/nutrition/cardModel";
import { Meter } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatNumber, formatPercent } from "../../../utils/numberUtils";

const plainRows: { key: TargetKey; isPart: boolean }[] = [
  { key: "protein", isPart: false },
  { key: "carbs", isPart: false },
  { key: "sugar", isPart: true },
  { key: "fat", isPart: false },
  { key: "saturatedFat", isPart: true },
  { key: "fibre", isPart: false },
  { key: "salt", isPart: false },
];

/** The name, or on a very narrow card the short name (German ones are long); screen readers get the full name */
const NutrientName: FC<{ nutrient: TargetKey }> = ({ nutrient }) => {
  const { t } = useTranslation("recipe");
  const name = t(`nutrition.${nutrient}`);
  const short = t(`nutrition.short.${nutrient}`);
  return (
    <span className="nutrient-row__name truncate" title={name}>
      <span className="nutrient-row__full">{name}</span>
      {short !== name && <span className="nutrient-row__short" aria-hidden>{short}</span>}
    </span>
  );
};

interface NutrientRowsProps {
  /** The rows against a day; without them only the grams are shown */
  rows: NutrientRow[] | null;
  values: Record<NutrientKey, number>;
  isPersonal: boolean;
}

/** One row per nutrient: name, a thin bar coloured by its highlight, the grams and the share of the day */
export const NutrientRows: FC<NutrientRowsProps> = ({ rows, values, isPersonal }) => {
  const { t } = useTranslation("recipe");
  const grams = (value: number) => t("nutrition.grams", { value: formatNumber(value) });

  if (!rows) {
    return (
      <dl className="flex flex-col" aria-label={t("nutrition.values")}>
        {plainRows.map(({ key, isPart }) => (
          <div key={key} className={`nutrient-row nutrient-row--plain${isPart ? " nutrient-row--part" : ""}`}>
            <dt className="min-w-0"><NutrientName nutrient={key} /></dt>
            <dd className="text-end font-bold whitespace-nowrap">{grams(values[key])}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <div className="flex flex-col">
      <p className="text-muted grid grid-cols-[minmax(0,7.5rem)_1fr] gap-2.5 pb-1 text-xs" aria-hidden>
        <span />
        <span>{t(isPersonal ? "nutrition.shareOfYourDay" : "nutrition.shareOfReferenceDay")}</span>
      </p>
      <dl className="flex flex-col" aria-label={t("nutrition.values")}>
        {rows.map((row) => (
          <div key={row.key} className={`nutrient-row${row.isPart ? " nutrient-row--part" : ""}`}>
            <dt className="min-w-0"><NutrientName nutrient={row.key} /></dt>
            <dd className="nutrient-row__bar">
              <Meter
                aria-label={t("nutrition.rowBar", { name: t(`nutrition.${row.key}`), percent: formatPercent(row.percent) })}
                value={Math.min(row.percent, 100)}
                size="sm"
                className={`nutrition-meter nutrition-meter--${row.kind ?? "neutral"}`}
              >
                <Meter.Track>
                  <Meter.Fill />
                </Meter.Track>
              </Meter>
            </dd>
            <dd className="text-end font-bold whitespace-nowrap">{grams(row.grams)}</dd>
            <dd className="text-muted text-end text-xs whitespace-nowrap">{formatPercent(row.percent)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
