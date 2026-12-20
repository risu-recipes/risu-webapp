import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreatedLinkCard } from "./createdLinkCard";

const mocks = vi.hoisted(() => ({ copyText: vi.fn() }));
vi.mock("../../utils/clipboard", () => ({ copyText: mocks.copyText }));

describe("createdLinkCard", () => {
  it("shows the warning, the link to copy, a hint and children", () => {
    render(
      <CreatedLinkCard title="Invite link" link="https://x/join/1" hint="Send it to the person.">
        <p>extra</p>
      </CreatedLinkCard>
    );
    const card = screen.getByRole("region", { name: "Invite link" });
    expect(card.textContent).toContain("You will not see this link again. Copy it now.");
    expect(card.textContent).toContain("Send it to the person.");
    expect(screen.getByText("extra")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(mocks.copyText).toHaveBeenCalledWith("https://x/join/1", { success: "Link copied", failure: "Could not copy the link" });
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("closes when it can be closed", () => {
    const onClose = vi.fn();
    render(<CreatedLinkCard title="Your new link" link="https://x/s/1" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
