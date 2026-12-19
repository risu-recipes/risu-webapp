import type { PublicInstance } from "@risu/shared/instance";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../i18n/i18n";
import { testInstance } from "../../test/instanceFixtures";
import { Setup } from "./setup";

const mocks = vi.hoisted(() => ({
  instance: null as PublicInstance | null,
  setupInstance: vi.fn(),
  saveFirstSettings: vi.fn(),
  signInWithProvider: vi.fn(),
  assign: vi.fn(),
  checkUsername: vi.fn(),
}));

vi.mock("../../api/instance", () => ({ setupInstance: mocks.setupInstance, saveFirstSettings: mocks.saveFirstSettings }));
vi.mock("../../api/auth", () => ({ signInWithProvider: mocks.signInWithProvider }));
vi.mock("../../api/profile", () => ({ checkUsername: mocks.checkUsername }));
vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false }) }));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/setup"]}>
      <Routes>
        <Route path="/setup" element={<Setup />} />
        <Route path="/" element={<p>start page</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("setup page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", { ...window.location, assign: mocks.assign });
    mocks.instance = testInstance({ needsSetup: true });
    mocks.setupInstance.mockResolvedValue({});
    mocks.saveFirstSettings.mockResolvedValue(undefined);
    mocks.checkUsername.mockImplementation((username: string) => Promise.resolve({ username, available: true, reason: null }));
  });

  it("creates the first admin, names the instance and starts afresh", async () => {
    renderPage();
    expect((screen.getByLabelText("Name of your server") as HTMLInputElement).value).toBe("Kitchen");
    await userEvent.clear(screen.getByLabelText("Name of your server"));
    await userEvent.type(screen.getByLabelText("Name of your server"), "Our Kitchen");
    await userEvent.type(screen.getByLabelText("Name"), "Jan");
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("/"));
    expect(mocks.setupInstance).toHaveBeenCalledWith({ email: "jan@example.com", password: "correct-horse-battery", displayName: "Jan", username: "jan" });
    expect(mocks.saveFirstSettings).toHaveBeenCalledWith({ instanceName: "Our Kitchen", defaultLanguage: "en" });
  });

  it("has one language select, the default language, which also switches the page", async () => {
    renderPage();
    expect(screen.queryByRole("button", { name: /^Language/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Default language/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Deutsch" }));
    try {
      expect(await screen.findByRole("button", { name: "Risu einrichten" })).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("suggests the username from the name, else from the email, and takes a typed one", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan.n@example.com");
    const username = screen.getByLabelText("Username") as HTMLInputElement;
    expect(username.value).toBe("jan-n");
    await userEvent.type(screen.getByLabelText("Name"), "Jan Naubert");
    expect(username.value).toBe("jan-naubert");
    await userEvent.clear(username);
    await userEvent.type(username, "Admin");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    expect(await screen.findByText("This username is reserved")).toBeTruthy();
    expect(mocks.setupInstance).not.toHaveBeenCalled();
  });

  it("still finishes when naming the instance fails", async () => {
    mocks.saveFirstSettings.mockRejectedValue(new Error("nope"));
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("/"));
  });

  it("refuses an instance name the server would not take, before creating the account", async () => {
    renderPage();
    await userEvent.clear(screen.getByLabelText("Name of your server"));
    await userEvent.type(screen.getByLabelText("Name of your server"), "x".repeat(61));
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    expect(await screen.findByText("Use at most 60 characters")).toBeTruthy();
    expect(mocks.setupInstance).not.toHaveBeenCalled();
  });

  it("keeps the admin's name to 50 characters", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Name"), "x".repeat(51));
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    expect(await screen.findByText("Use at most 50 characters")).toBeTruthy();
    expect(mocks.setupInstance).not.toHaveBeenCalled();
  });

  it("validates the account fields", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    expect(await screen.findByText("Email is required")).toBeTruthy();
    expect(screen.getByText("Password is required")).toBeTruthy();
    expect(mocks.setupInstance).not.toHaveBeenCalled();
  });

  it("asks for the password twice, so a typo cannot lock out the only admin", async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-batery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    expect(await screen.findByText("Passwords do not match")).toBeTruthy();
    expect(mocks.setupInstance).not.toHaveBeenCalled();
  });

  it("shows a failed setup in the form", async () => {
    mocks.setupInstance.mockRejectedValue(new Error("x"));
    renderPage();
    await userEvent.type(screen.getByLabelText("Email"), "jan@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await userEvent.type(screen.getByLabelText("Repeat password"), "correct-horse-battery");
    await userEvent.click(screen.getByRole("button", { name: "Set up Risu" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Could not set up Risu");
  });

  it("asks to sign in with a provider when password login is off", async () => {
    mocks.instance = testInstance({
      needsSetup: true,
      passwordLogin: false,
      oidcProviders: [{ id: "google", name: "Google", icon: "globe" }],
    });
    mocks.signInWithProvider.mockResolvedValue(undefined);
    renderPage();
    expect(screen.queryByLabelText("Email")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(mocks.signInWithProvider).toHaveBeenCalledWith("google", undefined, undefined);
  });

  it("has nothing to set up once an account exists", () => {
    mocks.instance = testInstance({ needsSetup: false });
    renderPage();
    expect(screen.getByText("start page")).toBeTruthy();
  });
});
