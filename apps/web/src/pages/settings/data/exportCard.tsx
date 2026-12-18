import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { exportMyData } from "../../../api/me";
import { useToastAction } from "../../../hooks/useToastAction";

/** Downloads everything the signed-in user owns as one JSON file, named by the server. */
export const ExportCard: FC = () => {
  const { t } = useTranslation("settings");
  const { isPending, run } = useToastAction();

  return (
    <Card className="gap-3">
      <h2 className="section-title">{t("data.exportTitle")}</h2>
      <p className="hint">{t("data.exportText")}</p>
      <Button variant="primary" fullWidth isPending={isPending} onPress={() => void run(exportMyData, { failure: t("data.exportFailed") })}>
        <Download />
        {isPending ? t("data.exporting") : t("data.export")}
      </Button>
    </Card>
  );
};
