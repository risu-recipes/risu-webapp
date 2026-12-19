import type { AdminCategory } from "@risu/shared/category";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { EditList } from "../../../components/editList/editList";
import { getCategoryVisual } from "../../../utils/recipeUtils/categoryVisual";
import { formatCategoryHint } from "./utils/categoryHint";

interface CategoryListProps {
  categories: AdminCategory[];
  onSelect: (category: AdminCategory) => void;
  onNew: () => void;
}

/** Card with a row per category (tinted icon, name and recipe count) and the button for a new one. */
export const CategoryList: FC<CategoryListProps> = ({ categories, onSelect, onNew }) => {
  const { t } = useTranslation("categories");
  const items = categories.map((category) => {
    const visual = getCategoryVisual([category]);
    return {
      id: category.id,
      name: category.name,
      description: formatCategoryHint(category.recipeCount),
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
