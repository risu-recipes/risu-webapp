import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface SectionErrorProps {
  /** What could not be loaded; a general text when left out */
  message?: string;
  onRetry: () => void;
  /** `plain` has no card of its own, for a spot inside a card, a sheet or a dialog */
  variant?: "card" | "plain";
}

/**
 * Takes the place of a list, card or sheet body that could not be loaded (the counterpart of `SectionLoading`),
 * so an empty spot does not read as "there are none". Always offers to try again. A whole page uses `ErrorState`.
 */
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
