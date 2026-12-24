import { deletedUserId } from "@risu/shared/user";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ProfileLink } from "./profileLink";

const renderLink = (userId: string, username: string | null) =>
  render(
    <MemoryRouter>
      <ProfileLink userId={userId} username={username}>
        Leo
      </ProfileLink>
    </MemoryRouter>
  );

describe("profileLink", () => {
  it("leads to the profile by username", () => {
    renderLink("u2", "leo");
    expect(screen.getByRole("link", { name: "Leo" }).getAttribute("href")).toBe("/u/leo");
    // The one look of a link in running text
    expect(screen.getByRole("link", { name: "Leo" }).className).toBe("text-link");
  });

  it("is plain text without a username or for the placeholder of deleted accounts", () => {
    renderLink("u2", null);
    expect(screen.queryByRole("link")).toBeNull();
    renderLink(deletedUserId, "deleted-user");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getAllByText("Leo")).toHaveLength(2);
  });
});
