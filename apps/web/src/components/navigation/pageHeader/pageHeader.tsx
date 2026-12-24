import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useBack } from "@/hooks/useBack";

interface PageHeaderProps {
  /** Left out when the page shows its name as the main heading itself (a collection, below its picture) */
  title?: ReactNode;
  /** Icon for the leading button, defaults to a back arrow. */
  backIcon?: ReactNode;
  /** Defaults to "Back" in the app language. */
  backLabel?: string;
  /** What the leading button does; by default it goes back (see `useBack`) */
  onBack?: () => void;
  /** Where going back leads when the app was opened on this page; home by default */
  backTo?: string;
  /** Content on the right, e.g. a save button. */
  end?: ReactNode;
}

/** Top bar for full-screen pages: back button, title if any, optional actions. */
export const PageHeader: FC<PageHeaderProps> = ({
  title,
  backIcon = <ArrowLeft />,
  backLabel,
  onBack,
  backTo = "/",
  end,
}) => {
  const { t } = useTranslation();
  const back = useBack(backTo);
  return (
    <header className="flex h-14 items-center gap-2 px-3">
      <Button
        isIconOnly
        variant="ghost"
        aria-label={backLabel ?? t("actions.back")}
        onPress={onBack ?? back}
      >
        {backIcon}
      </Button>
      {title === undefined ? <span className="flex-1" /> : <h1 className="section-title flex-1 truncate">{title}</h1>}
      {end}
    </header>
  );
};
