/** px; up and left are negative */
export interface Movement {
  x: number;
  y: number;
}

/** t in ms */
export interface SwipePoint extends Movement {
  time: number;
}

export type SwipeAxis = "x" | "y";
export type SwipeDirection = "up" | "left" | "right";

const startDistance = 10;
/** Letting go beyond this many px closes the toast. Up is short, as the toast is at the top of the screen. */
const closeDistance: Record<SwipeAxis, number> = { x: 80, y: 24 };
/** In px per ms; letting go faster than this closes the toast even after a short way */
const flickSpeed = 0.5;
/** Only the last ms count for the speed, so resting before release is no flick */
const speedWindow = 100;
const maxPullDown = 8;

/** The axis a swipe keeps until it ends; null while it may still be a tap */
export function swipeAxis({ x, y }: Movement): SwipeAxis | null {
  if (Math.hypot(x, y) < startDistance) return null;
  return Math.abs(x) > Math.abs(y) ? "x" : "y";
}

export function swipeOffset(axis: SwipeAxis, { x, y }: Movement): Movement {
  if (axis === "x") return { x, y: 0 };
  return { x: 0, y: y > 0 ? Math.min(y / 8, maxPullDown) : y };
}

/** How much of the way to closing is done, from 0 to 1 */
export function swipeProgress(axis: SwipeAxis, moved: Movement): number {
  const distance = axis === "x" ? Math.abs(moved.x) : -moved.y;
  return Math.min(Math.max(distance / closeDistance[axis], 0), 1);
}

/** px per ms */
export function swipeSpeed(axis: SwipeAxis, points: SwipePoint[], now: number): number {
  const recent = points.filter((point) => now - point.time <= speedWindow);
  const [first, last] = [recent[0], recent.at(-1)];
  return first && last && now > first.time ? (last[axis] - first[axis]) / (now - first.time) : 0;
}

export function swipeDirection(axis: SwipeAxis, moved: Movement, speed: number): SwipeDirection | null {
  const distance = moved[axis];
  if (distance === 0 || (axis === "y" && distance > 0)) return null;
  const speedOutwards = speed * Math.sign(distance);
  const isPushedBack = speedOutwards <= -flickSpeed;
  const isFarOrFast = swipeProgress(axis, moved) === 1 || speedOutwards >= flickSpeed;
  if (isPushedBack || !isFarOrFast) return null;
  if (axis === "y") return "up";
  return distance < 0 ? "left" : "right";
}
