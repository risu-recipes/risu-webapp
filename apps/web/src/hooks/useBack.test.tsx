import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { useBack } from "./useBack";

const BackButton = () => <button type="button" onClick={useBack("/parent")}>Back</button>;

const renderAt = (entries: string[]) => {
  const router = createMemoryRouter(
    [
      { path: "/parent", element: <p>Parent</p> },
      { path: "/list", element: <p>List</p> },
      { path: "/page", element: <BackButton /> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 }
  );
  render(<RouterProvider router={router} />);
  return router;
};

describe("useBack", () => {
  it("goes to the previous page of the app, with its search", async () => {
    const router = renderAt(["/list?q=soup", "/page"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("List")).toBeTruthy();
    expect(router.state.location.search).toBe("?q=soup");
  });

  it("goes to the parent page when the app was opened on this page", async () => {
    const router = renderAt(["/page"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Parent")).toBeTruthy();
    // Replaced, so going back from the parent does not return to this page
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("still goes to the parent page after the address of the first page was replaced, like by a tab", async () => {
    window.history.replaceState({ key: "x", idx: 0 }, "");
    const router = renderAt(["/list", "/page"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Parent")).toBeTruthy();
    expect(router.state.historyAction).toBe("REPLACE");
    window.history.replaceState(null, "");
  });
});
