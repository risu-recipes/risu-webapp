import type { PublicInstance } from "@risu/shared/instance";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { testInstance } from "../../test/instanceFixtures";
import { Register } from "./register";

const mocks = vi.hoisted(() => ({
  instance: null as PublicInstance | null,
  checkInvite: vi.fn(),
  signUpWithEmail: vi.fn(),
  signInWithProvider: vi.fn(),
  refresh: vi.fn(),
  checkUsername: vi.fn(),
}));

vi.mock("../../api/auth", () => ({ signUpWithEmail: mocks.signUpWithEmail, signInWithProvider: mocks.signInWithProvider }));
vi.mock("../../api/invites", () => ({ checkInvite: mocks.checkInvite }));
vi.mock("../../api/profile", () => ({ checkUsername: mocks.checkUsername }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));
vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ refresh: mocks.refresh }) }));

const renderRegister = (url = "/register") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Register />
    </MemoryRouter>
  );

const fill = async (label: string, value: string) => userEvent.type(screen.getByLabelText(label, { exact: true }), value);

describe("register page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.instance = testInstance({ oidcProviders: [{ id: "authentik", name: "Authentik", icon: "key" }] });
    mocks.refresh.mockResolvedValue({ id: "u1" });
    mocks.checkUsername.mockImplementation((username: string) => Promise.resolve({ username, available: true, reason: null }));
  });

  it("offers the providers and the form when registration is open", () => {
    renderRegister();
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with Authentik" })).toBeTruthy();
    expect(screen.getByLabelText("Name")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/login");
    expect(mocks.checkInvite).not.toHaveBeenCalled();
  });

  it("checks that the passwords match before sending", async () => {
    renderRegister();
    await fill("Name", "Leo");
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "other-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Passwords do not match")).toBeTruthy();
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled();
  });

  it("keeps the name to 50 characters before sending", async () => {
    renderRegister();
    await fill("Name", "x".repeat(51));
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Use at most 50 characters")).toBeTruthy();
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled();
  });

  it("creates the account and reads the session", async () => {
    mocks.signUpWithEmail.mockResolvedValue(undefined);
    renderRegister();
    await fill("Name", "Leo");
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
    expect(mocks.signUpWithEmail).toHaveBeenCalledWith({ name: "Leo", username: "leo", email: "leo@example.com", password: "secret-password" }, undefined);
  });

  it("suggests a username from the name until one is typed, and sends the typed one", async () => {
    mocks.signUpWithEmail.mockResolvedValue(undefined);
    renderRegister();
    await fill("Name", "Anna Weber");
    const username = screen.getByLabelText("Username") as HTMLInputElement;
    expect(username.value).toBe("anna-weber");
    await userEvent.clear(username);
    await fill("Username", "Chef_Anna");
    await fill("Email", "anna@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.signUpWithEmail).toHaveBeenCalledWith(expect.objectContaining({ name: "Anna Weber", username: "chef_anna" }), undefined));
  });

  it("says right away when the username is taken, and does not send", async () => {
    mocks.checkUsername.mockResolvedValue({ username: "leo", available: false, reason: "taken" });
    renderRegister();
    await fill("Name", "Leo");
    expect(await screen.findByText("This username is taken")).toBeTruthy();
    expect(mocks.checkUsername).toHaveBeenCalledWith("leo", expect.any(AbortSignal));
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled();
  });

  it("checks the username format before sending", async () => {
    renderRegister();
    await fill("Name", "Leo");
    await userEvent.clear(screen.getByLabelText("Username"));
    await fill("Username", "-leo");
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText(/Use lowercase letters, digits/)).toBeTruthy();
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled();
  });

  it("shows an error when the session cannot be read after creating the account", async () => {
    mocks.signUpWithEmail.mockResolvedValue(undefined);
    mocks.refresh.mockResolvedValue(null);
    renderRegister();
    await fill("Name", "Leo");
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toContain("the session could not be read");
  });

  it("shows an address that is taken", async () => {
    mocks.signUpWithEmail.mockRejectedValue(new ApiRequestError(422, "USER_ALREADY_EXISTS", "x"));
    renderRegister();
    await fill("Name", "Leo");
    await fill("Email", "leo@example.com");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect((await screen.findByRole("alert")).textContent).toContain("An account with this email already exists");
  });

  it("welcomes a valid invite with its address fixed, and sends the token", async () => {
    mocks.checkInvite.mockResolvedValue({ valid: true, email: "leo@example.com", invitedBy: "Anna" });
    mocks.signUpWithEmail.mockResolvedValue(undefined);
    mocks.instance = testInstance({ registration: "invite" });
    renderRegister("/register?invite=tok");
    expect(await screen.findByRole("heading", { name: "Anna invited you to Kitchen" })).toBeTruthy();
    const email = screen.getByLabelText("Email");
    expect((email as HTMLInputElement).value).toBe("leo@example.com");
    expect(email.hasAttribute("readonly")).toBe(true);
    await fill("Name", "Leo");
    await fill("Password", "secret-password");
    await fill("Repeat password", "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(mocks.signUpWithEmail).toHaveBeenCalledWith(expect.objectContaining({ email: "leo@example.com" }), "tok"));
  });

  it("leaves the address free when the invite is for nobody in particular", async () => {
    mocks.checkInvite.mockResolvedValue({ valid: true, email: null, invitedBy: null });
    renderRegister("/register?invite=tok");
    await screen.findByRole("heading", { name: "You are invited to Kitchen" });
    expect(screen.getByLabelText("Email").hasAttribute("readonly")).toBe(false);
  });

  it("shows the expired state for an invite that no longer works", async () => {
    mocks.checkInvite.mockResolvedValue({ valid: false, email: null, invitedBy: null });
    renderRegister("/register?invite=old");
    expect(await screen.findByRole("heading", { name: "This link has expired or was already used" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to log in" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Request a new reset link" })).toBeNull();
  });

  it("says so when registration needs an invite or is closed", () => {
    mocks.instance = testInstance({ registration: "invite" });
    const { unmount } = renderRegister();
    expect(screen.getByText(/invite only on this server/)).toBeTruthy();
    expect(screen.queryByLabelText("Name")).toBeNull();
    unmount();

    mocks.instance = testInstance({ registration: "closed" });
    renderRegister();
    expect(screen.getByText(/Registration is closed on this server/)).toBeTruthy();
  });
});
