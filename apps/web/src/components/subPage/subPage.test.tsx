import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { SubPage } from "./subPage";

const renderAt = (entries: string[]) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/" element={<p>Home</p>} />
        <Route path="/settings" element={<p>Settings</p>} />
        <Route path="/notifications" element={<p>Notifications</p>} />
        <Route path="/settings/household" element={<SubPage title="Household" backTo="/settings">Members</SubPage>} />
        <Route path="/settings/intro" element={<SubPage title="Keys" intro="What keys are for.">Body</SubPage>} />
        <Route path="/u/mia" element={<SubPage title="@mia">Recipes</SubPage>} />
      </Routes>
    </MemoryRouter>
  );

vi.mock("../../hooks/useInstance", () => ({ useInstance: () => ({ instance: null, isLoading: true, isError: false }) }));

describe("subPage", () => {
  it("ends with the page footer unless the page opts out", () => {
    const { rerender } = render(<MemoryRouter><SubPage title="Keys">Body</SubPage></MemoryRouter>);
    expect(screen.getByTestId("page-footer")).toBeTruthy();
    rerender(<MemoryRouter><SubPage title="Keys" pageFooter={false}>Body</SubPage></MemoryRouter>);
    expect(screen.queryByTestId("page-footer")).toBeNull();
  });

  it("puts the header buttons at the end of the top bar", () => {
    render(<MemoryRouter><SubPage title="Inbox" headerEnd={<button type="button">Settings</button>}>Body</SubPage></MemoryRouter>);
    const header = screen.getByRole("banner");
    expect(header.lastElementChild?.textContent).toBe("Settings");
  });

  it("goes back to the page it was opened from", async () => {
    renderAt(["/notifications", "/settings/household"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Notifications")).toBeTruthy();
  });

  it("goes to its parent page when the app was opened on it", async () => {
    renderAt(["/settings/household"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Settings")).toBeTruthy();
  });

  it("goes home from a deep link without a parent, instead of leaving the app", async () => {
    renderAt(["/u/mia"]);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Home")).toBeTruthy();
  });

  it("shows its intro once, under the title in the top bar", () => {
    renderAt(["/settings/intro"]);
    expect(screen.getAllByText("Keys")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Keys" })).toBeTruthy();
    expect(screen.getByText("What keys are for.")).toBeTruthy();
  });
});
