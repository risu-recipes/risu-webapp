import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";

/** How many recipes the filters match right now. */
export const RulePreview: FC<{ matchCount: number | null }> = ({ matchCount }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <Card>
      <Card.Content aria-live="polite">
        <p className="text-accent-ink font-bold">{matchCount === null ? t("rules.form.counting") : t("rules.matches", { count: matchCount })}</p>
        <p className="hint">{t("rules.form.previewHint")}</p>
      </Card.Content>
    </Card>
  );
};
