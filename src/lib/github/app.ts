import { App } from "@octokit/app";
import { Octokit } from "@octokit/rest";
import type { Config, GitHubAppConfig } from "../config";
import type { SignInGitHub, TeamState } from "../auth/signin";
import { readResultPull, type ResultPull } from "../board";
import type { RepoPermission } from "../permissions";
import { handoffIdFromPath, type WorkspaceGitHub } from "./workspace";

export class AppNotInstalledError extends Error {
  constructor(org: string) {
    super(`The Pitch In GitHub App isn't installed on ${org}.`);
  }
}

const isStatus = (err: unknown, status: number) =>
  typeof err === "object" && err !== null && "status" in err && err.status === status;

let cachedApp: { key: string; app: App<{ Octokit: typeof Octokit }> } | undefined;

export function getApp(cfg: GitHubAppConfig) {
  if (cachedApp?.key !== cfg.appId) {
    cachedApp = {
      key: cfg.appId,
      app: new App({
        appId: cfg.appId,
        privateKey: cfg.privateKey,
        oauth: { clientId: cfg.clientId, clientSecret: cfg.clientSecret },
        Octokit,
      }),
    };
  }
  return cachedApp.app;
}

/** The App's installation on the company org, or null if it isn't installed yet. */
export async function getOrgInstallation(
  cfg: GitHubAppConfig,
  org: string,
): Promise<{ id: number } | null> {
  try {
    const { data } = await getApp(cfg).octokit.request(
      "GET /orgs/{org}/installation",
      { org },
    );
    return { id: data.id };
  } catch (err) {
    if (isStatus(err, 404)) return null;
    throw err;
  }
}

async function orgOctokit(cfg: GitHubAppConfig, org: string) {
  const installation = await getOrgInstallation(cfg, org);
  if (!installation) throw new AppNotInstalledError(org);
  return getApp(cfg).getInstallationOctokit(installation.id);
}

const splitName = (fullName: string) => {
  const [owner, repo] = fullName.split("/");
  return { owner, repo };
};

/** Result PRs are read from the newest 200; older ones are long merged or closed. */
const RESULT_PULL_PAGES = 2;

/**
 * The real GitHub side of the board, using the App's installation on the org,
 * or DEV_GITHUB_TOKEN outside production.
 */
export function createWorkspaceGitHub(config: Config): WorkspaceGitHub {
  if (config.devGitHubToken) {
    const kit = new Octokit({ auth: config.devGitHubToken });
    return workspaceGitHubFrom(async () => kit);
  }
  const cfg = config.githubApp;
  if (!cfg) throw new Error("The GitHub App isn't set up yet.");
  return workspaceGitHubFrom(() => orgOctokit(cfg, config.org));
}

/** Can the board read workspace repos with this config? */
export const canReadWorkspaces = (config: Config) => Boolean(config.githubApp || config.devGitHubToken);

type Kit = { request: Octokit["request"] };

function workspaceGitHubFrom(octokit: () => Promise<Kit>): WorkspaceGitHub {
  return {
    async getRepo(fullName) {
      const kit = await octokit();
      try {
        const { data } = await kit.request("GET /repos/{owner}/{repo}", splitName(fullName));
        return { id: Number(data.id), fullName: data.full_name, defaultBranch: data.default_branch ?? "main" };
      } catch (err) {
        if (isStatus(err, 404)) return null;
        throw err;
      }
    },

    async permission(fullName, login): Promise<RepoPermission> {
      const kit = await octokit();
      try {
        const { data } = await kit.request("GET /repos/{owner}/{repo}/collaborators/{username}/permission", {
          ...splitName(fullName),
          username: login,
        });
        // role_name is the precise role (maintain, triage); permission is the legacy summary.
        const role = (data as { role_name?: string }).role_name;
        if (role === "maintain" || role === "triage") return role;
        const p = data.permission;
        return p === "admin" || p === "write" || p === "read" ? p : "none";
      } catch (err) {
        if (isStatus(err, 404)) return "none";
        throw err;
      }
    },

    async listHandoffFiles(fullName, ref) {
      const kit = await octokit();
      let tree;
      try {
        ({ data: tree } = await kit.request("GET /repos/{owner}/{repo}/git/trees/{tree_sha}", {
          ...splitName(fullName),
          tree_sha: ref,
          recursive: "1",
        }));
      } catch (err) {
        if (isStatus(err, 404) || isStatus(err, 409)) return []; // empty repo or missing branch
        throw err;
      }
      const files = tree.tree
        .filter((e) => e.type === "blob" && e.path && e.sha)
        .map((e) => ({ id: handoffIdFromPath(e.path!), sha: e.sha! }))
        .filter((f): f is { id: string; sha: string } => f.id !== null);
      return Promise.all(
        files.map(async (f) => {
          const { data } = await kit.request("GET /repos/{owner}/{repo}/git/blobs/{file_sha}", {
            ...splitName(fullName),
            file_sha: f.sha,
          });
          return { id: f.id, text: Buffer.from(data.content, "base64").toString("utf8") };
        }),
      );
    },

    async listResultPulls(fullName) {
      const kit = await octokit();
      const pulls: ResultPull[] = [];
      for (let page = 1; page <= RESULT_PULL_PAGES; page++) {
        const { data } = await kit.request("GET /repos/{owner}/{repo}/pulls", {
          ...splitName(fullName),
          state: "all",
          sort: "created",
          direction: "desc",
          per_page: 100,
          page,
        });
        for (const p of data) {
          const handoffId = readResultPull(p.body);
          if (!handoffId) continue;
          pulls.push({
            number: p.number,
            handoffId,
            state: p.state === "open" ? "open" : "closed",
            merged: Boolean(p.merged_at),
            url: p.html_url,
            createdAt: new Date(p.created_at),
          });
        }
        if (data.length < 100) break;
      }
      return pulls;
    },
  };
}

/** The real GitHub side of sign-in, using the App's own OAuth credentials. */
export function createSignInGitHub(config: Config): SignInGitHub {
  const cfg = config.githubApp;
  if (!cfg) throw new Error("The GitHub App isn't set up yet.");
  const org = config.org;

  return {
    async identify(code) {
      const { authentication } = await getApp(cfg).oauth.createToken({ code });
      const user = new Octokit({ auth: authentication.token });
      const { data } = await user.request("GET /user");
      return {
        id: Number(data.id),
        login: data.login,
        name: data.name ?? null,
        avatarUrl: data.avatar_url ?? null,
      };
    },

    async teamMembership(login, teamSlug): Promise<TeamState> {
      const octokit = await orgOctokit(cfg, org);
      try {
        const { data } = await octokit.request(
          "GET /orgs/{org}/teams/{team_slug}/memberships/{username}",
          { org, team_slug: teamSlug, username: login },
        );
        return data.state === "active" ? "active" : "pending";
      } catch (err) {
        if (isStatus(err, 404)) return "none";
        throw err;
      }
    },

    async isOrgOwner(login) {
      const octokit = await orgOctokit(cfg, org);
      try {
        const { data } = await octokit.request(
          "GET /orgs/{org}/memberships/{username}",
          { org, username: login },
        );
        return data.role === "admin" && data.state === "active";
      } catch (err) {
        if (isStatus(err, 404)) return false;
        throw err;
      }
    },
  };
}
