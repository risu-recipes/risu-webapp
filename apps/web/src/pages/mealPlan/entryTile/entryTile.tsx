import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { EntryPicture } from "./entryPicture";
import { EntryText } from "./entryText";

interface EntryTileProps {
  entry: MealPlanEntry;
  onOpen: () => void;
}

export const EntryTile: FC<EntryTileProps> = ({ entry, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {entry.recipe && entry.recipeId ? (
        <Link to={`/recipe/${entry.recipeId}`} aria-label={t("entry.openRecipe", { title: entry.title })} className="shrink-0">
          <EntryPicture entry={entry} />
        </Link>
      ) : (
        <EntryPicture entry={entry} />
      )}
      <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start px-2 py-1 text-start" onPress={onOpen}>
        <EntryText entry={entry} />
      </Button>
    </div>
  );
};
