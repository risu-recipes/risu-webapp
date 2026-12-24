import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type { Movement, SwipeAxis, SwipePoint } from "./swipe";
import { toast } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { swipeAxis, swipeDirection, swipeOffset, swipeProgress, swipeSpeed } from "./swipe";

interface Swipe {
  offset: Movement;
  progress: number;
  /** Let go, on its way out */
  isLeaving: boolean;
}

/**
 * Lets a toast be swiped away up, left or right with a finger or a pen. Returns the props for the toast; its looks while
 * it moves are in `toasts.css`. No toast times out while one is held.
 */
export function useSwipeAway(toastKey: string) {
  const [swipe, setSwipe] = useState<Swipe | null>(null);
  const letGoRef = useRef<() => void>(undefined);

  // The toast may be closed while it is held (its page is left)
  useEffect(() => () => letGoRef.current?.(), []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    // A tap would focus the toast, and HeroUI keeps a focused one until something else is tapped
    event.preventDefault();
    const element = event.currentTarget;
    const { pointerId, clientX, clientY, timeStamp } = event;
    const points: SwipePoint[] = [{ x: 0, y: 0, time: timeStamp }];
    let axis: SwipeAxis | null = null;
    const listeners = new AbortController();

    // HeroUI stops the time for a mouse and the keyboard only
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
        // From here on the events go to the toast, so a button the finger started on is not pressed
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

    // On the document: the finger soon leaves the small toast, and a button lets go of the pointer it gets
    document.addEventListener("pointermove", handleMove, listeners);
    document.addEventListener("pointerup", handleUp, listeners);
    document.addEventListener("pointercancel", handleCancel, listeners);
  };

  return {
    // While it goes down to the target: a button does not pass the event on
    "onPointerDownCapture": handlePointerDown,
    "data-swiping": (swipe && !swipe.isLeaving) || undefined,
    "data-swiped": swipe?.isLeaving ? (swipe.offset.x === 0 ? "up" : "sideways") : undefined,
    "style": swipe ? { "--swipe-x": `${swipe.offset.x}px`, "--swipe-y": `${swipe.offset.y}px`, "--swipe-progress": swipe.progress } as CSSProperties : undefined,
  };
}
