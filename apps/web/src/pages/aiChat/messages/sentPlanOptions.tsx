import type { FC } from "react";
import type { PlanRequest } from "@/utils/aiChat/aiPlan";
import { Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";

export const SentPlanOptions: FC<{ request: PlanRequest }> = ({ request: { options: { days, slotIds, followRules, includeDiscover, fromScratch } } }) => {
  const { t } = useTranslation("ai");
  const parts = [
    fromScratch && t("chat.plan.sent.scratch"),
    t("chat.plan.sent.days", { count: days }),
    t("chat.plan.sent.meals", { count: slotIds.length }),
    followRules && t("chat.plan.sent.rules"),
    includeDiscover && t("chat.plan.sent.discover"),
  ];
  return (
    <p className="chat-bubble flex items-center gap-2 text-sm font-semibold">
      <Settings2 className="size-4 shrink-0" aria-hidden />
      {parts.filter(Boolean).join(" · ")}
    </p>
  );
};
