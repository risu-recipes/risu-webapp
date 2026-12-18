import type { LiveEventOf } from "@risu/shared/live";
import type { FC, PropsWithChildren } from "react";
import { householdResources, liveResources, notificationsResource } from "@risu/shared/live";
import { mealPlanResource } from "@risu/shared/mealPlan";
import { shoppingListResource } from "@risu/shared/shopping";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useLiveEvents } from "../hooks/useLiveEvents";
import { useAuth } from "./authContext";

/**
 * What the live channel told this device so far. The counters go up with every change of the data,
 * so a hook that lists them in its dependencies loads again by itself. After a reconnect every field
 * that starts as a number goes up too (see `withResyncs`), so a field holding anything else starts as null.
 */
export interface LiveState {
  recipes: number;
  categories: number;
  labels: number;
  /** Membership or settings of the household changed; the connection is opened again for the new topics */
  household: number;
  /** The invites this user received changed */
  householdInvites: number;
  mealPlan: number;
  /** Highest shopping list version announced; a list with a lower version is out of date */
  shoppingListVersion: number;
  /** Counts the changes of the notifications, so the list loads again */
  notifications: number;
  /** The unread count of the latest notifications event; null until one came */
  unreadNotifications: number | null;
  /** Recipes this device heard were deleted; null until one was */
  deletedRecipeIds: string[] | null;
}

const initialState: LiveState = { recipes: 0, categories: 0, labels: 0, household: 0, householdInvites: 0, mealPlan: 0, shoppingListVersion: 0, notifications: 0, unreadNotifications: null, deletedRecipeIds: null };

const LiveContext = createContext<LiveState>(initialState);

export function useLive(): LiveState {
  return useContext(LiveContext);
}

/** The next state after a `changed` event; unknown resources change nothing */
export function applyChange(state: LiveState, { resource, id, version, unread, deleted }: LiveEventOf<"changed">["payload"]): LiveState {
  switch (resource) {
    case "recipe":
      return { ...state, recipes: state.recipes + 1, deletedRecipeIds: deleted && id ? [...(state.deletedRecipeIds ?? []), id] : state.deletedRecipeIds };
    case liveResources.categories:
      return { ...state, categories: state.categories + 1 };
    case liveResources.labels:
      return { ...state, labels: state.labels + 1 };
    case householdResources.household:
      // A new household has another list, whose versions are not comparable with the old one's
      return { ...state, household: state.household + 1, shoppingListVersion: 0 };
    case householdResources.invites:
      return { ...state, householdInvites: state.householdInvites + 1 };
    case mealPlanResource:
      return { ...state, mealPlan: state.mealPlan + 1 };
    case shoppingListResource:
      return { ...state, shoppingListVersion: Math.max(state.shoppingListVersion, version ?? 0) };
    case notificationsResource:
      return { ...state, notifications: state.notifications + 1, unreadNotifications: unread ?? state.unreadNotifications };
    default:
      return state;
  }
}

/**
 * The state with every counter raised by `resyncs`, so every hook keyed on one loads again. Changes sent
 * while the connection was down are lost, so this follows each reconnect.
 */
function withResyncs(state: LiveState, resyncs: number): LiveState {
  if (resyncs === 0) return state;
  const next: Record<string, unknown> = { ...state };
  for (const [key, start] of Object.entries(initialState)) {
    if (typeof start === "number") next[key] = (next[key] as number) + resyncs;
  }
  return next as unknown as LiveState;
}

/** Listens to the live channel once, while someone is signed in */
export const LiveProvider: FC<PropsWithChildren> = ({ children }) => {
  const { userLoggedIn, refresh } = useAuth();
  const [state, setState] = useState(initialState);
  const [resyncs, setResyncs] = useState(0);
  const hellosRef = useRef(0);
  const onChanged = useCallback(
    (event: LiveEventOf<"changed">) => {
      setState((current) => applyChange(current, event.payload));
      if (event.payload.resource === householdResources.household) void refresh();
    },
    [refresh]
  );
  // Every connection starts with a hello, so any but the first one means the connection was lost
  const onHello = useCallback(() => {
    hellosRef.current += 1;
    if (hellosRef.current > 1) {
      setResyncs((count) => count + 1);
      // Notifications may have come while the connection was down, so the last count is not to be trusted
      setState((current) => ({ ...current, unreadNotifications: null }));
    }
  }, []);
  // The topics of a connection are chosen when it opens, so a new household needs a new connection
  useLiveEvents({ changed: onChanged, hello: onHello }, { enabled: userLoggedIn, connection: state.household });
  const value = useMemo(() => withResyncs(state, resyncs), [state, resyncs]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
};
