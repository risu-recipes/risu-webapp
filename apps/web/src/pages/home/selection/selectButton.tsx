import type { FC, RefObject } from "react";
import { Button } from "@heroui/react";
import { ListChecks } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Starts selecting recipes with none selected; on a phone a long press on a recipe does it as well */
export const SelectButton: FC<{ buttonRef: RefObject<HTMLButtonElement | null>; onPress: () => void }> = ({ buttonRef, onPress }) => {
  const { t } = useTranslation("selection");
  return (
    // As tall as the button for the view beside it
    <Button ref={buttonRef} isIconOnly variant="ghost" className="-my-3" aria-label={t("start")} onPress={onPress}>
      <ListChecks />
    </Button>
  );
};
