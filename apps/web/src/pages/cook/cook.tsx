import type { FC } from "react";
import { useParams } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { PageLoading } from "../../components/loading/pageLoading";
import { NotFound } from "../../components/notFound/notFound";
import { PrivateRecipe } from "../../components/privateRecipe/privateRecipe";
import { useRecipe } from "../../hooks/useRecipe";
import { CookSession } from "./cookSession/cookSession";

export const Cook: FC = () => {
  const { id = "" } = useParams();
  const { recipe, isLoading, error, retry } = useRecipe(id);

  if (isLoading) {
    return <PageLoading />;
  }

  if (error === "not-found") {
    return <NotFound />;
  }

  if (error === "private") {
    return <PrivateRecipe />;
  }

  if (error || !recipe) {
    return <ErrorState onRetry={retry} />;
  }

  return <CookSession recipe={recipe} />;
};
