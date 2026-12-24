import type { FC, RefObject } from "react";

interface PictureInputProps {
  /** `ref.current?.click()` opens the file dialog, from a menu entry or a button */
  ref: RefObject<HTMLInputElement | null>;
  onPick: (file: File) => void;
}

/** The hidden input behind "Add picture" and "Change": a menu entry cannot hold one, it is gone once the menu closes */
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
