import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeStart } from "./homeStart";

const mocks = vi.hoisted(() => ({ user: null as { id: string } | null }));

vi.mock("../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../home/home", () => ({ Home: () => <p>recipe list</p> }));
vi.mock("./collectionsHome/collectionsHome", () => ({ CollectionsHome: () => <p>collections</p> }));
vi.mock("../have/haveHome", () => ({ HaveHome: () => <p>what I have</p> }));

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

  it("shows what I have for someone signed in, and the recipe list for a visitor", () => {
    const view = renderAt("/?view=have&foods=egg");
    expect(screen.getByText("what I have")).toBeTruthy();
    view.unmount();
    mocks.user = null;
    renderAt("/?view=have");
    expect(screen.getByText("recipe list")).toBeTruthy();
  });

  it("keeps the recipe list for a visitor, who has no collections", () => {
    mocks.user = null;
    renderAt("/?view=collections");
    expect(screen.getByText("recipe list")).toBeTruthy();
  });
});
