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

/** A long press triggers no click or menu. Also add class `long-press-area` (no text selection, iOS preview) */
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
    // Android may open its link menu before our own hold time is up, so count that as the long press
    fire(press);
  };

  const onDragStart = (event: DragEvent) => {
    // iOS picks up a link or a picture that is held
    if (pressRef.current) event.preventDefault();
  };

  const onClickCapture = (event: MouseEvent) => {
    // The click after a long press; keyboard and screen reader clicks have `detail` 0
    if (pressRef.current?.phase !== "done" || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  // Capture phase: controls below keep presses to themselves. The browser cancels the pointer on scroll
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
