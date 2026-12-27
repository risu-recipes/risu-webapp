import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface SectionErrorProps {
  message?: string;
  onRetry: () => void;
  variant?: "card" | "plain";
}

/** Shown when a list or card fails to load, so an empty spot does not read as "there are none" */
export const SectionError: FC<SectionErrorProps> = ({ message, onRetry, variant = "card" }) => {
  const { t } = useTranslation();
  const content = (
    <>
      <p className="hint">{message ?? t("errorState.description")}</p>
      <Button variant="secondary" onPress={onRetry}>{t("actions.tryAgain")}</Button>
    </>
  );
  if (variant === "plain") return <div className="flex flex-col items-start gap-2">{content}</div>;
  return <Card className="gap-2">{content}</Card>;
};
