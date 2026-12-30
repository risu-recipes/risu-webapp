import type { Household, HouseholdMember, ReceivedHouseholdInvite } from "@risu/shared/household";
import { noDietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { HouseholdPage } from "./household";

const mocks = vi.hoisted(() => ({
  api: {
    getHousehold: vi.fn(),
    createHousehold: vi.fn(),
    updateHousehold: vi.fn(),
    leaveHousehold: vi.fn(),
    removeMember: vi.fn(),
    handOverManager: vi.fn(),
    listInvites: vi.fn(),
    searchInvitees: vi.fn(),
    createInvite: vi.fn(),
    revokeInvite: vi.fn(),
    listReceivedInvites: vi.fn(),
    acceptInvite: vi.fn(),
    declineInvite: vi.fn(),
  },
  toast: { success: vi.fn(), danger: vi.fn() },
  emailEnabled: true,
}));

vi.mock("@/api/household", () => mocks.api);
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: { emailEnabled: mocks.emailEnabled }, isLoading: false, isError: false }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const member = (userId: string, displayName: string, role: HouseholdMember["role"] = "member"): HouseholdMember => ({
  dietaryNeeds: noDietaryNeeds,
  userId,
  username: userId,
  displayName,
  avatarUrl: null,
  role,
  joinedAt: new Date(2026, 2, 3, 12).toISOString(),
});

const household = (overrides: Partial<Household> = {}): Household => ({
  id: "h1",
  name: "Home",
  createdAt: new Date(2026, 2, 3, 12).toISOString(),
  role: "manager",
  members: [member("u1", "Jan", "manager"), member("u2", "Anna")],
  ...overrides,
});

