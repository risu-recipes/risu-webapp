import type { FC, FormEvent } from "react";
import { Button, Form } from "@heroui/react";
import { defaultHouseholdInviteDays } from "@risu/shared/household";
import { Link } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "../../../components/asyncButton/asyncButton";
import { CreatedLinkCard } from "../../../components/createdLinkCard/createdLinkCard";
import { EmailField } from "../../../components/emailField/emailField";
import { OrDivider } from "../../../components/orDivider/orDivider";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SectionError } from "../../../components/sectionError/sectionError";
import { useInstance } from "../../../hooks/useInstance";
import { validateEmail } from "../../../utils/validation";
import { InviteByUsername } from "./inviteByUsername";
import { PendingInvites } from "./pendingInvites";
import { useHouseholdInvites } from "./useHouseholdInvites";

interface InviteSheetProps {
  householdName: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Invite someone by username (they are notified), by email (they find it in their settings) or with a link anyone
 * can use once; lists what is still open. Without email on the server email invites are not offered: nobody's
 * address is confirmed then.
 */
export const InviteSheet: FC<InviteSheetProps> = ({ householdName, isOpen, onOpenChange }) => {
  const { t } = useTranslation("household");
  const { instance } = useInstance();
  const { invites, error: loadError, retry, isPending, created, clearCreated, create, revoke } = useHouseholdInvites(isOpen);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      clearCreated();
      setEmail("");
      setError("");
    }
    onOpenChange(open);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = validateEmail(email.trim());
    setError(found);
    if (found) return;
    setIsSending(true);
    if (await create({ email: email.trim() })) setEmail("");
    setIsSending(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={handleOpenChange} title={t("invite.title", { name: householdName })}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <InviteByUsername isPending={isPending} onInvite={(username) => create({ username })} />
        {instance?.emailEnabled && (
          <>
            <OrDivider />
            <Form className="flex flex-col gap-2" validationBehavior="aria" onSubmit={handleSubmit}>
              <EmailField label={t("invite.byEmail")} value={email} onChange={setEmail} error={error} description={t("invite.emailHint")} />
              <Button type="submit" variant="primary" fullWidth isPending={isSending} isDisabled={isPending && !isSending}>
                {t("invite.submit")}
              </Button>
            </Form>
          </>
        )}
        <OrDivider />
        <div className="flex flex-col gap-2">
          <AsyncButton variant="secondary" fullWidth isDisabled={isPending} onPress={() => create()}>
            <Link />
            {t("invite.copyLink")}
          </AsyncButton>
          <p className="hint">{t("invite.linkHint", { days: defaultHouseholdInviteDays })}</p>
        </div>
        {created && <CreatedLinkCard title={t("invite.linkTitle")} link={created.link} hint={t("invite.linkText")} />}
        {loadError ? <SectionError message={t("invite.loadFailed")} onRetry={retry} /> : invites && invites.length > 0 && <PendingInvites invites={invites} isDisabled={isPending} onRevoke={(id) => revoke(id)} />}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
