/** Minimum drag distance in px that counts as a swipe */
export const SWIPE_OFFSET = 80;
/** Minimum drag speed in px/s that counts as a swipe */
export const SWIPE_VELOCITY = 500;

export type SwipeAction = "next" | "previous";

interface SwipeInput {
  /** Negative when dragged left */
  offset: number;
  velocity: number;
  canGoNext: boolean;
  canGoPrevious: boolean;
}

/** Null when the drag is too short or the step does not exist */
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
