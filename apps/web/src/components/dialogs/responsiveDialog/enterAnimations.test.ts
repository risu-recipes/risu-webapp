import { afterEach, describe, expect, it, vi } from "vitest";
import { closeAfterEnter, enterAnimations } from "./enterAnimations";

/** A stand-in for a running CSS animation or transition on `target`, which ends when `end` is called */
function fakeAnimation(target: Element, playState: AnimationPlayState = "running") {
  let end!: () => void;
  let cancel!: (reason: unknown) => void;
  const finished = new Promise<void>((resolve, reject) => {
    end = resolve;
    cancel = reject;
  });
  const animation = { effect: { target }, playState, finished } as unknown as Animation;
  return { animation, end: () => end(), cancel: () => cancel(new Error("cancelled")) };
}

/** A backdrop with the sheet inside it and a loading pulse deep in the sheet */
function overlay() {
  const backdrop = document.createElement("div");
  const sheet = document.createElement("section");
  const pulse = document.createElement("span");
  sheet.append(pulse);
  backdrop.append(sheet);
  let animations: Animation[] = [];
  backdrop.getAnimations = () => animations;
  return { backdrop, sheet, pulse, setAnimations: (list: Animation[]) => (animations = list) };
}

describe("enter animations", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("are the running ones of the backdrop and the sheet, not those deep inside or already over", () => {
    const { backdrop, sheet, pulse, setAnimations } = overlay();
    const fade = fakeAnimation(backdrop).animation;
    const slide = fakeAnimation(sheet).animation;
    setAnimations([fade, slide, fakeAnimation(pulse).animation, fakeAnimation(sheet, "finished").animation]);
    expect(enterAnimations(backdrop)).toEqual([fade, slide]);
  });

  it("count anything still marked as entering, however deep", () => {
    const { backdrop, pulse, setAnimations } = overlay();
    pulse.setAttribute("data-entering", "true");
    const entering = fakeAnimation(pulse).animation;
    setAnimations([entering]);
    expect(enterAnimations(backdrop)).toEqual([entering]);
  });

  it("close at once when nothing is animating, also without a backdrop or animation support", () => {
    const close = vi.fn();
    closeAfterEnter(overlay().backdrop, close);
    closeAfterEnter(null, close);
    closeAfterEnter(document.createElement("div"), close);
    expect(close).toHaveBeenCalledTimes(3);
  });

  it("close only after the sheet has finished opening, also when an animation is cancelled midway", async () => {
    const { backdrop, sheet, setAnimations } = overlay();
    const fade = fakeAnimation(backdrop);
    const slide = fakeAnimation(sheet);
    setAnimations([fade.animation, slide.animation]);
    const close = vi.fn();
    closeAfterEnter(backdrop, close);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(close).not.toHaveBeenCalled();
    fade.cancel();
    slide.end();
    setAnimations([]);
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
  });

  it("close after about a second when an animation never ends", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "requestAnimationFrame", "Date"] });
    const { backdrop, sheet, setAnimations } = overlay();
    setAnimations([fakeAnimation(sheet).animation]);
    const close = vi.fn();
    closeAfterEnter(backdrop, close);
    await vi.advanceTimersByTimeAsync(900);
    expect(close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(close).toHaveBeenCalledOnce();
  });
});
