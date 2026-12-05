import { describe, expect, it } from "vitest";
import { arrangeForViewer, buildProject, readResultPull, START_HOURS, type ResultPull, type Start } from "@/lib/board";

const now = new Date("2026-12-05T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

const handoff = (id: string, extra = "") => ({
  id,
  text: `# Task ${id}\nKind: code\nEstimate: Light\n${extra}\n## Goal\ng\n## Context\nc\n## Deliverable\nd\n## Done when\n- [ ] ok\n`,
});

const pull = (handoffId: string, over: Partial<ResultPull> = {}): ResultPull => ({
  number: 7,
  handoffId,
  state: "open",
  merged: false,
  url: "https://github.com/acme/work/pull/7",
  createdAt: hoursAgo(1),
  ...over,
});

const start = (handoffId: string, userId: number, h: number): Start => ({
  handoffId,
  userId,
  handle: `user${userId}`,
  startedAt: hoursAgo(h),
});

const coworker = { id: 5, isAdmin: false };
const coordinator = { id: 1, isAdmin: false };

function project(files = [handoff("001-a")], pulls: ResultPull[] = [], starts: Start[] = [], viewer = coworker) {
  return buildProject({ repo: "acme/work", coordinatorId: 1, files, pulls, starts, viewer, now });
}

describe("readResultPull", () => {
  it("takes the hand-off id from the first line of the PR body", () => {
    expect(readResultPull("Hand-off: 004-store-page\n\nBuilt it.")).toBe("004-store-page");
    expect(readResultPull("  hand-off:004-store-page")).toBe("004-store-page");
    expect(readResultPull("Fixes the header\nHand-off: 004-store-page")).toBeNull();
    expect(readResultPull(null)).toBeNull();
  });
});

describe("hand-off status", () => {
  const statusOf = (p: ReturnType<typeof project>, id = "001-a") => p.handoffs.find((h) => h.handoff.id === id)?.status;

  it("is open with nothing against it", () => {
    expect(statusOf(project())).toBe("open");
  });

  it("is returned while a result PR is open, and done once it's merged", () => {
    expect(statusOf(project(undefined, [pull("001-a")]))).toBe("returned");
    expect(statusOf(project(undefined, [pull("001-a", { state: "closed", merged: true })]))).toBe("done");
  });

  it("opens again when the coordinator closes a result PR without merging", () => {
    expect(statusOf(project(undefined, [pull("001-a", { state: "closed" })]))).toBe("open");
  });

  it("is started for the next 24 hours after someone presses Run in Claude", () => {
    expect(START_HOURS).toBe(24);
    expect(statusOf(project(undefined, [], [start("001-a", 9, 23)], coordinator))).toBe("started");
    expect(statusOf(project(undefined, [], [start("001-a", 9, 25)], coworker))).toBe("open");
  });

  it("waits until every hand-off in After is merged", () => {
    const files = [handoff("001-a"), handoff("002-b", "After: 001-a")];
    expect(statusOf(project(files), "002-b")).toBe("waiting");
    expect(statusOf(project(files, [pull("001-a")]), "002-b")).toBe("waiting");
    expect(statusOf(project(files, [pull("001-a", { state: "closed", merged: true })]), "002-b")).toBe("open");
  });

  it("treats an After id with no hand-off as never back", () => {
    expect(statusOf(project([handoff("002-b", "After: 009-gone")]), "002-b")).toBe("waiting");
  });
});

describe("who sees what", () => {
  const started = [start("001-a", 9, 2)];

  it("hides a started hand-off from everyone but its starter, the coordinator and admins", () => {
    expect(project(undefined, [], started, coworker).handoffs).toHaveLength(0);
    expect(project(undefined, [], started, { id: 9, isAdmin: false }).handoffs).toHaveLength(1);
    expect(project(undefined, [], started, coordinator).handoffs).toHaveLength(1);
    expect(project(undefined, [], started, { id: 3, isAdmin: true }).handoffs).toHaveLength(1);
  });

  it("skips the 000 examples", () => {
    expect(project([handoff("000-example"), handoff("001-a")]).handoffs.map((h) => h.handoff.id)).toEqual(["001-a"]);
  });

  it("shows unreadable hand-offs only to the coordinator and admins, with the reasons", () => {
    const broken = [{ id: "003-c", text: "no title" }];
    expect(project(broken, [], [], coworker).problems).toEqual([]);
    const seen = project(broken, [], [], coordinator).problems;
    expect(seen).toHaveLength(1);
    expect(seen[0].id).toBe("003-c");
    expect(seen[0].problems[0]).toMatch(/title/);
  });

  it("orders hand-offs by id", () => {
    const files = [handoff("010-z"), handoff("002-b"), handoff("001-a")];
    expect(project(files).handoffs.map((h) => h.handoff.id)).toEqual(["001-a", "002-b", "010-z"]);
  });
});

describe("board order", () => {
  it("puts my started work first, then open, waiting and returned, and folds done away", () => {
    const files = [
      handoff("001-done"),
      handoff("002-returned"),
      handoff("003-open"),
      handoff("004-waiting", "After: 002-returned"),
      handoff("005-mine"),
      handoff("006-open"),
    ];
    const pulls = [pull("001-done", { state: "closed", merged: true }), pull("002-returned")];
    const { handoffs } = project(files, pulls, [start("005-mine", coworker.id, 1)]);
    const { active, done } = arrangeForViewer(handoffs, coworker.id);
    expect(active.map((h) => h.handoff.id)).toEqual(["005-mine", "003-open", "006-open", "004-waiting", "002-returned"]);
    expect(done.map((h) => h.handoff.id)).toEqual(["001-done"]);
  });
});
