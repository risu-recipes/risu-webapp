import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

interface PageHeaderProps {
  title: ReactNode;
  /** Icon for the leading button, defaults to a back arrow. */
  backIcon?: ReactNode;
  /** Defaults to "Back" in the app language. */
  backLabel?: string;
  /** Where the leading button goes, defaults to the previous page. */
  onBack?: () => void;
  /** Content on the right, e.g. a save button. */
  end?: ReactNode;
}

/** Top bar for full-screen pages: back button, title, optional actions. */
export const PageHeader: FC<PageHeaderProps> = ({
  title,
  backIcon = <ArrowLeft />,
  backLabel,
  onBack,
  end,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <header className="flex h-14 items-center gap-2 px-3">
      <Button
        isIconOnly
        variant="ghost"
        aria-label={backLabel ?? t("actions.back")}
        onPress={onBack ?? (() => navigate(-1))}
      >
        {backIcon}
      </Button>
      <h1 className="section-title flex-1 truncate">{title}</h1>
      {end}
    </header>
  );
};
