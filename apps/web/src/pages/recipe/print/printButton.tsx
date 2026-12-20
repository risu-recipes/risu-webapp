import type { FC } from "react";
import { Button } from "@heroui/react";
import { Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { requestPrint } from "./printRequest";

/** Print entry for pages without the actions sheet (visitors, share links). */
export const PrintButton: FC = () => {
  const { t } = useTranslation("recipe");
  return (
    <Button isIconOnly variant="secondary" aria-label={t("print.menuRow")} onPress={requestPrint}>
      <Printer />
    </Button>
  );
};
