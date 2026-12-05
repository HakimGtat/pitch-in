"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { getConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { createWorkspaceGitHub } from "@/lib/github/app";
import { startHandoff, StartRefused } from "@/lib/starts";

/** Run in Claude: record the start, then send the person to Claude Code with the prompt filled in. */
export async function runInClaude(formData: FormData) {
  const user = await requireUser();
  let url: string;
  try {
    url = await startHandoff(
      getDb(),
      createWorkspaceGitHub(getConfig()),
      user.id,
      Number(formData.get("workspaceId")),
      String(formData.get("handoffId") ?? ""),
    );
  } catch (err) {
    if (!(err instanceof StartRefused)) throw err;
    redirect(`/?refused=${encodeURIComponent(err.message)}`);
  }
  redirect(url);
}
