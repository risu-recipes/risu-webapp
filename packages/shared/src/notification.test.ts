import { notificationListQuerySchema, notificationPreferencesPatchSchema } from "./notification";

describe("notificationListQuerySchema", () => {
  it("defaults to all notifications, first page", () => {
    expect(notificationListQuerySchema.parse({})).toEqual({ unread: false, page: 1, pageSize: 25 });
  });

  it("reads the unread filter", () => {
    expect(notificationListQuerySchema.parse({ unread: "true" }).unread).toBe(true);
    expect(notificationListQuerySchema.safeParse({ unread: "yes" }).success).toBe(false);
  });
});

describe("notificationPreferencesPatchSchema", () => {
  it("takes known kinds with either channel", () => {
    expect(notificationPreferencesPatchSchema.safeParse({ kinds: { public_request: { email: true } } }).success).toBe(true);
  });

  it("rejects unknown kinds, unknown channels and empty patches", () => {
    expect(notificationPreferencesPatchSchema.safeParse({ kinds: { gossip: { email: true } } }).success).toBe(false);
    expect(notificationPreferencesPatchSchema.safeParse({ kinds: { public_request: { sms: true } } }).success).toBe(false);
    expect(notificationPreferencesPatchSchema.safeParse({ kinds: {} }).success).toBe(false);
  });
});
