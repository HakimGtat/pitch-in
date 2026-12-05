// Permission rules. Pure functions so they are easy to test.
// GitHub is the source of truth: org owners are admins, and people with write
// access to a workspace repo can post hand-offs to it and push results. The site
// itself only adds the main admin and the block list, and never grants more
// than GitHub does.

export type Actor = {
  id: number;
  isMainAdmin: boolean;
  isOrgOwner: boolean;
  blocked: boolean;
};

export type Decision = { ok: true } | { ok: false; reason: string };

const allow: Decision = { ok: true };
const deny = (reason: string): Decision => ({ ok: false, reason });

export function isAdmin(actor: Actor): boolean {
  return !actor.blocked && (actor.isMainAdmin || actor.isOrgOwner);
}

export function canViewAdmin(actor: Actor): Decision {
  return isAdmin(actor) ? allow : deny("Only admins can open the admin screen.");
}

export function canBlock(actor: Actor, target: Actor): Decision {
  if (!isAdmin(actor)) return deny("Only admins can block people.");
  if (actor.id === target.id) return deny("You can't block yourself.");
  if (target.isMainAdmin)
    return deny("The main admin can't be blocked. Hand over the role first.");
  if (target.isOrgOwner && !actor.isMainAdmin)
    return deny("Only the main admin can block an org owner.");
  if (target.blocked) return deny("They're already blocked.");
  return allow;
}

export function canUnblock(actor: Actor, target: Actor): Decision {
  if (!isAdmin(actor)) return deny("Only admins can unblock people.");
  if (!target.blocked) return deny("They aren't blocked.");
  if (target.isOrgOwner && !actor.isMainAdmin)
    return deny("Only the main admin can unblock an org owner.");
  return allow;
}

export function canHandOverMainAdmin(actor: Actor, target: Actor): Decision {
  if (actor.blocked || !actor.isMainAdmin)
    return deny("Only the main admin can hand over the role.");
  if (actor.id === target.id) return deny("You already hold the role.");
  if (target.blocked) return deny("Unblock them before handing over the role.");
  return allow;
}

/** GitHub's permission for one person on one repo, fetched fresh for each check. */
export type RepoPermission = "admin" | "maintain" | "write" | "triage" | "read" | "none";
export type RepoAccess = { permission: RepoPermission };

export const hasWriteAccess = (access: RepoAccess) =>
  access.permission === "admin" || access.permission === "maintain" || access.permission === "write";
export const isRepoAdmin = (access: RepoAccess) => access.permission === "admin";
