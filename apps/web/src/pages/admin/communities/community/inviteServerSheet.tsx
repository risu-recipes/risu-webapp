import type { FC, FormEvent } from "react";
import { Button, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { communityInviteLabelMaxLength } from "@risu/shared/community";
import { communityInviteDays } from "@risu/shared/peer";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { inviteServer } from "@/api/communities";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { CreatedLinkCard } from "@/components/links/createdLinkCard/createdLinkCard";
import { useToastAction } from "@/hooks/useToastAction";

interface InviteServerSheetProps {
  communityId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

/** Asks who the invite is for, then shows its link once. */
export const InviteServerSheet: FC<InviteServerSheetProps> = ({ communityId, isOpen, onOpenChange, onCreated }) => {
  const { t } = useTranslation("communities");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const { isPending, run } = useToastAction();
  const closingsRef = useRef(0);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      closingsRef.current += 1;
      setLabel("");
      setError("");
      setLink(null);
    }
    onOpenChange(open);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = label.trim();
    setError(trimmed ? "" : t("invite.labelRequired"));
    if (!trimmed) return;
    const closingsBefore = closingsRef.current;
    const invite = async () => {
      const created = await inviteServer(communityId, trimmed);
      // Closed meanwhile: the next time the sheet opens it is for somebody else
      if (closingsRef.current === closingsBefore) setLink(created.link);
    };
    if (await run(invite, { failure: t("page.actionFailed") })) onCreated();
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={handleOpenChange} title={t("invite.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        {link ? (
          <CreatedLinkCard title={t("invite.link")} link={link} hint={t("invite.linkHint", { days: communityInviteDays })} />
        ) : (
          <Form id="invite-server-form" validationBehavior="aria" onSubmit={handleSubmit}>
            <TextField fullWidth autoFocus value={label} onChange={setLabel} isInvalid={!!error} maxLength={communityInviteLabelMaxLength}>
              <Label>{t("invite.label")}</Label>
              <Input placeholder={t("invite.labelPlaceholder")} />
              <FieldError>{error}</FieldError>
            </TextField>
          </Form>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {link ? (
          <Button variant="primary" fullWidth onPress={() => handleOpenChange(false)}>{t("invite.done")}</Button>
        ) : (
          <>
            <ResponsiveDialog.Cancel onPress={() => handleOpenChange(false)} />
            <Button type="submit" form="invite-server-form" variant="primary" isPending={isPending}>{t("invite.submit")}</Button>
          </>
        )}
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
