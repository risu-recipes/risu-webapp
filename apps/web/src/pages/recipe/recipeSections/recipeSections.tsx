import type { FC } from "react";
import { Tabs } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { useMediaQuery } from "../../../hooks/useMediaQuery";
import { getStepCount } from "../../../utils/recipeUtils/recipeHelpers";
import { HaveCard } from "../have/haveCard";
import { useHaveState } from "../have/haveContext";
import { Ingredients } from "../ingredientList/ingredients";
import { parseRecipeTab } from "../recipeTab";
import { ResetSteps } from "../steps/resetSteps";
import { Steps } from "../steps/steps";

/** Ingredients and steps: tabs on small screens, side by side from lg. */
export const RecipeSections: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe } = useRecipePage();
  const isWide = useMediaQuery("(min-width: 1024px)");
  const stepCount = getStepCount(recipe);
  const resetSteps = <ResetSteps />;
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseRecipeTab(searchParams.get("tab"));
  // Opened from "What can I cook?": above the tabs, so it shows with the steps too
  const have = useHaveState();
  const haveCard = have && <HaveCard state={have} />;

  const ingredients = <Ingredients />;
  const steps = <Steps />;
  const note = recipe.note && (
    <div className="flex flex-col gap-1">
      <h2 className="section-label">{t("sections.notes")}</h2>
      <p>{recipe.note}</p>
    </div>
  );

  if (isWide) {
    return (
      <>
        {haveCard}
        <div className="grid grid-cols-5 items-start gap-10">
          <div className="sticky top-20 col-span-2 flex flex-col gap-3">
            <h2 className="section-title">{t("sections.ingredients")}</h2>
            {ingredients}
          </div>
          <div className="col-span-3 flex flex-col gap-3.5">
            <div className="flex min-h-8 items-center justify-between gap-3">
              <h2 className="section-title">
                {t("sections.steps", { number: stepCount })}
              </h2>
              {resetSteps}
            </div>
            {steps}
            {note}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {haveCard}
      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) =>
          setSearchParams((previous) => {
            // Other parameters stay, like the foods of "What can I cook?"
            const next = new URLSearchParams(previous);
            next.set("tab", String(key));
            return next;
          }, { replace: true })}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label={t("sections.label")}>
            <Tabs.Tab id="ingredients">
              {t("sections.ingredients")}
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="steps">
              {t("sections.steps", { number: stepCount })}
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <Tabs.Panel id="ingredients" className="pt-3.5">
          {ingredients}
        </Tabs.Panel>
        <Tabs.Panel id="steps" className="flex flex-col pt-3.5">
          <div className="-mt-1.5 flex justify-end empty:hidden">{resetSteps}</div>
          {steps}
        </Tabs.Panel>
      </Tabs>
      {note}
    </>
  );
};
