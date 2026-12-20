import type { FC } from "react";
import type { PrintLayout } from "./printLayout";
import { branding } from "@risu/shared/branding";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { PrintGlance, usePrintGlance } from "./printGlance";
import { PrintIngredients } from "./printIngredients";
import { printSourceText, runningHeadCss } from "./printLayout";
import { PrintSteps } from "./printSteps";
import "./print.css";

interface PrintSheetProps {
  layout: PrintLayout;
}

/** The printed recipe, from the print mockups: no photo and no rating; amounts as chosen on the recipe page. */
export const PrintSheet: FC<PrintSheetProps> = ({ layout }) => {
  const { t } = useTranslation("recipe");
  const { recipe } = useRecipePage();
  const sources = recipe.sources.map(printSourceText).filter(Boolean);
  const categories = recipe.categories.map((category) => category.name).join(" · ");
  const { meta, makesText } = usePrintGlance();
  const headDetail = [makesText, meta.total || meta.prep || meta.cook].filter(Boolean).join(" · ");

  return (
    <article className="print-sheet" data-layout={layout}>
      {layout === "stacked" && <style>{runningHeadCss(recipe.title, headDetail)}</style>}
      <header className="print-header">
        {categories && <div className="print-label">{categories}</div>}
        <h1 className="print-title">{recipe.title}</h1>
        {recipe.description && <p className="print-description">{recipe.description}</p>}
      </header>
      <PrintGlance />
      <div className="print-body">
        <PrintIngredients />
        <div className="print-method">
          <PrintSteps />
          {recipe.note && (
            <aside className="print-notes">
              <h2 className="print-label">{t("sections.notes")}</h2>
              <p>{recipe.note}</p>
            </aside>
          )}
        </div>
      </div>
      <footer className="print-footer">
        <span>{sources.length > 0 && `${t("sources.label")} ${sources.join("; ")}`}</span>
        <span className="print-mark">
          <img className="print-logo" src="/logo.svg" alt="" />
          <span className="print-brand">{branding.name}</span>
        </span>
      </footer>
    </article>
  );
};
