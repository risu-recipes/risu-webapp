import type { FC } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { CollectionsHome } from "../collections/collectionsHome/collectionsHome";
import { Home } from "./home";

/** Signed-in users also have the collections view (`?view=collections`) */
export const HomeStart: FC = () => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  return user && params.get("view") === "collections" ? <CollectionsHome /> : <Home />;
};
