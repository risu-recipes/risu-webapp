import type { RecipeOrigin as Origin } from "@risu/shared/recipe";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";
import { ProfileLink } from "@/components/navigation/profileLink/profileLink";
import { ownerName } from "@/utils/ownerName";
import { communityRecipePath } from "@/utils/recipeUtils/communityRecipe";

interface RecipeOriginProps {
  origin: Origin;
}

/** "Based on <title> by <name>" under the title of a copy; the title leads to the original while it can still be opened, the name to the owner's profile. */
export const RecipeOrigin: FC<RecipeOriginProps> = ({ origin }) => {
  const { t } = useTranslation("recipe");
  // People of another server have no account here, only a name
  const name = origin.serverKey ? origin.ownerName : ownerName(origin.ownerId, origin.ownerName);
  const path = origin.serverKey ? communityRecipePath(origin.serverKey, origin.recipeId) : `/recipe/${origin.recipeId}`;
  return (
    <div className="flex items-center gap-2">
      <UserAvatar size="sm" name={name} />
      <p className={origin.available ? undefined : "text-muted"}>
        <Trans
          t={t}
          i18nKey={origin.available ? "community.basedOn" : "community.basedOnGone"}
          values={{ title: origin.title, name }}
          components={{
            recipe: <Link to={path} className="text-link" />,
            person: origin.serverKey ? <span /> : <ProfileLink userId={origin.ownerId} username={origin.ownerUsername} />,
          }}
        />
      </p>
    </div>
  );
};
