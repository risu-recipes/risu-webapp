import type { FC } from "react";
import { Button, Card, toast } from "@heroui/react";
import { Copy, Upload } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { copyAiInstructions } from "../../../utils/recipeUtils/aiInstructions";

interface AiImportProps {
  /** Gets the text of a file the user loads. */
  onLoad: (text: string) => void;
}

/** Copy the instructions for an AI chat, or load a file with its answer. */
export const AiImport: FC<AiImportProps> = ({ onLoad }) => {
  const { t } = useTranslation("editor");

  const copy = async () => {
    await copyAiInstructions();
    toast.success(t("json.copied"));
  };

  return (
    <Card>
      <Card.Content className="flex flex-col gap-3">
        <span className="section-label">{t("json.aiTitle")}</span>
        <p className="hint">{t("json.aiHint")}</p>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onPress={() => void copy()}>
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
            <Button variant="secondary">
              <Upload />
              {t("json.loadFile")}
            </Button>
          </FileTrigger>
        </div>
      </Card.Content>
    </Card>
  );
};
