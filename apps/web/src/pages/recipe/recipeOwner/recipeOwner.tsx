import type { RecipeOwner as Owner } from "@risu/shared/recipe";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { ownerName } from "../../../utils/ownerName";
import { profilePath } from "../../../utils/profile/profilePath";

interface RecipeOwnerProps {
  owner: Owner;
}

/** "by <name>" under the title of someone else's recipe; the name leads to their profile. */
export const RecipeOwner: FC<RecipeOwnerProps> = ({ owner }) => {
  const { t } = useTranslation("recipe");
  const path = profilePath(owner);
  const name = ownerName(owner.id, owner.displayName);
  const content = (
    <>
      <UserAvatar size="sm" name={name} />
      <span className="font-medium">{t("by", { name })}</span>
    </>
  );
  return path ? (
    <Link to={path} className="flex w-fit items-center gap-2">
      {content}
    </Link>
  ) : (
    <div className="flex items-center gap-2">{content}</div>
  );
};
