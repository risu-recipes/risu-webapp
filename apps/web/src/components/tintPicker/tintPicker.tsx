import type { TintId } from "@risu/shared/visuals";
import type { FC } from "react";
import { ColorSwatchPicker, parseColor } from "@heroui/react";
import { CATEGORY_TINT_KEYS, CATEGORY_TINTS, NEUTRAL_TINT_COLOR, tintFromColor } from "../../utils/recipeUtils/categoryVisual";

interface TintPickerProps {
  /** Names the group for screen readers */
  label: string;
  value: TintId;
  onChange: (tint: TintId) => void;
}

interface OptionalTintPickerProps {
  label: string;
  /** Null for no colour */
  value: TintId | null;
  onChange: (tint: TintId | null) => void;
  /** Name of the grey "no colour" swatch, which comes first */
  noneLabel: string;
}

/** The colours of categories and labels as swatches; only the design's muted tints, and a grey "no colour" when `noneLabel` is set. */
export const TintPicker: FC<TintPickerProps | OptionalTintPickerProps> = (props) => {
  const { label, value } = props;
  const noneLabel = "noneLabel" in props ? props.noneLabel : undefined;
  const handleChange = (hex: string) => {
    const tint = tintFromColor(hex);
    if (tint) props.onChange(tint);
    else if ("noneLabel" in props && hex.toLowerCase() === NEUTRAL_TINT_COLOR) props.onChange(null);
  };
  return (
    <ColorSwatchPicker
      aria-label={label}
      size="lg"
      className="grid grid-cols-6 justify-items-center"
      value={parseColor(value ? CATEGORY_TINTS[value].color : NEUTRAL_TINT_COLOR)}
      onChange={(color) => handleChange(color.toString("hex"))}
    >
      {noneLabel && (
        <ColorSwatchPicker.Item color={NEUTRAL_TINT_COLOR} aria-label={noneLabel}>
          <ColorSwatchPicker.Swatch colorName={noneLabel} />
          <ColorSwatchPicker.Indicator />
        </ColorSwatchPicker.Item>
      )}
      {CATEGORY_TINT_KEYS.map((key) => (
        <ColorSwatchPicker.Item key={key} color={CATEGORY_TINTS[key].color} aria-label={CATEGORY_TINTS[key].label}>
          <ColorSwatchPicker.Swatch colorName={CATEGORY_TINTS[key].label} />
          <ColorSwatchPicker.Indicator />
        </ColorSwatchPicker.Item>
      ))}
    </ColorSwatchPicker>
  );
};
