import type { FC, ReactNode } from "react";
import type { Recipe } from "@/models/recipe";
import { PageLoading } from "@/components/loading/pageLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { NotFound } from "@/components/states/notFound/notFound";
import { PrivateRecipe } from "@/components/states/privateRecipe/privateRecipe";
import { useRecipe } from "@/hooks/useRecipe";

interface RecipeGateProps {
  id: string;
  /** What shows while the recipe loads; a full-page spinner when left out */
  loading?: ReactNode;
  /** What shows for a recipe that does not exist (or is hidden from a logged-in viewer); the not-found page when left out */
  notFound?: ReactNode;
  /** The loaded recipe, and a way to load it again after a change made on the page */
  children: (recipe: Recipe, actions: { reload: () => void }) => ReactNode;
}

/**
 * Loads one recipe and shows its screen only when it is there: the recipe page, cook mode and the editor all start
 * with the same four cases (loading, not found, private, failed with "Try again").
 */
export const RecipeGate: FC<RecipeGateProps> = ({ id, loading, notFound, children }) => {
  const { recipe, isLoading, error, retry, reload } = useRecipe(id);

  if (isLoading) return loading ?? <PageLoading />;
  if (error === "not-found") return notFound ?? <NotFound />;
  if (error === "private") return <PrivateRecipe />;
  if (error || !recipe) return <ErrorState onRetry={retry} />;
  return children(recipe, { reload });
};
