import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Devices } from "./devices";

const now = new Date().toISOString();

vi.mock("@/api/auth", () => ({
  listSessions: () =>
    Promise.resolve({
      currentId: "s1",
      sessions: [
        { id: "s1", token: "t1", userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", createdAt: now, updatedAt: now },
        { id: "s2", token: "t2", userAgent: null, createdAt: now, updatedAt: now },
      ],
    }),
  revokeSession: vi.fn(),
  revokeOtherSessions: vi.fn(),
}));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: null, isLoading: true, isError: false }) }));

describe("devices", () => {
  it("is its own page with the sessions, a log out on each other one and the red row with its hint", async () => {
    render(
      <MemoryRouter>
        <Devices />
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { level: 1, name: "Devices" })).toBeTruthy();
    expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Log out" })).toHaveLength(1);
    const card = screen.getByRole("listbox", { name: "Log out everywhere else" });
    // React Aria fills a list box one render after it shows it
    expect(await within(card).findByRole("option", { name: "Log out everywhere else" })).toBeTruthy();
    expect(screen.getByText(/also revokes all your API keys/)).toBeTruthy();
  });
});
