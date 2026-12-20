import type { RenderHookOptions, RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { render, renderHook } from "@testing-library/react";
import { createContext, use } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";

interface ProviderOptions {
  /** The address the app is at; `/` when not given */
  route?: string;
  /** The route pattern the component sits at, for `useParams`; matches everything when not given */
  path?: string;
  /** Other routes (by pattern) so a navigation has somewhere to go; each shows its text */
  otherRoutes?: Record<string, string>;
}

function routerFor(element: ReactNode, { route = "/", path = "*", otherRoutes = {} }: ProviderOptions) {
  // A data router: components such as the editor hold navigation back while there are unsaved changes, which needs one
  return createMemoryRouter(
    [{ path, element }, ...Object.entries(otherRoutes).map(([pattern, text]) => ({ path: pattern, element: <p>{text}</p> }))],
    { initialEntries: [route] }
  );
}

/**
 * Renders what a page needs around it: a data router (and the English texts, which setupTests turns on).
 * Test the page with its real hooks and mock only `api/*`. Returns the router, whose `state.location` tells where a navigation went.
 */
export function renderWithProviders(ui: ReactElement, { route, path, otherRoutes, ...options }: ProviderOptions & Omit<RenderOptions, "wrapper"> = {}) {
  const router = routerFor(ui, { route, path, otherRoutes });
  return { router, ...render(<RouterProvider router={router} />, options) };
}

const HookSlotContext = createContext<ReactNode>(null);
const Slot = () => use(HookSlotContext);

/** The hook version: the hook runs inside the same router. Navigations show in `router.state.location` */
export function renderHookWithProviders<Result, Props>(hook: (props: Props) => Result, { route, path, otherRoutes, ...options }: ProviderOptions & Omit<RenderHookOptions<Props>, "wrapper"> = {}) {
  // The router sits outside the wrapper, which renders again with the hook; a router made there would start over each time
  let router!: ReturnType<typeof routerFor>;
  const wrapper = ({ children }: { children: ReactNode }) => {
    router ??= routerFor(<Slot />, { route, path, otherRoutes });
    return <HookSlotContext value={children}><RouterProvider router={router} /></HookSlotContext>;
  };
  const view = renderHook(hook, { ...options, wrapper });
  return { router, ...view };
}
