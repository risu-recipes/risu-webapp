import { Spinner } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export const LoadingScreen = () => {
  const { t } = useTranslation();
  // The minute of the hour picks the message, so it stays put while loading
  const [minute] = useState(() => new Date().getMinutes());
  const messages = t("loadingMessages", { returnObjects: true });
  const randomMessage = messages[minute % messages.length];

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-4">
      <Spinner size="lg" />
      <p className="text-muted">{randomMessage}</p>
    </div>
  );
};
