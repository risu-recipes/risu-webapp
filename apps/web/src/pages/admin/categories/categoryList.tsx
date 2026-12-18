import type { AdminCategory } from "@risu/shared/category";
import type { FC } from "react";
import { Button, Card, Description, Label, ListBox } from "@heroui/react";
import { Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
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
  return (
    <Card className="list-card">
      <ListBox aria-label={t("listLabel")}>
        {categories.map((category) => {
          const visual = getCategoryVisual([category]);
          return (
            <ListBox.Item key={category.id} id={category.id} textValue={category.name} onAction={() => onSelect(category)}>
              <div className="tint-tile" data-tint={visual.tint ?? "neutral"} aria-hidden>
                <visual.icon />
              </div>
              <div className="flex flex-col">
                <Label>{category.name}</Label>
                <Description>{formatCategoryHint(category.recipeCount)}</Description>
              </div>
              <Pencil className="ms-auto" aria-label={t("edit", { name: category.name })} role="img" />
            </ListBox.Item>
          );
        })}
      </ListBox>
      <div className="p-2">
        <Button fullWidth variant="secondary" onPress={onNew}>
          <Plus />
          {t("newCategory")}
        </Button>
      </div>
    </Card>
  );
};
