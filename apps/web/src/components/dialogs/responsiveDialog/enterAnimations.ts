/** The longest a close waits for the enter animations, so a sheet can always be closed */
const MAX_WAIT_MS = 1000;

/** Leaves out deeper animations, such as a loading pulse that never ends */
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
 * React Aria waits for running animations before it removes a closing overlay, and never removes it if one is
 * cancelled midway. So the close waits until opening is done.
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
