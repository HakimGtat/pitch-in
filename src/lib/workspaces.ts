import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getUser, PermissionError } from "./admin";
import { writeAudit } from "./audit";
import type { Db } from "./db/client";
import { users, workspaceRepos, type WorkspaceRepo } from "./db/schema";
import type { WorkspaceGitHub } from "./github/workspace";
import { hasWriteAccess, isAdmin } from "./permissions";

export type WorkspaceWithCoordinator = WorkspaceRepo & { coordinatorHandle: string };

export async function listWorkspaces(db: Db): Promise<WorkspaceWithCoordinator[]> {
  const rows = await db
    .select({ ws: workspaceRepos, coordinatorHandle: users.handle })
    .from(workspaceRepos)
    .innerJoin(users, eq(users.id, workspaceRepos.coordinatorId))
    .where(isNull(workspaceRepos.removedAt))
    .orderBy(asc(workspaceRepos.fullName));
  return rows.map((r) => ({ ...r.ws, coordinatorHandle: r.coordinatorHandle }));
}

/**
 * An admin connects a repo and names its coordinator. The coordinator must
 * have signed in, and must have write access on GitHub, since they commit the
 * hand-offs. The App has to be able to see the repo to read it.
 */
export async function connectWorkspace(
  db: Db,
  gh: WorkspaceGitHub,
  actorId: number,
  fullNameInput: string,
  coordinatorInput: string,
  now: Date = new Date(),
): Promise<WorkspaceRepo> {
  const actor = await getUser(db, actorId);
  if (!isAdmin(actor)) throw new PermissionError("Only admins can connect workspace repos.");

  const fullName = fullNameInput.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/+$/, "");
  const handle = coordinatorInput.trim().replace(/^@/, "");
  const repo = await gh.getRepo(fullName);
  if (!repo) {
    throw new PermissionError(
      `Pitch In can't see ${fullName}. Check the name, and that the Pitch In GitHub App is installed on it.`,
    );
  }

  const [coordinator] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.handle}) = ${handle.toLowerCase()}`);
  if (!coordinator || coordinator.blocked) {
    throw new PermissionError(`@${handle} hasn't signed in to Pitch In yet. Ask them to sign in once, then try again.`);
  }
  if (!hasWriteAccess({ permission: await gh.permission(repo.fullName, coordinator.handle) })) {
    throw new PermissionError(`@${coordinator.handle} needs write access to ${repo.fullName} on GitHub to post hand-offs.`);
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: workspaceRepos.id })
      .from(workspaceRepos)
      .where(and(eq(workspaceRepos.githubRepoId, repo.id), isNull(workspaceRepos.removedAt)));
    if (existing) throw new PermissionError(`${repo.fullName} is already connected.`);
    const [row] = await tx
      .insert(workspaceRepos)
      .values({
        githubRepoId: repo.id,
        fullName: repo.fullName,
        defaultBranch: repo.defaultBranch,
        coordinatorId: coordinator.id,
        connectedById: actor.id,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    await writeAudit(tx, {
      actorId: actor.id,
      action: "workspace.connected",
      target: repo.fullName,
      details: { coordinator: coordinator.handle },
    });
    return row;
  });
}

export async function removeWorkspace(db: Db, actorId: number, workspaceId: number, now: Date = new Date()): Promise<void> {
  const actor = await getUser(db, actorId);
  if (!isAdmin(actor)) throw new PermissionError("Only admins can remove workspace repos.");
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(workspaceRepos)
      .set({ removedAt: now, updatedAt: now })
      .where(and(eq(workspaceRepos.id, workspaceId), isNull(workspaceRepos.removedAt)))
      .returning();
    if (!row) throw new PermissionError("That workspace repo isn't connected.");
    await writeAudit(tx, { actorId: actor.id, action: "workspace.removed", target: row.fullName });
  });
}
