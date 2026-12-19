import type { LinkedAccount } from "../../../api/auth";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { Data } from "./data";

const mocks = vi.hoisted(() => ({
  listLinkedAccounts: vi.fn(),
  signOutOfSession: vi.fn(),
  deleteAccount: vi.fn(),
  exportMyData: vi.fn(),
  assign: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));
vi.mock("../../../api/auth", () => ({ listLinkedAccounts: mocks.listLinkedAccounts, signOutOfSession: mocks.signOutOfSession }));
vi.mock("../../../api/me", () => ({ deleteAccount: mocks.deleteAccount, exportMyData: mocks.exportMyData }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { username: "jan" } }) }));

const password: LinkedAccount = { id: "a1", providerId: "credential", accountId: "u1" };
const provider: LinkedAccount = { id: "a2", providerId: "authentik", accountId: "sub" };

const renderData = () =>
  render(
    <MemoryRouter>
      <Data />
    </MemoryRouter>
  );

const openDialog = async (typed = "jan") => {
  fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));
  await screen.findByText("Delete your account?");
  fireEvent.change(screen.getByLabelText("Type your username (jan) to confirm"), { target: { value: typed } });
};

const deleteButton = () => screen.getByRole("button", { name: "Delete forever" }) as HTMLButtonElement;

describe("data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", { assign: mocks.assign });
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    mocks.deleteAccount.mockResolvedValue(undefined);
    mocks.exportMyData.mockResolvedValue(undefined);
  });

  it("copies the AI instructions, also without the clipboard API", async () => {
    vi.stubGlobal("navigator", { clipboard: undefined });
    const exec = vi.fn().mockReturnValue(true);
    document.execCommand = exec;
    renderData();
    fireEvent.click(await screen.findByRole("option", { name: /Copy AI instructions/ }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("AI instructions copied"));
    expect(exec).toHaveBeenCalledWith("copy");
    vi.unstubAllGlobals();
  });

  it("tells when the AI instructions could not be copied", async () => {
    vi.stubGlobal("navigator", { clipboard: undefined });
    document.execCommand = vi.fn().mockReturnValue(false);
    renderData();
    fireEvent.click(await screen.findByRole("option", { name: /Copy AI instructions/ }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Could not copy to clipboard"));
    vi.unstubAllGlobals();
  });

  it("explains what stays and what goes", async () => {
    renderData();
    expect(await screen.findByText(/Your private and household recipes are deleted/)).toBeTruthy();
    expect(screen.getByText(/deleted user/)).toBeTruthy();
  });

  it("downloads the export of the server", async () => {
    renderData();
    fireEvent.click(await screen.findByRole("button", { name: "Export" }));
    await waitFor(() => expect(mocks.exportMyData).toHaveBeenCalled());
  });

  it("tells when the export fails", async () => {
    mocks.exportMyData.mockRejectedValue(new ApiRequestError(429, "rate_limited", "Slow down"));
    renderData();
    fireEvent.click(await screen.findByRole("button", { name: "Export" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Too many attempts. Try again later."));
  });

  it("deletes the account with the password, forgets its drafts on this device and starts over", async () => {
    localStorage.setItem("RecentRecipe:u1", "[]");
    renderData();
    await openDialog();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    await waitFor(() => expect(mocks.deleteAccount).toHaveBeenCalledWith("secret-pass"));
    expect(mocks.assign).toHaveBeenCalledWith("/");
    expect(localStorage.getItem("RecentRecipe:u1")).toBeNull();
  });

  it("keeps Delete forever disabled until the username is typed", async () => {
    renderData();
    await openDialog("");
    expect(deleteButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Type your username (jan) to confirm"), { target: { value: "ja" } });
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    expect(deleteButton().disabled).toBe(true);
    // Enter in a field submits the form even while the button is disabled
    fireEvent.submit(document.getElementById("delete-account-form")!);
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Type your username (jan) to confirm"), { target: { value: " JAN " } });
    expect(deleteButton().disabled).toBe(false);
    fireEvent.click(deleteButton());
    await waitFor(() => expect(mocks.deleteAccount).toHaveBeenCalledWith("secret-pass"));
  });

  it("needs the password", async () => {
    renderData();
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    expect(await screen.findByText("Current password is required")).toBeTruthy();
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it("shows a wrong password at the field", async () => {
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(403, "wrong_password", "No"));
    renderData();
    await openDialog();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "nope-nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    expect((await screen.findAllByText("Wrong password")).length).toBeGreaterThan(0);
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it("explains that the last admin cannot delete the account", async () => {
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(409, "last_admin", "No"));
    renderData();
    await openDialog();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("This is the last admin. Make someone else an admin first."));
    expect(screen.getByRole("button", { name: "Delete forever" })).toBeTruthy();
  });

  it("sends an account without a password to log in again when the session is too old", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([provider]);
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(403, "reauth_required", "Old"));
    mocks.signOutOfSession.mockResolvedValue(undefined);
    renderData();
    await openDialog();
    expect(screen.queryByLabelText("Current password")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    fireEvent.click(await screen.findByRole("button", { name: "Log in again" }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("/login?returnTo=%2Fsettings%2Fdata"));
    expect(mocks.signOutOfSession).toHaveBeenCalled();
  });

  it("offers to try again when the sign-in methods could not be loaded", async () => {
    mocks.listLinkedAccounts.mockRejectedValueOnce(new Error("offline"));
    renderData();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Delete my account" })).toBeTruthy();
  });
});
