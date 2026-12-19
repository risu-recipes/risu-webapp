import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { House, LinkIcon, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { Content } from "../../components/layouts/content";
import { SectionLoading } from "../../components/loading/sectionLoading";
import { PageState } from "../../components/pageState/pageState";
import { JoinExplanation } from "../settings/household/joinExplanation";
import { useHousehold } from "../settings/household/useHousehold";
import { useHouseholdActions } from "../settings/household/useHouseholdActions";
import { useInviteLookup } from "./useInviteLookup";

/** `/household/join?token=`: reads what the invite link leads to, explains what is shared and joins on confirmation. */
export const HouseholdJoin: FC = () => {
  const { t } = useTranslation(["household", "common"]);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const lookup = useInviteLookup(token);
  const { household, error: householdError, retry: retryHousehold } = useHousehold();
  const { isPending, acceptByToken } = useHouseholdActions(() => navigate("/settings/household", { replace: true }));

  if (lookup.status === "error") return <ErrorState onRetry={lookup.retry} />;
  if (householdError !== undefined) return <ErrorState onRetry={retryHousehold} />;
  if (lookup.status === "loading" || household === undefined) {
    return (
      <Content narrow>
        <SectionLoading />
      </Content>
    );
  }
  if (lookup.status === "invalid" || lookup.status === "unverified") {
    const unverified = lookup.status === "unverified";
    return (
      <PageState icon={unverified ? Mail : LinkIcon} title={t(unverified ? "join.unverifiedTitle" : "join.invalidTitle")} actions={<Link to="/" className={buttonVariants({ variant: "secondary" })}>{t("common:actions.backToRecipes")}</Link>}>
        {t(unverified ? "join.unverifiedText" : "join.invalidText")}
      </PageState>
    );
  }
  if (household) {
    return (
      <PageState icon={House} title={t("join.alreadyTitle")} actions={<Link to="/settings/household" className={buttonVariants({ variant: "primary" })}>{t("join.toSettings")}</Link>}>
        {t("join.alreadyText")}
      </PageState>
    );
  }

  const { invite } = lookup;
  return (
    <Content narrow className="gap-5 md:pt-16">
      <h1 className="page-title px-1">{t("join.title", { inviter: invite.invitedBy, name: invite.householdName })}</h1>
      <JoinExplanation invite={invite} />
      <div className="flex gap-2.5">
        <Button variant="secondary" className="flex-1" onPress={() => navigate("/")}>
          {t("join.cancel")}
        </Button>
        <Button variant="primary" className="flex-1" isPending={isPending} onPress={() => void acceptByToken(token, invite.householdName)}>
          {t("join.confirm")}
        </Button>
      </div>
    </Content>
  );
};
