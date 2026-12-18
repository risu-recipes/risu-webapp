import type { FC } from "react";
import { Spinner } from "@heroui/react";
import { useTranslation } from "react-i18next";

/** A small spinner in the text colour, for a spot in a row or line that is still loading; shown after a short delay. */
export const InlineLoading: FC = () => {
  const { t } = useTranslation();
  return (
    // The delay sits on a wrapper because the spinner's own animation is its spin
    <span className="loading-delay inline-flex">
      <Spinner size="sm" color="current" aria-label={t("loading")} />
    </span>
  );
};
