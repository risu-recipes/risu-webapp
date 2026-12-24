import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportSheet } from "./reportSheet";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock("./useReport", () => ({ useReport: () => ({ isPending: false, send: mocks.send }) }));

const renderSheet = (onOpenChange = vi.fn()) => {
  render(<ReportSheet targetId="r1" title="Miso ramen" ownerName="Leo" isOpen onOpenChange={onOpenChange} />);
  return onOpenChange;
};

describe("reportSheet", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the chosen reason and note, then closes", async () => {
    mocks.send.mockResolvedValue(true);
    const onOpenChange = renderSheet();
    expect(screen.getByText("Miso ramen by Leo")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "Copyright" }));
    await userEvent.type(screen.getByRole("textbox", { name: /Tell the admins more/ }), "Stolen text");
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect(mocks.send).toHaveBeenCalledWith("copyright", "Stolen text");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("starts with spam and stays open when sending failed", async () => {
    mocks.send.mockResolvedValue(false);
    const onOpenChange = renderSheet();
    expect((screen.getByRole("radio", { name: "Spam or advertising" }) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Send report" }));
    expect(mocks.send).toHaveBeenCalledWith("spam", "");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("asks about the profile when a person is reported", () => {
    render(<ReportSheet targetId="u1" targetType="user" title="Leo" ownerName="Leo" isOpen onOpenChange={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Report profile" })).toBeTruthy();
    expect(screen.getByText("Leo")).toBeTruthy();
    expect(screen.getByPlaceholderText("What is wrong with this profile?")).toBeTruthy();
  });

  it("closes without sending on cancel", async () => {
    const onOpenChange = renderSheet();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
