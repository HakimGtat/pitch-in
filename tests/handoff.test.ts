import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isHandoffId, parseHandoff, parseResult, runPrompt } from "@/lib/handoff";

const example = readFileSync("templates/workspace/handoffs/000-example/HANDOFF.md", "utf8");

const minimal = `# Write the about page
Kind: website
Estimate: Medium

## Goal
An about page.

## Context
See context/decisions.md.

## Deliverable
about.html

## Done when
- [ ] The page loads
`;

describe("hand-off ids", () => {
  it("are folder names: lowercase letters, digits and dashes", () => {
    expect(isHandoffId("004-store-page")).toBe(true);
    expect(isHandoffId("004 store")).toBe(false);
    expect(isHandoffId("../secrets")).toBe(false);
    expect(isHandoffId("")).toBe(false);
  });
});

describe("parseHandoff", () => {
  it("reads the example template", () => {
    const result = parseHandoff("000-example", example);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.handoff).toMatchObject({
      id: "000-example",
      title: "Compare three free map tile providers for the store locator",
      kind: "research",
      estimate: "Medium",
      model: "sonnet",
      after: [],
      repos: [],
    });
    expect(result.handoff.doneWhen).toHaveLength(3);
    expect(result.handoff.sections.goal).toMatch(/^Pick the map tiles/);
    expect(result.handoff.sections.groundRules).toMatch(/Don't change anything/);
  });

  it("accepts a hand-off without the optional header lines and sections", () => {
    const result = parseHandoff("001-about", minimal);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.handoff).toMatchObject({ model: "sonnet", after: [], repos: [], doneWhen: ["The page loads"] });
    expect(result.handoff.sections.groundRules).toBeNull();
  });

  it("reads After and Repos as lists", () => {
    const text = minimal.replace("Estimate: Medium", "Estimate: Medium\nAfter: 001-about, 002-logo\nRepos: acme/site");
    const result = parseHandoff("003-x", text);
    expect(result.ok && result.handoff.after).toEqual(["001-about", "002-logo"]);
    expect(result.ok && result.handoff.repos).toEqual(["acme/site"]);
  });

  it("is forgiving about case and spacing in the header and headings", () => {
    const text = minimal.replace("Kind: website", "kind:   Website").replace("## Done when", "##  done WHEN");
    const result = parseHandoff("001-about", text);
    expect(result.ok && result.handoff.kind).toBe("website");
    expect(result.ok && result.handoff.doneWhen).toEqual(["The page loads"]);
  });

  it("lists every problem at once", () => {
    const text = "Kind: poem\nEstimate: Huge\n\n## Goal\nx\n";
    const result = parseHandoff("bad id!", text);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems).toEqual([
      'The folder name "bad id!" isn\'t a hand-off id. Use lowercase letters, digits and dashes, like 004-store-page.',
      "The first line must be the title, starting with \"# \".",
      'Kind must be one of research, code, website, backend, map, document (found "poem").',
      'Estimate must be Light, Medium or Heavy (found "Huge").',
      "The Context section is missing.",
      "The Deliverable section is missing.",
      "The Done when section is missing.",
    ]);
  });

  it("needs at least one check under Done when, and ids in After", () => {
    const text = minimal.replace("- [ ] The page loads", "It should be nice.").replace("Estimate: Medium", "Estimate: Medium\nAfter: the logo one");
    const result = parseHandoff("001-about", text);
    expect(!result.ok && result.problems).toEqual([
      'After must list hand-off ids like 002-logo, or "nothing" (found "the logo one").',
      'Done when needs at least one "- [ ]" check.',
    ]);
  });

  it("reads the model, and refuses one there's no skill for", () => {
    const haiku = parseHandoff("001-about", minimal.replace("Estimate: Medium", "Estimate: Medium\nModel: Haiku"));
    expect(haiku.ok && haiku.handoff.model).toBe("haiku");
    const fable = parseHandoff("001-about", minimal.replace("Estimate: Medium", "Estimate: Medium\nModel: fable"));
    expect(!fable.ok && fable.problems).toEqual(['Model must be haiku, sonnet or opus (found "fable").']);
  });

  it("refuses a hand-off that waits on itself", () => {
    const text = minimal.replace("Estimate: Medium", "Estimate: Medium\nAfter: 001-about");
    expect(parseHandoff("001-about", text).ok).toBe(false);
  });
});

describe("parseResult", () => {
  const result = `# Result: Write the about page
Hand-off: 001-about
Status: partial
Model: sonnet
Run time: 34 min

## What I did
Built it.

## Done when
- [x] The page loads — opened it in Chromium
- [ ] It links to the store page — the store page doesn't exist yet
`;

  it("reads status, run time and the checks", () => {
    expect(parseResult(result)).toEqual({
      ok: true,
      result: {
        handoffId: "001-about",
        model: "sonnet",
        status: "partial",
        runMinutes: 34,
        checks: [
          { done: true, text: "The page loads — opened it in Chromium" },
          { done: false, text: "It links to the store page — the store page doesn't exist yet" },
        ],
      },
    });
  });

  it("allows a missing run time but not a missing status", () => {
    const parsed = parseResult(result.replace("Run time: 34 min\n", "").replace("Status: partial\n", ""));
    expect(parsed).toEqual({ ok: false, problems: ["Status must be done, partial or blocked."] });
  });
});

describe("runPrompt", () => {
  it("starts with the skill that pins the hand-off's model", () => {
    expect(runPrompt({ id: "004-store-page", model: "sonnet" })).toBe("/handoff 004-store-page");
    expect(runPrompt({ id: "004-store-page", model: "haiku" })).toBe("/handoff-haiku 004-store-page");
    expect(runPrompt({ id: "004-store-page", model: "opus" })).toBe("/handoff-opus 004-store-page");
  });
});
