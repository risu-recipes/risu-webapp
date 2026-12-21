import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Copy, FileUp, Import } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { SubPage } from "../../../components/subPage/subPage";
import { copyAiInstructions } from "../../../utils/recipeUtils/aiInstructions";
import { ExportCard } from "./exportCard";

/** `/settings/data`: export the own data, and the ways to bring recipes in (a file, or one recipe). */
export const Data: FC = () => {
  const { t } = useTranslation("settings");
  return (
    <SubPage title={t("data.title")} backTo="/settings" intro={t("data.intro")}>
      <ExportCard />
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("data.importSection")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("data.importSection")}>
            <SettingsRow id="import-file" icon={<FileUp />} title={t("data.importFile")} description={t("data.importFileDescription")} href="/settings/data/import" />
            <SettingsRow id="import-recipe" icon={<Import />} title={t("data.importRecipe")} description={t("data.importRecipeDescription")} href="/add-recipe?import" />
            <SettingsRow id="copy-instructions" icon={<Copy />} title={t("data.copyInstructions")} description={t("data.copyInstructionsDescription")} onPress={() => void copyAiInstructions({ success: t("data.copied"), failure: t("data.copyFailed") })} />
          </ListBox>
        </Card>
      </section>
    </SubPage>
  );
};
