import type { RecipeVisibility } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { useCommunities } from "./useCommunities";

/** In a community "public" reaches further than this server */
export function useVisibilityHint(isShown = true): (visibility: RecipeVisibility) => string {
  const { t } = useTranslation("recipe");
  const isInCommunity = useCommunities(isShown).length > 0;
  return (visibility) => (visibility === "public" && isInCommunity ? t("actions.visibilityHintCommunity") : t(`actions.visibilityHint.${visibility}`));
}
