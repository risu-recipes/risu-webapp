import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useInstance } from "../../hooks/useInstance";

/**
 * The end of a page: the logo, the app's name and the release the server runs, small and muted.
 * It gives the last item of a list room above the mobile tab bar. The version is left out until the
 * instance info has loaded (or when the server cannot be asked), so nothing but that text arrives later.
 */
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
