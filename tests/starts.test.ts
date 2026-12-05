import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadBoard } from "@/lib/board-loader";
import type { Db } from "@/lib/db/client";
import { starts } from "@/lib/db/schema";
import type { ResultPull } from "@/lib/board";
import type { WorkspaceGitHub } from "@/lib/github/workspace";
import type { RepoPermission } from "@/lib/permissions";
import { runInClaudeUrl, startHandoff, StartRefused } from "@/lib/starts";
import { connectWorkspace } from "@/lib/workspaces";
import { createTestDb, insertUser } from "./helpers/db";

const text = (extra = "") =>
  `# Clean the store list\nKind: code\nEstimate: Light\n${extra}\n## Goal\ng\n## Context\nc\n## Deliverable\nd\n## Done when\n- [ ] ok\n`;

describe("runInClaudeUrl", () => {
  it("opens Claude Code on the web with the skill prompt and every repo the run needs", () => {
    expect(runInClaudeUrl({ id: "004-store", model: "haiku", repos: ["acme/site"] }, "acme/work")).toBe(
      "https://claude.ai/code?prompt=%2Fhandoff-haiku%20004-store&repositories=acme%2Fwork%2Cacme%2Fsite",
    );
  });
});

describe("startHandoff", () => {
  let db: Db;
  let reset: () => Promise<void>;
  let close: () => Promise<void>;
  beforeAll(async () => ({ db, reset, close } = await createTestDb()));
  afterAll(() => close());
  beforeEach(() => reset());

  const t0 = new Date("2026-12-05T12:00:00Z");
  const later = (h: number) => new Date(t0.getTime() + h * 3600_000);

  async function setup(opts: { files?: { id: string; text: string }[]; pulls?: ResultPull[]; perms?: Record<string, RepoPermission> } = {}) {
    const gh: WorkspaceGitHub = {
      getRepo: async (n) => ({ id: 1, fullName: n, defaultBranch: "main" }),
      permission: async (_n, login) => opts.perms?.[login] ?? "write",
      listHandoffFiles: async () => opts.files ?? [{ id: "001-a", text: text() }],
      listResultPulls: async () => opts.pulls ?? [],
    };
    const boss = await insertUser(db, { handle: "boss", isMainAdmin: true });
    await insertUser(db, { handle: "alice" });
    const bob = await insertUser(db, { handle: "bob" });
    const carol = await insertUser(db, { handle: "carol" });
    const ws = await connectWorkspace(db, gh, boss.id, "acme/work", "alice");
    return { gh, ws, bob, carol };
  }

  it("records the start and returns the Run in Claude link", async () => {
    const { gh, ws, bob } = await setup();
    const url = await startHandoff(db, gh, bob.id, ws.id, "001-a", t0);
    expect(url).toBe("https://claude.ai/code?prompt=%2Fhandoff%20001-a&repositories=acme%2Fwork");
    const rows = await db.select().from(starts);
    expect(rows).toMatchObject([{ handoffId: "001-a", userId: bob.id, estimate: "Light", model: "sonnet", startedAt: t0 }]);
  });

  it("hides the hand-off from a second person, and gives it back after 24 hours", async () => {
    const { gh, ws, bob, carol } = await setup();
    await startHandoff(db, gh, bob.id, ws.id, "001-a", t0);
    await expect(startHandoff(db, gh, carol.id, ws.id, "001-a", later(1))).rejects.toThrow(StartRefused);
    const board = await loadBoard(db, gh, { id: carol.id, isAdmin: false }, later(1));
    expect(board[0].ok && board[0].handoffs).toEqual([]);
    await startHandoff(db, gh, carol.id, ws.id, "001-a", later(25));
  });

  it("lets the starter open the link again without a second start", async () => {
    const { gh, ws, bob } = await setup();
    await startHandoff(db, gh, bob.id, ws.id, "001-a", t0);
    await startHandoff(db, gh, bob.id, ws.id, "001-a", later(2));
    expect(await db.select().from(starts)).toHaveLength(1);
  });

  it("refuses hand-offs that are waiting, returned or missing", async () => {
    const files = [{ id: "001-a", text: text() }, { id: "002-b", text: text("After: 001-a") }];
    const pulls: ResultPull[] = [
      { number: 3, handoffId: "001-a", state: "open", merged: false, url: "u", createdAt: t0 },
    ];
    const { gh, ws, bob } = await setup({ files, pulls });
    await expect(startHandoff(db, gh, bob.id, ws.id, "002-b", t0)).rejects.toThrow(/waiting/);
    await expect(startHandoff(db, gh, bob.id, ws.id, "001-a", t0)).rejects.toThrow(/result is already in/);
    await expect(startHandoff(db, gh, bob.id, ws.id, "009-z", t0)).rejects.toThrow(/isn't on the board/);
  });

  it("needs write access to the workspace repo, to push the result", async () => {
    const { gh, ws, bob } = await setup({ perms: { bob: "read" } });
    await expect(startHandoff(db, gh, bob.id, ws.id, "001-a", t0)).rejects.toThrow(/write access/);
  });

  it("notes when a started run's result PR first shows up", async () => {
    const { gh, ws, bob } = await setup();
    await startHandoff(db, gh, bob.id, ws.id, "001-a", t0);
    const pr: ResultPull = { number: 4, handoffId: "001-a", state: "open", merged: false, url: "u", createdAt: later(0.5) };
    const withPr: WorkspaceGitHub = { ...gh, listResultPulls: async () => [pr] };
    await loadBoard(db, withPr, { id: bob.id, isAdmin: false }, later(1));
    const [row] = await db.select().from(starts);
    expect(row.resultAt).toEqual(later(0.5));
  });
});
