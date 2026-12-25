import type { LiveEventOf } from "@risu/shared/live";
import type { FC, PropsWithChildren } from "react";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reportSessionRejected } from "../api/client";
import { getUnreadCount } from "../api/notifications";
import { useLiveEvents } from "../hooks/useLiveEvents";
import { noteServerVersion } from "../utils/serverVersion";
import { useAuth } from "./authContext";

/**
 * Go up with every change of the data, and all of them with every connection (see `withResyncs`), so a hook that lists
 * one in its dependencies loads again by itself. A number that must not go up with a connection goes into `LiveState`.
 */
interface LiveCounters {
  recipes: number;
  /** Goes up when the channel cannot say which recipe changed (no id, or changes may have been missed): every recipe loads again */
  recipeResyncs: number;
  /** The viewer's own or saved collections, or the recipes in one, changed */
  collections: number;
  categories: number;
  labels: number;
  /** Settings, roles or members of the household, or its manager's time zone, changed: it and the plan load again */
  household: number;
  /** The invites this user received changed */
  householdInvites: number;
  mealPlan: number;
  /** Goes up when changes of the shopping list may have been missed: it loads again whatever its version is */
  shoppingListResyncs: number;
  /** Counts the changes of the notifications, so the list loads again */
  notifications: number;
}

/** What the live channel told this device so far */
export interface LiveState extends LiveCounters {
  /** How often each recipe changed, by id: a page of one recipe loads again only when its own count goes up */
  changedRecipes: Record<string, number>;
  /**
   * The viewer joined or left a household; the connection is opened again for the new topics. No reconnect raises it: it
   * makes the shopping list start over with nothing on screen, which must not happen each time a phone wakes up in a
   * shop. What depends on the household loads again through the counters.
   */
  membership: number;
  /** Highest shopping list version announced, to compare with: a list with a lower version is out of date */
  shoppingListVersion: number;
  /** How many notifications are unread: loaded when unknown, then taken from each notifications event; null while unknown */
  unreadNotifications: number | null;
  /** Recipes this device heard were deleted; null until one was */
  deletedRecipeIds: string[] | null;
}

const initialCounters: LiveCounters = { recipes: 0, recipeResyncs: 0, collections: 0, categories: 0, labels: 0, household: 0, householdInvites: 0, mealPlan: 0, shoppingListResyncs: 0, notifications: 0 };
const initialState: LiveState = { ...initialCounters, changedRecipes: {}, membership: 0, shoppingListVersion: 0, unreadNotifications: null, deletedRecipeIds: null };
const counterKeys = Object.keys(initialCounters) as (keyof LiveCounters)[];

const LiveContext = createContext<LiveState>(initialState);

export function useLive(): LiveState {
  return use(LiveContext);
}

/** The next state after a `changed` event; unknown resources change nothing */
export function applyChange(state: LiveState, { resource, id, version, unread, deleted, deletedIds = deleted && id ? [id] : [] }: LiveEventOf<"changed">["payload"]): LiveState {
  switch (resource) {
    case "recipe":
      return {
        ...state,
        recipes: state.recipes + 1,
        changedRecipes: id ? { ...state.changedRecipes, [id]: (state.changedRecipes[id] ?? 0) + 1 } : state.changedRecipes,
        recipeResyncs: id ? state.recipeResyncs : state.recipeResyncs + 1,
        deletedRecipeIds: deletedIds.length > 0 ? [...(state.deletedRecipeIds ?? []), ...deletedIds] : state.deletedRecipeIds,
      };
    case "collection":
      return { ...state, collections: state.collections + 1 };
    case "categories":
      return { ...state, categories: state.categories + 1 };
    case "labels":
      return { ...state, labels: state.labels + 1 };
    case "household":
      return { ...state, household: state.household + 1, mealPlan: state.mealPlan + 1 };
    case "householdMembership":
      // A new household has another list, whose versions are not comparable with the old one's
      return { ...state, household: state.household + 1, mealPlan: state.mealPlan + 1, membership: state.membership + 1, shoppingListVersion: 0 };
    case "householdInvites":
      return { ...state, householdInvites: state.householdInvites + 1 };
    case "mealPlan":
      return { ...state, mealPlan: state.mealPlan + 1 };
    case "shoppingList":
      return { ...state, shoppingListVersion: Math.max(state.shoppingListVersion, version ?? 0) };
    case "notifications":
      return { ...state, notifications: state.notifications + 1, unreadNotifications: unread ?? state.unreadNotifications };
    default:
      return state;
  }
}

/**
 * The state with every counter raised by `hellos`, the number of connections so far, so every hook keyed on
 * one loads again. Changes sent while no connection listened are lost: after a reconnect those of the time
 * it was down, on the first connection those between the first loads and the moment it started to listen.
 */
export function withResyncs(state: LiveState, hellos: number): LiveState {
  if (hellos === 0) return state;
  const next = { ...state };
  for (const key of counterKeys) next[key] += hellos;
  return next;
}

/**
 * Listens to the live channel once, while someone is signed in. It opens together with the reading of the session: when
 * the first hello comes before the pages load their data, nothing is loaded twice. The server refuses a visitor.
 */
export const LiveProvider: FC<PropsWithChildren> = ({ children }) => {
  const { userLoggedIn, isLoading: isAuthLoading, refresh } = useAuth();
  const [state, setState] = useState(initialState);
  const [hellos, setHellos] = useState(0);
  const hellosRef = useRef(0);
  /** Of the first hello, so of what this page loaded */
  const restoredAtRef = useRef<string | null>(null);
  const onChanged = useCallback(
    (event: LiveEventOf<"changed">) => {
      setState((current) => applyChange(current, event.payload));
      if (event.payload.resource === "householdMembership") void refresh();
    },
    [refresh]
  );
  // Every connection starts with a hello; any but the first one means the connection was lost
  const onHello = useCallback((event: LiveEventOf<"hello">) => {
    const { version, restoredAt } = event.payload;
    if (hellosRef.current === 0) {
      restoredAtRef.current = restoredAt;
    } else if (restoredAt !== restoredAtRef.current) {
      // A backup was restored meanwhile: the versions and deletions this page knows are of another state. Loading again
      // asks first when something is unsaved, so it is said once
      restoredAtRef.current = restoredAt;
      window.location.reload();
    }
    noteServerVersion(version);
    hellosRef.current += 1;
    setHellos(hellosRef.current);
    if (hellosRef.current > 1) {
      // Notifications may have come while the connection was down, so the last count is not to be trusted, nor the version
      // of the shopping list: a change of household may have been missed, and the new list counts from its own start
      setState((current) => ({ ...current, unreadNotifications: null, shoppingListVersion: 0 }));
      // The same goes for the account: changed settings, or another person signed in in another tab
      void refresh();
    }
  }, [refresh]);
  // The topics of a connection are chosen when it opens, so joining or leaving a household needs a new connection
  // A refused stream is often an ended session (logged out everywhere, suspended), which the auth context checks
  useLiveEvents({ changed: onChanged, hello: onHello }, { enabled: userLoggedIn || isAuthLoading, connection: state.membership, onGiveUp: reportSessionRejected });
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
  return <LiveContext value={value}>{children}</LiveContext>;
};
