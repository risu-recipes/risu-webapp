import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UserAvatar } from "./userAvatar";

describe("userAvatar", () => {
  it("shows the initials without a picture", () => {
    render(<UserAvatar name="Ada Lovelace" image={null} />);
    expect(screen.getByText("AL")).toBeTruthy();
  });

  it("does not load a picture from another server", () => {
    const { container } = render(<UserAvatar name="Ada" image="https://lh3.googleusercontent.com/photo" />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("AD")).toBeTruthy();
  });
});
