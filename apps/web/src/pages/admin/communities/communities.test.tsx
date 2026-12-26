import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeAdminCommunity } from "@/test/communityFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Communities } from "./communities";

const mocks = vi.hoisted(() => ({
  api: { listAdminCommunities: vi.fn(), checkCommunityAddress: vi.fn(), createCommunity: vi.fn(), previewCommunity: vi.fn(), joinCommunity: vi.fn() },
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/communities", () => mocks.api);
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const origin = "https://recipes.example.com";
const renderPage = () => renderWithProviders(<Communities />, { route: "/admin/communities", path: "/admin/communities", otherRoutes: { "/admin/communities/:id": "Community page" } });

describe("communities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.listAdminCommunities.mockResolvedValue({ items: [], origin });
    mocks.api.checkCommunityAddress.mockResolvedValue({ origin, status: "ok" });
  });

  it("lists them with the number of servers and which one is run from here", async () => {
    mocks.api.listAdminCommunities.mockResolvedValue({ items: [makeAdminCommunity(), makeAdminCommunity({ id: "c2", name: "Pizza friends", isAdmin: false })], origin });
    renderPage();
    const list = await screen.findByRole("listbox", { name: "Communities" });
    expect((await within(list).findAllByRole("option")).map((row) => row.textContent)).toEqual(["Family kitchen2 servers · yours is the admin", "Pizza friends2 servers"]);
  });

  it("creates one after saying whether others reach this server, and opens it", async () => {
    mocks.api.createCommunity.mockResolvedValue(makeAdminCommunity());
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Create a community" }));
    const sheet = within(await screen.findByRole("dialog"));
    expect(await sheet.findByText("Others can reach recipes.example.com")).toBeTruthy();
    await userEvent.click(sheet.getByRole("button", { name: "Create" }));
    expect(sheet.getByText("Give the community a name.")).toBeTruthy();
    await userEvent.type(sheet.getByRole("textbox", { name: "Name" }), " Family kitchen ");
    await userEvent.click(sheet.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Community page")).toBeTruthy();
    expect(mocks.api.createCommunity).toHaveBeenCalledWith("Family kitchen");
  });

  it("warns about an address without https", async () => {
    mocks.api.checkCommunityAddress.mockResolvedValue({ origin: "http://recipes.example.com", status: "needs_https" });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Create a community" }));
    expect(await screen.findByText(/only talk to addresses with https, and this one is http:\/\/recipes.example.com/)).toBeTruthy();
  });

  it("shows who is in a community before joining it", async () => {
    mocks.api.previewCommunity.mockResolvedValue({ name: "Pizza friends", servers: [{ name: "Paul's recipes", origin: "https://paul.example.org", isAdmin: true }] });
    mocks.api.joinCommunity.mockResolvedValue(makeAdminCommunity({ id: "c2" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Join with an invite" }));
    const sheet = within(await screen.findByRole("dialog"));
    await userEvent.type(sheet.getByRole("textbox", { name: "Invite link" }), "https://paul.example.org/community/abc");
    await userEvent.click(sheet.getByRole("button", { name: "Next" }));
    const servers = await sheet.findByRole("list", { name: "Servers in Pizza friends" });
    expect(servers.textContent).toBe("Paul's recipespaul.example.org · admin");
    expect(mocks.api.joinCommunity).not.toHaveBeenCalled();
    await userEvent.click(sheet.getByRole("button", { name: "Join" }));
    expect(await screen.findByText("Community page")).toBeTruthy();
    expect(mocks.api.joinCommunity).toHaveBeenCalledWith("https://paul.example.org/community/abc");
  });

  it("joins only with the link it showed the servers of", async () => {
    const answer = Promise.withResolvers<object>();
    mocks.api.previewCommunity.mockReturnValue(answer.promise);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Join with an invite" }));
    const sheet = within(await screen.findByRole("dialog"));
    const field = sheet.getByRole("textbox", { name: "Invite link" });
    await userEvent.type(field, "https://paul.example.org/community/abc{Enter}");
    await userEvent.type(field, "d");
    answer.resolve({ name: "Pizza friends", servers: [] });
    expect(await sheet.findByRole("button", { name: "Next" })).toBeTruthy();
    expect(sheet.queryByRole("button", { name: "Join" })).toBeNull();
    await userEvent.type(field, "{Backspace}");
    expect(await sheet.findByRole("button", { name: "Join" })).toBeTruthy();
  });

  it("says why an invite does not work", async () => {
    mocks.api.previewCommunity.mockRejectedValue(new ApiRequestError(409, "community_invite_invalid", "x"));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Join with an invite" }));
    const sheet = within(await screen.findByRole("dialog"));
    await userEvent.type(sheet.getByRole("textbox", { name: "Invite link" }), "https://paul.example.org/community/abc{Enter}");
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("This invite does not work. It was used, has expired or is not complete."));
  });
});
