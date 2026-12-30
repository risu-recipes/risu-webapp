import { readFileSync } from "node:fs";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnimatedLogo } from "./animatedLogo";

/** Animation frames driven by hand */
function stubBrowser() {
  const frames = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  let now = 0;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(nextId, callback);
    return nextId++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.spyOn(performance, "now").mockImplementation(() => now);
  return {
    frames,
    play: (count: number) => act(() => {
      for (let index = 0; index < count; index++) {
        now += 16;
        const due = [...frames.values()];
        frames.clear();
        due.forEach((callback) => callback(now));
      }
    }),
  };
}

const drawn = (container: HTMLElement) => [...container.querySelectorAll("path")].map((path) => path.getAttribute("d"));

describe("the animated logo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is the picture of the logo file at rest", () => {
    const { container } = render(<AnimatedLogo size={40} />);
    const file = new DOMParser().parseFromString(readFileSync("public/logo.svg", "utf8"), "image/svg+xml");
    const shapes = (root: ParentNode) => [...root.querySelectorAll("rect, g, path")].map((shape) =>
      ["d", "fill", "transform", "width", "height", "rx"].map((name) => shape.getAttribute(name)));
    expect(shapes(container)).toEqual(shapes(file));
  });

  it("looks up while the mouse is on it, then returns exactly to rest", () => {
    const browser = stubBrowser();
    const { container } = render(<AnimatedLogo size={40} />);
    const logo = container.querySelector("svg")!;
    const rest = drawn(container);

    fireEvent.pointerEnter(logo, { pointerType: "mouse" });
    browser.play(90);
    expect(browser.frames.size).toBe(0);
    drawn(container).forEach((path, index) => expect(path).not.toBe(rest[index]));

    fireEvent.pointerLeave(logo);
    browser.play(90);
    expect(browser.frames.size).toBe(0);
    expect(drawn(container)).toEqual(rest);
  });

  it("stays still for a tap and with reduced motion", () => {
    const browser = stubBrowser();
    const { container } = render(<AnimatedLogo size={40} />);
    fireEvent.pointerEnter(container.querySelector("svg")!, { pointerType: "touch" });
    expect(browser.frames.size).toBe(0);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    fireEvent.pointerEnter(container.querySelector("svg")!, { pointerType: "mouse" });
    expect(browser.frames.size).toBe(0);
  });

  it("stops when it leaves the page", () => {
    const browser = stubBrowser();
    const { container, unmount } = render(<AnimatedLogo size={40} />);
    fireEvent.pointerEnter(container.querySelector("svg")!, { pointerType: "mouse" });
    expect(browser.frames.size).toBe(1);
    unmount();
    expect(browser.frames.size).toBe(0);
  });
});
