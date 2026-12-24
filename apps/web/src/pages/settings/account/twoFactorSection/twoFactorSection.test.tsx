import type { PublicUser } from "@risu/shared/user";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TwoFactorSection } from "./twoFactorSection";

const mocks = vi.hoisted(() => ({
  user: { twoFactorEnabled: false } as Partial<PublicUser>,
  refresh: vi.fn(),
  navigate: vi.fn(),
  turnOffTwoFactor: vi.fn(),
  newBackupCodes: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, refresh: mocks.refresh }) }));
vi.mock("../../../../api/auth", () => ({ turnOffTwoFactor: mocks.turnOffTwoFactor, newBackupCodes: mocks.newBackupCodes }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const renderSection = (hasPassword = true) =>
  render(
    <MemoryRouter>
      <TwoFactorSection hasPassword={hasPassword} />
    </MemoryRouter>
  );

describe("twoFactorSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { twoFactorEnabled: false };
    mocks.turnOffTwoFactor.mockResolvedValue(undefined);
  });

  it("offers the set-up while it is off", () => {
    renderSection();
    expect(screen.getByText("Two-factor is off")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Set up" }));
    expect(mocks.navigate).toHaveBeenCalledWith("/settings/account/two-factor/setup");
  });

  it("explains that an account without a password cannot set it up", () => {
    renderSection(false);
    expect(screen.queryByRole("button", { name: "Set up" })).toBeNull();
    expect(screen.getByText(/needs a password/)).toBeTruthy();
  });

  it("turns it off with the password", async () => {
    mocks.user = { twoFactorEnabled: true };
    renderSection();
    expect(screen.getByText("Two-factor is on")).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: "Turn off" }));
    fireEvent.change(await screen.findByLabelText("Current password"), { target: { value: "secret-pass" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Turn off" }).at(-1) as HTMLElement);
    await waitFor(() => expect(mocks.turnOffTwoFactor).toHaveBeenCalledWith("secret-pass"));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
  });

  it("shows new backup codes once", async () => {
    mocks.user = { twoFactorEnabled: true };
    mocks.newBackupCodes.mockResolvedValue(["aaaaa-bbbbb", "ccccc-ddddd"]);
    renderSection();
    fireEvent.click(screen.getByRole("option", { name: "New backup codes" }));
    fireEvent.change(await screen.findByLabelText("Current password"), { target: { value: "secret-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Create codes" }));
    expect(await screen.findByText("aaaaa-bbbbb")).toBeTruthy();
    expect(screen.getByText("ccccc-ddddd")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
  });
});
