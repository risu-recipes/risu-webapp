import type { PicturePosition } from "@risu/shared/image";

interface Size {
  width: number;
  height: number;
}

export const objectPosition = ({ x, y }: PicturePosition) => ({ objectPosition: `${x}% ${y}%` });

export const isSamePosition = (a: PicturePosition, b: PicturePosition) => a.x === b.x && a.y === b.y;

/** As it is saved, in whole percent */
export const roundedPosition = ({ x, y }: PicturePosition): PicturePosition => ({ x: Math.round(x), y: Math.round(y) });

const clamp = (percent: number) => Math.min(100, Math.max(0, percent));

function cutOff(picture: Size, frame: Size): { x: number; y: number } {
  const scale = Math.max(frame.width / picture.width, frame.height / picture.height);
  return { x: picture.width * scale - frame.width, y: picture.height * scale - frame.height };
}

/**
 * In a direction with nothing to move in the frame, the drag moves the preview. With only a few pixels to move,
 * the picture is slower than the finger, so it does not jump.
 */
export function movedPosition(from: PicturePosition, by: { x: number; y: number }, { picture, frame, preview }: { picture: Size; frame: Size; preview: Size }): PicturePosition {
  const inFrame = cutOff(picture, frame);
  const inPreview = cutOff(picture, { width: (frame.height * preview.width) / preview.height, height: frame.height });
  const least = frame.height / 3;
  const move = (start: number, distance: number, room: number) => (room < 1 ? start : clamp(start - (distance / Math.max(room, least)) * 100));
  return { x: move(from.x, by.x, Math.max(inFrame.x, inPreview.x)), y: move(from.y, by.y, Math.max(inFrame.y, inPreview.y)) };
}

const step = 5;
/** Like a drag, an arrow moves the picture, which shows more of the other side */
const nudges: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: step, y: 0 },
  ArrowRight: { x: -step, y: 0 },
  ArrowUp: { x: 0, y: step },
  ArrowDown: { x: 0, y: -step },
};

export function nudgedPosition({ x, y }: PicturePosition, key: string): PicturePosition | undefined {
  const by = nudges[key];
  return by && { x: clamp(x + by.x), y: clamp(y + by.y) };
}
