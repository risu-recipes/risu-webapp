import type { FC, PropsWithChildren } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

export const CookDone: FC<PropsWithChildren> = ({ children }) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center">
      <span className="cook-done-icon">
        <Check className="size-8" />
      </span>
      <h2 className="hero-title">{t("cook.doneTitle")}</h2>
      {children}
    </div>
  );
};
