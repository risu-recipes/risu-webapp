import type { MemberList } from "@risu/shared/peer";
import { describe, expect, it } from "bun:test";
import { acceptMemberList, nextRevision, openMemberList, signMemberList, withoutMember } from "./memberList";
import { newPeerKeys } from "./peerKeys";

const jan = newPeerKeys();
const mia = newPeerKeys();
const paul = newPeerKeys();
const member = (keys: typeof jan, name: string, day: string) => ({ key: keys.publicKey, origin: `https://${name}.example.org`, name, joinedAt: `2026-12-${day}T10:00:00.000Z` });
const list: MemberList = {
  communityId: "c1",
  name: "Family kitchen",
  revision: 3,
  admin: jan.publicKey,
  members: [member(jan, "jan", "01"), member(paul, "paul", "09"), member(mia, "mia", "05")],
};

describe("the signed member list", () => {
  it("opens only with the key that signed it", () => {
    const signed = signMemberList(jan, list);
    expect(openMemberList(signed, jan.publicKey)).toEqual(list);
    expect(openMemberList(signed, mia.publicKey)).toBeNull();
    expect(openMemberList({ ...signed, list: signed.list.replace("Family", "Fake") }, jan.publicKey)).toBeNull();
  });

  it("refuses a signed list that is not one", () => {
    const { list: _list, signature } = signMemberList(jan, list);
    expect(openMemberList({ list: "no json", signature }, jan.publicKey)).toBeNull();
    expect(openMemberList(signMemberList(jan, { ...list, admin: newPeerKeys().publicKey }), jan.publicKey)).toBeNull();
    expect(openMemberList(signMemberList(jan, { ...list, members: [list.members[0], list.members[0]] }), jan.publicKey)).toBeNull();
  });

  it("refuses a revision from the future, after which there may be no higher one", () => {
    const now = new Date("2026-12-25T12:00:00Z");
    const seconds = now.getTime() / 1000;
    const open = (revision: number) => openMemberList(signMemberList(jan, { ...list, revision }), jan.publicKey, now);
    expect(open(seconds + 60)).not.toBeNull();
    expect(open(seconds + 2 * 24 * 60 * 60)).toBeNull();
    expect(open(Number.MAX_SAFE_INTEGER)).toBeNull();
  });

  it("replaces an older list of the same community, signed by the admin it names", () => {
    const next = { ...list, revision: 4 };
    expect(acceptMemberList(list, signMemberList(jan, next))).toEqual(next);
    expect(acceptMemberList(list, signMemberList(mia, { ...next, admin: mia.publicKey }))).toBeNull();
    expect(acceptMemberList(list, signMemberList(jan, { ...next, communityId: "c2" }))).toBeNull();
    // The same or an older one could bring a removed server back
    expect(acceptMemberList(list, signMemberList(jan, list))).toBeNull();
    expect(acceptMemberList(next, signMemberList(jan, list))).toBeNull();
  });

  it("follows the new admin after the role passed on, and no longer the old one", () => {
    const passedOn = acceptMemberList(list, signMemberList(jan, { ...list, revision: 4, admin: mia.publicKey }))!;
    expect(acceptMemberList(passedOn, signMemberList(jan, { ...list, revision: 5 }))).toBeNull();
    expect(acceptMemberList(passedOn, signMemberList(mia, { ...passedOn, revision: 5 }))).not.toBeNull();
  });
});

describe("the next revision", () => {
  it("starts again from the time after a wrong clock, as nobody took that list", () => {
    const now = new Date("2026-12-25T12:00:00Z");
    const seconds = now.getTime() / 1000;
    expect(nextRevision({ revision: seconds + 3 * 24 * 60 * 60 }, now)).toBe(seconds);
    expect(nextRevision({ revision: seconds + 60 }, now)).toBe(seconds + 61);
  });

  it("is the time, so a server that went back to an old backup still gets ahead of the others", () => {
    const now = new Date("2026-12-25T12:00:00Z");
    expect(nextRevision({ revision: 3 }, now)).toBe(now.getTime() / 1000);
    expect(nextRevision({ revision: now.getTime() / 1000 }, now)).toBe(now.getTime() / 1000 + 1);
  });
});

describe("a member that leaves", () => {
  it("keeps the admin when somebody else goes", () => {
    const next = withoutMember(list, mia.publicKey)!;
    expect(next.members.map(({ name }) => name)).toEqual(["jan", "paul"]);
    expect(next).toMatchObject({ admin: jan.publicKey });
  });

  it("passes the role to the one who joined first when the admin goes", () => {
    expect(withoutMember(list, jan.publicKey)).toMatchObject({ admin: mia.publicKey });
  });

  it("leaves nothing when the last one goes", () => {
    expect(withoutMember({ ...list, members: [list.members[0]] }, jan.publicKey)).toBeNull();
  });
});
