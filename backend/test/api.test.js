import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "test";
process.env.DATABASE_FILE = `./test-db-${Date.now()}.sqlite`;
process.env.PORT = "0";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const dbPath = path.resolve(rootDir, process.env.DATABASE_FILE);

const { bootstrap } = await import("../src/server.js");
const { closeDb } = await import("../src/db.js");

let server;
let baseUrl;

test.before(async () => {
  server = await bootstrap();
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await closeDb();
  try {
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  } catch {}
});

test("GET /api/health returns ok", async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ok, true);
});

test("POST /api/chat validates payload", async () => {
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId: "abc" })
  });
  assert.equal(res.status, 400);
});

test("Unknown query returns strict fallback and stores messages", async () => {
  const sessionId = "session-test-1";
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId,
      message: "zxqvpl mnrtyu klpqwe service"
    })
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.reply, "Sorry, I don't have information about that.");

  const convoRes = await fetch(`${baseUrl}/api/conversations/${sessionId}`);
  assert.equal(convoRes.status, 200);
  const messages = await convoRes.json();
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "user");
  assert.equal(messages[1].role, "assistant");
});

test("GET /api/sessions returns active session list", async () => {
  const res = await fetch(`${baseUrl}/api/sessions`);
  assert.equal(res.status, 200);
  const sessions = await res.json();
  assert.ok(Array.isArray(sessions));
  assert.ok(sessions.length >= 1);
  assert.ok(typeof sessions[0].sessionId === "string");
});
