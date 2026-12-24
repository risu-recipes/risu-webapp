import type { LiveEventOf } from "@risu/shared/live";
import type { FC, PropsWithChildren } from "react";
import { collectionResource, householdResources, liveResources, notificationsResource } from "@risu/shared/live";
import { mealPlanResource } from "@risu/shared/mealPlan";
import { shoppingListResource } from "@risu/shared/shopping";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { reportSessionRejected } from "../api/client";
import { getUnreadCount } from "../api/notifications";
import { useLiveEvents } from "../hooks/useLiveEvents";
import { useAuth } from "./authContext";

/**
 * What the live channel told this device so far. The counters go up with every change of the data,
 * so a hook that lists them in its dependencies loads again by itself. When a connection starts every field
 * that starts as a number goes up too (see `withResyncs`), so a field holding anything else starts as null.
 */
export interface LiveState {
  recipes: number;
  /** How often each recipe changed, by id: a page of one recipe loads again only when its own count goes up */
  changedRecipes: Record<string, number>;
  /** Goes up when the channel cannot say which recipe changed (no id, or changes may have been missed): every recipe loads again */
  recipeResyncs: number;
  /** The viewer's own or saved collections, or the recipes in one, changed */
  collections: number;
  categories: number;
  labels: number;
  /** Settings, roles or members of the household, or its manager's time zone, changed: it and the plan load again */
  household: number;
  /** The viewer joined or left a household; the connection is opened again for the new topics */
  membership: number;
  /** The invites this user received changed */
  householdInvites: number;
  mealPlan: number;
  /** Highest shopping list version announced; a list with a lower version is out of date */
  shoppingListVersion: number;
  /** Counts the changes of the notifications, so the list loads again */
  notifications: number;
  /** How many notifications are unread: loaded when unknown, then taken from each notifications event; null while unknown */
  unreadNotifications: number | null;
  /** Recipes this device heard were deleted; null until one was */
  deletedRecipeIds: string[] | null;
}

const initialState: LiveState = { recipes: 0, changedRecipes: {}, recipeResyncs: 0, collections: 0, categories: 0, labels: 0, household: 0, membership: 0, householdInvites: 0, mealPlan: 0, shoppingListVersion: 0, notifications: 0, unreadNotifications: null, deletedRecipeIds: null };

const LiveContext = createContext<LiveState>(initialState);

export function useLive(): LiveState {
  return useContext(LiveContext);
}

/** The next state after a `changed` event; unknown resources change nothing */
export function applyChange(state: LiveState, { resource, id, version, unread, deleted }: LiveEventOf<"changed">["payload"]): LiveState {
  switch (resource) {
    case "recipe":
      return {
        ...state,
        recipes: state.recipes + 1,
        changedRecipes: id ? { ...state.changedRecipes, [id]: (state.changedRecipes[id] ?? 0) + 1 } : state.changedRecipes,
        recipeResyncs: id ? state.recipeResyncs : state.recipeResyncs + 1,
        deletedRecipeIds: deleted && id ? [...(state.deletedRecipeIds ?? []), id] : state.deletedRecipeIds,
      };
    case collectionResource:
      return { ...state, collections: state.collections + 1 };
    case liveResources.categories:
      return { ...state, categories: state.categories + 1 };
    case liveResources.labels:
      return { ...state, labels: state.labels + 1 };
    case householdResources.household:
      return { ...state, household: state.household + 1, mealPlan: state.mealPlan + 1 };
    case householdResources.membership:
      // A new household has another list, whose versions are not comparable with the old one's
      return { ...state, household: state.household + 1, mealPlan: state.mealPlan + 1, membership: state.membership + 1, shoppingListVersion: 0 };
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
 * The state with every counter raised by `hellos`, the number of connections so far, so every hook keyed on
 * one loads again. Changes sent while no connection listened are lost: after a reconnect those of the time
 * it was down, on the first connection those between the first loads and the moment it started to listen.
 * `membership` goes up from the second connection on only: it also makes the shopping list start over with
 * nothing on screen, and the first connection was opened for the household the first loads used.
 */
export function withResyncs(state: LiveState, hellos: number): LiveState {
  if (hellos === 0) return state;
  const next: Record<string, unknown> = { ...state };
  for (const [key, start] of Object.entries(initialState)) {
    if (typeof start !== "number") continue;
    const raise = key === "membership" ? hellos - 1 : hellos;
    next[key] = (next[key] as number) + raise;
  }
  return next as unknown as LiveState;
}

/** Listens to the live channel once, while someone is signed in */
export const LiveProvider: FC<PropsWithChildren> = ({ children }) => {
  const { userLoggedIn, refresh } = useAuth();
  const [state, setState] = useState(initialState);
  const [hellos, setHellos] = useState(0);
  const hellosRef = useRef(0);
  const onChanged = useCallback(
    (event: LiveEventOf<"changed">) => {
      setState((current) => applyChange(current, event.payload));
      if (event.payload.resource === householdResources.membership) void refresh();
    },
    [refresh]
  );
  // Every connection starts with a hello; any but the first one means the connection was lost
  const onHello = useCallback(() => {
    hellosRef.current += 1;
    setHellos(hellosRef.current);
    if (hellosRef.current > 1) {
      // Notifications may have come while the connection was down, so the last count is not to be trusted
      setState((current) => ({ ...current, unreadNotifications: null }));
    }
  }, []);
  // The topics of a connection are chosen when it opens, so joining or leaving a household needs a new connection
  // A refused stream is often an ended session (logged out everywhere, suspended), which the auth context checks
  useLiveEvents({ changed: onChanged, hello: onHello }, { enabled: userLoggedIn, connection: state.membership, onGiveUp: reportSessionRejected });
  // Loaded once here for every badge, at sign-in and after a reconnect; events carry the count otherwise
  const isUnreadUnknown = userLoggedIn && state.unreadNotifications === null;
  useEffect(() => {
    if (!isUnreadUnknown) return;
    getUnreadCount()
      // A count from an event that came meanwhile is newer
      .then((count) => setState((current) => (current.unreadNotifications === null ? { ...current, unreadNotifications: count } : current)))
      .catch(console.error);
  }, [isUnreadUnknown, hellos]);
  const value = useMemo(() => withResyncs(state, hellos), [state, hellos]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
};
