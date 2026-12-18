/** Minimum horizontal drag distance, in px, that counts as a swipe. */
export const SWIPE_OFFSET = 80;
/** Minimum horizontal drag speed, in px/s, that counts as a swipe. */
export const SWIPE_VELOCITY = 500;

export type SwipeAction = "next" | "previous";

interface SwipeInput {
  /** Horizontal drag distance; negative when dragged to the left. */
  offset: number;
  /** Horizontal drag speed at release. */
  velocity: number;
  canGoNext: boolean;
  canGoPrevious: boolean;
}

/** The step change a finished drag asks for, or null when it is too short or the step does not exist. */
export function getSwipeAction({
  offset,
  velocity,
  canGoNext,
  canGoPrevious,
}: SwipeInput): SwipeAction | null {
  const isSwipe =
    Math.abs(offset) > SWIPE_OFFSET || Math.abs(velocity) > SWIPE_VELOCITY;
  if (!isSwipe) return null;
  if (offset < 0) return canGoNext ? "next" : null;
  return canGoPrevious ? "previous" : null;
}
