import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { NotebookPen, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { entrySubtitle } from "../utils/entrySubtitle";

interface EntryTileProps {
  entry: MealPlanEntry;
  /** Whether the plan is shared; then manual entries say who added them */
  isShared: boolean;
  onOpen: () => void;
}

/** What a slot holds: the recipe's cover (a link to the recipe) and a button with its title (and note) that opens the entry's menu. */
export const EntryTile: FC<EntryTileProps> = ({ entry, isShared, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  const subtitle = entrySubtitle(entry, isShared);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {entry.recipe && entry.recipeId ? (
        <Link to={`/recipe/${entry.recipeId}`} aria-label={t("entry.openRecipe", { title: entry.title })} className="shrink-0">
          <RecipePhoto recipe={{ id: entry.recipeId, title: entry.title, hasCover: entry.recipe.hasCover, imageVersion: entry.recipe.imageVersion }} className="rounded-control size-10" />
        </Link>
      ) : (
        <span className="tint-tile" aria-hidden>
          {entry.recipeId ? <TriangleAlert /> : <NotebookPen />}
        </span>
      )}
      <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start px-2 py-1 text-start" onPress={onOpen}>
        <span className="min-w-0">
          <span className="row-title block truncate">{entry.title}</span>
          {subtitle && <span className="hint block truncate">{subtitle}</span>}
          {entry.note && <span className="hint block truncate italic">{entry.note}</span>}
        </span>
      </Button>
    </div>
  );
};
