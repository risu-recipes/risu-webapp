import type { AdminAi } from "@risu/shared/ai";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { formatNumber } from "@/utils/numberUtils";

export const AiUsage: FC<Pick<AdminAi, "usage">> = ({ usage }) => {
  const { t } = useTranslation("ai");
  if (usage.length === 0) return null;
  return (
    <Section label={t("admin.usage")}>
      <Card className="list-card">
        <ul>
          {usage.map(({ id, name, requests }) => (
            <li key={id} className="info-row">
              <span className="row-title min-w-0 flex-1 truncate">{name}</span>
              <span className="row-value">{formatNumber(requests)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  );
};
