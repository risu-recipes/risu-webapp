import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Bot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { readClipboard } from "@/utils/clipboard";
import { copyAiInstructions } from "@/utils/recipeUtils/aiInstructions";

interface AiImportProps {
  /** Gets what the AI answered, from the clipboard */
  onAnswer: (text: string) => void;
  /** The clipboard cannot be read here: the answer has to be pasted into a field */
  onPasteByHand: () => void;
}

/** Import with any AI chat in two steps: copy the instructions for it, then paste its answer. */
export const AiImport: FC<AiImportProps> = ({ onAnswer, onPasteByHand }) => {
  const { t } = useTranslation("editor");

  const paste = async () => {
    const answer = await readClipboard();
    if (answer) onAnswer(answer);
    else onPasteByHand();
  };

  return (
    <Card>
      <Card.Content className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Bot className="text-accent-ink size-5 shrink-0" aria-hidden />
          <div className="flex min-w-0 flex-col">
            <p className="row-title">{t("json.aiTitle")}</p>
            <p className="hint">{t("json.aiHint")}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="flex-auto px-3" onPress={() => void copyAiInstructions({ success: t("json.copied"), failure: t("json.copyFailed") })}>
            <span className="text-accent-ink" aria-hidden>1</span>
            {t("json.copyInstructions")}
          </Button>
          <Button variant="outline" className="flex-auto px-3" onPress={() => void paste()}>
            <span className="text-accent-ink" aria-hidden>2</span>
            {t("json.pasteAnswer")}
          </Button>
        </div>
      </Card.Content>
    </Card>
  );
};
