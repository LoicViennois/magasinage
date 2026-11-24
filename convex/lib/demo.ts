// Demo accounts seeded on preview deployments (see convex/seed.ts). The
// addresses route to the maintainer's mailbox, so sign-in links sent to them
// can be received when testing a Vercel preview. The first one becomes admin.
export const DEMO_USERS = [
  { name: "Alice Demo", email: "alice@loicviennois.dev" },
  { name: "Bob Demo", email: "bob@loicviennois.dev" },
];

export function isDemoEmail(email: string) {
  return DEMO_USERS.some((demo) => demo.email === email.toLowerCase());
}
