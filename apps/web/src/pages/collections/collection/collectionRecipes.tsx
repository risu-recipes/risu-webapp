import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import type { useCollectionActions } from "./useCollectionActions";
import type { RecipeCategory } from "@/models/recipe";
import { Button, Card } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SelectButton } from "@/components/lists/selection/selectButton";
import { SelectionHeader } from "@/components/lists/selection/selectionHeader";
import { useFocusHandover } from "@/components/lists/selection/useFocusHandover";
import { useHoldToSelect } from "@/components/lists/selection/useHoldToSelect";
import { useSelection } from "@/components/lists/selection/useSelection";
import { SortableList } from "@/components/lists/sortableList/sortableList";
import { CollectionRecipeRow } from "./collectionRecipeRow";
import { CollectionRowMenu } from "./collectionRowMenu";
import { SelectedRecipesBar } from "./selectedRecipesBar";
import { UnavailableEntryRow } from "./unavailableEntryRow";

interface CollectionRecipesProps {
  collection: Collection;
  categories: RecipeCategory[];
  viewerId?: string;
  /** Present for the owner, who can reorder and remove */
  actions?: ReturnType<typeof useCollectionActions>;
  /** Present for the owner: opens the sheet that adds recipes from the library */
  onAddRecipes?: () => void;
  /** Loads the collection again after several recipes were changed */
  onChanged: () => void;
}

const AddRecipesButton: FC<{ onPress: () => void; className?: string }> = ({ onPress, className }) => {
  const { t } = useTranslation("community");
  return (
    <Button size="sm" variant="secondary" className={className} onPress={onPress}>
      <Plus />
      {t("addRecipes.button")}
    </Button>
  );
};

const LIST_CLASS = "divide-border divide-y";
const ROW_CLASS = "flex items-center gap-3 p-3";

/** The recipes of a collection in their order, with the owner's handles and menus. */
export const CollectionRecipes: FC<CollectionRecipesProps> = ({ collection, categories, viewerId, actions, onAddRecipes, onChanged }) => {
  const { t } = useTranslation(["community", "selection"]);
  const { recipes, unavailableRecipeIds } = collection;
  const selection = useSelection(recipes, recipes, viewerId !== undefined);
  const { isSelecting } = selection;
  const { startRef, stopRef } = useFocusHandover(isSelecting);
  const holdToSelect = useHoldToSelect(selection);
  if (recipes.length === 0 && unavailableRecipeIds.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <p className="row-title">{actions ? t("collection.emptyTitle") : t("collection.emptyOther")}</p>
        {actions && <p className="hint max-w-xs">{t("collection.emptyText")}</p>}
        {onAddRecipes && <AddRecipesButton onPress={onAddRecipes} className="mt-3" />}
      </div>
    );
  }
  return (
    <section className={`flex flex-col gap-2 ${viewerId ? "long-press-area" : ""}`} {...(viewerId && holdToSelect)}>
      {isSelecting ? (
        <>
          <SelectionHeader selection={selection} stopRef={stopRef} />
          <SelectedRecipesBar selection={selection} ownCollectionId={actions && collection.id} reload={onChanged} />
        </>
      ) : (
        <div className="flex items-center gap-3">
          <h2 className="section-label min-w-0 flex-1 px-1">{t("collection.recipes", { count: recipes.length })}</h2>
          {viewerId && recipes.length > 0 && <SelectButton buttonRef={startRef} label={t("selection:start")} onPress={() => selection.start()} />}
          {onAddRecipes && <AddRecipesButton onPress={onAddRecipes} />}
        </div>
      )}
      {actions && !isSelecting ? (
        <Card className="list-card">
          <SortableList
            as="ul"
            itemAs="li"
            className={LIST_CLASS}
            itemClassName={`${ROW_CLASS} picture-row`}
            items={recipes}
            getId={(recipe) => recipe.id}
            getName={(recipe) => recipe.title}
            onReorder={(from, to) => actions.moveTo(recipes[from]!.id, to)}
            renderItem={(recipe, index, handle) => (
              <CollectionRecipeRow
                recipe={recipe}
                categories={categories}
                viewerId={viewerId}
                handle={handle}
                menu={(
                  <CollectionRowMenu
                    title={recipe.title}
                    isFirst={index === 0}
                    isLast={index === recipes.length - 1}
                    onMove={(direction) => void actions.move(recipe.id, direction)}
                    onRemove={() => void actions.remove(recipe.id)}
                  />
                )}
              />
            )}
            footer={unavailableRecipeIds.map((id) => (
              <UnavailableEntryRow key={id} isDisabled={actions.isPending} onRemove={() => void actions.remove(id)} />
            ))}
          />
        </Card>
      ) : (
        // While selecting without handles and menus, and without the entries the owner cannot open: they can only be removed
        <Card className="list-card">
          <ul className={LIST_CLASS}>
            {recipes.map((recipe) => (
              <li key={recipe.id} className={isSelecting ? "flex px-3 py-1" : ROW_CLASS}>
                <CollectionRecipeRow
                  recipe={recipe}
                  categories={categories}
                  viewerId={viewerId}
                  check={isSelecting ? { isSelected: selection.isSelected(recipe.id), onToggle: selection.toggle } : undefined}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
};
