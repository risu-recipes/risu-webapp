import type { FC, PropsWithChildren, ReactNode } from "react";
import type { TickLink, TickOption } from "./tickState";
import { Button, Card } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { TickRow } from "./tickRow";
import { afterTap, changesOf, tickOf } from "./tickState";

export interface TickSheetProps {
  options: (TickOption & { icon?: ReactNode })[];
  /** The recipes it is about */
  recipeIds: string[];
  isPending: boolean;
  /** Gets only what was changed */
  onApply: (changes: { add: TickLink[]; remove: TickLink[] }) => void;
  onCancel: () => void;
  /** Something else than the options was changed (a new collection) */
  hasOtherChanges?: boolean;
  /** Instead of the rows, while they are loading or could not be loaded */
  placeholder?: ReactNode;
}

/** The body and the footer of a sheet that puts something on the selected recipes or takes it off: nothing is saved before Apply. Children are rows below the options. */
export const TickSheet: FC<PropsWithChildren<TickSheetProps>> = ({ options, recipeIds, isPending, onApply, onCancel, hasOtherChanges = false, placeholder, children }) => {
  const { t } = useTranslation(["selection", "common"]);
  const [chosen, setChosen] = useState<Record<string, "all" | "none">>({});
  const changes = changesOf(options, chosen, recipeIds);
  const hasChanges = hasOtherChanges || changes.add.length > 0 || changes.remove.length > 0;
  return (
    <>
      <ResponsiveDialog.Body>
        <Card className="list-card">
          <div className="divide-border divide-y">
            {placeholder ?? options.map((option) => {
              const tick = tickOf(option, chosen, recipeIds.length);
              return (
                <TickRow
                  key={option.id}
                  name={option.name}
                  icon={option.icon}
                  tick={tick}
                  holding={option.holders.length}
                  total={recipeIds.length}
                  onTap={() => setChosen((current) => ({ ...current, [option.id]: afterTap(tick) }))}
                />
              );
            })}
            {children}
          </div>
        </Card>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={onCancel} />
        <Button variant="primary" isDisabled={!hasChanges} isPending={isPending} onPress={() => onApply(changes)}>
          {t("sheet.apply")}
        </Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
