export const REPO_URL = "https://github.com/LoicViennois/magasinage";

/** The commit the running app was built from. */
export const commitSha = __COMMIT_SHA__;
export const shortSha = commitSha.slice(0, 7);
/** The history of `main`, where the running build sits. */
export const historyUrl = `${REPO_URL}/commits/main`;
