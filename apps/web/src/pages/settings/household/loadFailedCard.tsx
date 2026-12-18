import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";

interface LoadFailedCardProps {
  message: string;
  onRetry: () => void;
}

/** Takes the place of a list that could not be loaded, so an empty spot does not read as "there are none". */
export const LoadFailedCard: FC<LoadFailedCardProps> = ({ message, onRetry }) => {
  const { t } = useTranslation();
  return (
    <Card className="gap-2">
      <p className="hint">{message}</p>
      <Button variant="secondary" onPress={onRetry}>{t("actions.tryAgain")}</Button>
    </Card>
  );
};
