import type { Spring } from "./spring";
import { createPathBend } from "./pathBend";
import { follow } from "./spring";

/** How far the logo's squirrel looks up, in degrees */
export interface LogoPose {
  head: number;
  /** On top of the head's turn; positive is backward */
  ears: number;
}

const lookingUp = 10;
/** The ears lay back with the head, as on the full-body squirrel */
const earsPerDegree = 1.2;
const headSpring: Spring = { rate: 24, damping: 1 };
const earSpring: Spring = { rate: 32, damping: 0.45 };

const neckPivot = { x: 630, y: 600 };
const earPivot = { x: 557, y: 394 };

/** A line with the direction in which the bend grows, and how far from the line it is complete */
interface BendZone {
  x: number;
  y: number;
  normalX: number;
  normalY: number;
  length: number;
}

/** From the lower edge of the neck, which stays put, up to the jaw */
const neck: BendZone = { x: 399, y: 788, normalX: -0.402, normalY: -0.916, length: 230 };
/** From the crown up to the tips of both ears, so the gap between them stays as it is */
const ears: BendZone = { x: 480, y: 350, normalX: 0.496, normalY: -0.868, length: 120 };

/** 0 up to the line, 1 beyond the zone, eased in between */
const followIn = ({ x, y, normalX, normalY, length }: BendZone) => (pointX: number, pointY: number): number => {
  const progress = Math.min(1, Math.max(0, ((pointX - x) * normalX + (pointY - y) * normalY) / length));
  return progress * progress * (3 - 2 * progress);
};

/** Prepares a path of the logo for looking up. It bends as a whole, so no edges open up between parts. */
export function createLogoBend(path: string): (pose: LogoPose) => string {
  const bendEars = createPathBend(path, earPivot, followIn(ears));
  return (pose) => {
    const leaned = bendEars((share) => ({ angle: pose.ears * share }));
    return createPathBend(leaned, neckPivot, followIn(neck))((share) => ({ angle: pose.head * share }));
  };
}

/** The movement over time. It always goes on from where it is, so turning around halfway never jumps. */
export function createLogoLookUp() {
  const pose: LogoPose = { head: 0, ears: 0 };
  const velocity: LogoPose = { head: 0, ears: 0 };
  return {
    /** Moves on by `dtMs`; undefined once the squirrel has settled there */
    advance(dtMs: number, looksUp: boolean): LogoPose | undefined {
      const head = looksUp ? lookingUp : 0;
      follow(pose, velocity, { ...pose, head }, headSpring, dtMs);
      follow(pose, velocity, { ...pose, ears: pose.head * earsPerDegree }, earSpring, dtMs);
      const settled = Math.abs(pose.head - head) + Math.abs(pose.ears - head * earsPerDegree) < 0.05 &&
        Math.abs(velocity.head) + Math.abs(velocity.ears) < 0.5;
      return settled ? undefined : { ...pose };
    },
  };
}
