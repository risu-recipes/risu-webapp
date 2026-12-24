import type { ComponentProps, ReactNode } from "react";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

type ChipProps = Omit<ComponentProps<typeof ToggleButton>, "id" | "children" | "aria-label">;

export interface ChipOption {
  id: string;
  /** The text; for an icon-only chip it is the name for screen readers */
  label: string;
  icon?: ReactNode;
  /** Only the icon is drawn */
  isIconOnly?: boolean;
  /** Extra props for this one chip (a class, data attributes) */
  chipProps?: ChipProps;
}

interface Multiple {
  selectionMode?: "multiple";
  value: string[];
  onChange: (ids: string[]) => void;
}

interface Single {
  selectionMode: "single";
  /** An id that is not among the options selects none */
  value: string;
  /** Gets "" when the chosen chip is pressed again and `allowEmpty` is set */
  onChange: (id: string) => void;
  allowEmpty?: boolean;
}

/**
 * - wrap: chips flow over several lines (the default)
 * - scroll: one row that scrolls sideways, running to the screen edges
 * - even: one row, the chips spread over the full width (the seven weekdays)
 * - segmented: one joined bar filling the width
 * - grid: icon buttons in equal columns (see `columns`)
 */
type Layout = "wrap" | "scroll" | "even" | "segmented" | "grid";

type ChipGroupProps = (Multiple | Single) & {
  /** Names the group for screen readers, and is the heading unless `isLabelHidden` */
  label: string;
  isLabelHidden?: boolean;
  /** "field" is the label of a form field; "section" the small uppercase heading of a sheet */
  heading?: "field" | "section";
  options: ChipOption[];
  layout?: Layout;
  /** Tailwind grid columns for the grid layout, e.g. "grid-cols-5" */
  columns?: string;
  size?: ComponentProps<typeof ToggleButtonGroup>["size"];
  isDisabled?: boolean;
  /** Shown under the chips: a hint or the error */
  note?: ReactNode;
  /** In the scrolling row before the chips (a button that is not one of the options) */
  leading?: ReactNode;
};

const GROUP_CLASS: Record<Layout, string | undefined> = {
  wrap: "flex-wrap justify-start",
  scroll: "w-max",
  even: "flex-nowrap justify-between",
  segmented: undefined,
  grid: undefined,
};

/** Chips of which one or any number can be on. */
export function ChipGroup(props: ChipGroupProps) {
  const { label, isLabelHidden, heading = "field", options, layout = "wrap", columns, size, isDisabled, note, leading } = props;
  const isJoined = layout === "segmented";
  const className = layout === "grid" ? `grid w-full gap-2 ${columns ?? ""}` : GROUP_CLASS[layout];

  const group = (
    <ToggleButtonGroup
      aria-label={label}
      size={size}
      isDetached={!isJoined}
      fullWidth={isJoined || layout === "even"}
      isDisabled={isDisabled}
      className={className}
      {...(props.selectionMode === "single"
        ? {
            selectionMode: "single" as const,
            disallowEmptySelection: !props.allowEmpty,
            selectedKeys: props.value === "" ? [] : [props.value],
            onSelectionChange: (keys: Iterable<unknown>) => {
              const [next] = [...keys];
              if (next !== undefined) props.onChange(String(next));
              else if (props.allowEmpty) props.onChange("");
            },
          }
        : {
            selectionMode: "multiple" as const,
            selectedKeys: props.value,
            onSelectionChange: (keys: Iterable<unknown>) => props.onChange([...keys].map(String)),
          })}
    >
      {options.map((option, index) => {
        const { className: chipClass, ...rest } = option.chipProps ?? {};
        const chipClassName = [layout === "even" && "min-w-0 flex-1 px-0", layout === "grid" && "w-full", chipClass]
          .filter(Boolean)
          .join(" ");
        return (
          <ToggleButton
            key={option.id}
            id={option.id}
            isIconOnly={option.isIconOnly}
            aria-label={option.isIconOnly ? option.label : undefined}
            className={chipClassName || undefined}
            {...rest}
          >
            {isJoined && index > 0 && <ToggleButtonGroup.Separator />}
            {option.icon}
            {!option.isIconOnly && option.label}
          </ToggleButton>
        );
      })}
    </ToggleButtonGroup>
  );

  const body = layout === "scroll"
    ? (
        <div className="scroll-row -mx-5 flex gap-2 px-5 pb-1">
          {leading && <div className="flex shrink-0">{leading}</div>}
          {group}
        </div>
      )
    : group;

  if (isLabelHidden && !note) return body;
  return (
    <div className="flex flex-col gap-2">
      {!isLabelHidden && <p className={heading === "section" ? "section-label" : "field-label"}>{label}</p>}
      {body}
      {note}
    </div>
  );
}
