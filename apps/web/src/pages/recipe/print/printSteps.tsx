import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { getGroupOffsets } from "../../../utils/recipeUtils/stepUtils";

/** Step groups, numbered continuously across the groups. */
export const PrintSteps: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe } = useRecipePage();
  const offsets = getGroupOffsets(recipe.stepCategories);

  return (
    <section className="print-steps">
      <h2 className="print-heading">{t("print.method")}</h2>
      <div className="print-groups">
        {recipe.stepCategories.map((category, index) => (
          <div key={category.steps[0]?.id ?? `empty-${category.name}`} className="print-group">
            {category.name && <div className="print-label print-group-label">{category.name}</div>}
            {category.steps.map((step, stepIndex) => (
              <div key={step.id} className="print-step">
                <i>{offsets[index] + stepIndex + 1}</i>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
};
