import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { Plus, Waypoints } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { isApiRequestError } from "@/api/client";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { InviteServerSheet } from "./inviteServerSheet";
import { LeaveCommunity } from "./leaveCommunity";
import { OpenInvites } from "./openInvites";
import { ServerList } from "./serverList";
import { useCommunityPage } from "./useCommunityPage";

/** `/admin/communities/:id`: the servers of a community, inviting and removing them (on its admin server) and leaving. */
export const Community: FC = () => {
  const { t } = useTranslation("communities");
  const { id = "" } = useParams();
  const page = useCommunityPage(id);
  const { community, error, isPending } = page;
  const [isInviting, setIsInviting] = useState(false);

  if (isApiRequestError(error) && error.status === 404) {
    return (
      <PageState icon={Waypoints} title={t("page.notFoundTitle")} actions={<Link to="/admin/communities" className={buttonVariants({ variant: "primary" })}>{t("page.backToList")}</Link>}>
        {t("page.notFoundText")}
      </PageState>
    );
  }
  if (error) return <ErrorState onRetry={page.retry} />;

  return (
    <SubPage title={t("page.title")} backTo="/admin/communities">
      {!community ? <RowsLoading lead="icon" lines={2} /> : (
        <>
          <div>
            <h2 className="section-title text-2xl">{community.name}</h2>
            <p className="hint">{t("page.explain")}</p>
          </div>
          <Section label={t("page.servers")}>
            <ServerList community={community} actions={page} />
            {community.isAdmin ? (
              <Button variant="secondary" fullWidth onPress={() => setIsInviting(true)}>
                <Plus />
                {t("invite.button")}
              </Button>
            ) : (
              <p className="hint px-1">{t("page.adminOnly")}</p>
            )}
          </Section>
          {community.invites.length > 0 && <OpenInvites invites={community.invites} isDisabled={isPending} onRevoke={page.revokeInvite} />}
          <LeaveCommunity community={community} isPending={isPending} onLeave={(...args) => void page.leave(...args)} />
          {community.isAdmin && <InviteServerSheet communityId={community.id} isOpen={isInviting} onOpenChange={setIsInviting} onCreated={page.reload} />}
        </>
      )}
    </SubPage>
  );
};
