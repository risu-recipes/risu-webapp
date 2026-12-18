import type { FC } from "react";
import { Button } from "@heroui/react";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { copyText } from "../../../utils/clipboard";

interface SnippetProps {
  text: string;
  label: string;
}

/** A command or config to copy. */
export const Snippet: FC<SnippetProps> = ({ text, label }) => {
  const { t } = useTranslation("integrations");
  return (
    <div className="flex flex-col gap-2">
      <pre className="code-snippet" aria-label={label}>{text}</pre>
      <Button variant="secondary" fullWidth onPress={() => void copyText(text, { success: t("copied"), failure: t("copyFailed") })}>
        <Copy />
        {t("copy")}
      </Button>
    </div>
  );
};
