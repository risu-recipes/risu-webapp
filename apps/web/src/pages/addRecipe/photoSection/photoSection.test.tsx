import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PhotoSection } from "./photoSection";

const props = {
  cover: { id: "r1", hasCover: true, imageVersion: 1 },
  title: "Soup",
  categories: [],
  isCompressing: false,
  onPick: vi.fn(),
  onRemove: vi.fn(),
};

describe("photoSection", () => {
  it("opens the file picker at once for a recipe without a photo", async () => {
    const { container } = render(<PhotoSection {...props} cover={{ ...props.cover, hasCover: false }} />);
    const openPicker = vi.spyOn(container.querySelector("input[type=file]") as HTMLInputElement, "click");
    await userEvent.click(screen.getByRole("button", { name: "Add photo" }));
    expect(openPicker).toHaveBeenCalledOnce();
  });

  it("asks in a sheet whether to choose another photo or remove it", async () => {
    const { container } = render(<PhotoSection {...props} />);
    const openPicker = vi.spyOn(container.querySelector("input[type=file]") as HTMLInputElement, "click");
    await userEvent.click(screen.getByRole("button", { name: "Change photo" }));
    await userEvent.click(await screen.findByRole("option", { name: "Choose photo" }));
    expect(openPicker).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Change photo" }));
    await userEvent.click(await screen.findByRole("option", { name: "Remove photo" }));
    expect(props.onRemove).toHaveBeenCalledOnce();
  });
});
