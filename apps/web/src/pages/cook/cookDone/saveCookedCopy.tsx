import type { FC } from "react";
import type { CommunityCopy } from "@/hooks/useCommunityCopy";
import { Button } from "@heroui/react";
import { BookCheck, BookCopy } from "lucide-react";
import { useTranslation } from "react-i18next";

/** After cooking a recipe from elsewhere: the moment to keep it */
export const SaveCookedCopy: FC<{ copy: CommunityCopy }> = ({ copy }) => {
  const { t } = useTranslation(["recipe", "communities"]);
  return (
    <>
      {!copy.hasCopy && <p className="hint">{t("cook.notInRecipes")}</p>}
      <Button variant="secondary" isPending={copy.isPending} onPress={() => (copy.hasCopy ? copy.open() : void copy.save())}>
        {copy.hasCopy ? <BookCheck className="text-accent-ink" /> : <BookCopy />}
        {t(copy.hasCopy ? "communities:copy.openButton" : "communities:copy.button")}
      </Button>
    </>
  );
};