const received = (overrides: Partial<ReceivedHouseholdInvite> = {}): ReceivedHouseholdInvite => ({
  id: "i1",
  householdName: "Home",
  invitedBy: "Leo",
  memberCount: 2,
  expiresAt: "2026-12-20T12:00:00.000Z",
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <HouseholdPage />
    </MemoryRouter>
  );

describe("household page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.emailEnabled = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.api.getHousehold.mockResolvedValue(household());
    mocks.api.listReceivedInvites.mockResolvedValue([]);
    mocks.api.listInvites.mockResolvedValue([]);
    for (const name of ["createHousehold", "updateHousehold", "leaveHousehold", "removeMember", "handOverManager", "createInvite", "revokeInvite", "acceptInvite", "declineInvite"] as const) {
      mocks.api[name].mockResolvedValue(household());
    }
  });

  describe("without a household", () => {
    beforeEach(() => {
      mocks.api.getHousehold.mockResolvedValue(null);
    });

    it("explains what a household shares and offers to start one", async () => {
      renderPage();
      expect(await screen.findByText("What a household shares")).toBeTruthy();
      expect(screen.getByText("Recipes set to Household")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Create a household" })).toBeTruthy();
      const note = screen.getByText(/you share its meal plan and shopping list. Your own plan and list are hidden and come back when you leave/);
      expect(note.closest("form")?.contains(screen.getByRole("button", { name: "Create a household" }))).toBe(true);
    });

    it("creates a household", async () => {
      renderPage();
      fireEvent.change(await screen.findByLabelText("Household name"), { target: { value: "  Home " } });
      fireEvent.click(screen.getByRole("button", { name: "Create a household" }));
      await waitFor(() => expect(mocks.api.createHousehold).toHaveBeenCalledWith({ name: "Home" }));
      expect(mocks.toast.success).toHaveBeenCalledWith("Household created");
    });

    it("needs a name", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Create a household" }));
      expect(await screen.findByText("Please enter a name")).toBeTruthy();
      expect(mocks.api.createHousehold).not.toHaveBeenCalled();
    });

    it("shows an invitation and joins only after the confirmation explains what is shared", async () => {
      mocks.api.listReceivedInvites.mockResolvedValue([received()]);
      renderPage();
      expect(await screen.findByText("Leo invited you to \"Home\"")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Accept" }));
      expect(await screen.findByText(/Recipes you set to Household become visible/)).toBeTruthy();
      expect(screen.getByText(/Your diet and allergies become visible to them/)).toBeTruthy();
      expect(within(screen.getByRole("dialog")).getByText(/Your own plan and list are hidden and come back when you leave/)).toBeTruthy();
      expect(mocks.api.acceptInvite).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Join household" }));
      await waitFor(() => expect(mocks.api.acceptInvite).toHaveBeenCalledWith("i1"));
    });

    it("declines an invitation without asking", async () => {
      mocks.api.listReceivedInvites.mockResolvedValue([received()]);
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
      await waitFor(() => expect(mocks.api.declineInvite).toHaveBeenCalledWith("i1"));
    });

    it("says when the invitations sent to you cannot be loaded, and loads them again", async () => {
      mocks.api.listReceivedInvites.mockRejectedValueOnce(new Error("down")).mockResolvedValue([received()]);
      renderPage();
      expect(await screen.findByText("Invitations sent to you could not be loaded.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("Leo invited you to \"Home\"")).toBeTruthy();
      expect(screen.queryByText("Invitations sent to you could not be loaded.")).toBeNull();
    });

    it("says when joining fails because the invite is gone", async () => {
      mocks.api.listReceivedInvites.mockResolvedValue([received()]);
      mocks.api.acceptInvite.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
      fireEvent.click(await screen.findByRole("button", { name: "Join household" }));
      await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("This is not available anymore. Reload the page and try again."));
    });
  });

  describe("as the manager", () => {
    it("lists the members with their roles, the viewer first", async () => {
      renderPage();
      expect(await screen.findByRole("heading", { name: "Home" })).toBeTruthy();
      expect(screen.getByText("2 members")).toBeTruthy();
      expect(screen.getByText("Jan (you)")).toBeTruthy();
      expect(screen.getByText("manager")).toBeTruthy();
      expect(screen.getByText("Anna")).toBeTruthy();
      expect(screen.getAllByText("Joined 3 Mar 2026")).toHaveLength(2);
    });

    it("shows the diet and allergies of those who set them, and says that members see each other's", async () => {
      mocks.api.getHousehold.mockResolvedValue({ ...household(), members: [
        { ...member("u1", "Jan", "manager"), dietaryNeeds: { diet: "vegetarian", avoids: ["nuts", "peanuts"] } },
        member("u2", "Anna"),
      ] });
      renderPage();
      expect(await screen.findByText("Vegetarian · no nuts, peanuts")).toBeTruthy();
      const [, anna] = screen.getAllByRole("listitem");
      expect(anna.textContent).toBe("ANAnnaJoined 3 Mar 2026");
      expect(screen.getByText(/They see each other's diet and allergies/)).toBeTruthy();
    });

    it("says only recipes set to Household are shared, not private ones", async () => {
      renderPage();
      expect(await screen.findByText(/shopping list and recipes set to Household/)).toBeTruthy();
      expect(screen.queryByText(/private recipes/)).toBeNull();
    });

    it("shows the name as a row to change, and no time zone", async () => {
      renderPage();
      expect(await screen.findByRole("option", { name: /Name.*Home/ })).toBeTruthy();
      expect(screen.queryByRole("option", { name: /Time zone/ })).toBeNull();
    });

    it("renames the household", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("option", { name: /Name/ }));
      const field = await screen.findByLabelText("Household name");
      fireEvent.change(field, { target: { value: "Our home" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(mocks.api.updateHousehold).toHaveBeenCalledWith({ name: "Our home" }));
    });

    it("starts the name from the current value again after a cancel", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("option", { name: /Name/ }));
      fireEvent.change(await screen.findByLabelText("Household name"), { target: { value: "Draft" } });
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByLabelText("Household name")).toBeNull());
      fireEvent.click(screen.getByRole("option", { name: /Name/ }));
      expect((await screen.findByLabelText<HTMLInputElement>("Household name")).value).toBe("Home");
    });

    it("hands over management after confirming", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Manage Anna" }));
      fireEvent.click(await screen.findByRole("option", { name: "Make manager" }));
      expect(await screen.findByText("Make Anna the manager?")).toBeTruthy();
      expect(mocks.api.handOverManager).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Make manager" }));
      await waitFor(() => expect(mocks.api.handOverManager).toHaveBeenCalledWith("u2"));
    });

    it("removes a member after confirming", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Manage Anna" }));
      fireEvent.click(await screen.findByRole("option", { name: "Remove from household" }));
      fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
      await waitFor(() => expect(mocks.api.removeMember).toHaveBeenCalledWith("u2"));
    });

    it("does not let the manager manage themselves", async () => {
      renderPage();
      await screen.findByText("Jan (you)");
      expect(screen.queryByRole("button", { name: "Manage Jan" })).toBeNull();
    });

    it("invites by email, shows the link once and lists the open invites", async () => {
      mocks.api.listInvites.mockResolvedValue([{ id: "i9", status: "open", targetUserId: null, targetEmail: "leo@example.com", createdAt: "2026-12-14T12:00:00.000Z", expiresAt: "2026-12-21T12:00:00.000Z" }]);
      mocks.api.createInvite.mockResolvedValue({ id: "i10", token: "t", link: "http://localhost/household/join?token=t", status: "open", targetUserId: null, targetEmail: null, createdAt: "", expiresAt: "" });
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      expect(await screen.findByText("leo@example.com")).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Invite by email"), { target: { value: "mia@example.com" } });
      fireEvent.click(screen.getByRole("button", { name: "Invite" }));
      await waitFor(() => expect(mocks.api.createInvite).toHaveBeenCalledWith({ email: "mia@example.com" }));
      expect(await screen.findByText("http://localhost/household/join?token=t")).toBeTruthy();
    });

    it("lists people as you type and invites one; they are notified, so no link is shown", async () => {
      mocks.api.searchInvitees.mockResolvedValue([
        { userId: "u3", username: "mia", displayName: "Mia", avatarUrl: null, status: "invitable" },
        { userId: "u5", username: "emil", displayName: "Emil Miller", avatarUrl: null, status: "invitable" },
      ]);
      mocks.api.createInvite.mockResolvedValue({ id: "i10", token: "t", link: "http://localhost/household/join?token=t", status: "open", targetUserId: "u3", targetUser: null, targetEmail: null, createdAt: "", expiresAt: "" });
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      const field = await screen.findByLabelText("Invite by username");
      fireEvent.change(field, { target: { value: "mi" } });
      const list = await screen.findByRole("list", { name: "People found" });
      expect(within(list).getAllByRole("listitem")).toHaveLength(2);
      expect(within(list).getByText("@mia")).toBeTruthy();
      expect(within(list).getByText("Emil Miller")).toBeTruthy();
      expect(mocks.api.searchInvitees).toHaveBeenCalledWith("mi", expect.any(AbortSignal));
      fireEvent.click(within(list).getByRole("button", { name: "Invite Mia" }));
      await waitFor(() => expect(mocks.api.createInvite).toHaveBeenCalledWith({ username: "mia" }));
      await waitFor(() => expect((field as HTMLInputElement).value).toBe(""));
      expect(mocks.toast.success).toHaveBeenCalledWith("Invite sent");
      expect(screen.queryByText("http://localhost/household/join?token=t")).toBeNull();
      expect(screen.queryByRole("list", { name: "People found" })).toBeNull();
      expect(mocks.api.listInvites).toHaveBeenCalledTimes(2);
    });

    it("waits for 2 characters and searches once typing pauses", async () => {
      mocks.api.searchInvitees.mockResolvedValue([{ userId: "u3", username: "mia", displayName: "Mia", avatarUrl: null, status: "invitable" }]);
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      const field = await screen.findByLabelText("Invite by username");
      fireEvent.change(field, { target: { value: "@m" } });
      fireEvent.change(field, { target: { value: "@mi" } });
      fireEvent.change(field, { target: { value: "@Mia " } });
      expect(await screen.findByRole("button", { name: "Invite Mia" })).toBeTruthy();
      expect(mocks.api.searchInvitees).toHaveBeenCalledTimes(1);
      expect(mocks.api.searchInvitees).toHaveBeenCalledWith("mia", expect.any(AbortSignal));
      fireEvent.change(field, { target: { value: "m" } });
      await waitFor(() => expect(screen.queryByRole("list", { name: "People found" })).toBeNull());
      expect(mocks.api.searchInvitees).toHaveBeenCalledTimes(1);
    });

    it("says when nobody is found", async () => {
      mocks.api.searchInvitees.mockResolvedValue([]);
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      fireEvent.change(await screen.findByLabelText("Invite by username"), { target: { value: "zoe" } });
      expect(await screen.findByText("Nobody found")).toBeTruthy();
      expect(screen.queryByRole("list", { name: "People found" })).toBeNull();
    });

    it("says when the search fails", async () => {
      mocks.api.searchInvitees.mockRejectedValue(new ApiRequestError(429, "rate_limited", "Slow down"));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      fireEvent.change(await screen.findByLabelText("Invite by username"), { target: { value: "zoe" } });
      expect(await screen.findByText("The search did not work. Try again in a moment.")).toBeTruthy();
    });

    it("shows who is already a member or invited instead of an Invite button", async () => {
      mocks.api.searchInvitees.mockResolvedValue([
        { userId: "u2", username: "anna", displayName: "Anna", avatarUrl: null, status: "member" },
        { userId: "u4", username: "annika", displayName: "Annika", avatarUrl: null, status: "invited" },
      ]);
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      fireEvent.change(await screen.findByLabelText("Invite by username"), { target: { value: "ann" } });
      const list = await screen.findByRole("list", { name: "People found" });
      expect(within(list).getByText("Already a member")).toBeTruthy();
      expect(within(list).getByText("Already invited")).toBeTruthy();
      expect(within(list).queryByRole("button")).toBeNull();
    });

    it("names the invited person in the pending invites, with when they were invited", async () => {
      vi.useFakeTimers({ now: new Date("2026-12-16T12:00:00.000Z"), shouldAdvanceTime: true });
      try {
        mocks.api.listInvites.mockResolvedValue([
          { id: "i9", status: "open", targetUserId: "u4", targetUser: { userId: "u4", username: "leo", displayName: "Leo", avatarUrl: null }, targetEmail: null, createdAt: "2026-12-14T12:00:00.000Z", expiresAt: "2026-12-21T12:00:00.000Z" },
        ]);
        renderPage();
        fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
        const pending = (await screen.findByText("Pending invites")).closest("section") as HTMLElement;
        expect(within(pending).getByText("Leo")).toBeTruthy();
        expect(within(pending).getByText("Invited 2 days ago · expires in 5 days")).toBeTruthy();
      } finally {
        vi.useRealTimers();
      }
    });

    it("offers only the link while email is not set up on the server", async () => {
      mocks.emailEnabled = false;
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      expect(await screen.findByRole("button", { name: "Create invite link" })).toBeTruthy();
      expect(screen.queryByLabelText("Invite by email")).toBeNull();
    });

    it("creates a link anyone can use once", async () => {
      mocks.api.createInvite.mockResolvedValue({ id: "i10", token: "t", link: "http://localhost/household/join?token=t", status: "open", targetUserId: null, targetEmail: null, createdAt: "", expiresAt: "" });
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      fireEvent.click(await screen.findByRole("button", { name: "Create invite link" }));
      await waitFor(() => expect(mocks.api.createInvite).toHaveBeenCalledWith({}));
    });

    it("says when the household may invite again after too many invites", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.api.createInvite.mockRejectedValue(new ApiRequestError(429, "rate_limited", "Too many", undefined, 3 * 60 * 60));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      fireEvent.click(await screen.findByRole("button", { name: "Create invite link" }));
      await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("You sent a lot of invites. Try again in 3 hours."));
    });

    it("rejects a bad address without asking the server", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      fireEvent.change(await screen.findByLabelText("Invite by email"), { target: { value: "nope" } });
      fireEvent.click(screen.getByRole("button", { name: "Invite" }));
      expect(await screen.findByText("Please enter a valid email address")).toBeTruthy();
      expect(mocks.api.createInvite).not.toHaveBeenCalled();
    });

    it("says when the open invites cannot be loaded, and loads them again", async () => {
      mocks.api.listInvites.mockRejectedValueOnce(new Error("down")).mockResolvedValue([{ id: "i9", status: "open", targetUserId: null, targetEmail: "leo@example.com", createdAt: "2026-12-14T12:00:00.000Z", expiresAt: "2026-12-21T12:00:00.000Z" }]);
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      expect(await screen.findByText("The open invites could not be loaded.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByText("leo@example.com")).toBeTruthy();
      expect(screen.queryByText("The open invites could not be loaded.")).toBeNull();
    });

    it("revokes an open invite", async () => {
      mocks.api.listInvites.mockResolvedValue([{ id: "i9", status: "open", targetUserId: null, targetEmail: null, createdAt: "2026-12-14T12:00:00.000Z", expiresAt: "2026-12-21T12:00:00.000Z" }]);
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Invite member" }));
      const pending = (await screen.findByText("Pending invites")).closest("section") as HTMLElement;
      fireEvent.click(within(pending).getByRole("button", { name: "Revoke" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Revoke this invite?" });
      expect(mocks.api.revokeInvite).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
      await waitFor(() => expect(mocks.api.revokeInvite).toHaveBeenCalledWith("i9"));
    });

    it("must hand over before leaving", async () => {
      renderPage();
      expect(await screen.findByText(/You must hand over management first/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Leave household" }));
      expect(await screen.findByText(/Hand over management to another member first, then you can leave/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Leave" })).toBeNull();
      expect(mocks.api.leaveHousehold).not.toHaveBeenCalled();
    });

    it("warns that the last member takes the household with them", async () => {
      mocks.api.getHousehold.mockResolvedValue(household({ members: [member("u1", "Jan", "manager")] }));
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Leave household" }));
      expect(await screen.findByText(/the household is deleted together with its shopping list and meal plan/)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Leave" }));
      await waitFor(() => expect(mocks.api.leaveHousehold).toHaveBeenCalled());
    });
  });

  describe("as a member", () => {
    beforeEach(() => {
      mocks.api.getHousehold.mockResolvedValue(household({ role: "member", members: [member("u2", "Anna", "manager"), member("u1", "Jan")] }));
    });

    it("is read-only and says who manages", async () => {
      renderPage();
      expect(await screen.findByText("Only the manager can invite or remove members.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Invite member" })).toBeNull();
      expect(screen.queryByRole("button", { name: /Manage/ })).toBeNull();
      expect(screen.queryByRole("option", { name: /Name/ })).toBeNull();
      expect(mocks.api.listInvites).not.toHaveBeenCalled();
    });

    it("leaves after confirming, saying that the own plan and list come back", async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: "Leave household" }));
      expect(await screen.findByText("Your own meal plan and shopping list come back. Your recipes stay yours.")).toBeTruthy();
      fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
      await waitFor(() => expect(mocks.api.leaveHousehold).toHaveBeenCalled());
      expect(mocks.toast.success).toHaveBeenCalledWith("You left the household");
    });
  });

  it("offers to retry when the household cannot be loaded", async () => {
    mocks.api.getHousehold.mockRejectedValue(new Error("down"));
    renderPage();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
