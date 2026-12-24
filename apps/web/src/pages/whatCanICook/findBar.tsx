import type { FC, ReactNode } from "react";
import type { FindButton } from "./useButtonLabel";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { InlineLoading } from "@/components/loading/inlineLoading";

interface FindBarProps extends FindButton {
  caption: ReactNode;
  onShow: () => void;
}

/** The bar under the picker: one line about the picks, and the button that counts the recipes */
export const FindBar: FC<FindBarProps> = ({ caption, label, canShow, isLoading, announcement, onShow }) => (
  <ActionFooter>
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <p className="hint text-center text-balance">{caption}</p>
      <Button fullWidth className="find-button" variant={canShow ? "primary" : "secondary"} isDisabled={!canShow} onPress={onShow}>
        {label}
        {/* In place of the chevron and not `isPending`: the button stays usable while a new count loads, and its text does not move */}
        {isLoading ? <span aria-hidden="true" className="inline-flex"><InlineLoading /></span> : canShow && <ChevronRight aria-hidden />}
      </Button>
      <p role="status" className="sr-only">{announcement}</p>
    </div>
  </ActionFooter>
);
