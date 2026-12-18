import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { testInstance } from "../../test/instanceFixtures";
import { TwoFactor } from "./twoFactor";

const mocks = vi.hoisted(() => ({ verifyTwoFactor: vi.fn(), refresh: vi.fn() }));

vi.mock("../../api/auth", () => ({ verifyTwoFactor: mocks.verifyTwoFactor }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: testInstance(), isLoading: false, isError: false }) }));
vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/login/2fa?returnTo=%2Fsettings"]}>
      <TwoFactor />
    </MemoryRouter>
  );

describe("two-factor page", () => {
  // The code input looks for the digit under the pointer, which jsdom cannot do
  beforeAll(() => {
    document.elementFromPoint = () => null;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.refresh.mockResolvedValue({ id: "u1" });
  });

  it("sends the code by itself once the sixth digit is in", async () => {
    mocks.verifyTwoFactor.mockResolvedValue(undefined);
    renderPage();
    const input = screen.getByLabelText("6-digit code");
    await userEvent.type(input, "48271");
    expect(mocks.verifyTwoFactor).not.toHaveBeenCalled();
    await userEvent.type(input, "1");
    await waitFor(() => expect(mocks.verifyTwoFactor).toHaveBeenCalledWith("482711", "totp"));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
  });

  it("keeps the verify button off until the code is complete", async () => {
    renderPage();
    const button = screen.getByRole("button", { name: "Verify" });
    expect(button.hasAttribute("disabled")).toBe(true);
    await userEvent.type(screen.getByLabelText("6-digit code"), "12345");
    expect(button.hasAttribute("disabled")).toBe(true);
  });

  it("shows a wrong code and clears it for another try", async () => {
    mocks.verifyTwoFactor.mockRejectedValue(new ApiRequestError(401, "INVALID_CODE", "x"));
    renderPage();
    const input = screen.getByLabelText("6-digit code");
    await userEvent.type(input, "000000");
    expect((await screen.findByRole("alert")).textContent).toContain("This code is not right");
    await waitFor(() => expect((input as HTMLInputElement).value).toBe(""));
  });

  it("shows an error when the session cannot be read after the code", async () => {
    mocks.verifyTwoFactor.mockResolvedValue(undefined);
    mocks.refresh.mockResolvedValue(null);
    renderPage();
    await userEvent.type(screen.getByLabelText("6-digit code"), "482711");
    expect((await screen.findByRole("alert")).textContent).toContain("the session could not be read");
  });

  it("shows the lockout after too many tries", async () => {
    mocks.verifyTwoFactor.mockRejectedValue(new ApiRequestError(429, undefined, "x"));
    renderPage();
    await userEvent.type(screen.getByLabelText("6-digit code"), "000000");
    expect((await screen.findByRole("alert")).textContent).toContain("Too many attempts");
  });

  it("switches to a backup code and sends it with the button", async () => {
    mocks.verifyTwoFactor.mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Use a backup code instead" }));
    await userEvent.type(screen.getByLabelText("Backup code"), "abcde-fghij");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    await waitFor(() => expect(mocks.verifyTwoFactor).toHaveBeenCalledWith("abcde-fghij", "backup"));
    expect(screen.getByRole("button", { name: "Use the authenticator app instead" })).toBeTruthy();
  });

  it("links back to the login with the way back kept", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Back to log in" }).getAttribute("href")).toBe("/login?returnTo=%2Fsettings");
  });
});
