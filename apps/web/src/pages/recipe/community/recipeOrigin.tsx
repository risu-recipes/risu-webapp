import type { RecipeOrigin as Origin } from "@risu/shared/recipe";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ProfileLink } from "../../../components/profileLink/profileLink";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { ownerName } from "../../../utils/ownerName";

interface RecipeOriginProps {
  origin: Origin;
}

/** "Based on <title> by <name>" under the title of a copy; the title leads to the original while it can still be opened, the name to the owner's profile. */
export const RecipeOrigin: FC<RecipeOriginProps> = ({ origin }) => {
  const { t } = useTranslation("recipe");
  const name = ownerName(origin.ownerId, origin.ownerName);
  return (
    <div className="flex items-center gap-2">
      <UserAvatar size="sm" name={name} />
      <p className={origin.available ? undefined : "text-muted"}>
        <Trans
          t={t}
          i18nKey={origin.available ? "community.basedOn" : "community.basedOnGone"}
          values={{ title: origin.title, name }}
          components={{
            recipe: <Link to={`/recipe/${origin.recipeId}`} className="text-accent-ink font-medium" />,
            person: <ProfileLink userId={origin.ownerId} username={origin.ownerUsername} />,
          }}
        />
      </p>
    </div>
  );
};
