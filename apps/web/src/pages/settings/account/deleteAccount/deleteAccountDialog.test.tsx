import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { DeleteAccountDialog } from "./deleteAccountDialog";

const mocks = vi.hoisted(() => ({
  signOutOfSession: vi.fn(),
  deleteAccount: vi.fn(),
  exportMyData: vi.fn(),
  assign: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));
vi.mock("@/api/auth", () => ({ signOutOfSession: mocks.signOutOfSession }));
vi.mock("@/api/me", () => ({ deleteAccount: mocks.deleteAccount, exportMyData: mocks.exportMyData }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { username: "jan" } }) }));

// The red row of the account page opens it
const Harness = ({ hasPassword }: { hasPassword: boolean }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>Delete my account</button>
      <DeleteAccountDialog hasPassword={hasPassword} isOpen={isOpen} onOpenChange={setIsOpen} />
    </>
  );
};

const renderAccount = (hasPassword = true) =>
  render(
    <MemoryRouter>
      <Harness hasPassword={hasPassword} />
    </MemoryRouter>
  );

const openDialog = async (typed = "jan") => {
  fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));
  await screen.findByText("Delete your account?");
  fireEvent.change(screen.getByLabelText("Type your username (jan) to confirm"), { target: { value: typed } });
};

const deleteButton = () => screen.getByRole("button", { name: "Delete forever" }) as HTMLButtonElement;

describe("delete account dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Leaving signed out blanks the page
    document.body.hidden = false;
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", { assign: mocks.assign });
    mocks.deleteAccount.mockResolvedValue(undefined);
    mocks.exportMyData.mockResolvedValue(undefined);
  });

  it("explains what stays and what goes in the sheet", async () => {
    renderAccount();
    expect(screen.queryByText(/Your private recipes will be deleted/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(await screen.findByText(/Your private recipes will be deleted/)).toBeTruthy();
    expect(screen.getByText(/deleted user/)).toBeTruthy();
  });

  it("deletes the account with the password, forgets what it left on this device and starts over", async () => {
    for (const name of ["recipeBackups:u1", "stepProgress", "cookTimers", "cookedToday"]) localStorage.setItem(`risu.${name}`, "{}");
    renderAccount();
    await openDialog();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    await waitFor(() => expect(mocks.deleteAccount).toHaveBeenCalledWith("secret-pass"));
    expect(mocks.assign).toHaveBeenCalledWith("/");
    expect(Object.keys(localStorage).filter((key) => key.startsWith("risu."))).toEqual([]);
  });

  it("keeps Delete forever disabled until the username is typed", async () => {
    renderAccount();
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
    renderAccount();
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    expect(await screen.findByText("Current password is required")).toBeTruthy();
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it("shows a wrong password at the field", async () => {
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(403, "wrong_password", "No"));
    renderAccount();
    await openDialog();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "nope-nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    expect((await screen.findAllByText("Wrong password")).length).toBeGreaterThan(0);
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it("explains that the last admin cannot delete the account", async () => {
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(409, "last_admin", "No"));
    renderAccount();
    await openDialog();
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "secret-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("This is the last admin. Make someone else an admin first."));
    expect(screen.getByRole("button", { name: "Delete forever" })).toBeTruthy();
  });

  it("sends an account without a password to log in again when the session is too old", async () => {
    mocks.deleteAccount.mockRejectedValue(new ApiRequestError(403, "reauth_required", "Old"));
    mocks.signOutOfSession.mockResolvedValue(undefined);
    renderAccount(false);
    await openDialog();
    expect(screen.queryByLabelText("Current password")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    fireEvent.click(await screen.findByRole("button", { name: "Log in again" }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("/login?returnTo=%2Fsettings%2Faccount"));
    expect(mocks.signOutOfSession).toHaveBeenCalled();
  });
});
