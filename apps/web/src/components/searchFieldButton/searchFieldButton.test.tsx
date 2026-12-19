import { SearchField } from "@heroui/react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchFieldButton } from "./searchFieldButton";

describe("searchFieldButton", () => {
  it("does its own job inside a search field, without focusing or emptying the search", async () => {
    const onPress = vi.fn();
    const onChange = vi.fn();
    render(
      <SearchField aria-label="Search" defaultValue="soup" onChange={onChange}>
        <SearchField.Group>
          <SearchField.Input />
          <SearchFieldButton aria-label="Filter" onPress={onPress} />
        </SearchField.Group>
      </SearchField>
    );
    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(screen.getByRole("searchbox", { name: "Search" }));
    expect((screen.getByRole("searchbox", { name: "Search" }) as HTMLInputElement).value).toBe("soup");
  });
});
