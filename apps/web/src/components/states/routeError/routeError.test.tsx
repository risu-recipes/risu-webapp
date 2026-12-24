import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PageUnreachableError } from "@/utils/loadPageCode";
import { isChunkLoadError, RouteError } from "./routeError";

let failures = 0;

/** Throws `failures` times, then shows itself */
const Flaky = ({ error }: { error: Error }) => {
  if (failures > 0) {
    failures -= 1;
    throw error;
  }
  return <p>The page</p>;
};

const renderFailing = (error: Error) => {
  const router = createMemoryRouter([
    {
      element: <><nav>frame</nav><Outlet /></>,
      children: [{ errorElement: <RouteError />, children: [{ path: "/page", element: <Flaky error={error} /> }, { path: "/", element: <p>Home</p> }] }],
    },
  ], { initialEntries: ["/page"] });
  render(<RouterProvider router={router} />);
};

describe("routeError", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows a failed page in the app's frame and language, and tries again", async () => {
    // React renders once more before it gives up on a render error
    failures = 2;
    renderFailing(new Error("Cannot read properties of undefined"));
    expect(screen.getByText("frame")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(screen.queryByText(/Cannot read properties/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The page")).toBeTruthy();
  });

  it("offers a reload when the page's code of an older version is gone", () => {
    // React renders once more before it gives up on a render error
    failures = 2;
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    renderFailing(new TypeError("Failed to fetch dynamically imported module: /assets/recipe-abc.js"));
    expect(screen.getByRole("heading", { name: "There is a new version" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("says the page could not be loaded without a connection, and reloads only once the server answers", async () => {
    // React renders once more before it gives up on a render error
    failures = 2;
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const probe = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", probe);
    renderFailing(new PageUnreachableError());
    expect(screen.getByRole("heading", { name: "The page could not be loaded" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(probe).toHaveBeenCalledTimes(1));
    expect(reload).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" }).hasAttribute("data-pending")).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });

  it("knows the chunk errors of the browsers", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: x"))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("x is undefined"))).toBe(false);
    expect(isChunkLoadError("text")).toBe(false);
  });
});
