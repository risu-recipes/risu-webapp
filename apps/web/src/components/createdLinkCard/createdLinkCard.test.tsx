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

  it("leaves the warning out for a link that can be copied again later", () => {
    render(<CreatedLinkCard title="Your new link" link="https://x/s/1" hint="You can copy it again later." isShownOnce={false} />);
    const card = screen.getByRole("region", { name: "Your new link" });
    expect(card.textContent).not.toContain("You will not see this link again");
    expect(card.textContent).toContain("You can copy it again later.");
  });

  it("closes when it can be closed", () => {
    const onClose = vi.fn();
    render(<CreatedLinkCard title="Your new link" link="https://x/s/1" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
