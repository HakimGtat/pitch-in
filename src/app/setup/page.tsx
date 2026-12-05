import { buttonClass, Card, Code, PageTitle } from "@/components/ui";
import { getConfig } from "@/lib/config";
import { buildManifest, createSetupState, manifestFormAction } from "@/lib/github/manifest";
import { getGitHubStatus } from "@/lib/github/status";

function Step({
  n,
  done,
  title,
  children,
}: {
  n: number;
  done: boolean;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-4 border-b border-stone-100 py-5 last:border-0">
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${
          done ? "bg-brand-700 text-white" : "bg-stone-200 text-stone-700"
        }`}
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-1 space-y-2 text-sm text-stone-600">{children}</div> : null}
      </div>
    </li>
  );
}

export default async function Setup() {
  const config = getConfig();
  const status = await getGitHubStatus(config);
  const app = status.app;

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle
        title="Connect Pitch In to GitHub"
        intro={
          <>
            One-time setup for <strong>{config.org}</strong>. You need to be an owner of the org on GitHub.
          </>
        }
      />
      <Card>
        <ol>
          <Step n={1} done={Boolean(app)} title={`Register the Pitch In GitHub App on ${config.org}`}>
            {app ? (
              <p>
                Registered as{" "}
                <a href={app.settingsUrl} className="font-medium underline">
                  {app.slug}
                </a>
                .
              </p>
            ) : (
              <>
                <p>
                  GitHub shows you the App&apos;s name and permissions before creating it. Afterwards it sends you
                  back here with the keys to paste into <Code>.env</Code>.
                </p>
                <form method="post" action={manifestFormAction(config.org, createSetupState(config.sessionSecret))}>
                  <input
                    type="hidden"
                    name="manifest"
                    value={JSON.stringify(
                      buildManifest({ appUrl: config.appUrl, org: config.org }),
                    )}
                  />
                  <button className={`${buttonClass} mt-2`}>Register on GitHub</button>
                </form>
              </>
            )}
          </Step>

          <Step n={2} done={app?.installed === true} title={`Install the App on ${config.org}`}>
            {!app ? (
              <p>After step 1.</p>
            ) : app.installed === true ? (
              <p>Installed.</p>
            ) : (
              <>
                {app.installed === null ? <p>Couldn&apos;t reach GitHub to check. Reload to try again.</p> : null}
                <p>Install it on the org. You can pick only the workspace repos.</p>
                <a href={app.installUrl} className={`${buttonClass} mt-2`}>
                  Install on GitHub
                </a>
              </>
            )}
          </Step>

          <Step n={3} done={false} title="Sign in">
            <p>
              Members of the <strong>{config.signInTeam}</strong> team can sign in. The first time{" "}
              <Code>@{config.mainAdminLogin}</Code> signs in, they become the main admin.
            </p>
            {app?.installed ? (
              <a href="/api/auth/github" className={`${buttonClass} mt-2`}>
                Sign in with GitHub
              </a>
            ) : null}
          </Step>
        </ol>
      </Card>
    </div>
  );
}
