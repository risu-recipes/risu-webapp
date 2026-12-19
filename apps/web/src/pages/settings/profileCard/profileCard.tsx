import type { FC } from "react";
import { Card } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { UserAvatar } from "../../../components/userAvatar/userAvatar";
import { useAuth } from "../../../contexts/authContext";
import { shownName } from "../../../utils/shownName";

/** Who is signed in, with the way to the profile. */
export const ProfileCard: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const { user } = useAuth();
  if (!user) return null;
  const name = shownName(user);
  return (
    <Card className="list-card">
      <Link to="/settings/profile" className="list-row px-4 py-3.5">
        <UserAvatar image={user.image} name={name} size="lg" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title truncate">{name}</span>
          <span className="hint truncate">{t("common:handle", { username: user.username })}</span>
        </span>
        <span className="text-accent-ink flex items-center gap-1 text-sm font-semibold">
          {t("index.editProfile")}
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </span>
      </Link>
    </Card>
  );
};
