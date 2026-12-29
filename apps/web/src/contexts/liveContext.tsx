import type { LiveEventOf } from "@risu/shared/live";
import type { FC, PropsWithChildren } from "react";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reportSessionRejected } from "../api/client";
import { getUnreadCount } from "../api/notifications";
import { useInstance } from "../hooks/useInstance";
import { useLiveEvents } from "../hooks/useLiveEvents";
import { noteServerVersion } from "../utils/serverVersion";
import { useAuth } from "./authContext";

/**
 * These rise with every data change and every new connection (see `withResyncs`), so hooks that depend on one
 * reload. A number that must not rise on connecting goes into `LiveState`.
 */
interface LiveCounters {
  recipes: number;
  /** For changes where the channel cannot name the recipe: every recipe loads again */
  recipeResyncs: number;
  collections: number;
  categories: number;
  labels: number;
  /** Includes the manager's time zone; the plan loads again too */
  household: number;
  householdInvites: number;
  mealPlan: number;
  /** Changes may have been missed: the list loads again whatever its version */
  shoppingListResyncs: number;
  notifications: number;
}

export interface LiveState extends LiveCounters {
  /** By id, so one recipe's page loads again only when its own count goes up */
  changedRecipes: Record<string, number>;
  /**
   * Rises when the viewer joins or leaves a household, which reopens the connection. A reconnect must not raise
   * it, as that would empty the shopping list on screen.
   */
  membership: number;
  /** Highest announced: a list with a lower version is out of date */
  shoppingListVersion: number;
  /** Null while unknown, then loaded; kept current by notifications events */
  unreadNotifications: number | null;
  /** Recipes this device heard were deleted; null until the first one */
  deletedRecipeIds: string[] | null;
}

const initialCounters: LiveCounters = { recipes: 0, recipeResyncs: 0, collections: 0, categories: 0, labels: 0, household: 0, householdInvites: 0, mealPlan: 0, shoppingListResyncs: 0, notifications: 0 };
const initialState: LiveState = { ...initialCounters, changedRecipes: {}, membership: 0, shoppingListVersion: 0, unreadNotifications: null, deletedRecipeIds: null };
const counterKeys = Object.keys(initialCounters) as (keyof LiveCounters)[];

const LiveContext = createContext<LiveState>(initialState);

export function useLive(): LiveState {
  return use(LiveContext);
}

/** Unknown resources change nothing */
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
 * Changes sent while no connection listened are lost, so every counter rises by `hellos` (the connections so
 * far) to make all hooks reload
 */
export function withResyncs(state: LiveState, hellos: number): LiveState {
  if (hellos === 0) return state;
  const next = { ...state };
  for (const key of counterKeys) next[key] += hellos;
  return next;
}

/** Opens while the session and the instance are still loading, so data is not loaded twice. The server refuses visitors. */
export const LiveProvider: FC<PropsWithChildren> = ({ children }) => {
  const { userLoggedIn, isLoading: isAuthLoading, refresh } = useAuth();
  const { instance } = useInstance();
  const [state, setState] = useState(initialState);
  const [hellos, setHellos] = useState(0);
  const hellosRef = useRef(0);
  const restoredAtRef = useRef<string | null>(null);
  const onChanged = useCallback(
    (event: LiveEventOf<"changed">) => {
      setState((current) => applyChange(current, event.payload));
      if (event.payload.resource === "householdMembership") void refresh();
    },
    [refresh]
  );
  // Any hello but the first means the connection was lost
  const onHello = useCallback((event: LiveEventOf<"hello">) => {
    const { version, restoredAt } = event.payload;
    if (hellosRef.current === 0) {
      restoredAtRef.current = restoredAt;
    } else if (restoredAt !== restoredAtRef.current) {
      // A backup was restored: known versions and deletions are stale. Reload asks if unsaved, so only once
      restoredAtRef.current = restoredAt;
      window.location.reload();
    }
    noteServerVersion(version);
    hellosRef.current += 1;
    setHellos(hellosRef.current);
    if (hellosRef.current > 1) {
      // The unread count and the list version may be stale: a household change may have been missed, and the new
      // household's list counts from its own start
      setState((current) => ({ ...current, unreadNotifications: null, shoppingListVersion: 0 }));
      // Settings may have changed, or another person signed in in another tab
      void refresh();
    }
  }, [refresh]);
  // Topics are chosen when a connection opens, so a new membership needs a new one. A refused stream is often an
  // ended session, which the auth context checks.
  useLiveEvents({ changed: onChanged, hello: onHello }, { enabled: (userLoggedIn || isAuthLoading) && !instance?.demo, connection: state.membership, onGiveUp: reportSessionRejected });
  // Loaded at sign-in and after a reconnect; events carry it otherwise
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
