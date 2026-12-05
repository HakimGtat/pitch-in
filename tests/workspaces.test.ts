import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PermissionError } from "@/lib/admin";
import type { Db } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";
import { handoffIdFromPath, type GitHubRepo, type WorkspaceGitHub } from "@/lib/github/workspace";
import type { RepoPermission } from "@/lib/permissions";
import { loadBoard } from "@/lib/board-loader";
import { connectWorkspace, listWorkspaces, removeWorkspace } from "@/lib/workspaces";
import { createTestDb, insertUser } from "./helpers/db";

function fakeGitHub(repos: GitHubRepo[], perms: Record<string, Record<string, RepoPermission>>): WorkspaceGitHub {
  return {
    getRepo: async (fullName) => repos.find((r) => r.fullName.toLowerCase() === fullName.toLowerCase()) ?? null,
    permission: async (fullName, login) => perms[fullName]?.[login] ?? "none",
    listHandoffFiles: async () => [],
    listResultPulls: async () => [],
  };
}

const work: GitHubRepo = { id: 100, fullName: "acme/work", defaultBranch: "main" };

describe("handoffIdFromPath", () => {
  it("finds hand-off files and nothing else", () => {
    expect(handoffIdFromPath("handoffs/004-store/HANDOFF.md")).toBe("004-store");
    expect(handoffIdFromPath("handoffs/004-store/RESULT.md")).toBeNull();
    expect(handoffIdFromPath("handoffs/004-store/checks/HANDOFF.md")).toBeNull();
    expect(handoffIdFromPath("docs/HANDOFF.md")).toBeNull();
  });
});

describe("workspace repos", () => {
  let db: Db;
  let reset: () => Promise<void>;
  let close: () => Promise<void>;
  beforeAll(async () => ({ db, reset, close } = await createTestDb()));
  afterAll(() => close());
  beforeEach(() => reset());

  const gh = fakeGitHub([work], { "acme/work": { alice: "write", bob: "read" } });

  it("are connected by an admin, with a coordinator who has write access", async () => {
    const boss = await insertUser(db, { handle: "boss", isMainAdmin: true });
    const alice = await insertUser(db, { handle: "alice" });
    await connectWorkspace(db, gh, boss.id, "Acme/Work", "@alice");
    const [ws] = await listWorkspaces(db);
    expect(ws).toMatchObject({ fullName: "acme/work", githubRepoId: 100, defaultBranch: "main", coordinatorId: alice.id });
    const [entry] = await db.select().from(auditLog);
    expect(entry).toMatchObject({ actorId: boss.id, action: "workspace.connected", target: "acme/work" });
  });

  it("refuse non-admins, unknown repos, coordinators without write access, and repeats", async () => {
    const boss = await insertUser(db, { handle: "boss", isMainAdmin: true });
    const alice = await insertUser(db, { handle: "alice" });
    await insertUser(db, { handle: "bob" });
    await expect(connectWorkspace(db, gh, alice.id, "acme/work", "alice")).rejects.toThrow(/admins/);
    await expect(connectWorkspace(db, gh, boss.id, "acme/nope", "alice")).rejects.toThrow(/can't see/);
    await expect(connectWorkspace(db, gh, boss.id, "acme/work", "carol")).rejects.toThrow(/signed in/);
    await expect(connectWorkspace(db, gh, boss.id, "acme/work", "bob")).rejects.toThrow(/write access/);
    await connectWorkspace(db, gh, boss.id, "acme/work", "alice");
    await expect(connectWorkspace(db, gh, boss.id, "acme/work", "alice")).rejects.toThrow(PermissionError);
  });

  it("can be removed and connected again", async () => {
    const boss = await insertUser(db, { handle: "boss", isMainAdmin: true });
    await insertUser(db, { handle: "alice" });
    await connectWorkspace(db, gh, boss.id, "acme/work", "alice");
    const [ws] = await listWorkspaces(db);
    await removeWorkspace(db, boss.id, ws.id);
    expect(await listWorkspaces(db)).toHaveLength(0);
    await connectWorkspace(db, gh, boss.id, "acme/work", "alice");
    expect(await listWorkspaces(db)).toHaveLength(1);
  });
});

describe("loadBoard", () => {
  let db: Db;
  let reset: () => Promise<void>;
  let close: () => Promise<void>;
  beforeAll(async () => ({ db, reset, close } = await createTestDb()));
  afterAll(() => close());
  beforeEach(() => reset());

  const text = `# Write the about page\nKind: website\nEstimate: Medium\n\n## Goal\ng\n## Context\nc\n## Deliverable\nd\n## Done when\n- [ ] ok\n`;

  it("reads each workspace repo and keeps going when one fails", async () => {
    const other: GitHubRepo = { id: 200, fullName: "acme/broken", defaultBranch: "main" };
    const gh: WorkspaceGitHub = {
      ...fakeGitHub([work, other], { "acme/work": { alice: "write" }, "acme/broken": { alice: "write" } }),
      listHandoffFiles: async (fullName) => {
        if (fullName === "acme/broken") throw new Error("boom");
        return [{ id: "001-about", text }];
      },
    };
    const boss = await insertUser(db, { handle: "boss", isMainAdmin: true });
    await insertUser(db, { handle: "alice" });
    await connectWorkspace(db, gh, boss.id, "acme/work", "alice");
    await connectWorkspace(db, gh, boss.id, "acme/broken", "alice");

    const board = await loadBoard(db, gh, { id: 99, isAdmin: false }, new Date());
    expect(board.map((p) => [p.repo, p.ok])).toEqual([
      ["acme/broken", false],
      ["acme/work", true],
    ]);
    const work0 = board[1];
    expect(work0.ok && work0.handoffs.map((h) => [h.handoff.id, h.status])).toEqual([["001-about", "open"]]);
  });
});
