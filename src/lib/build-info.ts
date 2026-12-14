export const REPO_URL = "https://github.com/LoicViennois/magasinage";

/** The commit the running app was built from. */
export const commitSha = __COMMIT_SHA__;
export const shortSha = commitSha.slice(0, 7);
/** The history of `main`, where the running build sits. */
export const historyUrl = `${REPO_URL}/commits/main`;
/** The exact code of the running build, or the repository in dev. */
export const commitUrl =
  commitSha === "dev" ? REPO_URL : `${REPO_URL}/commit/${commitSha}`;
export const SPONSOR_URL = "https://github.com/sponsors/LoicViennois";
export const CONTACT_EMAIL = "contact@loicviennois.com";
