import { describe, expect, it } from "vitest";
import {
  canBlock,
  canHandOverMainAdmin,
  canUnblock,
  canViewAdmin,
  hasWriteAccess,
  isAdmin,
  type Actor,
} from "@/lib/permissions";

let nextId = 1;
const person = (over: Partial<Actor> = {}): Actor => ({
  id: nextId++,
  isMainAdmin: false,
  isOrgOwner: false,
  blocked: false,
  ...over,
});

const mainAdmin = person({ isMainAdmin: true });
const owner = person({ isOrgOwner: true });
const owner2 = person({ isOrgOwner: true });
const member = person();
const member2 = person();

describe("admins", () => {
  it("are the main admin and GitHub org owners", () => {
    expect(isAdmin(mainAdmin)).toBe(true);
    expect(isAdmin(owner)).toBe(true);
    expect(isAdmin(member)).toBe(false);
  });

  it("lose admin powers while blocked", () => {
    expect(isAdmin(person({ isOrgOwner: true, blocked: true }))).toBe(false);
  });

  it("are the only ones who can open the admin screen", () => {
    expect(canViewAdmin(owner).ok).toBe(true);
    expect(canViewAdmin(member).ok).toBe(false);
  });
});

describe("blocking", () => {
  it("lets the main admin block a member", () => {
    expect(canBlock(mainAdmin, member)).toEqual({ ok: true });
  });

  it("lets an org owner block a member", () => {
    expect(canBlock(owner, member).ok).toBe(true);
  });

  it("stops members blocking anyone", () => {
    expect(canBlock(member, member2).ok).toBe(false);
  });

  it("stops anyone blocking themselves", () => {
    expect(canBlock(owner, owner).ok).toBe(false);
  });

  it("never blocks the main admin", () => {
    expect(canBlock(owner, mainAdmin).ok).toBe(false);
  });

  it("only lets the main admin block an org owner", () => {
    expect(canBlock(owner, owner2).ok).toBe(false);
    expect(canBlock(mainAdmin, owner).ok).toBe(true);
  });

  it("refuses to block someone already blocked", () => {
    expect(canBlock(mainAdmin, person({ blocked: true })).ok).toBe(false);
  });

  it("only unblocks people who are blocked", () => {
    const blocked = person({ blocked: true });
    expect(canUnblock(owner, blocked).ok).toBe(true);
    expect(canUnblock(owner, member).ok).toBe(false);
    expect(canUnblock(member, blocked).ok).toBe(false);
  });

  it("only lets the main admin unblock an org owner", () => {
    const blockedOwner = person({ isOrgOwner: true, blocked: true });
    expect(canUnblock(owner, blockedOwner).ok).toBe(false);
    expect(canUnblock(mainAdmin, blockedOwner).ok).toBe(true);
  });
});

describe("handing over the main admin role", () => {
  it("is only for the current main admin", () => {
    expect(canHandOverMainAdmin(mainAdmin, member).ok).toBe(true);
    expect(canHandOverMainAdmin(owner, member).ok).toBe(false);
  });

  it("can't go to yourself or to a blocked person", () => {
    expect(canHandOverMainAdmin(mainAdmin, mainAdmin).ok).toBe(false);
    expect(canHandOverMainAdmin(mainAdmin, person({ blocked: true })).ok).toBe(false);
  });
});

describe("workspace repo access follows GitHub", () => {
  it("counts write, maintain and admin as write access", () => {
    expect(hasWriteAccess({ permission: "write" })).toBe(true);
    expect(hasWriteAccess({ permission: "maintain" })).toBe(true);
    expect(hasWriteAccess({ permission: "admin" })).toBe(true);
    expect(hasWriteAccess({ permission: "triage" })).toBe(false);
    expect(hasWriteAccess({ permission: "read" })).toBe(false);
    expect(hasWriteAccess({ permission: "none" })).toBe(false);
  });
});
