import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { SecurityRedirect } from "./securityRedirect";

const Where = () => {
  const { pathname, search, hash } = useLocation();
  return <p data-testid="where">{pathname + search + hash}</p>;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/settings/security/*" element={<SecurityRedirect />} />
        <Route path="/settings/account/*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );

describe("security redirect", () => {
  it("moves to the account page and keeps the query string and the hash", () => {
    renderAt("/settings/security?error=email_does_not_match&token=abc#top");
    expect(screen.getByTestId("where").textContent).toBe("/settings/account?error=email_does_not_match&token=abc#top");
  });

  it("moves the old two-factor setup address too", () => {
    renderAt("/settings/security/two-factor");
    expect(screen.getByTestId("where").textContent).toBe("/settings/account/two-factor");
  });
});
