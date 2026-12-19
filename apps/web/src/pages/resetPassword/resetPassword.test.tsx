import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { testInstance } from "../../test/instanceFixtures";
import { ResetPassword } from "./resetPassword";

const mocks = vi.hoisted(() => ({ resetPassword: vi.fn(), success: vi.fn(), refresh: vi.fn(), userLoggedIn: false }));

vi.mock("../../api/auth", () => ({ resetPassword: mocks.resetPassword }));
vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ userLoggedIn: mocks.userLoggedIn, refresh: mocks.refresh }) }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: testInstance(), isLoading: false, isError: false }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { success: mocks.success } }));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/reset-password/tok-1"]}>
      <Routes>
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>
  );

const fillAndSave = async (password: string, repeat: string) => {
  await userEvent.type(screen.getByLabelText("New password"), password);
  await userEvent.type(screen.getByLabelText("Repeat new password"), repeat);
  await userEvent.click(screen.getByRole("button", { name: "Save password" }));
};

describe("reset password page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userLoggedIn = false;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("saves the new password with the token of the link and leads to the login", async () => {
    mocks.resetPassword.mockResolvedValue(undefined);
    renderPage();
    await fillAndSave("lentil-salad-2027", "lentil-salad-2027");
    expect(await screen.findByText("login page")).toBeTruthy();
    expect(mocks.resetPassword).toHaveBeenCalledWith("tok-1", "lentil-salad-2027");
    expect(mocks.success).toHaveBeenCalledWith("Password changed. Log in with your new password.");
  });

  it("reloads the signed-in account after the reset, since the reset may have ended its session", async () => {
    mocks.userLoggedIn = true;
    mocks.resetPassword.mockResolvedValue(undefined);
    mocks.refresh.mockResolvedValue(null);
    renderPage();
    await fillAndSave("lentil-salad-2027", "lentil-salad-2027");
    expect(await screen.findByText("login page")).toBeTruthy();
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("does not reload anything for a visitor", async () => {
    mocks.resetPassword.mockResolvedValue(undefined);
    renderPage();
    await fillAndSave("lentil-salad-2027", "lentil-salad-2027");
    expect(await screen.findByText("login page")).toBeTruthy();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("warns that other sessions are logged out", () => {
    renderPage();
    expect(screen.getByText("Saving logs you out on all other devices and sessions.")).toBeTruthy();
  });

  it("does not send passwords that differ or are too short", async () => {
    renderPage();
    await fillAndSave("short", "different");
    expect(await screen.findByText("Password must be at least 8 characters")).toBeTruthy();
    expect(screen.getByText("Passwords do not match")).toBeTruthy();
    expect(mocks.resetPassword).not.toHaveBeenCalled();
  });

  it("shows the expired state when the server no longer knows the token", async () => {
    mocks.resetPassword.mockRejectedValue(new ApiRequestError(400, "INVALID_TOKEN", "x"));
    renderPage();
    await fillAndSave("lentil-salad-2027", "lentil-salad-2027");
    expect(await screen.findByRole("heading", { name: "This link has expired or was already used" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Request a new reset link" }).getAttribute("href")).toBe("/forgot-password");
  });

  it("shows other errors in the form", async () => {
    mocks.resetPassword.mockRejectedValue(new ApiRequestError(0, "network", "x"));
    renderPage();
    await fillAndSave("lentil-salad-2027", "lentil-salad-2027");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("No connection"));
    expect(screen.getByLabelText("New password")).toBeTruthy();
  });
});
