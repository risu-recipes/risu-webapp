import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { CollectionDraft } from "./collectionDraft";
import type { RecipeCategory } from "@/models/recipe";
import { Button, Card } from "@heroui/react";
import { Plus, X } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { SortableList } from "@/components/lists/sortableList/sortableList";
import { useFocusAfter } from "@/hooks/useFocusAfter";
import { moveTo } from "@/utils/listOps";
import { CollectionRecipeRow } from "../collection/collectionRecipeRow";
import { UnavailableEntryRow } from "./unavailableEntryRow";

interface EditableRecipesProps {
  recipes: RecipeSummary[];
  unavailableRecipeIds: string[];
  categories: RecipeCategory[];
  viewerId: string;
  /** Others can see the collection */
  isShared: boolean;
  onChange: (changes: Pick<Partial<CollectionDraft>, "recipes" | "unavailableRecipeIds">) => void;
  onAdd: () => void;
}

/** The recipes in edit mode: a handle to move each and a × to take it out, both only in the draft. */
export const EditableRecipes: FC<EditableRecipesProps> = ({ recipes, unavailableRecipeIds, categories, viewerId, isShared, onChange, onAdd }) => {
  const { t } = useTranslation("community");
  const sectionRef = useRef<HTMLElement>(null);
  const removedAtRef = useRef(0);
  // The × that was pressed goes with its row: the focus goes to the next one, or to "Add recipes" after the last
  const focusNext = useFocusAfter(() => {
    const [add, ...removers] = sectionRef.current?.querySelectorAll<HTMLElement>("button:not(.drag-handle)") ?? [];
    (removers[Math.min(removedAtRef.current, removers.length - 1)] ?? add)?.focus({ preventScroll: true });
  });
  const remove = (index: number, changes: Parameters<typeof onChange>[0]) => {
    removedAtRef.current = index;
    onChange(changes);
    focusNext();
  };

  return (
    <section ref={sectionRef} className="flex flex-col gap-2" aria-label={t("collection.recipesLabel")}>
      <div className="flex items-center gap-3">
        <p className="section-label min-w-0 flex-1 px-1">{t("collection.recipes", { count: recipes.length })}</p>
        <Button size="sm" variant="secondary" onPress={onAdd}>
          <Plus />
          {t("addRecipes.button")}
        </Button>
      </div>
      {recipes.length + unavailableRecipeIds.length > 0 && (
        <Card className="list-card">
          <SortableList
            as="ul"
            itemAs="li"
            className="divide-border divide-y"
            itemClassName="flex items-center gap-3 p-3 picture-row"
            items={recipes}
            getId={(recipe) => recipe.id}
            getName={(recipe) => recipe.title}
            onReorder={(from, to) => onChange({ recipes: moveTo(recipes, from, to) })}
            renderItem={(recipe, index, handle) => (
              <CollectionRecipeRow
                recipe={recipe}
                categories={categories}
                viewerId={viewerId}
                isShared={isShared}
                edit={{
                  handle,
                  end: (
                    <Button isIconOnly size="sm" variant="ghost" aria-label={t("collection.removeRecipe", { title: recipe.title })} onPress={() => remove(index, { recipes: recipes.filter(({ id }) => id !== recipe.id) })}>
                      <X />
                    </Button>
                  ),
                }}
              />
            )}
            footer={unavailableRecipeIds.map((id, index) => (
              <UnavailableEntryRow key={id} onRemove={() => remove(recipes.length + index, { unavailableRecipeIds: unavailableRecipeIds.filter((entry) => entry !== id) })} />
            ))}
          />
        </Card>
      )}
    </section>
  );
};
