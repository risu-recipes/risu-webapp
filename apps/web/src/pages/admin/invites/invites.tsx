import type { FC } from "react";
import type { InviteFilter } from "./useInvites";
import { Card } from "@heroui/react";
import { inviteStatuses } from "@risu/shared/admin";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useInstance } from "@/hooks/useInstance";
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
      <Section label={t("invites.create")}>
        {instance && instance.registration !== "invite" && (
          <p className="hint px-1">{t(instance.registration === "open" ? "invites.modeOpen" : "invites.modeClosed")}</p>
        )}
        <CreateInviteForm isPending={isPending} onCreate={create} />
      </Section>

      {created && <CreatedInvite invite={created} onDismiss={dismissCreated} />}

      <Section label={t("invites.list")}>
        <ChipGroup
          selectionMode="single"
          layout="scroll"
          isLabelHidden
          label={t("invites.filterLabel")}
          options={FILTERS.map((id) => ({ id, label: t(`invites.status.${id}`) }))}
          value={filter}
          onChange={(next) => setFilter(next as InviteFilter)}
        />
        {!invites ? (
          <RowsLoading lead="small-icon" trailing="chip-and-button" />
        ) : invites.length === 0 ? (
          <p className="hint px-1">{t("invites.empty")}</p>
        ) : (
          <Card className="list-card">
            {invites.map((invite) => (
              <InviteRow key={invite.id} invite={invite} isDisabled={isPending} onRevoke={() => revoke(invite.id)} />
            ))}
          </Card>
        )}
      </Section>
    </SubPage>
  );
};
