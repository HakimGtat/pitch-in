// What the board shows for one workspace repo. Pure: the page fetches the
// hand-off files, result PRs and starts, and this works out each hand-off's
// status and who may see it. Status is computed on read; nothing expires by job.

import { parseHandoff, type Handoff } from "./handoff";

/** How long a started hand-off stays hidden from others without a result PR. */
export const START_HOURS = 24;

export type HandoffStatus = "open" | "waiting" | "started" | "returned" | "done";

/** A pull request on the workspace repo that reports a hand-off's result. */
export type ResultPull = {
  number: number;
  handoffId: string;
  state: "open" | "closed";
  merged: boolean;
  url: string;
  createdAt: Date;
};

/** Someone pressed Run in Claude on a hand-off. */
export type Start = {
  handoffId: string;
  userId: number;
  handle: string;
  startedAt: Date;
};

export type Viewer = { id: number; isAdmin: boolean };

export type BoardHandoff = {
  handoff: Handoff;
  status: HandoffStatus;
  /** The latest result PR, when there is one. */
  pull: ResultPull | null;
  /** The current start, while it still counts. */
  start: Start | null;
};

export type BoardProject = {
  repo: string;
  handoffs: BoardHandoff[];
  /** Hand-offs that don't parse. Only the coordinator and admins get these. */
  problems: { id: string; problems: string[] }[];
};

/** The hand-off id from a PR body whose first line is "Hand-off: <id>". */
export function readResultPull(body: string | null | undefined): string | null {
  const first = (body ?? "").replace(/\r\n/g, "\n").split("\n")[0];
  const match = /^\s*hand-?off\s*:\s*([a-z0-9][a-z0-9-]*)\s*$/i.exec(first);
  return match ? match[1] : null;
}

const isExample = (id: string) => id.startsWith("000-");

export function buildProject(input: {
  repo: string;
  coordinatorId: number;
  files: { id: string; text: string }[];
  pulls: ResultPull[];
  starts: Start[];
  viewer: Viewer;
  now: Date;
}): BoardProject {
  const { viewer, now } = input;
  const privileged = viewer.isAdmin || viewer.id === input.coordinatorId;

  const parsed: Handoff[] = [];
  const problems: BoardProject["problems"] = [];
  for (const file of input.files) {
    if (isExample(file.id)) continue;
    const result = parseHandoff(file.id, file.text);
    if (result.ok) parsed.push(result.handoff);
    else problems.push({ id: file.id, problems: result.problems });
  }

  // Newest PR first, so the latest attempt decides.
  const pulls = [...input.pulls].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const merged = new Set(pulls.filter((p) => p.merged).map((p) => p.handoffId));
  const cutoff = now.getTime() - START_HOURS * 3600_000;

  const handoffs: BoardHandoff[] = [];
  for (const handoff of parsed) {
    const mergedPull = pulls.find((p) => p.handoffId === handoff.id && p.merged) ?? null;
    const openPull = pulls.find((p) => p.handoffId === handoff.id && p.state === "open") ?? null;
    const start =
      input.starts
        .filter((s) => s.handoffId === handoff.id && s.startedAt.getTime() > cutoff)
        .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0] ?? null;

    let status: HandoffStatus;
    if (mergedPull) status = "done";
    else if (openPull) status = "returned";
    else if (start) status = "started";
    else if (handoff.after.some((id) => !merged.has(id))) status = "waiting";
    else status = "open";

    // Two people never work on one hand-off: once started, only its starter sees it.
    if (status === "started" && !privileged && start!.userId !== viewer.id) continue;

    handoffs.push({ handoff, status, pull: mergedPull ?? openPull, start: status === "started" ? start : null });
  }

  handoffs.sort((a, b) => a.handoff.id.localeCompare(b.handoff.id));
  return { repo: input.repo, handoffs, problems: privileged ? problems : [] };
}

const ORDER: Record<HandoffStatus, number> = { started: 0, open: 1, waiting: 2, returned: 3, done: 4 };

/**
 * The board's reading order: the viewer's own started hand-offs first, then
 * work that can be taken on now, then work that's waiting or already back.
 * Done hand-offs are split off so the page can fold them away.
 */
export function arrangeForViewer(
  handoffs: BoardHandoff[],
  viewerId: number,
): { active: BoardHandoff[]; done: BoardHandoff[] } {
  const rank = (h: BoardHandoff) =>
    h.status === "started" ? (h.start?.userId === viewerId ? 0 : 2.5) : ORDER[h.status];
  const active = handoffs
    .filter((h) => h.status !== "done")
    .map((h, i) => ({ h, i }))
    .sort((a, b) => rank(a.h) - rank(b.h) || a.i - b.i)
    .map(({ h }) => h);
  return { active, done: handoffs.filter((h) => h.status === "done") };
}
