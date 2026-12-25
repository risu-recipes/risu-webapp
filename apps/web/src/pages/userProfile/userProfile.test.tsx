import type { RecipeSummary } from "@risu/shared/recipe";
import type { UserProfile } from "@risu/shared/user";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCollectionSummary } from "@/test/collectionFixtures";
import { UserProfilePage } from "./userProfile";

const mocks = vi.hoisted(() => ({ firstPage: vi.fn(), nextPage: vi.fn(), listPublicCollections: vi.fn(), createReport: vi.fn(), user: null as { id: string } | null, toast: { danger: vi.fn(), success: vi.fn() } }));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

vi.mock("@/api/profile", () => ({
  getUserProfile: (username: string, page: number) => (page === 1 ? mocks.firstPage(username) : mocks.nextPage(username, page)),
  // A page of one recipe, so two recipes already make a second page
  profilePageSize: 1,
}));
vi.mock("@/api/collections", () => ({ listPublicCollections: mocks.listPublicCollections }));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/api/reports", () => ({ createReport: mocks.createReport }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("@/hooks/useLabels", () => ({ useLabels: () => ({ labels: [], isLoading: false }) }));

const recipe = (id: string, title: string) =>
  ({ id, title, owner: { id: "u2", username: "anna-weber", displayName: "Anna Weber" }, totalTime: 600, hasCover: false, categoryIds: [], labelIds: [], visibility: "public", difficulty: 0, imageVersion: 0, stepPictureIds: [], rating: null, community: { average: null, count: 0, mine: null } }) as unknown as RecipeSummary;

const profile = (items: RecipeSummary[], total = items.length, overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: "u2",
  username: "anna",
  displayName: "Anna Weber",
  avatarUrl: null,
  bio: "Weeknight cooking for four.",
  memberSince: new Date(2026, 2, 3, 12).toISOString(),
  publicRecipeCount: total,
  recipes: { items, total, page: 1, pageSize: Math.max(items.length, 1) },
  ...overrides,
});

const Location = () => <p data-testid="location">{useLocation().pathname}</p>;

const renderProfile = (param = "anna") =>
  render(
    <MemoryRouter initialEntries={[`/u/${param}`]}>
      <Routes>
        <Route path="/u/:username" element={<><UserProfilePage /><Location /></>} />
      </Routes>
    </MemoryRouter>
  );

