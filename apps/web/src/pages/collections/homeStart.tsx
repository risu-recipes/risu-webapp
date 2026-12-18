import type { FC } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { Home } from "../home/home";
import { CollectionsHome } from "./collectionsHome/collectionsHome";

/** The start page: the recipe list, or its collections view (`?view=collections`) for someone signed in. */
export const HomeStart: FC = () => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return user && params.get("view") === "collections" ? <CollectionsHome /> : <Home />;
};
