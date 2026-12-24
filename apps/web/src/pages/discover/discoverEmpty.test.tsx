import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DiscoverEmpty } from "./discoverEmpty";

describe("the empty state of Discover", () => {
  it("names the search, or the filters when nothing was searched", () => {
    const { rerender } = render(<DiscoverEmpty kind="search" search="lasagne" onClear={() => {}} />);
    expect(screen.getByRole("heading", { name: "No recipes match \"lasagne\"" })).toBeTruthy();
    rerender(<DiscoverEmpty kind="search" search="" onClear={() => {}} />);
    expect(screen.getByRole("heading", { name: "No recipes match these filters" })).toBeTruthy();
  });
});
