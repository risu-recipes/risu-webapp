import type { FC } from "react";
import { Card, ListBox, useOverlayState } from "@heroui/react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { useAuth } from "@/contexts/authContext";

const TOOL_GROUPS = ["recipes", "collections", "shoppingList", "mealPlan", "household", "profile"] as const;
/** Only admins get the admin tools, so only they see them listed */
const ADMIN_TOOL_GROUPS = ["admin"] as const;

/** The row that opens the list of what a connected AI can do. */
export const ToolsRow: FC = () => {
  const { t } = useTranslation("integrations");
  const { isAdmin } = useAuth();
  const sheet = useOverlayState();
  return (
    <>
      <Card className="list-card">
        <ListBox aria-label={t("mcp.tools")}>
          <SettingsRow id="tools" icon={<Info />} title={t("mcp.tools")} onPress={sheet.open} />
        </ListBox>
      </Card>
      <ResponsiveDialog title={t("mcp.tools")} isOpen={sheet.isOpen} onOpenChange={sheet.setOpen}>
        <ResponsiveDialog.Body>
          <Card className="list-card">
            <ul aria-label={t("mcp.tools")}>
              {[...TOOL_GROUPS, ...(isAdmin ? ADMIN_TOOL_GROUPS : [])].map((group) => (
                <li key={group} className="list-row px-4 py-3">
                  <span className="flex flex-col">
                    <span className="row-title">{t(`mcp.toolGroup.${group}`)}</span>
                    <span className="hint">{t(`mcp.toolGroupText.${group}`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
    </>
  );
};
