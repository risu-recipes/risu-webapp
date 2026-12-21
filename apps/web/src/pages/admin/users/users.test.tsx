import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Users } from "./users";

const mocks = vi.hoisted(() => ({ listUsers: vi.fn() }));

vi.mock("../../../api/admin", () => ({ listUsers: mocks.listUsers }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));

const user = (overrides: Partial<AdminUser>): AdminUser => ({
  id: "u1",
  email: "leo@example.com",
  name: "Leo",
  username: "leo",
  displayName: null,
  emailVerified: true,
  twoFactorEnabled: false,
  role: "user",
  banned: false,
  banReason: null,
  banExpires: null,
  createdAt: new Date(2026, 2, 3, 12).toISOString(),
  recipeCount: 31,
  ...overrides,
});

const page = (items: AdminUser[], total = items.length) => ({ items, total, page: 1, pageSize: 25, counts: { all: 4, admins: 1, suspended: 1 } });

const Where: FC = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
};

const renderUsers = (url = "/admin/users") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Users />
      <Where />
    </MemoryRouter>
  );

describe("users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listUsers.mockResolvedValue(
      page([
        user({ id: "admin-1", name: "Ada", email: "ada@example.com", role: "admin" }),
        user({}),
        user({ id: "u2", name: "Mia", email: "mia@example.com", banned: true, banExpires: new Date(2027, 0, 12, 12).toISOString(), banReason: "spam" }),
      ])
    );
  });

  it("lists the users with role, username, recipe count and suspension", async () => {
    renderUsers();
    expect(await screen.findByRole("option", { name: /Leo/ })).toBeTruthy();
    expect(screen.getByRole("option", { name: /Leo/ }).textContent).toContain("@leo · leo@example.com");
    expect(screen.getByRole("option", { name: /Ada/ }).textContent).toContain("Admin");
    expect(screen.getByRole("option", { name: /Ada/ }).textContent).toContain("You");
    expect(screen.getByRole("option", { name: /Leo/ }).textContent).toContain("31 recipes");
    expect(screen.getByRole("option", { name: /Mia/ }).textContent).toContain("Suspended until 12 Jan 2027");
    expect(screen.queryByText("Private recipes stay private: you only see counts.")).toBeNull();
  });

  it("links each user to their page", async () => {
    renderUsers();
    expect((await screen.findByRole("option", { name: /Leo/ })).getAttribute("href")).toBe("/admin/users/u1");
    expect(screen.getByRole("option", { name: /Mia/ }).getAttribute("href")).toBe("/admin/users/u2");
  });

  it("says when nobody matches", async () => {
    mocks.listUsers.mockResolvedValue(page([]));
    renderUsers();
    expect(await screen.findByText("No users found")).toBeTruthy();
  });

  it("pages through the list and keeps the page in the URL", async () => {
    mocks.listUsers.mockResolvedValue(page([user({})], 60));
    renderUsers();
    expect(await screen.findByText("Page 1 of 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, page: 2, pageSize: 25 }));
    expect(screen.getByTestId("where").textContent).toBe("/admin/users?page=2");
  });

  it("keeps the search in the URL and starts from it", async () => {
    renderUsers();
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search by name, username or email" }), { target: { value: "leo" } });
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "leo", page: 1, pageSize: 25 }));
    expect(screen.getByTestId("where").textContent).toBe("/admin/users?q=leo");
  });

  it("shows and searches the text of the URL when opened with one", async () => {
    renderUsers("/admin/users?q=mia&page=2");
    expect(((await screen.findByRole("searchbox", { name: "Search by name, username or email" })) as HTMLInputElement).value).toBe("mia");
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "mia", page: 2, pageSize: 25 }));
  });

  it("offers to try again when loading failed", async () => {
    mocks.listUsers.mockRejectedValueOnce(new Error("offline"));
    renderUsers();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("option", { name: /Leo/ })).toBeTruthy();
  });

  it("shows the counts in the labels of the filter", async () => {
    renderUsers();
    expect(await screen.findByRole("radio", { name: "All 4" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Admins 1" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Suspended 1" })).toBeTruthy();
  });

  it("filters, keeps the filter in the URL and goes back to the first page", async () => {
    renderUsers("/admin/users?q=mi&page=2");
    fireEvent.click(await screen.findByRole("radio", { name: "Suspended 1" }));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "mi", filter: "suspended", page: 1, pageSize: 25 }));
    expect(screen.getByTestId("where").textContent).toBe("/admin/users?q=mi&filter=suspended");
    fireEvent.click(screen.getByRole("radio", { name: /^All/ }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/admin/users?q=mi"));
  });

  it("starts with the filter of the URL", async () => {
    renderUsers("/admin/users?filter=admins");
    const admins = await screen.findByRole("radio", { name: "Admins 1" });
    expect(admins.getAttribute("aria-checked")).toBe("true");
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, filter: "admins", page: 1, pageSize: 25 }));
  });

  it("says that nobody is suspended, and keeps the search message for a search", async () => {
    mocks.listUsers.mockResolvedValue({ ...page([]), counts: { all: 4, admins: 1, suspended: 0 } });
    renderUsers("/admin/users?filter=suspended");
    expect(await screen.findByText("Nobody is suspended")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Suspended 0" })).toBeTruthy();
    renderUsers("/admin/users?filter=suspended&q=zzz");
    expect(await screen.findByText("No users found")).toBeTruthy();
  });
});
