import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeStart } from "./homeStart";

const mocks = vi.hoisted(() => ({ user: null as { id: string } | null }));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("./home", () => ({ Home: () => <p>recipe list</p> }));
vi.mock("../collections/collectionsHome/collectionsHome", () => ({ CollectionsHome: () => <p>collections</p> }));

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <HomeStart />
    </MemoryRouter>
  );

describe("home start", () => {
  beforeEach(() => {
    mocks.user = { id: "u1" };
  });

  it("shows the recipe list by default and the collections with the view parameter", () => {
    renderAt("/");
    expect(screen.getByText("recipe list")).toBeTruthy();
  });

  it("shows the collections view for someone signed in", () => {
    renderAt("/?view=collections");
    expect(screen.getByText("collections")).toBeTruthy();
  });

  it("keeps the recipe list for a visitor, who has no collections", () => {
    mocks.user = null;
    renderAt("/?view=collections");
    expect(screen.getByText("recipe list")).toBeTruthy();
  });
});
