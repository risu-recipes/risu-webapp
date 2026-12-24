import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Copy, Upload } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { copyAiInstructions } from "@/utils/recipeUtils/aiInstructions";

interface AiImportProps {
  /** Gets the text of a file the user loads. */
  onLoad: (text: string) => void;
}

/** Copy the instructions for an AI chat, or load a file with its answer. */
export const AiImport: FC<AiImportProps> = ({ onLoad }) => {
  const { t } = useTranslation("editor");

  return (
    <Card>
      <Card.Content className="flex flex-col gap-3">
        <span className="field-label">{t("json.aiTitle")}</span>
        <p className="hint">{t("json.aiHint")}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="flex-auto" onPress={() => void copyAiInstructions({ success: t("json.copied"), failure: t("json.copyFailed") })}>
            <Copy />
            {t("json.copyInstructions")}
          </Button>
          <FileTrigger
            acceptedFileTypes={[".json", "application/json"]}
            onSelect={(files) => {
              const file = files?.[0];
              if (file) void file.text().then(onLoad);
            }}
          >
            <Button variant="secondary" className="flex-auto">
              <Upload />
              {t("json.loadFile")}
            </Button>
          </FileTrigger>
        </div>
      </Card.Content>
    </Card>
  );
};
