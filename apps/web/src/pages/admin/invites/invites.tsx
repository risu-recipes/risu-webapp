import type { FC } from "react";
import type { InviteFilter } from "./useInvites";
import { Card, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { inviteStatuses } from "@risu/shared/admin";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useInstance } from "../../../hooks/useInstance";
import { CreatedInvite } from "./createdInvite";
import { CreateInviteForm } from "./createInviteForm";
import { InviteRow } from "./inviteRow";
import { useInvites } from "./useInvites";

const FILTERS: InviteFilter[] = ["all", ...inviteStatuses];

/** `/admin/invites`: create invite links, list them by status, revoke open ones. */
export const Invites: FC = () => {
  const { t } = useTranslation("admin");
  const { instance } = useInstance();
  const { filter, setFilter, invites, error, retry, isPending, created, dismissCreated, create, revoke } = useInvites();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("invites.title")} backTo="/admin">
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("invites.create")}</p>
        {instance && instance.registration !== "invite" && (
          <p className="hint px-1">{t(instance.registration === "open" ? "invites.modeOpen" : "invites.modeClosed")}</p>
        )}
        <CreateInviteForm isPending={isPending} onCreate={create} />
      </section>

      {created && <CreatedInvite invite={created} onDismiss={dismissCreated} />}

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("invites.list")}</p>
        <ToggleButtonGroup
          isDetached
          aria-label={t("invites.filterLabel")}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[filter]}
          onSelectionChange={(keys) => {
            const [next] = [...keys];
            if (next !== undefined) setFilter(String(next) as InviteFilter);
          }}
          className="flex-wrap justify-start"
        >
          {FILTERS.map((id) => (
            <ToggleButton key={id} id={id}>
              {t(`invites.status.${id}`)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {!invites ? (
          <RowsLoading lead="small-icon" trailing="chip-and-button" />
        ) : invites.length === 0 ? (
          <p className="hint px-1">{t("invites.empty")}</p>
        ) : (
          <Card className="list-card">
            {invites.map((invite) => (
              <InviteRow key={invite.id} invite={invite} isDisabled={isPending} onRevoke={() => void revoke(invite.id)} />
            ))}
          </Card>
        )}
      </section>
    </SubPage>
  );
};
