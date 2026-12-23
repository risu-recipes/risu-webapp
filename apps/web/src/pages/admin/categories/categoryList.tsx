import type { AdminCategory } from "@risu/shared/category";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { EditList } from "../../../components/editList/editList";
import { formatPercent } from "../../../utils/numberUtils";
import { getCategoryVisual } from "../../../utils/recipeUtils/categoryVisual";
import { formatCategoryHint } from "./utils/categoryHint";

interface CategoryListProps {
  categories: AdminCategory[];
  onSelect: (category: AdminCategory) => void;
  onNew: () => void;
}

/** "18 recipes", or with the share of the day: "18 recipes · 25% of the day" */
const CategoryHint: FC<{ category: AdminCategory }> = ({ category }) => {
  const { t } = useTranslation("categories");
  if (category.mealShare === null) return formatCategoryHint(category.recipeCount);
  return <Trans t={t} i18nKey="hint.recipesWithShare" count={category.recipeCount} values={{ count: category.recipeCount, share: formatPercent(category.mealShare) }} components={{ share: <span className="hint-emphasis" /> }} />;
};

/** Card with a row per category (tinted icon, name, recipe count and share of the day) and the button for a new one. */
export const CategoryList: FC<CategoryListProps> = ({ categories, onSelect, onNew }) => {
  const { t } = useTranslation("categories");
  const items = categories.map((category) => {
    const visual = getCategoryVisual([category]);
    return {
      id: category.id,
      name: category.name,
      description: <CategoryHint category={category} />,
      icon: (
        <div className="tint-tile" data-tint={visual.tint ?? "neutral"} aria-hidden>
          <visual.icon />
        </div>
      ),
      editLabel: t("edit", { name: category.name }),
    };
  });
  return (
    <EditList
      label={t("listLabel")}
      items={items}
      onSelect={(id) => {
        const category = categories.find((entry) => entry.id === id);
        if (category) onSelect(category);
      }}
      newLabel={t("newCategory")}
      onNew={onNew}
    />
  );
};
