import type { FC } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { HaveHome } from "../have/haveHome";
import { haveView } from "../have/haveParams";
import { Home } from "../home/home";
import { CollectionsHome } from "./collectionsHome/collectionsHome";

/** The start page: the recipe list, or for someone signed in its collections view (`?view=collections`) or "What I have" (`?view=have`). */
export const HomeStart: FC = () => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const view = user ? params.get("view") : null;
  if (view === "collections") return <CollectionsHome />;
  if (view === haveView) return <HaveHome />;
  return <Home />;
};
