// A fake Resend API for the end-to-end tests: it accepts emails the way
// Resend does and keeps them in memory, so tests can read them instead of
// a real inbox. The local Convex backend sends to it when AUTH_RESEND_URL
// points here (see scripts/e2e-email.mjs).
//
//   POST /emails        Resend's send endpoint (needs a Bearer token)
//   GET  /emails?to=…   emails sent to an address, oldest first (for tests)
//   GET  /health        readiness check
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const port = Number(process.env.FAKE_RESEND_PORT ?? 3221);
const emails = [];

function reply(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  if (request.method === "GET" && url.pathname === "/health") {
    return reply(response, 200, { ok: true });
  }
  if (request.method === "GET" && url.pathname === "/emails") {
    const to = url.searchParams.get("to")?.toLowerCase();
    return reply(response, 200, {
      data: emails.filter((email) => !to || email.to.includes(to)),
    });
  }
  if (request.method === "POST" && url.pathname === "/emails") {
    if (!request.headers.authorization?.startsWith("Bearer ")) {
      return reply(response, 401, { message: "Missing API key" });
    }
    let raw = "";
    for await (const chunk of request) raw += chunk;
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply(response, 422, { message: "Invalid JSON" });
    }
    const to = [body.to].flat().map((address) => String(address).toLowerCase());
    if (!body.from || to.length === 0 || !body.subject) {
      return reply(response, 422, { message: "Missing from, to or subject" });
    }
    const email = {
      id: randomUUID(),
      from: body.from,
      to,
      subject: body.subject,
      text: body.text ?? "",
      html: body.html ?? "",
      createdAt: new Date().toISOString(),
    };
    emails.push(email);
    return reply(response, 200, { id: email.id });
  }
  return reply(response, 404, { message: "Not found" });
});

server.listen(port, "127.0.0.1", () => {
  process.stdout.write(`Fake Resend listening on http://127.0.0.1:${port}\n`);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
