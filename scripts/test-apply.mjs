#!/usr/bin/env node
/**
 * Offline Apply fixture validation + optional live mock POST.
 *
 * Usage:
 *   node scripts/test-apply.mjs              # validate fixtures only
 *   SERVER_URL=http://localhost:3000 node scripts/test-apply.mjs
 *
 * Live mode POSTs fixtures/apply-payload.json and apply-payload-fail.json to
 * /api/mock-webhook and /api/apply (requires next start/dev + .env.local mock).
 */

import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const MAX_OPS = 25;
const DESTRUCTIVE = new Set(["hide_bot", "delete_edge"]);
const KNOWN_OPS = new Set([
  "upsert_bot",
  "upsert_group",
  "upsert_human",
  "upsert_routine",
  "set_handoff",
  "set_reports_to",
  "hide_bot",
  "delete_edge",
]);

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
}

function loadJson(rel) {
  const path = join(root, rel);
  if (!existsSync(path)) {
    fail(`Missing fixture ${rel}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    fail(`Invalid JSON in ${rel}: ${e.message}`);
    return null;
  }
}

function validatePayload(label, payload, { expectForceFail = false } = {}) {
  if (!payload) return;
  console.log(`\nValidating ${label}…`);

  if (payload.schema_version !== 1) fail(`${label}: schema_version must be 1`);
  if (typeof payload.board_id !== "string" || !payload.board_id) {
    fail(`${label}: board_id required`);
  }
  if (!Number.isInteger(payload.revision) || payload.revision < 1) {
    fail(`${label}: revision must be positive int`);
  }
  if (!Array.isArray(payload.ops)) {
    fail(`${label}: ops must be array`);
    return;
  }
  if (payload.ops.length === 0) fail(`${label}: ops empty`);
  if (payload.ops.length > MAX_OPS) {
    fail(`${label}: ops cap exceeded (${payload.ops.length} > ${MAX_OPS})`);
  }

  let sawForceFail = false;
  for (const op of payload.ops) {
    if (!op || typeof op !== "object") {
      fail(`${label}: op is not object`);
      continue;
    }
    if (!KNOWN_OPS.has(op.op)) fail(`${label}: unknown op ${op.op}`);
    if (DESTRUCTIVE.has(op.op) && op.confirm !== true) {
      fail(`${label}: destructive ${op.op} requires confirm:true`);
    }
    if ("id" in op && op.id === "force-fail") sawForceFail = true;
  }

  if (expectForceFail && !sawForceFail) {
    fail(`${label}: expected an op with id force-fail`);
  }
  if (!expectForceFail && sawForceFail) {
    fail(`${label}: unexpected force-fail id in accept fixture`);
  }

  if (process.exitCode !== 1) {
    console.log(
      `OK ${label}: revision=${payload.revision} ops=${payload.ops.length}`,
    );
  }
}

async function postJson(url, body, headers = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, ok: res.ok, json };
}

async function liveTests(baseUrl) {
  const key = process.env.APPLY_WEBHOOK_KEY || "mock-key";
  const accept = loadJson("fixtures/apply-payload.json");
  const failFix = loadJson("fixtures/apply-payload-fail.json");
  if (!accept || !failFix) return;

  console.log(`\nLive tests against ${baseUrl}`);

  const mockAccept = await postJson(
    `${baseUrl}/api/mock-webhook`,
    accept,
    {
      Authorization: `Bearer ${key}`,
      "X-Automation-Key": key,
    },
  );
  console.log(
    `mock-webhook ACCEPT: status=${mockAccept.status} ok=${mockAccept.json?.ok}`,
  );
  if (!mockAccept.ok || mockAccept.json?.ok !== true) {
    fail("mock-webhook should accept apply-payload.json");
  }

  const mockFail = await postJson(
    `${baseUrl}/api/mock-webhook`,
    failFix,
    {
      Authorization: `Bearer ${key}`,
      "X-Automation-Key": key,
    },
  );
  console.log(
    `mock-webhook FAIL: status=${mockFail.status} ok=${mockFail.json?.ok} error=${mockFail.json?.error}`,
  );
  if (mockFail.status !== 422) {
    fail("mock-webhook should 422 on force-fail fixture");
  }

  // Use a high unique revision to avoid stale-revision 409 against prior applies.
  const applyBody = {
    payload: {
      ...accept,
      board_id: `test-apply-${Date.now()}`,
      revision: 1,
      force: true,
    },
  };
  const applyAccept = await postJson(`${baseUrl}/api/apply`, applyBody);
  console.log(
    `api/apply ACCEPT: status=${applyAccept.status} accepted=${applyAccept.json?.accepted}`,
  );
  if (!applyAccept.ok || applyAccept.json?.accepted !== true) {
    fail(
      `api/apply should accept mock forward: ${JSON.stringify(applyAccept.json)}`,
    );
  }

  const applyFailBody = {
    payload: {
      ...failFix,
      board_id: `test-fail-${Date.now()}`,
      revision: 1,
      force: true,
    },
  };
  const applyFail = await postJson(`${baseUrl}/api/apply`, applyFailBody);
  console.log(
    `api/apply FAIL: status=${applyFail.status} accepted=${applyFail.json?.accepted} message=${applyFail.json?.message}`,
  );
  if (applyFail.json?.accepted === true) {
    fail("api/apply should not accept force-fail fixture");
  }
}

const accept = loadJson("fixtures/apply-payload.json");
const failFix = loadJson("fixtures/apply-payload-fail.json");
validatePayload("fixtures/apply-payload.json", accept);
validatePayload("fixtures/apply-payload-fail.json", failFix, {
  expectForceFail: true,
});

const serverUrl = process.env.SERVER_URL?.replace(/\/$/, "");
if (serverUrl) {
  await liveTests(serverUrl);
} else {
  console.log(
    "\nOffline only. To hit mock webhook:\n  SERVER_URL=http://localhost:3000 npm run test:apply",
  );
}

if (process.exitCode === 1) {
  console.error("\ntest-apply FAILED");
  process.exit(1);
}
console.log("\ntest-apply PASSED");
