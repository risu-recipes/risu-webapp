import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { TwoFactorSetup } from "./twoFactorSetup";

const mocks = vi.hoisted(() => ({
  startTwoFactor: vi.fn(),
  confirmTwoFactor: vi.fn(),
  refresh: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("../../../api/auth", () => ({ startTwoFactor: mocks.startTwoFactor, confirmTwoFactor: mocks.confirmTwoFactor }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));
vi.mock("qrcode", () => ({ default: { toDataURL: () => Promise.resolve("data:image/png;base64,AAAA") } }));

const setup = { totpURI: "otpauth://totp/Kitchen:ada?secret=JBSWY3DPEHPK3PXP&issuer=Kitchen", backupCodes: ["aaaaa-bbbbb", "ccccc-ddddd"] };

const renderSetup = () =>
  render(
    <MemoryRouter>
      <TwoFactorSetup />
    </MemoryRouter>
  );

const start = async () => {
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("Scan the QR code");
};

describe("twoFactorSetup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.startTwoFactor.mockResolvedValue(setup);
    mocks.confirmTwoFactor.mockResolvedValue(undefined);
  });

  it("asks for the password first", async () => {
    renderSetup();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Current password is required")).toBeTruthy();
    expect(mocks.startTwoFactor).not.toHaveBeenCalled();
  });

  it("shows a wrong password and stays at the start", async () => {
    mocks.startTwoFactor.mockRejectedValue(new ApiRequestError(400, "INVALID_PASSWORD", "Invalid password"));
    renderSetup();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "nope-nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Wrong password");
    expect(screen.queryByText("Scan the QR code")).toBeNull();
  });

  it("shows the QR code, the key and the code field, but not the backup codes yet", async () => {
    renderSetup();
    await start();
    expect(mocks.startTwoFactor).toHaveBeenCalledWith("secret-pass");
    expect(await screen.findByRole("img", { name: "QR code for your authenticator app" })).toBeTruthy();
    expect(screen.getByText("JBSW Y3DP EHPK 3PXP")).toBeTruthy();
    expect(screen.queryByText("aaaaa-bbbbb")).toBeNull();
    expect(screen.queryByText("Save your backup codes")).toBeNull();
  });

  it("turns two-factor on with the button, not by itself once the code is complete", async () => {
    renderSetup();
    await start();
    fireEvent.change(screen.getByLabelText("Code from the app"), { target: { value: "123456" } });
    // A complete code does not turn it on by itself, so a typo in the last digit cannot
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.confirmTwoFactor).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(mocks.confirmTwoFactor).toHaveBeenCalledWith("123456"));
    await screen.findByText("Save your backup codes");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("shows the backup codes in a step of their own once it is on, and leaves with Done", async () => {
    renderSetup();
    await start();
    fireEvent.change(screen.getByLabelText("Code from the app"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    expect(await screen.findByRole("heading", { name: "Save your backup codes" })).toBeTruthy();
    expect(screen.getByText("Two-factor turned on")).toBeTruthy();
    expect(screen.getByText("aaaaa-bbbbb")).toBeTruthy();
    expect(screen.getByText("ccccc-ddddd")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    // The scan and code steps are gone, and there is nothing left to cancel
    expect(screen.queryByText("Scan the QR code")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(mocks.navigate).toHaveBeenCalledWith("/settings/account/two-factor", { replace: true });
  });

  it("names a wrong code", async () => {
    mocks.confirmTwoFactor.mockRejectedValue(new ApiRequestError(401, "INVALID_CODE", "Invalid code"));
    renderSetup();
    await start();
    fireEvent.change(screen.getByLabelText("Code from the app"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));
    expect((await screen.findByRole("alert")).textContent).toContain("This code is not right");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("cancels back to the account page", async () => {
    renderSetup();
    await start();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocks.navigate).toHaveBeenCalledWith("/settings/account/two-factor", { replace: true });
  });
});
