import type { PublicUser } from "@risu/shared/user";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Profile } from "./profile";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  refresh: vi.fn(),
  updateProfile: vi.fn(),
  checkUsername: vi.fn(),
  navigate: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, refresh: mocks.refresh }) }));
vi.mock("@/api/me", () => ({ updateProfile: mocks.updateProfile, uploadAvatar: vi.fn(), removeAvatar: vi.fn() }));
vi.mock("@/api/profile", () => ({ checkUsername: mocks.checkUsername }));
vi.mock("react-router", async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => mocks.navigate }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const renderProfile = () => renderWithProviders(<Profile />, { otherRoutes: { "/recipes": "All recipes" } });

describe("profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1", name: "Ada", username: "ada", email: "ada@example.com", displayName: "Ada", bio: null, image: null };
    mocks.updateProfile.mockResolvedValue({});
    mocks.checkUsername.mockImplementation((username: string) => Promise.resolve({ username, available: true, reason: null }));
  });

  it("shows the saved profile and a photo button", () => {
    renderProfile();
    expect(screen.getByLabelText("Display name")).toHaveProperty("value", "Ada");
    expect(screen.getByRole("button", { name: "Change photo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
  });

  it("offers to remove only a photo of this server", () => {
    mocks.user = { ...mocks.user, image: "/api/v1/images/avatars/u1?v=1" };
    renderProfile();
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeTruthy();
  });

  it("saves what changed and returns to the settings", async () => {
    renderProfile();
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "Loves soup" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateProfile).toHaveBeenCalledWith({ bio: "Loves soup" }));
    expect(mocks.refresh).toHaveBeenCalled();
    expect(mocks.navigate).toHaveBeenCalledWith("/settings");
  });

  it("shows the username with the profile address, and says that old links stop working once it changes", async () => {
    renderProfile();
    const username = screen.getByLabelText("Username");
    expect(username).toHaveProperty("value", "ada");
    expect(screen.getByText(`${window.location.host}/u/ada · unique, can be changed`)).toBeTruthy();
    expect(screen.queryByText(/stop working/)).toBeNull();
    fireEvent.change(username, { target: { value: "Ada_L" } });
    expect(screen.getByText(`${window.location.host}/u/ada_l · unique, can be changed`)).toBeTruthy();
    expect(screen.getByText(/Links to your old profile address stop working/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateProfile).toHaveBeenCalledWith({ username: "ada_l" }));
  });

  it("does not check the own username, warns about a taken one and does not send it", async () => {
    mocks.checkUsername.mockResolvedValue({ username: "bob", available: false, reason: "taken" });
    renderProfile();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "bob" } });
    expect(await screen.findByText("This username is taken")).toBeTruthy();
    expect(mocks.checkUsername).toHaveBeenCalledWith("bob", expect.any(AbortSignal));
    expect(mocks.checkUsername).not.toHaveBeenCalledWith("ada", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.updateProfile).not.toHaveBeenCalled();
  });

  it("names a username someone took in the meantime", async () => {
    mocks.updateProfile.mockRejectedValue(new ApiRequestError(409, "username_taken", "x"));
    renderProfile();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "bob" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("This username is taken"));
  });

  it("does not send a name that is too long", async () => {
    renderProfile();
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "a".repeat(51) } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Too long: at most 50 characters")).toBeTruthy();
    expect(mocks.updateProfile).not.toHaveBeenCalled();
  });

  it("tells when saving failed and stays", async () => {
    mocks.updateProfile.mockRejectedValue(new Error("offline"));
    renderProfile();
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("asks before it is left with changes", async () => {
    const { router } = renderProfile();
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "Loves soup" } });
    await act(() => router.navigate("/recipes"));
    const question = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    expect(within(question).getByText("The changes you made here are not saved.")).toBeTruthy();
    fireEvent.click(within(question).getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("All recipes")).toBeTruthy();
  });

  it("is left without a question when nothing changed", async () => {
    const { router } = renderProfile();
    await act(() => router.navigate("/recipes"));
    expect(await screen.findByText("All recipes")).toBeTruthy();
  });
});
