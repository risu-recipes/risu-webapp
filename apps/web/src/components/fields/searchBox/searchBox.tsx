import type { FC, ReactNode } from "react";
import { SearchField } from "@heroui/react";

interface SearchBoxProps {
  /** Names the field for screen readers, and is its placeholder unless there is one */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** For a search the server does, which refuses a longer text */
  maxLength?: number;
  autoFocus?: boolean;
  className?: string;
  /** Inside the field, at its end: a `SearchFieldButton` that opens the filters */
  children?: ReactNode;
}

/** A search field with its icon and the button that empties it. */
export const SearchBox: FC<SearchBoxProps> = ({ label, placeholder = label, value, onChange, maxLength, autoFocus, className, children }) => (
  <SearchField fullWidth className={className} aria-label={label} value={value} onChange={onChange} autoFocus={autoFocus}>
    <SearchField.Group>
      <SearchField.SearchIcon />
      <SearchField.Input className="min-w-0" placeholder={placeholder} maxLength={maxLength} />
      <SearchField.ClearButton />
      {children}
    </SearchField.Group>
  </SearchField>
);
