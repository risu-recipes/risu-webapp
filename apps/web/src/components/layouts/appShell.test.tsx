import type { PublicInstance } from "@risu/shared/instance";
import { Link as HeroLink } from "@heroui/react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, createRoutesFromElements, Link, Route, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testInstance } from "@/test/instanceFixtures";
import { newSelectingState } from "@/utils/selectingState";
import { AppShell } from "./appShell";

const mocks = vi.hoisted(() => ({
  auth: { user: null as { id: string; role?: string } | null, isLoading: false, isBanned: false, loadFailed: false, retry: vi.fn() },
  instance: null as PublicInstance | null,
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance, isLoading: false, isError: false, retry: vi.fn() }) }));
vi.mock("../navigation/topNav", () => ({ TopNav: () => <nav>top nav</nav> }));
vi.mock("../navigation/tabBar", () => ({ TabBar: () => <nav aria-label="Tab bar">tab bar</nav> }));

const routes = createRoutesFromElements(
  <Route element={<AppShell />}>
    <Route handle={{ hasTabBar: true }}>
      <Route path="/" element={<><h1>Recipes</h1><Link to="/admin">to admin</Link></>} />
      <Route path="/discover" element={<p>discover</p>} />
      <Route path="/shopping-list" element={<p>shopping list</p>} />
    </Route>
    <Route path="/admin" element={<h1>Admin</h1>} />
    <Route
      path="/recipe/:id"
      element={<><HeroLink href="https://chef.example/noodles?p=1#top" target="_blank">Chef</HeroLink><HeroLink href="/discover">to discover</HeroLink></>}
    />
    <Route path="/recipe/:id/cook" element={<h1>Cooking</h1>} />
    <Route path="/communities/:key/recipe/:id/cook" element={<h1>Cooking</h1>} />
    <Route path="/login" element={<p>login page</p>} />
    <Route path="/setup" element={<p>setup page</p>} />
    <Route path="/connect" element={<p>consent page</p>} />
    <Route path="/connect/error" element={<p>connect error</p>} />
  </Route>
);

const renderAt = (url: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [url] })} />);

