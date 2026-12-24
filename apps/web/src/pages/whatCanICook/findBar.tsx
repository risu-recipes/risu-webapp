import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { ActionFooter } from "../../components/actionFooter/actionFooter";

interface FindBarProps {
  caption: ReactNode;
  /** The button's text: the count, or why there is nothing to show */
  label: string;
  canShow: boolean;
  /** The count as screen readers hear it once it is known, empty until then */
  announcement: string;
  onShow: () => void;
}

/** The bar under the picker: one line about the picks, and the button that counts the recipes */
export const FindBar: FC<FindBarProps> = ({ caption, label, canShow, announcement, onShow }) => (
  <ActionFooter>
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <p className="hint text-center text-balance">{caption}</p>
      <Button fullWidth className="find-button" variant={canShow ? "primary" : "secondary"} isDisabled={!canShow} onPress={onShow}>
        {label}
        {canShow && <ChevronRight aria-hidden />}
      </Button>
      <p role="status" className="sr-only">{announcement}</p>
    </div>
  </ActionFooter>
);
