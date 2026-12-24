import type { LiveEvent } from "@risu/shared/live";
import { describe, expect, it } from "bun:test";
import { createMemoryLogger } from "../../test/memoryLogger";
import { createHub, LiveCapacityError, maxConnectionsPerUser, maxTopicsPerConnection } from "./hub";

function listener() {
  const state = { events: [] as LiveEvent[], closed: 0 };
  return {
    state,
    subscriber: {
      onEvent: (event: LiveEvent) => state.events.push(event),
      onClose: () => {
        state.closed += 1;
      },
    },
  };
}

describe("hub", () => {
  it("delivers a published event to subscribers of the topic", () => {
    const hub = createHub();
    const a = listener();
    hub.subscribe(["household:1"], a.subscriber);
    const event = hub.publish("household:1", "changed", { resource: "shoppingList" });
    expect(a.state.events).toEqual([event]);
    expect(event).toMatchObject({ topic: "household:1", type: "changed", payload: { resource: "shoppingList" } });
  });

  it("does not deliver events of other topics", () => {
    const hub = createHub();
    const a = listener();
    const b = listener();
    hub.subscribe(["household:1"], a.subscriber);
    hub.subscribe(["household:2"], b.subscriber);
    hub.publish("household:1", "changed", { resource: "mealPlan" });
    expect(a.state.events).toHaveLength(1);
    expect(b.state.events).toHaveLength(0);
  });

  it("delivers to every subscriber and to one subscribed to several topics", () => {
    const hub = createHub();
    const a = listener();
    const b = listener();
    hub.subscribe(["user:1", "household:1"], a.subscriber);
    hub.subscribe(["household:1"], b.subscriber);
    hub.publish("household:1", "changed", { resource: "recipe" });
    hub.publish("user:1", "changed", { resource: "labels" });
    expect(a.state.events).toHaveLength(2);
    expect(b.state.events).toHaveLength(1);
  });

  it("stops delivering after unsubscribe and forgets the connection", () => {
    const hub = createHub();
    const a = listener();
    const unsubscribe = hub.subscribe(["t"], a.subscriber);
    expect(hub.connectionCount).toBe(1);
    unsubscribe();
    hub.publish("t", "changed", { resource: "recipe" });
    expect(a.state.events).toHaveLength(0);
    expect(hub.connectionCount).toBe(0);
  });

  it("gives every event a new id", () => {
    const hub = createHub();
    const first = hub.publish("t", "changed", { resource: "recipe" });
    const second = hub.publish("t", "changed", { resource: "recipe" });
    expect(first.id).not.toBe(second.id);
  });

  it("keeps delivering when one listener throws, and logs the failure", () => {
    const log = createMemoryLogger();
    const hub = createHub(log);
    const b = listener();
    hub.subscribe(["t"], {
      onEvent: () => {
        throw new Error("boom");
      },
      onClose: () => {},
    });
    hub.subscribe(["t"], b.subscriber);
    hub.publish("t", "changed", { resource: "recipe" });
    expect(b.state.events).toHaveLength(1);
    expect(log.records).toEqual([expect.objectContaining({ level: "error", area: "live", fields: expect.objectContaining({ topic: "t", error: expect.objectContaining({ message: "boom" }) }) })]);
  });

  it("refuses more topics than the cap", () => {
    const hub = createHub();
    const topics = Array.from({ length: maxTopicsPerConnection + 1 }, (_, i) => `t${i}`);
    expect(() => hub.subscribe(topics, listener().subscriber)).toThrow(RangeError);
    expect(hub.connectionCount).toBe(0);
  });

  it("closes every subscriber on close and closes late ones right away", () => {
    const hub = createHub();
    const a = listener();
    hub.subscribe(["t"], a.subscriber);
    hub.close();
    expect(a.state.closed).toBe(1);
    expect(hub.connectionCount).toBe(0);
    const late = listener();
    hub.subscribe(["t"], late.subscriber);
    expect(late.state.closed).toBe(1);
  });

  it("ends a user's connections, sessions and keys alike, and delivers nothing to them afterwards", () => {
    const hub = createHub();
    const phone = listener();
    const script = listener();
    const other = listener();
    hub.subscribe(["household:1"], { ...phone.subscriber, owner: { userId: "u1", sessionId: "s1" } });
    hub.subscribe(["household:1"], { ...script.subscriber, owner: { userId: "u1", keyId: "k1" } });
    hub.subscribe(["household:1"], { ...other.subscriber, owner: { userId: "u2", sessionId: "s2" } });
    hub.closeUser("u1");
    hub.publish("household:1", "changed", { resource: "household" });
    expect([phone.state.closed, script.state.closed, other.state.closed]).toEqual([1, 1, 0]);
    expect([phone.state.events.length, script.state.events.length, other.state.events.length]).toEqual([0, 0, 1]);
    expect(hub.connectionCount).toBe(1);
  });

  it("ends only the connections of one session or one key", () => {
    const hub = createHub();
    const phone = listener();
    const laptop = listener();
    const script = listener();
    hub.subscribe(["user:u1"], { ...phone.subscriber, owner: { userId: "u1", sessionId: "s1" } });
    hub.subscribe(["user:u1"], { ...laptop.subscriber, owner: { userId: "u1", sessionId: "s2" } });
    hub.subscribe(["user:u1"], { ...script.subscriber, owner: { userId: "u1", keyId: "k1" } });
    hub.closeSession("s1");
    expect([phone.state.closed, laptop.state.closed, script.state.closed]).toEqual([1, 0, 0]);
    hub.closeKey("k1");
    expect([phone.state.closed, laptop.state.closed, script.state.closed]).toEqual([1, 0, 1]);
    expect(hub.connectionCount).toBe(1);
  });

  describe("connection limits", () => {
    const of = (userId: string) => ({ ...listener(), owner: { userId } });
    function open(hub: ReturnType<typeof createHub>, userId: string) {
      const l = of(userId);
      hub.subscribe(["t"], { ...l.subscriber, owner: l.owner });
      return l;
    }

    it("allows 20 connections per user and ends the oldest when a 21st comes", () => {
      expect(maxConnectionsPerUser).toBe(20);
      const hub = createHub();
      const mine = Array.from({ length: 20 }, () => open(hub, "u1"));
      const other = open(hub, "u2");
      expect(hub.connectionCount).toBe(21);
      const newest = open(hub, "u1");
      expect(mine[0]!.state.closed).toBe(1);
      expect(mine.slice(1).every((l) => l.state.closed === 0)).toBe(true);
      expect(newest.state.closed).toBe(0);
      expect(other.state.closed).toBe(0);
      expect(hub.connectionCount).toBe(21);
      open(hub, "u1");
      expect(mine[1]!.state.closed).toBe(1);
    });

    it("counts sessions and keys of one user together", () => {
      const hub = createHub(undefined, { perUser: 2 });
      const a = listener();
      const b = listener();
      const c = listener();
      hub.subscribe(["t"], { ...a.subscriber, owner: { userId: "u", sessionId: "s" } });
      hub.subscribe(["t"], { ...b.subscriber, owner: { userId: "u", keyId: "k" } });
      hub.subscribe(["t"], { ...c.subscriber, owner: { userId: "u", sessionId: "s" } });
      expect([a.state.closed, b.state.closed, c.state.closed]).toEqual([1, 0, 0]);
    });

    it("refuses a connection when the server is full, but still lets a user at their limit replace their oldest", () => {
      const hub = createHub(undefined, { perUser: 2, total: 3 });
      const first = open(hub, "u1");
      open(hub, "u1");
      open(hub, "u2");
      expect(hub.isFullFor({ userId: "u3" })).toBe(true);
      expect(() => hub.subscribe(["t"], { ...listener().subscriber, owner: { userId: "u3" } })).toThrow(LiveCapacityError);
      expect(hub.connectionCount).toBe(3);
      expect(hub.isFullFor({ userId: "u1" })).toBe(false);
      open(hub, "u1");
      expect(first.state.closed).toBe(1);
      expect(hub.connectionCount).toBe(3);
    });

    it("has room again once a connection ends", () => {
      const hub = createHub(undefined, { total: 1 });
      const stop = hub.subscribe(["t"], listener().subscriber);
      expect(hub.isFullFor()).toBe(true);
      stop();
      expect(hub.isFullFor()).toBe(false);
    });
  });
});
