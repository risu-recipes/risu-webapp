import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { Chip, ListBox } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { formatDate } from "../../../utils/admin/formatDate";
import { shownName } from "../../../utils/shownName";

interface UserRowProps {
  user: AdminUser;
  isSelf: boolean;
  onOpen: () => void;
}

/** One user in the list: name, role, username and email, recipe count and, when suspended, until when. */
export const UserRow: FC<UserRowProps> = ({ user, isSelf, onOpen }) => {
  const { t } = useTranslation(["admin", "common"]);
  const name = shownName(user);
  return (
    <ListBox.Item id={user.id} textValue={name} onAction={onOpen}>
      <UserAvatar name={name} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="row-title truncate">{name}</span>
          <Chip size="sm" color={user.role === "admin" ? "accent" : "default"} variant="soft">
            {user.role === "admin" ? t("users.roleAdmin") : t("users.roleUser")}
          </Chip>
          {user.twoFactorEnabled && <Chip size="sm" variant="soft">{t("users.twoFactorBadge")}</Chip>}
          {isSelf && <Chip size="sm" variant="soft">{t("users.youBadge")}</Chip>}
        </span>
        <span className="hint truncate">{t("common:handle", { username: user.username })} · {user.email}</span>
        <span className="hint">{t("users.recipes", { count: user.recipeCount })}</span>
        {user.banned && (
          <span className="text-danger text-sm">
            {user.banExpires ? t("users.suspendedUntil", { date: formatDate(user.banExpires) }) : t("users.suspended")}
          </span>
        )}
      </div>
      <ChevronRight className="list-chevron" aria-hidden />
    </ListBox.Item>
  );
};
