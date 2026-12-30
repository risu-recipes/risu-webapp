import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { sortContents } from "@risu/shared/foods/contents";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { UnsuitableMark } from "@/components/badges/unsuitableMark/unsuitableMark";
import { entryRecipeOf } from "../utils/entryRecipe";
import { EntryPicture } from "./entryPicture";
import { EntryText } from "./entryText";

interface EntryTileProps {
  entry: MealPlanEntry;
  onOpen: () => void;
}

export const EntryTile: FC<EntryTileProps> = ({ entry, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  const shown = entryRecipeOf(entry);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {shown ? (
        <Link to={shown.path} aria-label={t("entry.openRecipe", { title: entry.title })} className="shrink-0">
          <EntryPicture entry={entry} />
        </Link>
      ) : (
        <EntryPicture entry={entry} />
      )}
      <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start px-2 py-1 text-start" onPress={onOpen}>
        <EntryText entry={entry}>
          <UnsuitableMark isOneLine contents={sortContents(entry.unsuitableFor.flatMap(({ contents }) => contents))} label={t("entry.unsuitable")} />
        </EntryText>
      </Button>
    </div>
  );
};
