import type { Choice } from "@/components/lists/choiceList/choiceList";
import { ChoiceList } from "@/components/lists/choiceList/choiceList";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";

interface ChoiceSheetProps<Id extends string> {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Also the name of the list */
  title: string;
  description?: string;
  options: Choice<Id>[];
  value: Id | null;
  /** The sheet closes right after */
  onChange: (id: Id) => void;
}

export function ChoiceSheet<Id extends string>({ isOpen, onOpenChange, title, description, options, value, onChange }: ChoiceSheetProps<Id>) {
  const choose = (id: Id) => {
    if (id !== value) onChange(id);
    onOpenChange(false);
  };
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={title} description={description} size="sm">
      <ResponsiveDialog.Body>
        <ChoiceList label={title} options={options} value={value} onChoose={choose} />
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
}
