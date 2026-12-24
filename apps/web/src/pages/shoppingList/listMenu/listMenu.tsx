import type { FC } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";

/** The ⋯ next to the page title: start over with an empty list (the removal toast can undo it). */
export const ListMenu: FC<{ onClear: () => void }> = ({ onClear }) => {
  const { t } = useTranslation("shopping");
  return <MenuSheet label={t("menu.label")} items={[{ id: "clear", title: t("menu.clear"), icon: <Trash2 />, isDanger: true, onPress: onClear }]} />;
};
