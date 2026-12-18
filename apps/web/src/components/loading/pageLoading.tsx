import type { FC } from "react";
import { Spinner } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

/** Fills the screen while a whole page loads: a large spinner and a cooking hint, shown after a short delay. */
export const PageLoading: FC = () => {
  const { t } = useTranslation();
  // The minute of the hour picks the hint, so it stays put while loading
  const [minute] = useState(() => new Date().getMinutes());
  const hints = t("loadingMessages", { returnObjects: true });
  const hint = hints[minute % hints.length];

  return (
    <div className="loading-delay flex min-h-dvh w-full flex-col items-center justify-center gap-4">
      <Spinner size="lg" aria-label={t("loading")} />
      <p className="text-muted">{hint}</p>
    </div>
  );
};
