"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { blockUser, handOverMainAdmin, PermissionError, unblockUser } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/current-user";
import { getConfig } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { createWorkspaceGitHub } from "@/lib/github/app";
import { connectWorkspace, removeWorkspace } from "@/lib/workspaces";

/** Runs an admin change, then returns to the admin screen with a message. */
async function adminChange(
  run: (actorId: number) => Promise<void>,
  success: string,
): Promise<never> {
  const admin = await requireAdmin();
  let error: string | null = null;
  try {
    await run(admin.id);
  } catch (err) {
    if (!(err instanceof PermissionError)) throw err;
    error = err.message;
  }
  // Roles and blocks show in the header and on every page, so refresh the whole tree.
  revalidatePath("/", "layout");
  const query = error ? `error=${encodeURIComponent(error)}` : `notice=${encodeURIComponent(success)}`;
  redirect(`/admin?${query}`);
}

const targetId = (formData: FormData) => Number(formData.get("userId"));
const handle = (formData: FormData) => String(formData.get("handle") ?? "them");

export async function adminBlock(formData: FormData) {
  await adminChange(
    (actorId) => blockUser(getDb(), actorId, targetId(formData)),
    `Blocked @${handle(formData)}. They're signed out and can't sign back in.`,
  );
}

export async function adminUnblock(formData: FormData) {
  await adminChange(
    (actorId) => unblockUser(getDb(), actorId, targetId(formData)),
    `Unblocked @${handle(formData)}.`,
  );
}

export async function adminHandOver(formData: FormData) {
  if (formData.get("confirm") !== "yes") {
    redirect("/admin?error=Tick+the+box+to+confirm+the+handover.");
  }
  await adminChange(
    (actorId) => handOverMainAdmin(getDb(), actorId, targetId(formData)),
    "Main admin role handed over.",
  );
}

export async function adminConnectWorkspace(formData: FormData) {
  const repo = String(formData.get("repo") ?? "");
  const coordinator = String(formData.get("coordinator") ?? "");
  await adminChange(
    async (actorId) => {
      await connectWorkspace(getDb(), createWorkspaceGitHub(getConfig()), actorId, repo, coordinator);
    },
    `Connected ${repo.trim()}. Its hand-offs now show on the board.`,
  );
}

export async function adminRemoveWorkspace(formData: FormData) {
  await adminChange(
    (actorId) => removeWorkspace(getDb(), actorId, Number(formData.get("workspaceId"))),
    "Workspace repo removed from the board. Nothing changed on GitHub.",
  );
}
