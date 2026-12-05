import type { ResultPull } from "../board";
import type { RepoPermission } from "../permissions";

export type GitHubRepo = { id: number; fullName: string; defaultBranch: string };

/** The GitHub calls the board and the admin page need. The real one is in app.ts; tests use a fake. */
export interface WorkspaceGitHub {
  /** A repo the App can see, by owner/repo, or null. */
  getRepo(fullName: string): Promise<GitHubRepo | null>;
  /** A person's permission on a repo, fresh from GitHub. */
  permission(fullName: string, login: string): Promise<RepoPermission>;
  /** Every handoffs/<id>/HANDOFF.md on a branch. */
  listHandoffFiles(fullName: string, ref: string): Promise<{ id: string; text: string }[]>;
  /** Pull requests whose body starts with "Hand-off: <id>", open and closed. */
  listResultPulls(fullName: string): Promise<ResultPull[]>;
}

/** The path of a hand-off file, or null for anything else in the tree. */
export function handoffIdFromPath(path: string): string | null {
  const match = /^handoffs\/([a-z0-9][a-z0-9-]*)\/HANDOFF\.md$/.exec(path);
  return match ? match[1] : null;
}
