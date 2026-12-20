import type { FC, ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { CopyField } from "../copyField/copyField";

interface CreatedLinkCardProps {
  /** Names the card and the link field */
  title: string;
  link: string;
  /** What to do with the link, below the warning */
  hint?: string;
  /** Shows a Close button when set */
  onClose?: () => void;
  /** More content below the link field (mail notices) */
  children?: ReactNode;
}

/** A link that is shown once (invite, share or reset link): the warning, the link to copy and an optional Close. */
export const CreatedLinkCard: FC<CreatedLinkCardProps> = ({ title, link, hint, onClose, children }) => {
  const { t } = useTranslation();
  return (
    <Card className="gap-3" role="region" aria-label={title}>
      <h3 className="section-title">{title}</h3>
      <p className="text-danger text-sm">{t("createdLink.warning")}</p>
      {hint && <p className="hint">{hint}</p>}
      <CopyField value={link} label={title} copyLabel={t("createdLink.copy")} messages={{ success: t("createdLink.copied"), failure: t("createdLink.copyFailed") }} />
      {children}
      {onClose && (
        <Button variant="ghost" onPress={onClose}>
          {t("createdLink.close")}
        </Button>
      )}
    </Card>
  );
};
