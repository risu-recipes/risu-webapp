import type { FC } from "react";
import { Card } from "@heroui/react";
import { CalendarDays, ShoppingCart, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SectionError } from "../../../components/sectionError/sectionError";
import { CreateHouseholdForm } from "./createHouseholdForm";
import { ReceivedInviteCard } from "./receivedInviteCard";
import { useReceivedInvites } from "./useHousehold";

interface HouseholdNoneProps {
  onChanged: () => void;
}

/** Without a household: invitations that wait, what a household shares, and a form to start one. */
export const HouseholdNone: FC<HouseholdNoneProps> = ({ onChanged }) => {
  const { t } = useTranslation("household");
  const { invites, error, retry, reload } = useReceivedInvites();
  const shares = [
    { icon: <CalendarDays />, text: t("none.sharesPlan") },
    { icon: <ShoppingCart />, text: t("none.sharesList") },
    { icon: <Users />, text: t("none.sharesRecipes") },
  ];
  const changed = () => {
    reload();
    onChanged();
  };

  return (
    <>
      {error ? <SectionError message={t("none.invitationsFailed")} onRetry={retry} /> : invites && invites.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="section-label px-1">{t("none.invitation")}</p>
          {invites.map((invite) => (
            <ReceivedInviteCard key={invite.id} invite={invite} onChanged={changed} />
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("none.sharesTitle")}</p>
        <Card className="list-card">
          <ul>
            {shares.map(({ icon, text }) => (
              <li key={text} className="info-row">
                {icon}
                <span className="row-title">{text}</span>
              </li>
            ))}
          </ul>
        </Card>
        <p className="hint px-1">{t("none.sharesHint")}</p>
      </section>

      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("none.startTitle")}</p>
        <CreateHouseholdForm onChanged={onChanged} />
        <p className="hint px-1">{t("none.createHint")}</p>
      </section>
    </>
  );
};
