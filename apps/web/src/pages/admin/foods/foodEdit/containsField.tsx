import type { FoodContent } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SheetField } from "@/components/fields/sheetField/sheetField";
import { contentsLine } from "@/utils/foods/contentText";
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
  const { t } = useTranslation("foods");
  const [isOpen, setIsOpen] = useState(false);
  const { contents, isInherited } = shownContents({ own: value, builtIn, parent: parentContents });
  const list = contents && (contents.length > 0 ? contentsLine(contents) : t("edit.contains.none"));

  return (
    <div className="flex flex-col gap-1">
      <SheetField label={t("edit.contains.title")} value={list ?? undefined} placeholder={t("edit.contains.unchecked")} onPress={() => setIsOpen(true)} />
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
