import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import type { useCollectionActions } from "../../../hooks/useCollectionActions";
import type { RecipeCategory } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { CollectionRecipeRow } from "./collectionRecipeRow";
import { CollectionRowMenu } from "./collectionRowMenu";
import { UnavailableEntryRow } from "./unavailableEntryRow";

interface CollectionRecipesProps {
  collection: Collection;
  categories: RecipeCategory[];
  viewerId?: string;
  /** Present for the owner, who can reorder and remove */
  actions?: ReturnType<typeof useCollectionActions>;
}

/** The recipes of a collection in their order, with the owner's menus. */
export const CollectionRecipes: FC<CollectionRecipesProps> = ({ collection, categories, viewerId, actions }) => {
  const { t } = useTranslation("community");
  const { recipes, unavailableRecipeIds } = collection;
  if (recipes.length === 0 && unavailableRecipeIds.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <p className="row-title">{actions ? t("collection.emptyTitle") : t("collection.emptyOther")}</p>
        {actions && <p className="hint max-w-xs">{t("collection.emptyText")}</p>}
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      <h2 className="section-label px-1">{t("collection.recipes", { count: recipes.length })}</h2>
      <ul className="border-border bg-surface rounded-card divide-border divide-y border">
        {recipes.map((recipe, index) => (
          <CollectionRecipeRow
            key={recipe.id}
            recipe={recipe}
            categories={categories}
            viewerId={viewerId}
            menu={actions && (
              <CollectionRowMenu
                title={recipe.title}
                isFirst={index === 0}
                isLast={index === recipes.length - 1}
                onMove={(direction) => void actions.move(recipe.id, direction)}
                onRemove={() => void actions.remove(recipe.id)}
              />
            )}
          />
        ))}
        {actions && unavailableRecipeIds.map((id) => (
          <UnavailableEntryRow key={id} isDisabled={actions.isPending} onRemove={() => void actions.remove(id)} />
        ))}
      </ul>
    </section>
  );
};
