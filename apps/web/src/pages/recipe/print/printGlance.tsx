import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { formatRecipeMeta } from "../../../utils/recipeUtils/recipeLabels";
import { printMakes } from "./printLayout";

const LEVELS = [1, 2, 3, 4, 5];

/** The recipe's times and what it makes, as the print shows them (also in the running head of later pages). */
export function usePrintGlance() {
  const { t } = useTranslation("recipe");
  const { recipe, progress } = useRecipePage();
  const meta = formatRecipeMeta(recipe);
  const makes = printMakes(recipe.amountsTo, progress.amountMultiplier);
  const makesText = makes && (makes.isFactor ? `×${makes.text}` : makes.unit ? `${makes.text} ${makes.unit}` : t("print.servings", { count: makes.count, value: makes.text }));
  return { meta, makes, makesText };
}

/** Prep, cook, total, difficulty and makes; a value the recipe does not have leaves its cell out. */
export const PrintGlance: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe } = useRecipePage();
  const { meta, makes, makesText } = usePrintGlance();

  const cells = [
    meta.prep && { id: "prep", label: t("stats.prep"), value: <strong>{meta.prep}</strong> },
    meta.cook && { id: "cook", label: t("stats.cook"), value: <strong>{meta.cook}</strong> },
    meta.total && { id: "total", label: t("print.total"), value: <strong>{meta.total}</strong> },
    recipe.difficulty > 0 && {
      id: "difficulty",
      label: t("print.difficulty"),
      value: (
        <span className="print-bars" role="img" aria-label={t("print.difficultyOf", { level: recipe.difficulty })}>
          {LEVELS.map((level) => <span key={level} className={level <= recipe.difficulty ? "print-bar print-bar-on" : "print-bar"} />)}
        </span>
      ),
    },
    makes && {
      id: "makes",
      label: t("print.makes"),
      value: (
        <>
          <strong>{makesText}</strong>
          {makes.scaledFrom && <span className="print-sub">{t("print.scaledFrom", { amount: makes.scaledFrom })}</span>}
        </>
      ),
    },
  ].filter((cell) => !!cell);

  if (cells.length === 0) return null;
  return (
    <section className="print-glance" aria-label={t("print.glance")}>
      {cells.map((cell) => (
        <div key={cell.id} className="print-meta">
          <span className="print-label">{cell.label}</span>
          {cell.value}
        </div>
      ))}
    </section>
  );
};
