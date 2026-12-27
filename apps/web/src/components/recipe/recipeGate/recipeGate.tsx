import type { FC, ReactNode } from "react";
import type { Recipe } from "@/models/recipe";
import { PageLoading } from "@/components/loading/pageLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { NotFound } from "@/components/states/notFound/notFound";
import { PrivateRecipe } from "@/components/states/privateRecipe/privateRecipe";
import { useRecipe } from "@/hooks/useRecipe";

interface RecipeGateProps {
  id: string;
  /** A full-page spinner when left out */
  loading?: ReactNode;
  /** Also for recipes hidden from a logged-in viewer; not-found page when left out */
  notFound?: ReactNode;
  children: (recipe: Recipe, actions: { reload: () => void }) => ReactNode;
}

export const RecipeGate: FC<RecipeGateProps> = ({ id, loading, notFound, children }) => {
  const { recipe, isLoading, error, retry, reload } = useRecipe(id);

  if (isLoading) return loading ?? <PageLoading />;
  if (error === "not-found") return notFound ?? <NotFound />;
  if (error === "private") return <PrivateRecipe />;
  if (error || !recipe) return <ErrorState onRetry={retry} />;
  return children(recipe, { reload });
};
