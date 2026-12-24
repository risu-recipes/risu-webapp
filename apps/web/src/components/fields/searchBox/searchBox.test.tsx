import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchFieldButton } from "../searchFieldButton/searchFieldButton";
import { SearchBox } from "./searchBox";

describe("searchBox", () => {
  it("is named by its label, which is the placeholder too unless there is one", () => {
    const { rerender } = render(<SearchBox label="Search users" value="" onChange={() => {}} />);
    expect(screen.getByRole("searchbox", { name: "Search users" }).getAttribute("placeholder")).toBe("Search users");
    rerender(<SearchBox label="Search users" placeholder="Name or email" value="" onChange={() => {}} />);
    expect(screen.getByRole("searchbox", { name: "Search users" }).getAttribute("placeholder")).toBe("Name or email");
  });

  it("hands out what is typed, and a button inside does its own job", async () => {
    const onChange = vi.fn();
    const onPress = vi.fn();
    render(
      <SearchBox label="Search" value="" onChange={onChange}>
        <SearchFieldButton aria-label="Filter" onPress={onPress} />
      </SearchBox>
    );
    await userEvent.type(screen.getByRole("searchbox"), "a");
    expect(onChange).toHaveBeenCalledWith("a");
    onChange.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });
});
