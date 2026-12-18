import type { UserProfile } from "@risu/shared/user";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../components/userAvatar/userAvatar";
import { formatDate } from "../../utils/admin/formatDate";

interface ProfileHeaderProps {
  profile: UserProfile;
}

/** Avatar, name, bio, member since and the number of public recipes. */
export const ProfileHeader: FC<ProfileHeaderProps> = ({ profile }) => {
  const { t } = useTranslation(["userProfile", "common"]);
  return (
    <header className="flex flex-col items-center gap-2 text-center">
      <UserAvatar size="lg" image={profile.avatarUrl} name={profile.displayName} className="size-20" />
      <h1 className="hero-title">{profile.displayName}</h1>
      <p className="hint">{t("common:handle", { username: profile.username })}</p>
      {profile.bio && <p className="max-w-md whitespace-pre-line">{profile.bio}</p>}
      <p className="hint">
        {t("memberSince", { date: formatDate(profile.memberSince) })}
        {" · "}
        {t("recipeCount", { count: profile.publicRecipeCount })}
      </p>
    </header>
  );
};
