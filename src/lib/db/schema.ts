import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// The whole data model. Hand-offs and their results live in each project's
// workspace repo on GitHub, so the database only knows people and what they did.
// Step 4 adds who started which hand-off.

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    githubId: bigint("github_id", { mode: "number" }).notNull().unique(),
    // GitHub login. Kept in sync at every sign-in because logins can be renamed.
    handle: text("handle").notNull(),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    isMainAdmin: boolean("is_main_admin").notNull().default(false),
    // Copied from GitHub at each sign-in. GitHub stays the source of truth.
    isOrgOwner: boolean("is_org_owner").notNull().default(false),
    blocked: boolean("blocked").notNull().default(false),
    blockedAt: timestamp("blocked_at", { withTimezone: true }),
    membershipCheckedAt: timestamp("membership_checked_at", {
      withTimezone: true,
    }),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // At most one main admin at a time.
    uniqueIndex("users_one_main_admin")
      .on(t.isMainAdmin)
      .where(sql`${t.isMainAdmin} = true`),
  ],
);

/** A project's workspace repo: where its coordinator commits hand-offs. */
export const workspaceRepos = pgTable(
  "workspace_repos",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    githubRepoId: bigint("github_repo_id", { mode: "number" }).notNull(),
    // owner/repo, refreshed from GitHub when the board reads it.
    fullName: text("full_name").notNull(),
    defaultBranch: text("default_branch").notNull(),
    coordinatorId: integer("coordinator_id")
      .notNull()
      .references(() => users.id),
    connectedById: integer("connected_by_id").references(() => users.id),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // A repo is connected once at a time; removing it frees it to connect again.
    uniqueIndex("workspace_repos_one_active")
      .on(t.githubRepoId)
      .where(sql`${t.removedAt} is null`),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // Null when the action came from GitHub or the system, not a signed-in person.
    actorId: integer("actor_id").references(() => users.id),
    action: text("action").notNull(),
    target: text("target"),
    details: jsonb("details"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type AuditEntry = typeof auditLog.$inferSelect;
export type WorkspaceRepo = typeof workspaceRepos.$inferSelect;
