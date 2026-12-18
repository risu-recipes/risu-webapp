import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SubPage } from "../../../components/subPage/subPage";

interface FeatureOffProps {
  title: string;
  text: string;
}

/** An integrations page whose feature the admin switched off in the server config: its intro, greyed out, with a hint. */
export const FeatureOff: FC<FeatureOffProps> = ({ title, text }) => {
  const { t } = useTranslation("integrations");
  return (
    <SubPage title={title} backTo="/settings">
      <section className="flex flex-col gap-1 opacity-60" aria-disabled="true">
        <h2 className="section-title">{title}</h2>
        <p className="hint">{text}</p>
      </section>
      <Card>
        <p className="hint">{t("turnedOff")}</p>
      </Card>
    </SubPage>
  );
};
