import type { PublicInstance } from "@risu/shared/instance";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { testInstance } from "@/test/instanceFixtures";
import { BannedUserError } from "@/utils/auth/banDetails";
import { Login } from "./login";

const mocks = vi.hoisted(() => ({
  instance: null as PublicInstance | null,
  isSessionBanned: false,
  signInWithEmail: vi.fn(),
  signInWithProvider: vi.fn(),
  refresh: vi.fn(),
  toastDanger: vi.fn(),
  getConnectRequest: vi.fn(),
  denyConnect: vi.fn(),
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { danger: mocks.toastDanger } }));

vi.mock("@/api/auth", () => ({ signInWithEmail: mocks.signInWithEmail, signInWithProvider: mocks.signInWithProvider }));
vi.mock("@/api/oauth", () => ({ getConnectRequest: mocks.getConnectRequest, denyConnect: mocks.denyConnect }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh, isBanned: mocks.isSessionBanned }) }));

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

const renderLogin = (url = "/login") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/login"
          element={(
            <>
              <Login />
              <Where />
            </>
          )}
        />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );

const fillAndSubmit = async () => {
  await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "secret-password");
  await userEvent.click(screen.getByRole("button", { name: "Log in" }));
};

describe("login page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.instance = testInstance({ oidcProviders: [{ id: "authentik", name: "Authentik", icon: "key" }] });
    mocks.isSessionBanned = false;
    mocks.refresh.mockResolvedValue({ id: "u1" });
  });

  it("offers the form, the providers, the forgot link and the way to browse", () => {
    renderLogin();
    expect(screen.getByRole("heading", { name: "Kitchen" })).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Forgot password?" }).getAttribute("href")).toBe("/forgot-password");
    expect(screen.getByRole("button", { name: "Continue with Authentik" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "See recipes without an account" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Create one" }).getAttribute("href")).toBe("/register");
    expect(screen.queryByTestId("page-footer")).toBeNull();
  });

  it("shows the password as text with the toggle", async () => {
    renderLogin();
    const password = screen.getByLabelText("Password");
    expect(password.getAttribute("type")).toBe("password");
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.getAttribute("type")).toBe("text");
  });

  it("points to the admin instead of a forgot link when the instance sends no email", () => {
    mocks.instance = testInstance({ emailEnabled: false });
    renderLogin();
    expect(screen.queryByRole("link", { name: "Forgot password?" })).toBeNull();
    expect(screen.getByText(/Ask your admin for a reset link/)).toBeTruthy();
  });

  it("hides the browse link without public content", () => {
    mocks.instance = testInstance({ publicContent: false });
    renderLogin();
    expect(screen.queryByRole("link", { name: "See recipes without an account" })).toBeNull();
  });

  it("says registration is invite only, or closed, instead of linking to it", () => {
    mocks.instance = testInstance({ registration: "invite" });
    const { unmount } = renderLogin();
    expect(screen.getByText("No account? Registration is invite only")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Create one" })).toBeNull();
    unmount();

    mocks.instance = testInstance({ registration: "closed" });
    renderLogin();
    expect(screen.getByText("Registration is closed on this server")).toBeTruthy();
  });

  it("links to the registration with the invite when the address has one", () => {
    mocks.instance = testInstance({ registration: "invite" });
    renderLogin("/login?invite=tok");
    expect(screen.getByRole("link", { name: "Create one" }).getAttribute("href")).toBe("/register?invite=tok");
  });

  it("shows only the providers when password login is off", () => {
    mocks.instance = testInstance({
      passwordLogin: false,
      oidcProviders: [{ id: "google", name: "Google", icon: "globe" }],
    });
    renderLogin();
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(screen.getByText("Password login is turned off on this server")).toBeTruthy();
  });

  it("starts with the demo's login filled in, ready to send", async () => {
    mocks.instance = testInstance({ demo: { email: "demo@example.com", password: "demo-password" } });
    mocks.signInWithEmail.mockResolvedValue({ twoFactorRequired: false });
    renderLogin();
    expect(screen.getByLabelText("Email")).toHaveProperty("value", "demo@example.com");
    expect(screen.getByLabelText("Password")).toHaveProperty("value", "demo-password");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(mocks.signInWithEmail).toHaveBeenCalledWith("demo@example.com", "demo-password");
  });

  it("starts empty outside a demo", () => {
    renderLogin();
    expect(screen.getByLabelText("Email")).toHaveProperty("value", "");
    expect(screen.getByLabelText("Password")).toHaveProperty("value", "");
  });

  it("signs in and reads the session", async () => {
    mocks.signInWithEmail.mockResolvedValue({ twoFactorRequired: false });
    renderLogin();
    await fillAndSubmit();
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    expect(mocks.signInWithEmail).toHaveBeenCalledWith("jan@example.com", "secret-password");
  });

  it("shows an error instead of spinning when the session cannot be read after signing in", async () => {
    mocks.signInWithEmail.mockResolvedValue({ twoFactorRequired: false });
    mocks.refresh.mockResolvedValue(null);
    renderLogin();
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toContain("the session could not be read");
    expect(screen.getByRole("button", { name: "Log in" }).hasAttribute("disabled")).toBe(false);
  });

  it("shows a wrong password inline", async () => {
    mocks.signInWithEmail.mockRejectedValue(new ApiRequestError(401, "INVALID_EMAIL_OR_PASSWORD", "x"));
    renderLogin();
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toContain("Wrong email or password");
  });

  it("shows the lockout after repeated failures", async () => {
    mocks.signInWithEmail.mockRejectedValue(new ApiRequestError(429, undefined, "x"));
    renderLogin();
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toContain("Too many attempts");
  });

  it("goes on to the second step for an account with 2FA, keeping the way back", async () => {
    mocks.signInWithEmail.mockResolvedValue({ twoFactorRequired: true });
    renderLogin("/login?returnTo=%2Frecipe%2F1");
    await fillAndSubmit();
    expect((await screen.findByTestId("where")).textContent).toBe("/login/2fa?returnTo=%2Frecipe%2F1");
  });

  it("tells a banned account so, instead of the form", async () => {
    mocks.signInWithEmail.mockRejectedValue(new ApiRequestError(403, "BANNED_USER", "x"));
    renderLogin();
    await fillAndSubmit();
    expect(await screen.findByText("Your account is suspended")).toBeTruthy();
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("shows the reason and end date of the ban in the one notice", async () => {
    mocks.signInWithEmail.mockRejectedValue(new BannedUserError("x", { reason: "Spam in comments", expiresAt: "2027-01-12T10:00:00.000Z" }));
    renderLogin();
    await fillAndSubmit();
    expect(await screen.findByText("Reason: Spam in comments")).toBeTruthy();
    expect(screen.getByText(/^Suspended until .*2027\.$/)).toBeTruthy();
  });

  it("says when the ban has neither reason nor end date", async () => {
    mocks.signInWithEmail.mockRejectedValue(new BannedUserError("x", { reason: null, expiresAt: null }));
    renderLogin();
    await fillAndSubmit();
    expect(await screen.findByText("No reason was given.")).toBeTruthy();
    expect(screen.getByText("The suspension has no end date.")).toBeTruthy();
  });

  it("leads back to the form after a refused sign-in of a banned account", async () => {
    mocks.signInWithEmail.mockRejectedValue(new ApiRequestError(403, "BANNED_USER", "x"));
    renderLogin();
    await fillAndSubmit();
    await userEvent.click(await screen.findByRole("button", { name: "Back to login" }));
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.queryByText("Your account is suspended")).toBeNull();
  });

  it("tells a session of a banned account the same way", () => {
    mocks.isSessionBanned = true;
    renderLogin();
    expect(screen.getByText("Your account is suspended")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Back to login" })).toBeNull();
  });

  it("starts the provider login with the invite and the way back", async () => {
    mocks.signInWithProvider.mockResolvedValue(undefined);
    renderLogin("/login?invite=tok&returnTo=%2Fsettings");
    await userEvent.click(screen.getByRole("button", { name: "Continue with Authentik" }));
    expect(mocks.signInWithProvider).toHaveBeenCalledWith("authentik", "tok", "/settings");
  });

  it("tells why a provider login failed and keeps the way back and the invite", async () => {
    renderLogin("/login?returnTo=%2Fsettings&invite=tok&error=account_not_linked");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/login?returnTo=%2Fsettings&invite=tok"));
    expect(mocks.toastDanger).toHaveBeenCalledTimes(1);
    expect(mocks.toastDanger.mock.calls[0][0]).toContain("This email already has an account");
  });

  describe("for an AI app waiting at the consent page", () => {
    const connectLogin = "/login?returnTo=%2Fconnect%3Frequest%3Dreq1";

    beforeEach(() => {
      mocks.getConnectRequest.mockResolvedValue({ clientName: "Claude", redirectHost: "claude.ai" });
    });

    it("says which app wants to connect", async () => {
      renderLogin(connectLogin);
      expect(await screen.findByRole("heading", { name: "Log in to connect Claude" })).toBeTruthy();
      expect(screen.getByText(/wants to use your recipes on/).textContent).toContain(window.location.host);
      expect(mocks.getConnectRequest).toHaveBeenCalledWith("req1");
    });

    it("shows where the app gets its code under its tile", async () => {
      renderLogin(connectLogin);
      expect((await screen.findByTestId("redirect-host")).textContent).toBe("claude.ai");
    });

    it("shows the usual login when the request is gone", async () => {
      mocks.getConnectRequest.mockRejectedValue(new ApiRequestError(404, "not_found", "Not found"));
      renderLogin(connectLogin);
      await waitFor(() => expect(mocks.getConnectRequest).toHaveBeenCalled());
      expect(screen.queryByText(/Log in to connect/)).toBeNull();
      expect(screen.getByRole("button", { name: "Log in" })).toBeTruthy();
    });

    it("cancels and goes back to the app", async () => {
      const assign = vi.fn();
      vi.stubGlobal("location", { ...window.location, assign });
      mocks.denyConnect.mockResolvedValue({ redirectTo: "http://127.0.0.1:5000/cb?error=access_denied" });
      renderLogin(connectLogin);
      await userEvent.click(await screen.findByRole("button", { name: "Cancel and go back to Claude" }));
      await waitFor(() => expect(assign).toHaveBeenCalledWith("http://127.0.0.1:5000/cb?error=access_denied"));
      expect(mocks.denyConnect).toHaveBeenCalledWith("req1");
      vi.unstubAllGlobals();
    });

    it("keeps the way back to the consent page through 2FA and provider logins", async () => {
      mocks.signInWithEmail.mockResolvedValue({ twoFactorRequired: true });
      mocks.signInWithProvider.mockResolvedValue(undefined);
      const { unmount } = renderLogin(connectLogin);
      await userEvent.click(screen.getByRole("button", { name: "Continue with Authentik" }));
      expect(mocks.signInWithProvider).toHaveBeenCalledWith("authentik", undefined, "/connect?request=req1");
      unmount();
      renderLogin(connectLogin);
      await fillAndSubmit();
      expect((await screen.findByTestId("where")).textContent).toBe("/login/2fa?returnTo=%2Fconnect%3Frequest%3Dreq1");
    });
  });

  it("gives an unknown provider error a general message", async () => {
    renderLogin("/login?error=unable_to_create_user");
    await waitFor(() => expect(mocks.toastDanger).toHaveBeenCalledWith("The login through the provider failed. Try again."));
  });
});
