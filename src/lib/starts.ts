import { and, desc, eq, gt, isNull, lte } from "drizzle-orm";
import { buildProject, START_HOURS, type ResultPull, type Start } from "./board";
import type { Db } from "./db/client";
import { starts, users, workspaceRepos } from "./db/schema";
import type { WorkspaceGitHub } from "./github/workspace";
import { runPrompt, type Handoff } from "./handoff";
import { hasWriteAccess, isAdmin } from "./permissions";

/** Thrown when someone can't start a hand-off. The message is safe to show. */
export class StartRefused extends Error {}

// Spaces as %20, not "+": the encoding the earlier Start in Claude links proved.
const enc = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

/** Claude Code on the web with the skill prompt filled in and every repo the run needs selected. */
export function runInClaudeUrl(handoff: Pick<Handoff, "id" | "model" | "repos">, workspace: string): string {
  const repos = [workspace, ...handoff.repos.filter((r) => r.toLowerCase() !== workspace.toLowerCase())];
  return `https://claude.ai/code?prompt=${enc(runPrompt(handoff))}&repositories=${enc(repos.join(","))}`;
}

/** Starts that still count (under 24 hours old) for one workspace repo, with the starter's handle. */
export async function activeStarts(db: Db, workspaceRepoId: number, now: Date): Promise<Start[]> {
  const rows = await db
    .select({ handoffId: starts.handoffId, userId: starts.userId, handle: users.handle, startedAt: starts.startedAt })
    .from(starts)
    .innerJoin(users, eq(users.id, starts.userId))
    .where(
      and(
        eq(starts.workspaceRepoId, workspaceRepoId),
        gt(starts.startedAt, new Date(now.getTime() - START_HOURS * 3600_000)),
      ),
    )
    .orderBy(desc(starts.startedAt));
  return rows;
}

/** Notes when each started run's result PR first appeared, so estimates can be checked against real run times. */
export async function recordResults(db: Db, workspaceRepoId: number, pulls: ResultPull[]): Promise<void> {
  const byHandoff = new Map<string, Date>();
  for (const p of pulls) {
    const seen = byHandoff.get(p.handoffId);
    if (!seen || p.createdAt < seen) byHandoff.set(p.handoffId, p.createdAt);
  }
  for (const [handoffId, at] of byHandoff) {
    await db
      .update(starts)
      .set({ resultAt: at })
      .where(
        and(
          eq(starts.workspaceRepoId, workspaceRepoId),
          eq(starts.handoffId, handoffId),
          isNull(starts.resultAt),
          // Only runs that started before this PR was opened.
          lte(starts.startedAt, at),
        ),
      );
  }
}

const REFUSALS = {
  waiting: "This hand-off is waiting for an earlier one to come back. Pick another for now.",
  started: "Someone else has just started this hand-off. Pick another one.",
  returned: "This hand-off's result is already in.",
  done: "This hand-off is done.",
} as const;

/**
 * Run in Claude: checks the hand-off is open (or already started by this
 * person), records the start, and returns the link. The site never starts a
 * run itself; the person presses Enter in their own Claude.
 */
export async function startHandoff(
  db: Db,
  gh: WorkspaceGitHub,
  userId: number,
  workspaceRepoId: number,
  handoffId: string,
  now: Date = new Date(),
): Promise<string> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.blocked) throw new StartRefused("Your Pitch In access is turned off.");
  const [ws] = await db
    .select()
    .from(workspaceRepos)
    .where(and(eq(workspaceRepos.id, workspaceRepoId), isNull(workspaceRepos.removedAt)));
  if (!ws) throw new StartRefused("That project isn't on the board any more.");

  if (!hasWriteAccess({ permission: await gh.permission(ws.fullName, user.handle) })) {
    throw new StartRefused(
      `Your Claude needs write access to ${ws.fullName} on GitHub to send the result back. Ask an admin to add you to the team.`,
    );
  }

  const [files, pulls] = await Promise.all([gh.listHandoffFiles(ws.fullName, ws.defaultBranch), gh.listResultPulls(ws.fullName)]);

  return db.transaction(async (tx) => {
    // One start at a time per workspace, so two clicks can't both win.
    await tx.select({ id: workspaceRepos.id }).from(workspaceRepos).where(eq(workspaceRepos.id, ws.id)).for("update");
    const current = await activeStarts(tx, ws.id, now);
    const project = buildProject({
      repo: ws.fullName,
      coordinatorId: ws.coordinatorId,
      files,
      pulls,
      starts: current,
      viewer: { id: user.id, isAdmin: isAdmin(user) },
      now,
    });
    const item = project.handoffs.find((h) => h.handoff.id === handoffId);
    if (!item) {
      const hidden = current.some((s) => s.handoffId === handoffId);
      throw new StartRefused(hidden ? REFUSALS.started : "That hand-off isn't on the board.");
    }
    const mine = item.status === "started" && item.start?.userId === user.id;
    if (item.status !== "open" && !mine) {
      throw new StartRefused(REFUSALS[item.status as keyof typeof REFUSALS]);
    }
    if (!mine) {
      await tx.insert(starts).values({
        workspaceRepoId: ws.id,
        handoffId,
        userId: user.id,
        estimate: item.handoff.estimate,
        model: item.handoff.model,
        startedAt: now,
      });
    }
    return runInClaudeUrl(item.handoff, ws.fullName);
  });
}
