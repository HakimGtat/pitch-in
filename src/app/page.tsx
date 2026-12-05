import Link from "next/link";
import { runInClaude } from "@/app/board-actions";
import { Badge, buttonClass, Card, Notice, PageTitle, secondaryButtonClass } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/current-user";
import { arrangeForViewer, type BoardHandoff, type HandoffStatus } from "@/lib/board";
import { loadBoard } from "@/lib/board-loader";
import { getConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { canReadWorkspaces, createWorkspaceGitHub } from "@/lib/github/app";
import { ESTIMATES, type Estimate, type Model } from "@/lib/handoff";
import { isAdmin } from "@/lib/permissions";

const signInErrors: Record<string, (team: string, org: string) => string> = {
  not_in_team: (team, org) =>
    `Pitch In is only open to the ${team} team in ${org} on GitHub. Ask an admin to add you, then sign in again.`,
  invite_pending: (team) =>
    `You've been invited to the ${team} team, but haven't accepted yet. Accept the invite on GitHub, then sign in again.`,
  blocked: () => "An admin has turned off your Pitch In access. Talk to them if you think that's a mistake.",
  app_not_installed: (_team, org) =>
    `The Pitch In GitHub App isn't installed on ${org} yet, so sign-in can't check your team. An admin needs to finish setup.`,
  github_error: () => "Pitch In couldn't check your team on GitHub just now. Try again in a minute.",
  cancelled: () => "Sign-in was cancelled on GitHub.",
  expired: () => "That sign-in link expired. Start again.",
};

type Search = { error?: string; band?: string; refused?: string };

function Landing({ message }: { message?: string }) {
  const config = getConfig();
  return (
    <div className="mx-auto max-w-xl pt-6">
      {message ? <Notice kind="error">{message}</Notice> : null}
      <Card className="p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Pitch In</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Pick up part of a coworker&apos;s project.</h1>
        <p className="mt-4 text-stone-600">
          A coworker&apos;s Claude plans the project and posts self-contained hand-offs: code, websites, research, maps,
          documents. Pick one, press Run in Claude, and your Claude does the work and pushes the result to GitHub.
        </p>
        {config.githubApp ? (
          <>
            <a href="/api/auth/github" className={`${buttonClass} mt-8 w-full py-3 text-base`}>
              Sign in with GitHub
            </a>
            <p className="mt-3 text-center text-sm text-stone-500">
              For members of the {config.signInTeam} team in {config.org}.
            </p>
          </>
        ) : (
          <Notice kind="info">
            <span className="block pt-0.5">
              Pitch In isn&apos;t connected to GitHub yet. An admin needs to{" "}
              <Link href="/setup" className="font-semibold underline">
                finish setup
              </Link>
              .
            </span>
          </Notice>
        )}
      </Card>
    </div>
  );
}

const STATUS_LABEL: Record<HandoffStatus, string> = {
  open: "Open",
  waiting: "Waiting",
  started: "Started",
  returned: "Result in",
  done: "Done",
};

const BAND_TIME: Record<Estimate, string> = {
  Light: "under 20 min",
  Medium: "20 to 60 min",
  Heavy: "one long session",
};

// Which model the hand-off runs on, and what that means for the person running it.
const MODEL_LABEL: Record<Model, string> = {
  haiku: "Haiku, light on usage",
  sonnet: "Sonnet",
  opus: "Opus, heavy on usage",
};

function HandoffRow({
  item,
  repo,
  branch,
  workspaceId,
  viewerId,
}: {
  item: BoardHandoff;
  repo: string;
  branch: string;
  workspaceId: number;
  viewerId: number;
}) {
  const mine = item.status === "started" && item.start?.userId === viewerId;
  const h = item.handoff;
  const file = `https://github.com/${repo}/blob/${branch}/handoffs/${h.id}/HANDOFF.md`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <a href={file} className="font-medium hover:underline">
          {h.title}
        </a>
        <p className="mt-0.5 text-sm text-stone-500">
          <span className="font-mono text-xs">{h.id}</span> · {h.kind} · {h.estimate} ({BAND_TIME[h.estimate]}) · {MODEL_LABEL[h.model]}
          {item.status === "waiting" ? <> · after {h.after.join(", ")}</> : null}
          {item.start ? <> · started by @{item.start.handle}</> : null}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {item.pull ? (
          <a href={item.pull.url} className="text-sm underline">
            PR #{item.pull.number}
          </a>
        ) : null}
        {item.status !== "open" ? (
          <Badge tone={item.status === "done" ? "neutral" : "amber"}>{STATUS_LABEL[item.status]}</Badge>
        ) : null}
        {item.status === "open" || mine ? (
          <form action={runInClaude}>
            <input type="hidden" name="workspaceId" value={workspaceId} />
            <input type="hidden" name="handoffId" value={h.id} />
            <button className={mine ? secondaryButtonClass : buttonClass}>{mine ? "Open in Claude again" : "Run in Claude"}</button>
          </form>
        ) : null}
      </div>
    </li>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await getCurrentUser();
  const search = await searchParams;
  const config = getConfig();
  if (!user) {
    return <Landing message={search.error ? signInErrors[search.error]?.(config.signInTeam, config.org) : undefined} />;
  }

  const band = ESTIMATES.find((b) => b.toLowerCase() === search.band?.toLowerCase()) ?? null;
  const projects = canReadWorkspaces(config)
    ? await loadBoard(getDb(), createWorkspaceGitHub(config), { id: user.id, isAdmin: isAdmin(user) }, new Date())
    : [];

  return (
    <div>
      <PageTitle title="Board" intro="Hand-offs from coworkers' projects. Each one runs in your own Claude session." />
      {search.refused ? <Notice kind="error">{search.refused}</Notice> : null}
      <p className="mb-4 text-sm text-stone-600">
        Run in Claude opens Claude Code with the hand-off&apos;s prompt filled in. Press Enter there and your Claude does
        the rest, ending with a pull request. Once you start a hand-off, it&apos;s yours for 24 hours and hidden from others.
      </p>
      <div className="mb-6 flex flex-wrap gap-2 text-sm" role="radiogroup" aria-label="How much do you want to take on?">
        {[null, ...ESTIMATES].map((b) => (
          <Link
            key={b ?? "all"}
            href={b ? `/?band=${b.toLowerCase()}` : "/"}
            role="radio"
            aria-checked={b === band}
            className={`rounded-full border px-3 py-1 ${b === band ? "border-brand-600 bg-brand-50 font-semibold" : "border-stone-300 bg-white"}`}
          >
            {b ? `${b} (${BAND_TIME[b]})` : "Everything"}
          </Link>
        ))}
      </div>

      {projects.length === 0 ? (
        <Card className="py-14 text-center">
          <p className="text-lg font-semibold">No projects yet.</p>
          <p className="mt-2 text-stone-600">When an admin connects a workspace repo, its hand-offs show up here.</p>
        </Card>
      ) : null}

      {projects.map((p) => {
        const items = p.ok ? p.handoffs.filter((h) => !band || h.handoff.estimate === band) : [];
        const { active, done } = arrangeForViewer(items, user.id);
        return (
          <Card key={p.repo} className="mb-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">
                <a href={`https://github.com/${p.repo}`} className="hover:underline">
                  {p.repo}
                </a>
              </h2>
              <span className="text-sm text-stone-500">coordinated by @{p.coordinatorHandle}</span>
            </div>
            {!p.ok ? <p className="mt-2 text-sm text-red-700">{p.error}</p> : null}
            {p.ok && p.problems.length ? (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-semibold">Only the coordinator and admins see this: some hand-offs can&apos;t be read.</p>
                <ul className="mt-1 list-disc pl-5">
                  {p.problems.map((x) => (
                    <li key={x.id}>
                      <span className="font-mono text-xs">{x.id}</span>: {x.problems.join(" ")}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {p.ok && items.length === 0 ? (
              <p className="mt-3 text-sm text-stone-500">{band ? `No ${band} hand-offs here.` : "No hand-offs yet."}</p>
            ) : null}
            <ul className="mt-2 divide-y divide-stone-100">
              {active.map((item) => (
                <HandoffRow
                  key={item.handoff.id}
                  item={item}
                  repo={p.repo}
                  branch={p.branch}
                  workspaceId={p.workspaceId}
                  viewerId={user.id}
                />
              ))}
            </ul>
            {done.length ? (
              <details className="mt-2 border-t border-stone-100 pt-3">
                <summary className="cursor-pointer text-sm text-stone-500">{done.length} done</summary>
                <ul className="mt-1 divide-y divide-stone-100">
                  {done.map((item) => (
                    <HandoffRow
                      key={item.handoff.id}
                      item={item}
                      repo={p.repo}
                      branch={p.branch}
                      workspaceId={p.workspaceId}
                      viewerId={user.id}
                    />
                  ))}
                </ul>
              </details>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
