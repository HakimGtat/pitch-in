// Reads HANDOFF.md and RESULT.md files from a workspace repo. Pure functions:
// the board calls them on text fetched from GitHub, and tests call them on strings.
// The format is in templates/workspace/. There are no length limits on purpose.

export const KINDS = ["research", "code", "website", "backend", "map", "document"] as const;
export const ESTIMATES = ["Light", "Medium", "Heavy"] as const;
export const RESULT_STATUSES = ["done", "partial", "blocked"] as const;
/**
 * The model a run uses. Each has a skill in the workspace template that pins it
 * for the run's first turn. Sonnet is the default: in the cost test it passed
 * the same hidden tests as Opus at about half the cost.
 */
export const MODELS = ["haiku", "sonnet", "opus"] as const;
export const DEFAULT_MODEL: Model = "sonnet";

export type Kind = (typeof KINDS)[number];
export type Estimate = (typeof ESTIMATES)[number];
export type ResultStatus = (typeof RESULT_STATUSES)[number];
export type Model = (typeof MODELS)[number];

export type Handoff = {
  /** The folder name under handoffs/. */
  id: string;
  title: string;
  kind: Kind;
  estimate: Estimate;
  /** Which model the run uses. Sonnet when the header doesn't say. */
  model: Model;
  /** Hand-offs whose results must be back first. */
  after: string[];
  /** Extra owner/repo slugs the run opens next to the workspace repo. */
  repos: string[];
  doneWhen: string[];
  sections: {
    goal: string;
    context: string;
    deliverable: string;
    doneWhen: string;
    groundRules: string | null;
  };
};

export type Parsed<T, K extends string> = ({ ok: true } & Record<K, T>) | { ok: false; problems: string[] };

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

export const isHandoffId = (value: string) => ID.test(value);

/** "Key: value" lines between the title and the first heading, keys lowercased. */
function readHeader(lines: string[]): Map<string, string> {
  const header = new Map<string, string>();
  for (const line of lines) {
    if (line.startsWith("##")) break;
    const match = /^([A-Za-z][A-Za-z -]*?)\s*:\s*(.*)$/.exec(line.trim());
    if (match) header.set(match[1].toLowerCase(), match[2].trim());
  }
  return header;
}

/** Each "## Heading" and the text under it, headings lowercased with spaces collapsed. */
function readSections(lines: string[]): Map<string, string> {
  const sections = new Map<string, string>();
  let name: string | null = null;
  let body: string[] = [];
  const flush = () => {
    if (name !== null) sections.set(name, body.join("\n").trim());
  };
  for (const line of lines) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading && !line.startsWith("###")) {
      flush();
      name = heading[1].toLowerCase().replace(/\s+/g, " ");
      body = [];
    } else if (name !== null) {
      body.push(line);
    }
  }
  flush();
  return sections;
}

const CHECK = /^\s*[-*]\s+\[( |x|X)\]\s+(.+?)\s*$/;

function readChecks(text: string): { done: boolean; text: string }[] {
  return text
    .split("\n")
    .map((line) => CHECK.exec(line))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ done: m[1] !== " ", text: m[2] }));
}

/** A comma-separated list; "nothing", "none" or "-" mean empty. */
function readList(value: string | undefined): string[] {
  if (!value || /^(nothing|none|-)$/i.test(value)) return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function pick<T extends string>(options: readonly T[], value: string | undefined): T | null {
  if (!value) return null;
  return options.find((o) => o.toLowerCase() === value.toLowerCase()) ?? null;
}

export function parseHandoff(id: string, markdown: string): Parsed<Handoff, "handoff"> {
  const problems: string[] = [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");

  if (!isHandoffId(id)) {
    problems.push(
      `The folder name "${id}" isn't a hand-off id. Use lowercase letters, digits and dashes, like 004-store-page.`,
    );
  }

  const first = lines.findIndex((l) => l.trim() !== "");
  const titleMatch = first >= 0 ? /^#\s+(.+?)\s*$/.exec(lines[first]) : null;
  if (!titleMatch) problems.push('The first line must be the title, starting with "# ".');

  const header = readHeader(lines.slice(titleMatch ? first + 1 : 0));
  const kind = pick(KINDS, header.get("kind"));
  if (!kind) problems.push(`Kind must be one of ${KINDS.join(", ")} (found "${header.get("kind") ?? ""}").`);
  const estimate = pick(ESTIMATES, header.get("estimate"));
  if (!estimate) {
    problems.push(`Estimate must be Light, Medium or Heavy (found "${header.get("estimate") ?? ""}").`);
  }

  const after = readList(header.get("after"));
  if (after.some((a) => !isHandoffId(a))) {
    problems.push(`After must list hand-off ids like 002-logo, or "nothing" (found "${header.get("after")}").`);
  } else if (after.includes(id)) {
    problems.push("A hand-off can't wait on itself in After.");
  }
  const repos = readList(header.get("repos"));
  if (repos.some((r) => !REPO.test(r))) {
    problems.push(`Repos must list owner/repo slugs, or "nothing" (found "${header.get("repos")}").`);
  }
  const model = header.get("model") ? pick(MODELS, header.get("model")) : DEFAULT_MODEL;
  if (!model) problems.push(`Model must be haiku, sonnet or opus (found "${header.get("model")}").`);

  const sections = readSections(lines);
  const required = [
    ["goal", "Goal"],
    ["context", "Context"],
    ["deliverable", "Deliverable"],
    ["done when", "Done when"],
  ] as const;
  for (const [key, label] of required) {
    if (!sections.has(key)) problems.push(`The ${label} section is missing.`);
  }
  const doneWhen = readChecks(sections.get("done when") ?? "").map((c) => c.text);
  if (sections.has("done when") && doneWhen.length === 0) {
    problems.push('Done when needs at least one "- [ ]" check.');
  }

  if (problems.length > 0 || !titleMatch || !kind || !estimate || !model) return { ok: false, problems };

  return {
    ok: true,
    handoff: {
      id,
      title: titleMatch[1],
      kind,
      estimate,
      model,
      after,
      repos,
      doneWhen,
      sections: {
        goal: sections.get("goal")!,
        context: sections.get("context")!,
        deliverable: sections.get("deliverable")!,
        doneWhen: sections.get("done when")!,
        groundRules: sections.get("ground rules") ?? null,
      },
    },
  };
}

export type Result = {
  handoffId: string | null;
  /** The model the run reports it used, as written. Null when not given. */
  model: string | null;
  status: ResultStatus;
  /** Null when the run didn't report it. */
  runMinutes: number | null;
  checks: { done: boolean; text: string }[];
};

export function parseResult(markdown: string): Parsed<Result, "result"> {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const header = readHeader(lines);
  const status = pick(RESULT_STATUSES, header.get("status"));
  if (!status) return { ok: false, problems: ["Status must be done, partial or blocked."] };
  const minutes = /(\d+)/.exec(header.get("run time") ?? "");
  const handoffId = header.get("hand-off") ?? header.get("handoff") ?? null;
  return {
    ok: true,
    result: {
      handoffId,
      model: header.get("model") || null,
      status,
      runMinutes: minutes ? Number(minutes[1]) : null,
      checks: readChecks(readSections(lines).get("done when") ?? ""),
    },
  };
}

/**
 * The prompt Run in Claude fills in. The skill must come first: a skill's model
 * only applies when the turn starts with its /name.
 */
export function runPrompt(handoff: Pick<Handoff, "id" | "model">): string {
  const skill = handoff.model === DEFAULT_MODEL ? "handoff" : `handoff-${handoff.model}`;
  return `/${skill} ${handoff.id}`;
}
