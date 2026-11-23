const REPO_URL = "https://github.com/LoicViennois/magasinage";

/** The commit the running app was built from. */
export const commitSha = __COMMIT_SHA__;
export const shortSha = commitSha.slice(0, 7);
export const commitUrl =
  commitSha === "dev" ? REPO_URL : `${REPO_URL}/commit/${commitSha}`;
