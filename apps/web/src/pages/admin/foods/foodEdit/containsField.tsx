import type { FoodContent } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { commaList } from "@/utils/lists";
import { shownContents } from "../utils/foodContents";
import { ContainsSheet } from "./containsSheet";

interface ContainsFieldProps {
  foodName?: string;
  value: FoodContent[] | null;
  builtIn: FoodContent[] | null;
  parentContents: FoodContent[] | null;
  parentName?: string;
  onChange: (contains: FoodContent[] | null) => void;
}

export const ContainsField: FC<ContainsFieldProps> = ({ foodName, value, builtIn, parentContents, parentName, onChange }) => {
  const { t } = useTranslation(["foods", "common"]);
  const [isOpen, setIsOpen] = useState(false);
  const { contents, isInherited } = shownContents({ own: value, builtIn, parent: parentContents });
  const list = contents && (contents.length > 0 ? commaList(contents.map((id) => t(`common:foodContents.${id}`))) : t("edit.contains.none"));

  return (
    <div className="flex flex-col gap-1">
      <span id="food-contains-label" className="field-label">{t("edit.contains.title")}</span>
      <Button variant="secondary" fullWidth className="h-auto min-h-10 justify-between py-2 text-start whitespace-normal" aria-labelledby="food-contains-label food-contains-value" onPress={() => setIsOpen(true)}>
        <span id="food-contains-value" className={list ? "" : "text-muted"}>{list ?? t("edit.contains.unchecked")}</span>
        <ChevronRight className="list-chevron" aria-hidden />
      </Button>
      {!contents && <p className="hint">{t("edit.contains.uncheckedHint")}</p>}
      {isInherited && parentName && <p className="hint">{t("edit.contains.inherited", { name: parentName })}</p>}
      {isOpen && (
        <ContainsSheet
          foodName={foodName}
          contents={contents}
          onClose={() => setIsOpen(false)}
          onDone={(next) => {
            // Unchanged, an inherited list stays inherited
            if (next?.join() !== contents?.join()) onChange(next);
          }}
        />
      )}
    </div>
  );
};
