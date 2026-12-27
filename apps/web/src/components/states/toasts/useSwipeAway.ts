import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type { Movement, SwipeAxis, SwipePoint } from "./swipe";
import { toast } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { swipeAxis, swipeDirection, swipeOffset, swipeProgress, swipeSpeed } from "./swipe";

interface Swipe {
  offset: Movement;
  progress: number;
  isLeaving: boolean;
}

/** Styles while moving are in toasts.css; no toast times out while one is held */
export function useSwipeAway(toastKey: string) {
  const [swipe, setSwipe] = useState<Swipe | null>(null);
  const letGoRef = useRef<() => void>(undefined);

  // The toast may close while held (its page is left)
  useEffect(() => () => letGoRef.current?.(), []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    // HeroUI keeps a focused toast until something else is tapped
    event.preventDefault();
    const element = event.currentTarget;
    const { pointerId, clientX, clientY, timeStamp } = event;
    const points: SwipePoint[] = [{ x: 0, y: 0, time: timeStamp }];
    let axis: SwipeAxis | null = null;
    const listeners = new AbortController();

    // HeroUI only pauses for mouse and keyboard
    toast.pauseAll();
    const letGo = () => {
      letGoRef.current = undefined;
      listeners.abort();
      toast.resumeAll();
    };
    letGoRef.current = letGo;

    const handleMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      const moved = { x: move.clientX - clientX, y: move.clientY - clientY };
      points.push({ ...moved, time: move.timeStamp });
      if (!axis) {
        axis = swipeAxis(moved);
        // Capture, so a button under the finger is not pressed
        if (axis) element.setPointerCapture(pointerId);
      }
      if (axis) setSwipe({ offset: swipeOffset(axis, moved), progress: swipeProgress(axis, moved), isLeaving: false });
    };

    const handleUp = (up: PointerEvent) => {
      if (up.pointerId !== pointerId) return;
      letGo();
      const moved = points.at(-1)!;
      const direction = axis && swipeDirection(axis, moved, swipeSpeed(axis, points, up.timeStamp));
      if (!axis || !direction) {
        setSwipe(null);
        return;
      }
      const offset = direction === "up" ? swipeOffset(axis, moved) : { x: Math.sign(moved.x) * window.innerWidth, y: 0 };
      setSwipe({ offset, progress: 1, isLeaving: true });
      toast.close(toastKey);
    };

    const handleCancel = (cancel: PointerEvent) => {
      if (cancel.pointerId !== pointerId) return;
      letGo();
      setSwipe(null);
    };

    // On the document: the finger leaves the small toast, and buttons capture their pointer
    document.addEventListener("pointermove", handleMove, listeners);
    document.addEventListener("pointerup", handleUp, listeners);
    document.addEventListener("pointercancel", handleCancel, listeners);
  };

  return {
    // Capture phase: buttons do not pass the event on
    "onPointerDownCapture": handlePointerDown,
    "data-swiping": (swipe && !swipe.isLeaving) || undefined,
    "data-swiped": swipe?.isLeaving ? (swipe.offset.x === 0 ? "up" : "sideways") : undefined,
    "style": swipe ? { "--swipe-x": `${swipe.offset.x}px`, "--swipe-y": `${swipe.offset.y}px`, "--swipe-progress": swipe.progress } as CSSProperties : undefined,
  };
}
