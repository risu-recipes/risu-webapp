import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { shownName } from "@risu/shared/user";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../../../components/userAvatar/userAvatar";
import { formatMonth } from "../../../../utils/admin/formatDate";

/** Avatar, name, handle and email, and one line with the join month and the recipe count. */
export const UserHeader: FC<{ user: AdminUser }> = ({ user }) => {
  const { t } = useTranslation(["admin", "common"]);
  return (
    <div className="flex items-center gap-4">
      <UserAvatar name={shownName(user)} size="lg" className="size-14 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="section-title truncate">{shownName(user)}</h2>
        <span className="hint truncate">{t("common:handle", { username: user.username })} · {user.email}</span>
        <span className="hint">{t("userPage.meta", { date: formatMonth(user.createdAt), recipes: t("users.recipes", { count: user.recipeCount }) })}</span>
      </div>
    </div>
  );
};
