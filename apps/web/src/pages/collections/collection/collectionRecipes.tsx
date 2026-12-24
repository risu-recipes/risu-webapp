import type { Collection } from "@risu/shared/collection";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC, RefObject } from "react";
import type { Selection } from "@/components/lists/selection/useSelection";
import type { RecipeCategory } from "@/models/recipe";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SelectionHeader } from "@/components/lists/selection/selectionHeader";
import { useHoldToSelect } from "@/components/lists/selection/useHoldToSelect";
import { CollectionRecipeRow } from "./collectionRecipeRow";
import { SelectedRecipesBar } from "./selectedRecipesBar";

interface CollectionRecipesProps {
  collection: Collection;
  categories: RecipeCategory[];
  viewerId?: string;
  selection: Selection<RecipeSummary>;
  /** The button that ends selecting */
  stopRef: RefObject<HTMLButtonElement | null>;
  /** Loads the collection again after several recipes were changed */
  onChanged: () => void;
}

/** The recipes of a collection in their order: a tap opens one, and holding one starts selecting. */
export const CollectionRecipes: FC<CollectionRecipesProps> = ({ collection, categories, viewerId, selection, stopRef, onChanged }) => {
  const { t } = useTranslation("community");
  const { recipes, unavailableRecipeIds } = collection;
  const isOwner = collection.owner.id === viewerId;
  const { isSelecting } = selection;
  const holdToSelect = useHoldToSelect(selection);
  if (recipes.length === 0) {
    // With only entries that cannot be opened, the line about those says enough
    if (unavailableRecipeIds.length > 0) return null;
    return (
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <p className="row-title">{isOwner ? t("collection.emptyTitle") : t("collection.emptyOther")}</p>
        {isOwner && <p className="hint max-w-xs">{t("collection.emptyText")}</p>}
      </div>
    );
  }
  return (
    // The gap is that of the page: the header of a selection takes the place of the button above, and the list stays where it is
    <section className={`flex flex-col gap-4 ${viewerId ? "long-press-area" : ""}`} aria-label={t("collection.recipesLabel")} {...(viewerId && holdToSelect)}>
      {isSelecting && (
        <>
          <SelectionHeader selection={selection} stopRef={stopRef} />
          <SelectedRecipesBar selection={selection} ownCollectionId={isOwner ? collection.id : undefined} reload={onChanged} />
        </>
      )}
      <Card className="list-card">
        <ul className="divide-border divide-y">
          {recipes.map((recipe) => (
            <li key={recipe.id} className={isSelecting ? "flex px-3 py-1" : "flex"}>
              <CollectionRecipeRow
                recipe={recipe}
                categories={categories}
                viewerId={viewerId}
                isShared={collection.visibility !== "private"}
                check={isSelecting ? { isSelected: selection.isSelected(recipe.id), onToggle: selection.toggle } : undefined}
              />
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
};
