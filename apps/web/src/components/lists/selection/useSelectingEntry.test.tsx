import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import { useSelectingEntry } from "./useSelectingEntry";

it("leaves a newer selection alone when an older one is ended late", () => {
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;
  const { result } = renderHook(() => useSelectingEntry(true), { wrapper });
  const start = () => act(() => void result.current.start());
  start();
  const { id: first, end: endFirst } = result.current;
  act(endFirst);
  expect(result.current.id).toBeUndefined();
  start();
  const { id: second } = result.current;
  expect(second).not.toBe(first);
  act(endFirst);
  expect(result.current.id).toBe(second);
  act(() => result.current.end());
  expect(result.current.id).toBeUndefined();
});
