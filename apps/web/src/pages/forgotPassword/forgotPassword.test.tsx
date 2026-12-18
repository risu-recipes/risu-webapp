import type { PublicInstance } from "@risu/shared/instance";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { testInstance } from "../../test/instanceFixtures";
import { ForgotPassword } from "./forgotPassword";

const mocks = vi.hoisted(() => ({
  instance: null as PublicInstance | null,
  requestPasswordReset: vi.fn(),
  success: vi.fn(),
}));

vi.mock("../../api/auth", () => ({ requestPasswordReset: mocks.requestPasswordReset }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { success: mocks.success } }));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/forgot-password"]}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("forgot password page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.instance = testInstance();
    mocks.requestPasswordReset.mockResolvedValue(undefined);
  });

  it("asks for the email and then says to check the inbox", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("heading", { name: "Check your inbox" })).toBeTruthy();
    expect(screen.getByText("jan@example.com")).toBeTruthy();
    expect(mocks.requestPasswordReset).toHaveBeenCalledWith("jan@example.com");
  });

  it("validates the address first", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText("Email is required")).toBeTruthy();
    expect(mocks.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("sends the link again from the inbox state", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    await userEvent.click(await screen.findByRole("button", { name: "Resend link" }));
    await waitFor(() => expect(mocks.requestPasswordReset).toHaveBeenCalledTimes(2));
    expect(mocks.success).toHaveBeenCalledWith("Link sent again");
  });

  it("shows an error when the request fails, instead of the inbox state", async () => {
    mocks.requestPasswordReset.mockRejectedValue(new ApiRequestError(500, undefined, "x"));
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect((await screen.findByRole("alert")).textContent).toContain("The reset link could not be sent");
    expect(screen.queryByRole("heading", { name: "Check your inbox" })).toBeNull();
  });

  it("says when the address got too many reset mails", async () => {
    mocks.requestPasswordReset.mockRejectedValue(new ApiRequestError(429, "RESET_MAIL_LIMIT", "x", undefined, 40 * 60));
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect((await screen.findByRole("alert")).textContent).toContain("try again in 40 minutes");
  });

  it("points to the admin when the instance sends no email", () => {
    mocks.instance = testInstance({ emailEnabled: false });
    renderPage();
    expect(screen.getByText("This instance can't send email")).toBeTruthy();
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to log in" })).toBeTruthy();
  });

  it("leaves for the login when password login is off", () => {
    mocks.instance = testInstance({ passwordLogin: false });
    renderPage();
    expect(screen.getByText("login page")).toBeTruthy();
  });
});
