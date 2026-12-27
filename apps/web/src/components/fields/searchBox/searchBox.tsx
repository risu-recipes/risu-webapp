import type { FC, ReactNode } from "react";
import { SearchField } from "@heroui/react";

interface SearchBoxProps {
  /** Also the placeholder unless one is given */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** The server refuses longer text */
  maxLength?: number;
  autoFocus?: boolean;
  className?: string;
  children?: ReactNode;
}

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
