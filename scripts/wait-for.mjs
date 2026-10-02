// Waits until a URL answers with a 2xx status: `node scripts/wait-for.mjs <url> [timeoutSeconds]`.
const [url, timeoutSeconds = "180"] = process.argv.slice(2);
const deadline = Date.now() + Number(timeoutSeconds) * 1000;
while (Date.now() < deadline) {
  const ok = await fetch(url)
    .then((response) => response.ok)
    .catch(() => false);
  if (ok) {
    process.exit(0);
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
}
process.stderr.write(`Timed out waiting for ${url}\n`);
process.exit(1);
