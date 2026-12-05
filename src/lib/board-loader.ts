import { buildProject, type BoardProject, type Start, type Viewer } from "./board";
import type { Db } from "./db/client";
import type { WorkspaceGitHub } from "./github/workspace";
import { listWorkspaces } from "./workspaces";

export type LoadedProject =
  | ({ ok: true; coordinatorHandle: string; branch: string } & BoardProject)
  | { ok: false; repo: string; coordinatorHandle: string; branch: string; error: string };

/**
 * Reads every connected workspace repo from GitHub and builds its part of the
 * board. One repo failing doesn't hide the others.
 */
export async function loadBoard(
  db: Db,
  gh: WorkspaceGitHub,
  viewer: Viewer,
  now: Date,
  starts: Start[] = [],
): Promise<LoadedProject[]> {
  const workspaces = await listWorkspaces(db);
  return Promise.all(
    workspaces.map(async (ws): Promise<LoadedProject> => {
      try {
        const [files, pulls] = await Promise.all([
          gh.listHandoffFiles(ws.fullName, ws.defaultBranch),
          gh.listResultPulls(ws.fullName),
        ]);
        const project = buildProject({
          repo: ws.fullName,
          coordinatorId: ws.coordinatorId,
          files,
          pulls,
          starts,
          viewer,
          now,
        });
        return { ok: true, coordinatorHandle: ws.coordinatorHandle, branch: ws.defaultBranch, ...project };
      } catch (err) {
        console.error(`[board] Couldn't read ${ws.fullName}:`, err);
        return {
          ok: false,
          repo: ws.fullName,
          coordinatorHandle: ws.coordinatorHandle,
          branch: ws.defaultBranch,
          error: "Couldn't read this repo from GitHub just now.",
        };
      }
    }),
  );
}
