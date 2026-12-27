import type { FC, RefObject } from "react";

interface PictureInputProps {
  ref: RefObject<HTMLInputElement | null>;
  onPick: (file: File) => void;
}

/** Kept outside the menu, whose entries are gone once it closes */
export const PictureInput: FC<PictureInputProps> = ({ ref, onPick }) => (
  <input
    ref={ref}
    type="file"
    accept="image/*"
    hidden
    onChange={(event) => {
      const file = event.target.files?.[0];
      // So that picking the same file again counts as a change
      event.target.value = "";
      if (file) onPick(file);
    }}
  />
);
