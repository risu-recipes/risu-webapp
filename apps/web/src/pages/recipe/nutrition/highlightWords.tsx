import type { NutritionHighlight } from "@risu/shared/nutrition/highlights";
import type { FC } from "react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

/** The highlights as small coloured words, "High protein · High salt": green for good, orange to watch */
export const HighlightWords: FC<{ highlights: NutritionHighlight[] }> = ({ highlights }) => {
  const { t } = useTranslation("recipe");
  return (
    <p className="flex flex-wrap gap-x-1.5 gap-y-1 text-xs font-semibold">
      {highlights.map(({ key, kind }, index) => (
        <Fragment key={key}>
          {index > 0 && <span className="nutrition-highlight__dot" aria-hidden>·</span>}
          <span className={`nutrition-highlight--${kind}`}>{t(`nutrition.highlight.${key}`)}</span>
        </Fragment>
      ))}
    </p>
  );
};
