import type { ShareLink } from "@risu/shared/share";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RevokeButton } from "../../components/revokeButton/revokeButton";
import { formatDate } from "../../utils/admin/formatDate";
import { copyText } from "../../utils/clipboard";
import { shareLinkTiming } from "../../utils/share/shareLinkInfo";

interface ShareLinkRowProps {
  link: ShareLink;
  /** The recipe's title, where the list does not belong to one recipe */
  title?: string;
  isDisabled: boolean;
  onRevoke: () => void | Promise<void>;
}

/** One share link: when it was made and how long it works, with a button to copy it again (while it works) and one to revoke it. */
export const ShareLinkRow: FC<ShareLinkRowProps> = ({ link, title, isDisabled, onRevoke }) => {
  const { t } = useTranslation("sharing");
  const { url } = link;
  const timing = shareLinkTiming(link);
  const created = t("link.created", { date: formatDate(link.createdAt) });
  const ends = timing.kind === "never" ? t("link.never") : t(`link.${timing.kind}`, { date: formatDate(timing.iso) });
  return (
    <li className="list-row px-4 py-3">
      <span className="flex min-w-0 flex-1 flex-col">
        {title && <span className="row-title truncate">{title}</span>}
        <span className="hint">{created} · {ends}</span>
      </span>
      {url && !link.expired && (
        <Button size="sm" variant="secondary" aria-label={title ? t("link.copyNamed", { title }) : t("link.copyLink")} onPress={() => void copyText(url, { success: t("link.copied"), failure: t("link.copyFailed") })}>
          <Copy />
          {t("link.copy")}
        </Button>
      )}
      <RevokeButton label={t("link.revoke")} ariaLabel={title ? t("link.revokeNamed", { title }) : undefined} title={title ? t("link.revokeTitleNamed", { title }) : t("link.revokeTitle")} text={t("link.revokeText")} isDisabled={isDisabled} onRevoke={onRevoke} />
    </li>
  );
};
