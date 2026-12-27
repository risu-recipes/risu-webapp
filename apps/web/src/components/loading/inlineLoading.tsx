import type { FC } from "react";
import { Spinner } from "@heroui/react";
import { useTranslation } from "react-i18next";

/** Shown after a short delay */
export const InlineLoading: FC = () => {
  const { t } = useTranslation();
  return (
    <span className="loading-delay inline-flex">
      <Spinner size="sm" color="current" aria-label={t("loading")} />
    </span>
  );
};
