/** How far something moved, in px; up and left are negative */
export interface Movement {
  x: number;
  y: number;
}

/** Where the finger was at a time (ms) */
export interface SwipePoint extends Movement {
  time: number;
}

export type SwipeAxis = "x" | "y";
export type SwipeDirection = "up" | "left" | "right";

/** A finger that moves less than this only taps */
const startDistance = 10;
/** Let go beyond this, the toast closes; up is short, as the toast stands at the top of the screen */
const closeDistance: Record<SwipeAxis, number> = { x: 80, y: 24 };
/** px per ms: let go faster than this, a short way is enough too */
const flickSpeed = 0.5;
/** Only the end of the way counts for the speed, so a rest before letting go makes it no flick */
const speedWindow = 100;
const maxPullDown = 8;

/** The way a swipe goes, which it keeps until the end; null as long as it may still be a tap */
export function swipeAxis({ x, y }: Movement): SwipeAxis | null {
  if (Math.hypot(x, y) < startDistance) return null;
  return Math.abs(x) > Math.abs(y) ? "x" : "y";
}

/** How far the toast follows the finger: only along its way, and hardly down, where it cannot go */
export function swipeOffset(axis: SwipeAxis, { x, y }: Movement): Movement {
  if (axis === "x") return { x, y: 0 };
  return { x: 0, y: y > 0 ? Math.min(y / 8, maxPullDown) : y };
}

/** How much of the way to closing is done, from 0 to 1 */
export function swipeProgress(axis: SwipeAxis, moved: Movement): number {
  const distance = axis === "x" ? Math.abs(moved.x) : -moved.y;
  return Math.min(Math.max(distance / closeDistance[axis], 0), 1);
}

/** px per ms along the way when the finger is let go */
export function swipeSpeed(axis: SwipeAxis, points: SwipePoint[], now: number): number {
  const recent = points.filter((point) => now - point.time <= speedWindow);
  const [first, last] = [recent[0], recent.at(-1)];
  return first && last && now > first.time ? (last[axis] - first[axis]) / (now - first.time) : 0;
}

/** Where a toast that is let go leaves to, or null when it goes back to its place */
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