describe("app shell guard", () => {
  beforeEach(() => {
    mocks.auth = { user: null, isLoading: false, isBanned: false, loadFailed: false, retry: vi.fn() };
    mocks.instance = testInstance();
  });

  it("lets a visitor see the public start page, which is Discover", () => {
    renderAt("/");
    expect(screen.getByText("discover")).toBeTruthy();
    expect(screen.getByText("top nav")).toBeTruthy();
  });

  it("starts someone signed in at the recipe list", () => {
    mocks.auth = { ...mocks.auth, user: { id: "u1" } };
    renderAt("/");
    expect(screen.getByRole("heading", { name: "Recipes" })).toBeTruthy();
  });

  it("takes the tab bar away while recipes are selected, but not from a visitor who has no such thing", async () => {
    const entry = { pathname: "/", state: newSelectingState() };
    mocks.auth = { ...mocks.auth, user: { id: "u1" } };
    const { unmount } = render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [entry] })} />);
    expect(screen.getByRole("heading", { name: "Recipes" })).toBeTruthy();
    expect(screen.queryByText("tab bar")).toBeNull();
    unmount();
    mocks.auth = { ...mocks.auth, user: null };
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [{ ...entry, pathname: "/discover" }] })} />);
    expect(screen.getByText("tab bar")).toBeTruthy();
  });

  it.each(["/recipe/r1/cook", "/communities/k1/recipe/r1/cook"])("leaves the whole screen to cooking at %s", (url) => {
    mocks.auth = { ...mocks.auth, user: { id: "u1" } };
    renderAt(url);
    expect(screen.getByRole("heading", { name: "Cooking" })).toBeTruthy();
    expect(screen.queryByText("top nav")).toBeNull();
  });

  it("sends a visitor from a page that needs an account to the login", () => {
    renderAt("/shopping-list");
    expect(screen.getByText("login page")).toBeTruthy();
  });

  it("leaves visitors only the login when public content is off", () => {
    mocks.instance = testInstance({ publicContent: false });
    renderAt("/");
    expect(screen.getByText("login page")).toBeTruthy();
  });

  it("shows no top navigation on the login page", () => {
    renderAt("/login");
    expect(screen.queryByText("top nav")).toBeNull();
  });

  it("shows the connect pages standalone, without the top navigation", () => {
    mocks.auth = { ...mocks.auth, user: { id: "u1" } };
    renderAt("/connect?request=abc");
    expect(screen.getByText("consent page")).toBeTruthy();
    expect(screen.queryByText("top nav")).toBeNull();
  });

  it("sends a visitor from the consent page to the login, and shows connect errors to anyone", () => {
    mocks.instance = testInstance({ publicContent: false });
    const { unmount } = renderAt("/connect?request=abc");
    expect(screen.getByText("login page")).toBeTruthy();
    unmount();
    renderAt("/connect/error?reason=expired");
    expect(screen.getByText("connect error")).toBeTruthy();
    expect(screen.queryByText("top nav")).toBeNull();
  });

  it("sends everything to the setup of a new instance", () => {
    mocks.instance = testInstance({ needsSetup: true });
    renderAt("/");
    expect(screen.getByText("setup page")).toBeTruthy();
  });

  it("lets a signed-in user in, and away from the login", () => {
    mocks.auth = { ...mocks.auth, user: { id: "u1" } };
    renderAt("/shopping-list");
    expect(screen.getByText("shopping list")).toBeTruthy();
  });

  it("opens the admin pages for an admin only", () => {
    mocks.auth = { ...mocks.auth, user: { id: "u1", role: "admin" }, isLoading: false, isBanned: false };
    renderAt("/admin");
    expect(screen.getByRole("heading", { name: "Admin" })).toBeTruthy();
  });

  it("sends a regular user from the admin pages to the start page", () => {
    mocks.auth = { ...mocks.auth, user: { id: "u1", role: "user" }, isLoading: false, isBanned: false };
    renderAt("/admin");
    expect(screen.getByRole("heading", { name: "Recipes" })).toBeTruthy();
  });

  it("keeps a banned account at the login", () => {
    mocks.auth = { ...mocks.auth, user: null, isLoading: false, isBanned: true };
    renderAt("/");
    expect(screen.getByText("login page")).toBeTruthy();
  });

  it("shows the loading screen while the session is read", () => {
    mocks.auth = { ...mocks.auth, user: null, isLoading: true, isBanned: false };
    renderAt("/shopping-list");
    expect(screen.queryByText("login page")).toBeNull();
    expect(screen.queryByText("shopping list")).toBeNull();
  });

  it("shows an error with a retry, not visitor mode, when the session could not be read", async () => {
    mocks.auth = { ...mocks.auth, loadFailed: true };
    renderAt("/");
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.queryByText("discover")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mocks.auth.retry).toHaveBeenCalledTimes(1);
  });

  describe("frame", () => {
    beforeEach(() => {
      mocks.auth = { ...mocks.auth, user: { id: "u1", role: "admin" } };
    });

    it("puts the tab bar of a main page beside the page, not inside it", () => {
      renderAt("/");
      expect(screen.getByRole("main").contains(screen.getByRole("navigation", { name: "Tab bar" }))).toBe(false);
    });

    it("has no tab bar below the main pages", () => {
      renderAt("/admin");
      expect(screen.queryByRole("navigation", { name: "Tab bar" })).toBeNull();
    });

    it("leaves room under the content for the fixed tab bar, only where there is one", () => {
      const { container, unmount } = renderAt("/");
      expect(container.querySelector(".app-column")?.classList.contains("app-column--tab-bar")).toBe(true);
      unmount();
      const admin = renderAt("/admin");
      expect(admin.container.querySelector(".app-column")?.classList.contains("app-column--tab-bar")).toBe(false);
    });

    it("offers a link that skips the navigation to the page", async () => {
      renderAt("/");
      await userEvent.click(screen.getByRole("link", { name: "Skip to content" }));
      expect(document.activeElement).toBe(screen.getByRole("main"));
    });

    it("leaves links to other websites as they are, and opens links to its own pages itself", async () => {
      renderAt("/recipe/r1");
      expect(screen.getByRole("link", { name: "Chef" }).getAttribute("href")).toBe("https://chef.example/noodles?p=1#top");
      expect(screen.getByRole("link", { name: "to discover" }).getAttribute("href")).toBe("/discover");
      await userEvent.click(screen.getByRole("link", { name: "to discover" }));
      expect(await screen.findByText("discover")).toBeTruthy();
    });

    it("names the tab after the page, and moves focus to the heading of a new page", async () => {
      renderAt("/");
      await waitFor(() => expect(document.title).toBe("Recipes · Risu"));
      // Not on the first page: focus stays where the browser put it
      expect(document.activeElement).toBe(document.body);
      await userEvent.click(screen.getByRole("link", { name: "to admin" }));
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Admin" })));
      expect(document.title).toBe("Admin · Risu");
    });
  });
});
