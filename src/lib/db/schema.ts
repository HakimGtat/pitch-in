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

/**
 * Someone pressed Run in Claude. While a start is under 24 hours old and no
 * result PR is in, the board hides the hand-off from everyone else.
 */
export const starts = pgTable(
  "starts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    workspaceRepoId: integer("workspace_repo_id")
      .notNull()
      .references(() => workspaceRepos.id),
    handoffId: text("handoff_id").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    // The hand-off's estimate and model when it was started, to compare with real run times.
    estimate: text("estimate").notNull(),
    model: text("model").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    // When the board first saw this run's result PR.
    resultAt: timestamp("result_at", { withTimezone: true }),
  },
  (t) => [index("starts_handoff_idx").on(t.workspaceRepoId, t.handoffId, t.startedAt)],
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
export type StartRow = typeof starts.$inferSelect;
