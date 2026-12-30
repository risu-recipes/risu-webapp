import type { FC, ReactNode } from "react";
import type { MenuSheetItem } from "../dialogs/menuSheet/menuSheet";
import { Bot, Link2, PencilLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { MenuSheet } from "../dialogs/menuSheet/menuSheet";

interface AddRecipeMenuProps {
  trigger: (open: () => void) => ReactNode;
}

export const AddRecipeMenu: FC<AddRecipeMenuProps> = ({ trigger }) => {
  const { t } = useTranslation(["common", "ai"]);
  const navigate = useNavigate();
  // Not links: the top bar stays on the next page, so the sheet has to close first
  const items: MenuSheetItem[] = [
    { id: "manually", icon: <PencilLine />, title: t("ai:add.manually"), opensMore: true, onPress: () => navigate("/add-recipe") },
    { id: "link", icon: <Link2 />, title: t("ai:add.fromLink"), opensMore: true, onPress: () => navigate("/add-recipe?import") },
    { id: "ai", icon: <Bot />, title: t("ai:import.title"), description: t("ai:add.withAiHint"), opensMore: true, onPress: () => navigate("/add-recipe/ai") },
  ];
  return <MenuSheet label={t("common:nav.addRecipe")} title={t("common:nav.addRecipe")} items={items} trigger={trigger} />;
};
