import type { AdminCommunity, CommunityMember } from "@risu/shared/community";
import type { FC } from "react";
import type { useCommunityPage } from "./useCommunityPage";
import { Card, ListBox } from "@heroui/react";
import { Crown, LogOut } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { formatDate } from "@/utils/dates/formatDate";
import { hostOf } from "../utils/hostOf";
import { ServerRow } from "./serverRow";

type Step = "menu" | "admin" | "remove";

interface ServerListProps {
  community: AdminCommunity;
  actions: Pick<ReturnType<typeof useCommunityPage>, "isPending" | "makeAdmin" | "remove">;
}

/** The servers of a community; on the admin server each other one has a sheet to make it the admin or remove it (both ask to confirm). */
export const ServerList: FC<ServerListProps> = ({ community, actions }) => {
  const { t } = useTranslation("communities");
  const [selected, setSelected] = useState<{ server: CommunityMember; step: Step } | null>(null);
  const close = () => setSelected(null);
  const server = selected?.server;
  const name = server?.name ?? "";
  const go = (step: Step) => () => server && setSelected({ server, step });

  const confirm = async (action: (key: string, name: string) => Promise<boolean>) => {
    if (server && (await action(server.key, server.name))) close();
  };

  return (
    <>
      <Card className="list-card">
        <ul aria-label={t("page.servers")}>
          {community.members.map((member) => (
            <ServerRow key={member.key} server={member} onManage={community.isAdmin && !member.isSelf ? () => setSelected({ server: member, step: "menu" }) : undefined} />
          ))}
        </ul>
      </Card>

      <ResponsiveDialog
        isOpen={selected?.step === "menu"}
        onOpenChange={(open) => !open && close()}
        title={name}
        description={server && t("server.since", { host: hostOf(server.origin), date: formatDate(server.joinedAt) })}
      >
        <ResponsiveDialog.Body>
          <Card className="list-card">
            <ListBox aria-label={t("server.manage", { name })}>
              <SettingsRow id="admin" icon={<Crown />} title={t("server.makeAdmin")} description={t("server.makeAdminHint")} onPress={go("admin")} />
              <SettingsRow id="remove" variant="danger" icon={<LogOut />} title={t("server.remove")} onPress={go("remove")} />
            </ListBox>
          </Card>
        </ResponsiveDialog.Body>
      </ResponsiveDialog>

      <ConfirmDialog
        isOpen={selected?.step === "admin"}
        onClose={close}
        status="accent"
        title={t("server.makeAdminTitle", { name })}
        confirmLabel={t("server.makeAdmin")}
        isPending={actions.isPending}
        onConfirm={() => confirm(actions.makeAdmin)}
      >
        <p>{t("server.makeAdminText", { name })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={selected?.step === "remove"}
        onClose={close}
        title={t("server.removeTitle", { name })}
        confirmLabel={t("server.removeConfirm")}
        isPending={actions.isPending}
        onConfirm={() => confirm(actions.remove)}
      >
        <p>{t("server.removeText")}</p>
      </ConfirmDialog>
    </>
  );
};
