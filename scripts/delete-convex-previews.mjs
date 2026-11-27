// Deletes Convex preview deployments through the Convex Management API, so that
// closed pull requests stop counting against the plan's deployment limit.
//
//   node scripts/delete-convex-previews.mjs branch <branch>
//     Deletes the preview deployment built from <branch>.
//   node scripts/delete-convex-previews.mjs orphans
//     Deletes every preview deployment whose branch is not listed in
//     KEEP_BRANCHES (one branch per line, usually the open pull requests) and
//     that has not been deployed to for ORPHAN_MIN_AGE_HOURS (default 24).
//
// Environment:
//   CONVEX_MANAGEMENT_TOKEN  Convex team access token (or project access token).
//   CONVEX_PROJECT           "<team-slug>/<project-slug>", as in the dashboard's
//                            URL. Not needed with a project access token.
//   DRY_RUN=1                Lists what would be deleted without deleting it.
//
// Only deployments of type "preview" are ever deleted.
const apiUrl = process.env.CONVEX_API_URL ?? "https://api.convex.dev/v1";
const token = process.env.CONVEX_MANAGEMENT_TOKEN;
const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";
const [command, branchArgument] = process.argv.slice(2);

if (!token) {
  fail("CONVEX_MANAGEMENT_TOKEN is not set.");
}
if (command !== "branch" && command !== "orphans") {
  fail("Usage: delete-convex-previews.mjs branch <branch> | orphans");
}
if (command === "branch" && !branchArgument) {
  fail("Missing the branch name.");
}

const projectId = await resolveProjectId();
const previews = await api(
  "GET",
  `/projects/${encodeURIComponent(projectId)}/list_deployments?deploymentType=preview`,
).then((deployments) =>
  deployments.filter((deployment) => deployment.deploymentType === "preview"),
);
console.log(`Found ${previews.length} preview deployment(s).`);

const toDelete =
  command === "branch"
    ? previews.filter((deployment) => matchesBranch(deployment, branchArgument))
    : orphans(previews);

if (toDelete.length === 0) {
  console.log("Nothing to delete.");
}
for (const deployment of toDelete) {
  const label = `${deployment.name} (${deployment.previewIdentifier ?? deployment.reference})`;
  if (dryRun) {
    console.log(`Would delete ${label}.`);
    continue;
  }
  await api(
    "POST",
    `/deployments/${encodeURIComponent(deployment.name)}/delete`,
  );
  console.log(`Deleted ${label}.`);
}

function orphans(deployments) {
  const keep = (process.env.KEEP_BRANCHES ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const minAgeHours = Number(process.env.ORPHAN_MIN_AGE_HOURS ?? "24");
  const cutoff = Date.now() - minAgeHours * 3_600_000;
  return deployments.filter(
    (deployment) =>
      !keep.some((branch) => matchesBranch(deployment, branch)) &&
      (deployment.lastDeployTime ?? deployment.createTime) < cutoff,
  );
}

// `convex deploy` names a preview after the Git branch (VERCEL_GIT_COMMIT_REF),
// and the deployment's reference is that name made URL-safe ("preview/<slug>").
function matchesBranch(deployment, branch) {
  return (
    deployment.previewIdentifier === branch ||
    deployment.reference === `preview/${slugify(branch)}`
  );
}

function slugify(branch) {
  return branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function resolveProjectId() {
  const project = process.env.CONVEX_PROJECT?.trim();
  if (project) {
    const [teamSlug, projectSlug] = project.split("/");
    const response = await api(
      "GET",
      `/teams/${encodeURIComponent(teamSlug)}/projects/${encodeURIComponent(projectSlug)}`,
    );
    return response.id;
  }
  const details = await api("GET", "/token_details");
  if (details.type === "projectToken" && details.projectId !== undefined) {
    return details.projectId;
  }
  fail(
    "The token is not a project access token: set CONVEX_PROJECT to <team-slug>/<project-slug>.",
  );
}

async function api(method, path) {
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    fail(
      `${method} ${path} failed: ${response.status} ${await response.text()}`,
    );
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
