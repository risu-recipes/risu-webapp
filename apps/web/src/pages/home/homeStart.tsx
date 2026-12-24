import type { FC } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { CollectionsHome } from "../collections/collectionsHome/collectionsHome";
import { Home } from "./home";

/** The start page: the recipe list, or for someone signed in its collections view (`?view=collections`). */
export const HomeStart: FC = () => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return user && params.get("view") === "collections" ? <CollectionsHome /> : <Home />;
};
