import type { CookScope } from "@risu/shared/cook";
import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { FC } from "react";
import type { useStaples } from "../../hooks/useStaples";
import { Card, Description, Label, Switch, toast, useOverlayState } from "@heroui/react";
import { ListX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "../../components/menuSheet/menuSheet";
import { aisleIcons } from "../../utils/foods/aisleIcons";
import { StaplesSheet } from "./staples/staplesSheet";
import { useStaplesSummary } from "./staples/useStaplesSummary";

const PantryIcon = aisleIcons.pantry;

interface FindMenuProps {
  from: CookScope;
  onFromChange: (from: CookScope) => void;
  foods: FoodIndex<FoodNameEntry> | null;
  staples: ReturnType<typeof useStaples>;
  /** Takes back all picks; unset on the results, where there are none to change */
  clear?: { onPress: () => void; isDisabled: boolean };
}

/** The ⋯ of "What can I cook?": whether public recipes count too, the pantry basics with what is in them, and taking back all picks */
export const FindMenu: FC<FindMenuProps> = ({ from, onFromChange, foods, staples, clear }) => {
  const { t } = useTranslation(["find", "home"]);
  const sheet = useOverlayState();
  const summary = useStaplesSummary(foods, staples.staples);
  const hasFailed = staples.error !== undefined;
  const openStaples = () => {
    if (hasFailed) {
      toast.danger(t("home:staples.failed"));
      staples.retry();
    } else {
      sheet.open();
    }
  };
  return (
    <>
      <MenuSheet
        label={t("menu.label")}
        items={[
          { id: "staples", title: t("home:staples.title"), description: summary, icon: <PantryIcon />, opensMore: true, isDisabled: !foods || (!staples.staples && !hasFailed), onPress: openStaples },
          ...(clear ? [{ id: "clear", title: t("menu.clear"), icon: <ListX />, ...clear }] : []),
        ]}
      >
        <Card className="list-card">
          <Switch className="switch--row px-4 py-3" isSelected={from === "everyone"} onChange={(isOn) => onFromChange(isOn ? "everyone" : "mine")}>
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
              <Label className="row-title">{t("menu.everyone")}</Label>
            </Switch.Content>
            <Description>{t("menu.everyoneText")}</Description>
          </Switch>
        </Card>
      </MenuSheet>
      {sheet.isOpen && foods && staples.staples && <StaplesSheet staples={staples.staples} foods={foods} onSave={staples.save} onClose={sheet.close} />}
    </>
  );
};
