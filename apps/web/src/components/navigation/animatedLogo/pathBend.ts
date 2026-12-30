/** How a point moves: turned by `angle` degrees around the pivot, then shifted */
export interface PointTurn {
  angle: number;
  dx?: number;
  dy?: number;
}

/**
 * Prepares a path (absolute commands, "x,y" pairs) for bending. `followOf` says how much a point
 * takes part in the movement; the result draws the path with every point turned accordingly.
 */
export function createPathBend(path: string, pivot: { x: number; y: number }, followOf: (x: number, y: number) => number) {
  const pieces = path.split(/(-?[\d.]+,-?[\d.]+)/).map((piece) => {
    const [x, y] = piece.split(",").map(Number);
    return y === undefined || x === undefined ? piece : { x: x - pivot.x, y: y - pivot.y, follow: followOf(x, y) };
  });
  return (turnOf: (follow: number) => PointTurn): string => pieces.map((piece) => {
    if (typeof piece === "string") return piece;
    const { angle, dx = 0, dy = 0 } = turnOf(piece.follow);
    const radians = angle * Math.PI / 180;
    const x = pivot.x + piece.x * Math.cos(radians) - piece.y * Math.sin(radians) + dx;
    const y = pivot.y + piece.x * Math.sin(radians) + piece.y * Math.cos(radians) + dy;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join("");
}
