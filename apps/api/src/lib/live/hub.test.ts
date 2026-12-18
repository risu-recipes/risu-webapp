import type { LiveEvent } from "@risu/shared/live";
import { describe, expect, it } from "bun:test";
import { createMemoryLogger } from "../logging/logger";
import { createHub, maxTopicsPerConnection } from "./hub";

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
    hub.publish("household:1", "changed", { resource: "x" });
    hub.publish("user:1", "changed", { resource: "y" });
    expect(a.state.events).toHaveLength(2);
    expect(b.state.events).toHaveLength(1);
  });

  it("stops delivering after unsubscribe and forgets the connection", () => {
    const hub = createHub();
    const a = listener();
    const unsubscribe = hub.subscribe(["t"], a.subscriber);
    expect(hub.connectionCount).toBe(1);
    unsubscribe();
    hub.publish("t", "changed", { resource: "x" });
    expect(a.state.events).toHaveLength(0);
    expect(hub.connectionCount).toBe(0);
  });

  it("gives every event a new id", () => {
    const hub = createHub();
    const first = hub.publish("t", "changed", { resource: "x" });
    const second = hub.publish("t", "changed", { resource: "x" });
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
    hub.publish("t", "changed", { resource: "x" });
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
});
