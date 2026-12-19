import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Braces, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { SubPage } from "../../../components/subPage/subPage";
import { copyAiInstructions } from "../../../utils/recipeUtils/aiInstructions";
import { ExportCard } from "./exportCard";

/** `/settings/data`: export the own data, and the ways to bring a recipe in. */
export const Data: FC = () => {
  const { t } = useTranslation("settings");
  return (
    <SubPage title={t("data.title")} backTo="/settings">
      <div className="flex flex-col gap-1 px-1">
        <h2 className="page-title">{t("data.heading")}</h2>
        <p className="hint">{t("data.intro")}</p>
      </div>
      <ExportCard />
      <section className="flex flex-col gap-2">
        <p className="section-label px-1">{t("data.importSection")}</p>
        <Card className="list-card">
          <ListBox aria-label={t("data.importSection")}>
            <SettingsRow id="import-recipe" icon={<Braces />} title={t("data.importRecipe")} description={t("data.importRecipeDescription")} href="/add-recipe?import" />
            <SettingsRow id="copy-instructions" icon={<Copy />} title={t("data.copyInstructions")} description={t("data.copyInstructionsDescription")} onPress={() => void copyAiInstructions({ success: t("data.copied"), failure: t("data.copyFailed") })} />
          </ListBox>
        </Card>
      </section>
    </SubPage>
  );
};
