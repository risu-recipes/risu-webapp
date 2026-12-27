import type { FC } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";

export const ListMenu: FC<{ onClear: () => void }> = ({ onClear }) => {
  const { t } = useTranslation("shopping");
  return <MenuSheet label={t("menu.label")} items={[{ id: "clear", title: t("menu.clear"), icon: <Trash2 />, isDanger: true, onPress: onClear }]} />;
};
