import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeAdminCommunity, makeMember } from "@/test/communityFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Community } from "./community";

const mocks = vi.hoisted(() => ({
  api: { getAdminCommunity: vi.fn(), inviteServer: vi.fn(), revokeServerInvite: vi.fn(), makeServerAdmin: vi.fn(), removeServer: vi.fn(), leaveCommunity: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/communities", () => mocks.api);
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const inTwoHours = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
const renderPage = () => renderWithProviders(<Community />, { route: "/admin/communities/c1", path: "/admin/communities/:id", otherRoutes: { "/admin/communities": "List page" } });
const openMenu = async () => userEvent.click(await screen.findByRole("button", { name: "Options for Mia's kitchen" }));

describe("a community", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.getAdminCommunity.mockResolvedValue(makeAdminCommunity());
    for (const call of [mocks.api.revokeServerInvite, mocks.api.makeServerAdmin, mocks.api.removeServer, mocks.api.leaveCommunity]) call.mockResolvedValue(undefined);
  });

  it("shows each server with its address, its recipes and what is wrong with it", async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    mocks.api.getAdminCommunity.mockResolvedValue(makeAdminCommunity({
      members: [...makeAdminCommunity().members, makeMember({ key: "l", name: "Lena & Tom", failingSince: twoDaysAgo }), makeMember({ key: "p", name: "Paul", needsUpdate: true }), makeMember({ key: "s", name: "Sophie", recipeCount: null })],
    }));
    renderPage();
    const rows = within(await screen.findByRole("list", { name: "Servers" })).getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      "Jan's kitchen (yours)recipes.example.com1 recipeadmin",
      "Mia's kitchenkitchen.example.org52 recipes",
      "Lena & Tomkitchen.example.orgNot reachable, last contact 2 days ago",
      "Paulkitchen.example.orgRuns a version that does not fit yours",
      "Sophiekitchen.example.orgRecipes are being read",
    ]);
  });

  it("only lets the admin server invite and manage", async () => {
    mocks.api.getAdminCommunity.mockResolvedValue(makeAdminCommunity({ isAdmin: false }));
    renderPage();
    expect(await screen.findByText("Only the admin server can invite or remove servers.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Invite a server" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Options for/ })).toBeNull();
  });

  it("creates an invite and shows its link once", async () => {
    mocks.api.inviteServer.mockResolvedValue({ invite: { id: "i1", label: "Sophie", expiresAt: inTwoHours }, link: "https://recipes.example.com/community/tok" });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Invite a server" }));
    const sheet = within(await screen.findByRole("dialog"));
    await userEvent.type(sheet.getByRole("textbox"), "Sophie");
    await userEvent.click(sheet.getByRole("button", { name: "Create invite" }));
    expect((await sheet.findByRole("group", { name: "Invite link" })).textContent).toContain("https://recipes.example.com/community/tok");
    expect(sheet.getByText(/It works once and expires in 7 days/)).toBeTruthy();
    expect(mocks.api.inviteServer).toHaveBeenCalledWith("c1", "Sophie");
    await waitFor(() => expect(mocks.api.getAdminCommunity).toHaveBeenCalledTimes(2));
  });

  it("does not show the link of an invite when the sheet was closed before it came", async () => {
    const answer = Promise.withResolvers<object>();
    mocks.api.inviteServer.mockReturnValue(answer.promise);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Invite a server" }));
    const sheet = within(await screen.findByRole("dialog"));
    await userEvent.type(sheet.getByRole("textbox"), "Sophie{Enter}");
    await userEvent.click(sheet.getByRole("button", { name: "Cancel" }));
    answer.resolve({ invite: { id: "i1", label: "Sophie", expiresAt: inTwoHours }, link: "https://recipes.example.com/community/tok" });
    // The invite itself is in the list
    await waitFor(() => expect(mocks.api.getAdminCommunity).toHaveBeenCalledTimes(2));
    await userEvent.click(await screen.findByRole("button", { name: "Invite a server" }));
    expect((within(await screen.findByRole("dialog")).getByRole("textbox") as HTMLInputElement).value).toBe("");
  });

  it("takes an open invite back", async () => {
    mocks.api.getAdminCommunity.mockResolvedValue(makeAdminCommunity({ invites: [{ id: "i1", label: "Sophie", expiresAt: inTwoHours }] }));
    renderPage();
    const invites = within(await screen.findByRole("list", { name: "Open invites" }));
    expect(invites.getByText("For Sophie")).toBeTruthy();
    expect(invites.getByText("Expires in 1 day")).toBeTruthy();
    await userEvent.click(invites.getByRole("button", { name: "Take back" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Take back" }));
    await waitFor(() => expect(mocks.api.revokeServerInvite).toHaveBeenCalledWith("c1", "i1"));
  });

  it("removes a server after asking", async () => {
    renderPage();
    await openMenu();
    await userEvent.click(await screen.findByRole("option", { name: "Remove from community" }));
    await userEvent.click(within(await screen.findByRole("alertdialog", { name: "Remove Mia's kitchen?" })).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.api.removeServer).toHaveBeenCalledWith("c1", "mias-key"));
    expect(mocks.toast.success).toHaveBeenCalledWith("Mia's kitchen was removed");
  });

  it("makes another server the admin after asking", async () => {
    renderPage();
    await openMenu();
    await userEvent.click(await screen.findByRole("option", { name: /Make admin/ }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Make admin" }));
    await waitFor(() => expect(mocks.api.makeServerAdmin).toHaveBeenCalledWith("c1", "mias-key"));
  });

  it("says who becomes the admin when leaving, and what to do when that server does not answer", async () => {
    mocks.api.leaveCommunity.mockRejectedValueOnce(new ApiRequestError(502, "server_unreachable", "x"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Leave community" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Mia's kitchen becomes the admin.")).toBeTruthy();
    await userEvent.click(dialog.getByRole("button", { name: "Leave" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith(expect.stringMatching(/^Mia's kitchen has to take over as the admin/)));
    await userEvent.click(dialog.getByRole("button", { name: "Leave" }));
    expect(await screen.findByText("List page")).toBeTruthy();
  });

  it("says that the community is gone with its last server", async () => {
    mocks.api.getAdminCommunity.mockResolvedValue(makeAdminCommunity({ members: [makeMember({ isSelf: true, isAdmin: true })] }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Leave community" }));
    expect(await screen.findByText("Nobody else is in it, so the community is gone then.")).toBeTruthy();
  });

  it("explains a community this server is not in any more", async () => {
    mocks.api.getAdminCommunity.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    renderPage();
    expect(await screen.findByRole("heading", { name: "Community not found" })).toBeTruthy();
  });
});
