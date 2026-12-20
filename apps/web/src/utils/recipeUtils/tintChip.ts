import type { TintId } from "@risu/shared/visuals";
import { inkOn } from "../color/contrast";
import { CATEGORY_TINTS, NEUTRAL_TINT_COLOR } from "./categoryVisual";

export interface TintChipProps {
  "className": string;
  "data-tint": string;
  "data-ink": string;
}

/** Chip props that tint the icon, and the whole chip once selected (`.tint-chip` in global.css). No tint is the neutral grey. */
export function tintChipProps(tint: TintId | null | undefined): TintChipProps {
  return {
    "className": "tint-chip",
    "data-tint": tint ?? "neutral",
    "data-ink": inkOn(tint ? CATEGORY_TINTS[tint].color : NEUTRAL_TINT_COLOR),
  };
}
