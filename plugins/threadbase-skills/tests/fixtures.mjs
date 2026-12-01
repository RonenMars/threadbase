// Shared builders for the tb-qa tests. All identifiers are made up.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "../skills/integration-by-batches/qa-github.mjs";
import { PROJECT_TITLE, bootstrap } from "../skills/integration-by-batches/tb-qa.mjs";
import { fakeGitHub } from "./fake-github.mjs";

export const M = "threadbase-mobile";
export const S = "threadbase-streamer";
export const sha = (c) => c.repeat(40);

export function newLog(text = "# QA log\n") {
  const path = join(mkdtempSync(join(tmpdir(), "tbqa-")), "log.md");
  writeFileSync(path, text);
  return path;
}
export const read = (p) => readFileSync(p, "utf8");
export const approve = (log, batch, key) => writeFileSync(log, `${read(log)}qa_verdict: ${batch} approved 2026-11-29T12:00 build ${key} "good"\n`);

export const mobileBuild = (commit = sha("a"), extra = {}) => ({
  sha: commit,
  qaTag: "test-dev/v1.0.0-aaaaaaa-20261129",
  contains: [{ pr: 11, head: sha("1") }],
  artifacts: [{ platform: "ios", appVersion: "1.0.0", buildNumber: 250, workflowRunId: 999, firebaseReleaseId: "rel0abc", verification: "release rel0abc build 250 listed" }],
  ...extra,
});
export const mobileSpec = (extra = {}) => ({
  repo: M, run: "2026-11-29_12-00", batch: "B1", title: "Subagent status", summary: "Shows what a subagent is doing.", scope: "Paired", userFacing: true,
  prs: [{ number: 11 }],
  tests: [
    { id: "T1", text: "Open a session", expected: "the status chip shows", paths: ["components/chip.tsx"] },
    { id: "T2", text: "Open settings", expected: "nothing changed", paths: ["app/settings/"] },
  ],
  ...extra,
});
export const streamerBuild = (commit = sha("b"), extra = {}) => ({
  sha: commit, version: `1.156.0+${commit.slice(0, 7)}`, target: "local", checkpoint: "deployed 2026-11-29 12:00",
  contains: [{ pr: 21, head: sha("2") }],
  verification: { healthVersion: `1.156.0+${commit.slice(0, 7)}`, dirty: false },
  ...extra,
});
export const streamerSpec = (extra = {}) => ({
  repo: S, run: "2026-11-29_12-00", batch: "S1", title: "Subagent status API", summary: "Reports subagent status.", scope: "Streamer",
  prs: [{ number: 21 }], tests: [{ id: "T1", text: "Request the session", expected: "the field is present" }],
  ...extra,
});

export function world() {
  const w = fakeGitHub();
  w.pull(M, 11, sha("1"));
  w.pull(S, 21, sha("2"));
  bootstrap(w.gh);
  return w;
}
export const dep = (issue, extra = {}) => ({ repo: S, issue, level: "qa", condition: "deployed", localPr: 11, upstreamPr: 21, contract: "GET /api/sessions returns subagentStatus", ...extra });
export const fails = (fn, code, pattern) =>
  assert.throws(fn, (e) => {
    assert.equal(e.code, code, e.message);
    if (pattern) assert.match(e.message, pattern);
    return true;
  });

/** Runs `run(gh)` on the real client with a recording exec: nothing is sent. Returns every call, REST as {method, path}, GraphQL as {query}. */
export function recordCalls(reply, run) {
  const calls = [];
  const gh = createClient({
    exec: (args, input) => {
      const call = args[1] === "graphql" ? { query: JSON.parse(input).query } : { method: args[2], path: args[5] };
      calls.push(call);
      return JSON.stringify(reply(call));
    },
  });
  run(gh);
  return calls;
}
export const writesIn = (calls) => calls.filter((c) => (c.method ? c.method !== "GET" : /^\s*mutation\b/.test(c.query)));

/** GraphQL replies for one open board holding `items` (raw ProjectV2Item nodes). */
export const boardReply = (items) => ({ query }) => {
  if (/projectsV2\(/.test(query)) return { data: { user: { projectsV2: { nodes: [{ id: "P1", title: PROJECT_TITLE, closed: false }], pageInfo: { hasNextPage: false } } } } };
  if (/items\(first/.test(query)) return { data: { node: { items: { pageInfo: { hasNextPage: false }, nodes: items } } } };
  return { data: { node: { id: "P1", number: 2, title: PROJECT_TITLE, fields: { nodes: [] }, repositories: { nodes: [] }, views: { nodes: [] } } } };
};
