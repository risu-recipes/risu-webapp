import type { FC, ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { CopyField } from "../copyField/copyField";

interface CreatedLinkCardProps {
  /** Names the card and the link field */
  title: string;
  link: string;
  hint?: string;
  /** False for share links, which can be copied again: no "shown once" warning */
  isShownOnce?: boolean;
  onClose?: () => void;
  children?: ReactNode;
}

export const CreatedLinkCard: FC<CreatedLinkCardProps> = ({ title, link, hint, isShownOnce = true, onClose, children }) => {
  const { t } = useTranslation();
  return (
    <Card className="gap-3" role="region" aria-label={title}>
      <h3 className="section-title">{title}</h3>
      {isShownOnce && <p className="text-danger text-sm">{t("createdLink.warning")}</p>}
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
