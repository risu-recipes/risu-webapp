import type { ComponentProps, ReactNode } from "react";
import { ToggleButton, ToggleButtonGroup } from "@heroui/react";

type ChipProps = Omit<ComponentProps<typeof ToggleButton>, "id" | "children" | "aria-label">;

export interface ChipOption {
  id: string;
  /** For an icon-only chip it is the screen reader name */
  label: string;
  icon?: ReactNode;
  isIconOnly?: boolean;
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
  /** Gets "" when the chosen chip is pressed again and allowEmpty is set */
  onChange: (id: string) => void;
  allowEmpty?: boolean;
}

/** wrap is the default; scroll runs to the screen edges; even spreads one row over the full width */
type Layout = "wrap" | "scroll" | "even" | "segmented" | "grid";

type ChipGroupProps = (Multiple | Single) & {
  /** Also the heading unless isLabelHidden */
  label: string;
  isLabelHidden?: boolean;
  heading?: "field" | "section";
  options: ChipOption[];
  layout?: Layout;
  columns?: string;
  size?: ComponentProps<typeof ToggleButtonGroup>["size"];
  isDisabled?: boolean;
  note?: ReactNode;
  leading?: ReactNode;
};

const GROUP_CLASS: Record<Layout, string | undefined> = {
  wrap: "flex-wrap justify-start",
  scroll: "w-max",
  even: "flex-nowrap justify-between",
  segmented: undefined,
  grid: undefined,
};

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
        <div className="scroll-row flex gap-2 pb-1">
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
