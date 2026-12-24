import type { DragEvent, MouseEvent, PointerEvent } from "react";
import { useEffect, useRef } from "react";

const holdMs = 500;
/** How far a finger may shake while it holds still */
const slackPx = 10;

interface Press {
  /** What the finger is on */
  target: Element;
  x: number;
  y: number;
  timer: number;
  /** "over": it moved, scrolled or was joined by a second finger, so it can no longer become a long press */
  phase: "waiting" | "over" | "done";
}

/**
 * Handlers for an element around links or buttons that can be held with a finger or a pen: `onLongPress` gets the
 * element the finger is on. A long press does nothing else: no click follows it and the browser shows no menu for it.
 * Give the element the class `long-press-area` as well, which keeps text from being selected and iOS from its preview.
 */
export function useLongPress(onLongPress: (target: Element) => void) {
  const pressRef = useRef<Press | null>(null);
  useEffect(() => () => window.clearTimeout(pressRef.current?.timer), []);

  const giveUp = () => {
    const press = pressRef.current;
    if (press?.phase !== "waiting") return;
    window.clearTimeout(press.timer);
    press.phase = "over";
  };

  const fire = (press: Press) => {
    if (press.phase !== "waiting") return;
    window.clearTimeout(press.timer);
    press.phase = "done";
    onLongPress(press.target);
  };

  const onPointerDown = (event: PointerEvent) => {
    giveUp();
    pressRef.current = null;
    if (event.pointerType === "mouse" || !event.isPrimary || !(event.target instanceof Element)) return;
    const press: Press = { target: event.target, x: event.clientX, y: event.clientY, timer: 0, phase: "waiting" };
    press.timer = window.setTimeout(fire, holdMs, press);
    pressRef.current = press;
  };

  const onPointerMove = (event: PointerEvent) => {
    const press = pressRef.current;
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > slackPx) giveUp();
  };

  const onContextMenu = (event: MouseEvent) => {
    const press = pressRef.current;
    // A right click or the menu key: the press before it, if any, ended long ago
    if (!press || press.phase === "over") return;
    event.preventDefault();
    // Android opens its menu for a link when it takes the finger to be holding, which can be before our own time is up
    fire(press);
  };

  const onDragStart = (event: DragEvent) => {
    // iOS picks up a link or a picture that is held
    if (pressRef.current) event.preventDefault();
  };

  const onClickCapture = (event: MouseEvent) => {
    // The finger that is lifted after a long press; the keyboard and screen readers click without a pointer (`detail` 0)
    if (pressRef.current?.phase !== "done" || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  // In the capture phase, as a checkbox or a button below keeps its presses to itself.
  // The browser cancels the pointer when it starts to scroll.
  return {
    onPointerDownCapture: onPointerDown,
    onPointerMoveCapture: onPointerMove,
    onPointerUpCapture: giveUp,
    onPointerCancelCapture: giveUp,
    onContextMenu,
    onDragStart,
    onClickCapture,
  };
}
