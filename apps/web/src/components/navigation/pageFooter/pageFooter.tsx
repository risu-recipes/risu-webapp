import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useInstance } from "@/hooks/useInstance";

/** The version is left out until instance info loads; gives the last list item room above the tab bar */
export const PageFooter: FC = () => {
  const { t } = useTranslation();
  const { instance } = useInstance();
  return (
    <div className="text-muted mt-5 flex items-center justify-center gap-1.5 pb-1 text-xs print:hidden md:mt-8 md:pb-0" data-testid="page-footer">
      <img src="/logo.svg" alt="" width={20} height={20} className="size-5" />
      <span className="font-semibold">{t("appName")}</span>
      {instance?.version && <span className="text-[11px]">{instance.version}</span>}
    </div>
  );
};
