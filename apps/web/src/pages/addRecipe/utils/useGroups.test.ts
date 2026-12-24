import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { atLeastOne, useGroups } from "./useGroups";

interface Group {
  name: string;
  lines: string[];
}

const newGroup = (): Group => ({ name: "", lines: [] });
const isEmpty = (group: Group) => group.lines.length === 0;

const render = (initial: Group[]) =>
  renderHook(() => {
    const [groups, setGroups] = useState(initial);
    return { groups, ...useGroups(groups, setGroups, newGroup, isEmpty) };
  });

describe("useGroups", () => {
  it("offers nothing but a name for a single empty group", () => {
    const { result } = render([newGroup()]);
    expect(result.current.adding.addAnother).toBeNull();
    act(() => result.current.adding.nameOnly!());
    expect(result.current.naming).toBe(0);
  });

  it("offers a name or another group for a single one with lines", () => {
    const { result } = render([{ name: "", lines: ["Flour"] }]);
    expect(result.current.adding.nameOnly).not.toBeNull();
    act(() => result.current.adding.addAnother!());
    expect(result.current.groups).toEqual([{ name: "", lines: ["Flour"] }, newGroup()]);
    // Its name field is open, ready to type
    expect(result.current.naming).toBe(1);
  });

  it("only adds groups once the first has a name, even an empty one", () => {
    const { result } = render([{ name: "Dough", lines: [] }]);
    expect(result.current.adding.nameOnly).toBeNull();
    expect(result.current.adding.addAnother).not.toBeNull();
  });

  it("takes a name of spaces for none", () => {
    expect(render([{ name: "  ", lines: [] }]).result.current.adding.addAnother).toBeNull();
  });

  it("keeps its handlers, so an unchanged group is not drawn again", () => {
    const { result } = render([{ name: "Dough", lines: [] }]);
    const { editing } = result.current;
    act(() => editing.setNaming(0));
    act(() => editing.update(0, (group) => ({ ...group, name: "Base" })));
    expect(result.current.groups[0]!.name).toBe("Base");
    expect(result.current.editing).toBe(editing);
  });
});

describe("atLeastOne", () => {
  it("gives a recipe without groups an empty one to add to", () => {
    const empty = [newGroup()];
    expect(atLeastOne([], empty)).toBe(empty);
    const groups = [{ name: "Dough", lines: [] }];
    expect(atLeastOne(groups, empty)).toBe(groups);
  });
});
