import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";

interface FeatureOffProps {
  title: string;
  text: string;
}

/** An integrations page whose feature the admin switched off in the server config: its intro, greyed out, with a hint. */
export const FeatureOff: FC<FeatureOffProps> = ({ title, text }) => {
  const { t } = useTranslation("integrations");
  return (
    <SubPage pageFooter={false} title={title} backTo="/settings/apps" intro={text}>
      <Card>
        <p className="hint">{t("turnedOff")}</p>
      </Card>
    </SubPage>
  );
};
