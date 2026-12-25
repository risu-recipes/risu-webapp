import type { AdminCommunity, CommunityPreview as Preview } from "@risu/shared/community";
import type { FC, FormEvent } from "react";
import { Button, Description, FieldError, Form, Input, Label, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { joinCommunity, previewCommunity } from "@/api/communities";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { useToastAction } from "@/hooks/useToastAction";
import { AddressCheck } from "./addressCheck";
import { CommunityPreview } from "./communityPreview";

interface JoinSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onJoined: (community: AdminCommunity) => void;
}

/** Takes an invite link and shows which servers are in the community before this one joins. */
export const JoinSheet: FC<JoinSheetProps> = ({ isOpen, onOpenChange, onJoined }) => {
  const { t } = useTranslation("communities");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ link: string; community: Preview } | null>(null);
  const { isPending, run } = useToastAction();

  // The link may have changed while the preview was loading: only what was shown can be joined
  const shown = preview?.link === link.trim() ? preview.community : null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = link.trim();
    setError(trimmed ? "" : t("join.linkRequired"));
    if (!trimmed) return;
    if (shown) {
      await run(async () => onJoined(await joinCommunity(trimmed)), { success: t("join.joined", { name: shown.name }), failure: t("join.failed") });
    } else {
      await run(async () => setPreview({ link: trimmed, community: await previewCommunity(trimmed) }), { failure: t("join.previewFailed") });
    }
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("join.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <Form id="join-community-form" validationBehavior="aria" onSubmit={handleSubmit}>
          <TextField fullWidth autoFocus value={link} onChange={setLink} isInvalid={!!error}>
            <Label>{t("join.link")}</Label>
            <Input inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck="false" />
            <Description>{t("join.linkHint")}</Description>
            <FieldError>{error}</FieldError>
          </TextField>
        </Form>
        {shown && <CommunityPreview preview={shown} />}
        <AddressCheck />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button type="submit" form="join-community-form" variant="primary" isPending={isPending}>
          {t(shown ? "join.submit" : "join.next")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
