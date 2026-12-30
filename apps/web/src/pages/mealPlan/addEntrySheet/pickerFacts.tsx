import type { DiscoverRecipe } from "@risu/shared/community";
import type { FC } from "react";
import { isCommunityRecipe } from "@risu/shared/community";
import { useTranslation } from "react-i18next";
import { ServerName } from "@/components/badges/serverName/serverName";
import { useAuth } from "@/contexts/authContext";
import { ownerName } from "@/utils/ownerName";
import { formatSetDuration } from "@/utils/recipeUtils/recipeFacts";
import { getTotalTime } from "@/utils/recipeUtils/recipeHelpers";

/** "35 min · by Anna"; a recipe from elsewhere names its server or source instead */
export const PickerFacts: FC<{ recipe: DiscoverRecipe }> = ({ recipe }) => {
  const { t } = useTranslation("recipe");
  const { user } = useAuth();
  const time = formatSetDuration(getTotalTime(recipe));
  if (isCommunityRecipe(recipe)) {
    return (
      <span className="hint flex items-center gap-1">
        {time && <span className="shrink-0">{`${time} ·`}</span>}
        <ServerName server={recipe.server} />
      </span>
    );
  }
  const maker = recipe.owner.id === user?.id ? undefined : t("by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  return <span className="hint block truncate">{[time, maker].filter(Boolean).join(" · ")}</span>;
};