describe("user profile page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // How far the list of an earlier test was read
    sessionStorage.clear();
    mocks.user = null;
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.firstPage.mockResolvedValue(profile([recipe("r1", "Green curry")], 1));
    mocks.listPublicCollections.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 24 });
  });

  it("lists the public collections of the person", async () => {
    mocks.listPublicCollections.mockResolvedValue({ items: [makeCollectionSummary({ name: "Baking", owner: { id: "u2", username: "anna-weber", displayName: "Anna Weber" }, visibility: "public" })], total: 1, page: 1, pageSize: 24 });
    renderProfile();
    expect(await screen.findByText("Baking")).toBeTruthy();
    expect(mocks.listPublicCollections).toHaveBeenCalledWith({ ownerId: "u2", pageSize: 24 });
  });

  it("shows name, username, bio, member since, the count and the public recipes", async () => {
    renderProfile();
    expect(await screen.findByRole("heading", { name: "Anna Weber" })).toBeTruthy();
    expect(screen.getAllByText("@anna").length).toBeGreaterThan(0);
    expect(screen.getByText("Weeknight cooking for four.")).toBeTruthy();
    expect(screen.getByText("Member since 3 Mar 2026 · 1 public recipe")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Green curry/ }).getAttribute("href")).toBe("/recipe/r1");
    expect(mocks.firstPage).toHaveBeenCalledWith("anna");
  });

  it("does not repeat the owner on every card", async () => {
    renderProfile();
    await screen.findByText("Green curry");
    expect(screen.queryByText("by Anna Weber")).toBeNull();
  });

  it("shows the community rating on the cards", async () => {
    mocks.firstPage.mockResolvedValue(profile([{ ...recipe("r1", "Green curry"), rating: null, community: { average: 4.5, count: 2, mine: null } } as RecipeSummary]));
    renderProfile();
    expect(await screen.findByText("★ 4.5")).toBeTruthy();
  });

  it("says when there are no public recipes", async () => {
    mocks.firstPage.mockResolvedValue(profile([], 0));
    renderProfile();
    expect(await screen.findByText("No public recipes yet")).toBeTruthy();
  });

  it("loads the next page on request and hides the button when everything is shown", async () => {
    mocks.firstPage.mockResolvedValue(profile([recipe("r1", "Green curry")], 2));
    mocks.nextPage.mockResolvedValue(profile([recipe("r2", "Lentil salad")], 2));
    renderProfile();
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Lentil salad")).toBeTruthy();
    expect(screen.getByText("Green curry")).toBeTruthy();
    expect(mocks.nextPage).toHaveBeenLastCalledWith("anna", 2);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Show more" })).toBeNull());
  });

  it("asks later pages by the username when the first one was found by id", async () => {
    mocks.firstPage.mockResolvedValue(profile([recipe("r1", "Green curry")], 2));
    mocks.nextPage.mockResolvedValue(profile([recipe("r2", "Lentil salad")], 2));
    renderProfile("ANNA");
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/u/anna"));
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
    await screen.findByText("Lentil salad");
    expect(mocks.nextPage).toHaveBeenLastCalledWith("anna", 2);
  });

  it("hides the button when a page brings nothing new because the list shifted", async () => {
    mocks.firstPage.mockResolvedValue(profile([recipe("r1", "Green curry")], 3, { recipes: { items: [recipe("r1", "Green curry")], total: 3, page: 1, pageSize: 1 } }));
    mocks.nextPage.mockResolvedValue(profile([recipe("r1", "Green curry")], 2, { recipes: { items: [recipe("r1", "Green curry")], total: 2, page: 2, pageSize: 1 } }));
    renderProfile();
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Show more" })).toBeNull());
    expect(screen.getAllByText("Green curry")).toHaveLength(1);
  });

  it("keeps the recipes and says so in a toast when the next page fails", async () => {
    mocks.firstPage.mockResolvedValue(profile([recipe("r1", "Green curry")], 2));
    mocks.nextPage.mockRejectedValue(new ApiRequestError(500, "internal", "down"));
    renderProfile();
    fireEvent.click(await screen.findByRole("button", { name: "Show more" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("More could not be loaded. Please try again."));
    expect(screen.getByText("Green curry")).toBeTruthy();
  });

  it("shows the not found page for an unknown or hidden user", async () => {
    mocks.firstPage.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    renderProfile("nobody");
    expect(await screen.findByText("Not found")).toBeTruthy();
  });

  it("offers to retry on other errors", async () => {
    mocks.firstPage.mockRejectedValue(new ApiRequestError(0, "network", "x"));
    renderProfile();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("lets somebody who is signed in report the person", async () => {
    mocks.user = { id: "u1" };
    mocks.createReport.mockResolvedValue({ id: "rep1", createdAt: "" });
    renderProfile();
    fireEvent.click(await screen.findByRole("button", { name: "Profile options" }));
    fireEvent.click(await screen.findByRole("option", { name: "Report profile" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send report" }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Report sent. Thank you."));
    expect(mocks.createReport).toHaveBeenCalledWith({ targetType: "user", targetId: "u2", reason: "spam", note: undefined });
  });

  it.each([["on the own profile", { id: "u2" }], ["for visitors", null]])("has no menu %s", async (_, user) => {
    mocks.user = user;
    renderProfile();
    await screen.findByRole("heading", { name: "Anna Weber" });
    expect(screen.queryByRole("button", { name: "Profile options" })).toBeNull();
  });

  it("moves another letter case on to the username address", async () => {
    renderProfile("ANNA");
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/u/anna"));
    expect(await screen.findByRole("heading", { name: "Anna Weber" })).toBeTruthy();
    expect(mocks.firstPage).toHaveBeenCalledWith("ANNA");
    expect(mocks.firstPage).toHaveBeenLastCalledWith("anna");
  });
});
