import type { PicturePosition } from "@risu/shared/image";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PictureField } from "./pictureField";

const texts = { label: "Photo", add: "Add photo", change: "Change", changeLabel: "Change photo", choose: "Choose photo", remove: "Remove photo" };
const shapes = { frame: "h-44", preview: "size-16" };
const onAdjust = vi.fn();

const Field = () => {
  const [position, setPosition] = useState<PicturePosition>({ x: 50, y: 50 });
  const adjust = (next: PicturePosition) => {
    onAdjust(next);
    setPosition(next);
  };
  return (
    <PictureField src="/cover" position={position} shapes={shapes} texts={texts} isPending={false} onPick={vi.fn()} onRemove={vi.fn()} onAdjust={adjust}>
      <span>the picture</span>
    </PictureField>
  );
};

/** jsdom has no layout: the frame is 400 x 200, the preview a square, the picture 800 x 1000, so 300 px are cut off */
function stubSizes() {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "slider" ? 400 : 64;
  });
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.getAttribute("role") === "slider" ? 200 : 64;
  });
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(1000);
}

async function startAdjusting() {
  render(<Field />);
  await userEvent.click(screen.getByRole("button", { name: "Adjust picture" }));
  return screen.getByRole("slider", { name: "Drag the picture" });
}

describe("pictureField", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    stubSizes();
  });

  it("follows a drag and reports it when it ends", async () => {
    const frame = await startAdjusting();
    expect(screen.queryByText("the picture")).toBeNull();
    fireEvent.pointerDown(frame, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 100, clientY: 160 });
    expect(frame.querySelector("img")!.style.objectPosition).toBe("50% 30%");
    expect(onAdjust).not.toHaveBeenCalled();
    fireEvent.pointerUp(frame, { pointerId: 1, clientX: 100, clientY: 160 });
    expect(onAdjust.mock.calls).toEqual([[{ x: 50, y: 30 }]]);
    expect(frame.getAttribute("aria-valuetext")).toBe("50% from the left, 30% from the top");
  });

  it("ignores a second finger, and drops a drag that is interrupted", async () => {
    const frame = await startAdjusting();
    fireEvent.pointerDown(frame, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(frame, { pointerId: 2, clientX: 100, clientY: 160 });
    expect(frame.querySelector("img")!.style.objectPosition).toBe("50% 50%");
    fireEvent.pointerMove(frame, { pointerId: 1, clientX: 100, clientY: 160 });
    fireEvent.pointerCancel(frame, { pointerId: 1 });
    expect(frame.querySelector("img")!.style.objectPosition).toBe("50% 50%");
    expect(onAdjust).not.toHaveBeenCalled();
  });

  it("has the focus for the arrow keys, and Done gives it back to the button", async () => {
    const frame = await startAdjusting();
    expect(document.activeElement).toBe(frame);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowLeft}");
    expect(onAdjust).toHaveBeenLastCalledWith({ x: 55, y: 40 });
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("the picture")).toBeTruthy();
    expect(onAdjust).toHaveBeenLastCalledWith({ x: 55, y: 40 });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Adjust picture" })));
  });

  it("leaves the browser's own shortcuts alone", async () => {
    await startAdjusting();
    await userEvent.keyboard("{Alt>}{ArrowLeft}{/Alt}{Meta>}{ArrowLeft}{/Meta}");
    expect(onAdjust).not.toHaveBeenCalled();
  });

  it("is done when the form is saved, so nothing that keeps it from being saved is dimmed", async () => {
    render(
      <form aria-label="recipe" onSubmit={(event) => event.preventDefault()}>
        <Field />
      </form>
    );
    await userEvent.click(screen.getByRole("button", { name: "Adjust picture" }));
    await userEvent.keyboard("{ArrowDown}");
    fireEvent.submit(screen.getByRole("form", { name: "recipe" }));
    expect(screen.queryByRole("slider")).toBeNull();
    expect(onAdjust.mock.calls).toEqual([[{ x: 50, y: 45 }]]);
  });

  it("goes back to where it was with Cancel", async () => {
    await startAdjusting();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onAdjust).toHaveBeenLastCalledWith({ x: 50, y: 50 });
    expect(screen.queryByRole("slider")).toBeNull();
  });
});
