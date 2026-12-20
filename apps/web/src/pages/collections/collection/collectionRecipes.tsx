import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import type { useCollectionActions } from "../../../hooks/useCollectionActions";
import type { RecipeCategory } from "../../../models/recipe";
import { Button, Card } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { CollectionRecipeRow } from "./collectionRecipeRow";
import { CollectionRowMenu } from "./collectionRowMenu";
import { UnavailableEntryRow } from "./unavailableEntryRow";

interface CollectionRecipesProps {
  collection: Collection;
  categories: RecipeCategory[];
  viewerId?: string;
  /** Present for the owner, who can reorder and remove */
  actions?: ReturnType<typeof useCollectionActions>;
  /** Present for the owner: opens the sheet that adds recipes from the library */
  onAddRecipes?: () => void;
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
export const CollectionRecipes: FC<CollectionRecipesProps> = ({ collection, categories, viewerId, actions, onAddRecipes }) => {
  const { t } = useTranslation("community");
  const { recipes, unavailableRecipeIds } = collection;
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
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="section-label px-1">{t("collection.recipes", { count: recipes.length })}</h2>
        {onAddRecipes && <AddRecipesButton onPress={onAddRecipes} />}
      </div>
      {actions ? (
        <Card className="list-card">
          <SortableList
            as="ul"
            itemAs="li"
            className={LIST_CLASS}
            itemClassName={ROW_CLASS}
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
        <Card className="list-card">
          <ul className={LIST_CLASS}>
            {recipes.map((recipe) => (
              <li key={recipe.id} className={ROW_CLASS}>
                <CollectionRecipeRow recipe={recipe} categories={categories} viewerId={viewerId} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
};
