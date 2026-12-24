import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { NotebookPen, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { EntryPhoto } from "../entryPhoto/entryPhoto";

interface EntryTileProps {
  entry: MealPlanEntry;
  onOpen: () => void;
}

/**
 * What a slot holds: the recipe's cover (a link to the recipe) and a button with its title (and note) that opens the
 * entry's sheet, which also says who or which rule planned it.
 */
export const EntryTile: FC<EntryTileProps> = ({ entry, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {entry.recipe && entry.recipeId ? (
        <Link to={`/recipe/${entry.recipeId}`} aria-label={t("entry.openRecipe", { title: entry.title })} className="shrink-0">
          <EntryPhoto recipe={{ ...entry.recipe, id: entry.recipeId, title: entry.title }} className="rounded-control size-10" />
        </Link>
      ) : (
        <span className="tint-tile" aria-hidden>
          {entry.recipeId ? <TriangleAlert /> : <NotebookPen />}
        </span>
      )}
      <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start px-2 py-1 text-start" onPress={onOpen}>
        <span className="min-w-0">
          <span className="row-title block truncate">{entry.title}</span>
          {entry.recipeId && !entry.available && <span className="hint block truncate">{t("entry.unavailable")}</span>}
          {entry.note && <span className="hint block truncate">{entry.note}</span>}
        </span>
      </Button>
    </div>
  );
};
