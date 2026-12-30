import type { PointerEvent, RefObject } from "react";
import { useEffect, useMemo } from "react";
import { createLogoBend, createLogoLookUp } from "./logoLookUp";
import { logoShapes } from "./logoShapes";

const bends = logoShapes.map(({ d }) => createLogoBend(d));

/** Moves the paths of the logo directly, without rendering: up while the mouse is on it, back down after */
function createPlayer(svgRef: RefObject<SVGSVGElement | null>) {
  const lookUp = createLogoLookUp();
  let looksUp = false;
  let frame = 0;
  let last = 0;
  const step = (now: number) => {
    // A long gap (a background tab) would make the head jump, so one frame moves at most 50 ms
    const pose = lookUp.advance(Math.min(now - last, 50), looksUp);
    last = now;
    frame = pose ? requestAnimationFrame(step) : 0;
    if (!pose && looksUp) return;
    svgRef.current?.querySelectorAll("path").forEach((path, index) => {
      path.setAttribute("d", pose ? bends[index]!(pose) : logoShapes[index]!.d);
    });
  };
  return {
    look(up: boolean) {
      if (up === looksUp) return;
      looksUp = up;
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

/** Pointer handlers that make the logo's squirrel look up, unless the visitor asks for reduced motion */
export function useLookUp(svgRef: RefObject<SVGSVGElement | null>) {
  const player = useMemo(() => createPlayer(svgRef), [svgRef]);
  useEffect(() => () => player.stop(), [player]);
  return {
    onPointerEnter: (event: PointerEvent) => {
      // A tap is no hover
      if (event.pointerType === "touch" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      player.look(true);
    },
    onPointerLeave: () => player.look(false),
  };
}
