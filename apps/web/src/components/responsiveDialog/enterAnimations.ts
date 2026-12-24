/** How long a close may wait for the enter animations at most, so a sheet can always be closed */
const MAX_WAIT_MS = 1000;

/**
 * The running animations of an overlay's own parts: the backdrop's fade, the sheet's slide, and anything still marked
 * `data-entering`. Animations deeper inside (a loading pulse that never ends) are left out.
 */
export function enterAnimations(backdrop: Element): Animation[] {
  if (typeof backdrop.getAnimations !== "function") return [];
  return backdrop.getAnimations({ subtree: true }).filter((animation) => {
    // Only a KeyframeEffect has a target (CSS animations and transitions have one)
    const target = (animation.effect as KeyframeEffect | null)?.target ?? null;
    const isOwnPart = target === backdrop || target?.parentElement === backdrop || target?.hasAttribute("data-entering") === true;
    return isOwnPart && animation.playState === "running";
  });
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const timeout = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Calls `close` once the overlay has finished opening: at once when nothing is animating, else after its enter
 * animations ended (or after about a second). React Aria waits for the running animations before it removes a
 * closing overlay, and when one of them is cancelled midway (a close during the fade-in) it never does: the sheet
 * then stays on screen and no tap or Escape closes it.
 */
export function closeAfterEnter(backdrop: Element | null, close: () => void): void {
  if (!backdrop || enterAnimations(backdrop).length === 0) {
    close();
    return;
  }
  void (async () => {
    const deadline = Date.now() + MAX_WAIT_MS;
    for (let running = enterAnimations(backdrop); running.length > 0 && Date.now() < deadline; running = enterAnimations(backdrop)) {
      await Promise.race([Promise.allSettled(running.map((animation) => animation.finished)), timeout(deadline - Date.now())]);
      // React Aria leaves the entering state when the same animations end; close from the next frame on
      await nextFrame();
    }
    close();
  })();
}
