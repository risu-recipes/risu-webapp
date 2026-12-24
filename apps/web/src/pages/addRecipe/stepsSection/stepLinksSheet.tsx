import type { FC } from "react";
import { Button, Card, Label, ListBox } from "@heroui/react";
import { use, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { changedRefs } from "../utils/editorInput";
import { StepIngredientsContext } from "./stepIngredientLinks";

interface StepLinksSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  stepNumber: number;
  /** The ids of the ingredients the step links */
  refs: string[];
  onApply: (refs: string[]) => void;
}

/** Ticks the ingredients a step uses; cooking mode shows them with the step */
export const StepLinksSheet: FC<StepLinksSheetProps> = ({ isOpen, onOpenChange, ...content }) => {
  const { t } = useTranslation("editor");
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("steps.linksTitle", { number: content.stepNumber })}>
      {/* Its own component, so it starts from the step as it is on every opening */}
      <LinksContent {...content} onClose={() => onOpenChange(false)} />
    </ResponsiveDialog>
  );
};

const LinksContent: FC<Omit<StepLinksSheetProps, "isOpen" | "onOpenChange"> & { onClose: () => void }> = ({ stepNumber, refs, onApply, onClose }) => {
  const { t } = useTranslation("editor");
  const ingredients = use(StepIngredientsContext).filter((ingredient) => ingredient.name.trim());
  const [chosen, setChosen] = useState(refs);
  return (
    <>
      <ResponsiveDialog.Body>
        {ingredients.length === 0
          ? <p className="hint">{t("steps.noIngredients")}</p>
          : (
              <Card className="list-card">
                <ListBox
                  aria-label={t("steps.linksTitle", { number: stepNumber })}
                  selectionMode="multiple"
                  // Escape closes the sheet; it would first untick everything
                  escapeKeyBehavior="none"
                  selectedKeys={chosen}
                  onSelectionChange={(keys) => setChosen(changedRefs(chosen, keys === "all" ? ingredients.map(({ id }) => id) : [...keys].map(String)))}
                >
                  {ingredients.map(({ id, name }) => (
                    <ListBox.Item key={id} id={id} textValue={name}>
                      <Label className="row-title min-w-0 flex-1">{name}</Label>
                      <ListBox.ItemIndicator />
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Card>
            )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button
          variant="primary"
          onPress={() => {
            onApply(chosen);
            onClose();
          }}
        >
          {t("stepTimer.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
