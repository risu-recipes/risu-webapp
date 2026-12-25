import type { CommunityMember } from "@risu/shared/community";
import type { FC } from "react";
import { Button, Chip } from "@heroui/react";
import { Ellipsis, Server } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatRelativeTime } from "@/utils/dates/formatRelativeTime";
import { hostOf } from "../utils/hostOf";

interface ServerRowProps {
  server: CommunityMember;
  /** Opens the sheet to make it the admin or remove it; only on the admin server, for the others */
  onManage?: () => void;
}

/** One server of a community: name, address, how many recipes it shares or why it does not, and whether it is the admin. */
export const ServerRow: FC<ServerRowProps> = ({ server, onManage }) => {
  const { t } = useTranslation("communities");
  const problem = server.needsUpdate
    ? t("page.needsUpdate")
    : server.failingSince && t("page.failing", { ago: formatRelativeTime(server.failingSince) });
  return (
    <li className="list-row py-2.5 ps-4 pe-2">
      <Server className="text-muted size-5 shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{server.isSelf ? t("page.self", { name: server.name }) : server.name}</span>
        <span className="hint truncate">{hostOf(server.origin)}</span>
        {problem
          ? <span className="text-danger text-sm">{problem}</span>
          : <span className="hint">{server.recipeCount === null ? t("page.recipesUnknown") : t("page.recipes", { count: server.recipeCount })}</span>}
      </span>
      {server.isAdmin && <Chip size="sm" className="me-2">{t("page.admin")}</Chip>}
      {onManage && (
        <Button isIconOnly size="sm" variant="ghost" aria-label={t("server.manage", { name: server.name })} onPress={onManage}>
          <Ellipsis />
        </Button>
      )}
    </li>
  );
};
