import { buildProject, type BoardProject, type Viewer } from "./board";
import type { Db } from "./db/client";
import type { WorkspaceGitHub } from "./github/workspace";
import { activeStarts, recordResults } from "./starts";
import { listWorkspaces } from "./workspaces";

export type LoadedProject =
  | ({ ok: true; workspaceId: number; coordinatorHandle: string; branch: string } & BoardProject)
  | { ok: false; workspaceId: number; repo: string; coordinatorHandle: string; branch: string; error: string };

/**
 * Reads every connected workspace repo from GitHub and builds its part of the
 * board. One repo failing doesn't hide the others.
 */
export async function loadBoard(
  db: Db,
  gh: WorkspaceGitHub,
  viewer: Viewer,
  now: Date,
): Promise<LoadedProject[]> {
  const workspaces = await listWorkspaces(db);
  return Promise.all(
    workspaces.map(async (ws): Promise<LoadedProject> => {
      try {
        const [files, pulls, starts] = await Promise.all([
          gh.listHandoffFiles(ws.fullName, ws.defaultBranch),
          gh.listResultPulls(ws.fullName),
          activeStarts(db, ws.id, now),
        ]);
        await recordResults(db, ws.id, pulls);
        const project = buildProject({
          repo: ws.fullName,
          coordinatorId: ws.coordinatorId,
          files,
          pulls,
          starts,
          viewer,
          now,
        });
        return { ok: true, workspaceId: ws.id, coordinatorHandle: ws.coordinatorHandle, branch: ws.defaultBranch, ...project };
      } catch (err) {
        console.error(`[board] Couldn't read ${ws.fullName}:`, err);
        return {
          ok: false,
          workspaceId: ws.id,
          repo: ws.fullName,
          coordinatorHandle: ws.coordinatorHandle,
          branch: ws.defaultBranch,
          error: "Couldn't read this repo from GitHub just now.",
        };
      }
    }),
  );
}
