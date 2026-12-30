import type { FC } from "react";
import type { SuggestedAction } from "@/utils/aiChat/aiActions";
import type { ErrorMessageOverrides } from "@/utils/apiErrorMessage";
import { Button, buttonVariants, Card } from "@heroui/react";
import { Check } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { runAiAction } from "@/api/ai";
import { UnsuitableMark } from "@/components/badges/unsuitableMark/unsuitableMark";
import { useToastAction } from "@/hooks/useToastAction";
import { markActionDone } from "@/utils/aiChat/chatStore";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { actionTarget, actionText } from "./actionText";

/** What it is about is gone, moved or done already. A reload, as the usual texts say, would not help */
const outdated: ErrorMessageOverrides = { not_found: "ai:errors.actionOutdated", conflict: "ai:errors.actionOutdated" };

interface ActionCardProps {
  messageId: string;
  action: SuggestedAction;
  isLast: boolean;
}

/** One suggested change. Nothing happens before its button is tapped */
export const ActionCard: FC<ActionCardProps> = ({ messageId, action, isLast }) => {
  const { t } = useTranslation(["ai", "mealPlan"]);
  const titleId = useId();
  const { isPending, run } = useToastAction();
  const { id, input, facts, unsuitable, isDone } = action;
  const { title, lines, details, warning, confirm, done } = actionText(facts);
  const { path, label } = actionTarget(action);

  const agree = () =>
    run(async () => {
      await runAiAction({ input, facts });
      markActionDone(messageId, id);
    }, { failure: t("chat.actions.failed"), errorMessage: (error, fallback) => apiErrorMessage(error, fallback, outdated) });

  return (
    <Card role="group" aria-labelledby={titleId} className="gap-3 p-4">
      <div>
        <h2 id={titleId} className="hint font-semibold">{title}</h2>
        <p className="row-title whitespace-pre-line">{lines.join("\n")}</p>
        {details && <p className="hint">{details}</p>}
        {warning && <p className="hint chat-plan-replaces">{warning}</p>}
        <UnsuitableMark contents={unsuitable} label={t("mealPlan:entry.unsuitable")} />
      </div>
      {isDone
        ? (
            <div className="flex items-center justify-between gap-3">
              <p className="hint flex items-center gap-1.5" role="status">
                <Check className="size-4 shrink-0" aria-hidden />
                {done}
              </p>
              <Link to={path} className={buttonVariants({ variant: "secondary", size: "sm" })}>{label}</Link>
            </div>
          )
        : <Button variant={isLast ? "primary" : "secondary"} fullWidth aria-describedby={titleId} isPending={isPending} onPress={() => void agree()}>{confirm}</Button>}
    </Card>
  );
};
