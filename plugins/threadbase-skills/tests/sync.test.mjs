import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELDS, PROJECT_TITLE, main } from "../skills/integration-by-batches/tb-qa.mjs";
import { recordCalls, writesIn } from "./fixtures.mjs";

// ---------- raw GitHub replies for the real client ----------

const rawIssue = (number, extra = {}) => ({
  number, id: number, node_id: `I_${number}`, title: `Issue ${number}`, body: "", state: "open",
  user: { login: "RonenMars" }, html_url: `https://github.com/RonenMars/x/issues/${number}`, labels: [{ name: "P2" }, { name: "bug" }], ...extra,
});
const RAW = {
  "threadbase-mobile": [rawIssue(1), rawIssue(2, { pull_request: {} }), rawIssue(1646, { labels: [] })],
  "threadbase-streamer": [rawIssue(3, { labels: [{ name: "tb-qa" }] }), rawIssue(4, { labels: [{ name: "security" }] })],
};
const rawField = (f, i) => {
  const options = f.options?.map((o) => ({ id: `O-${o.name}`, ...o }));
  return { __typename: "ProjectV2Field", id: `F${i}`, databaseId: i, name: f.name, dataType: f.dataType, ...(f.dataType === "MULTI_SELECT" ? { multiSelectOptions: options } : options ? { options } : {}) };
};
const rawCard = (repo, number) => ({
  id: `PVTI_${number}`, type: "ISSUE",
  content: { number, title: `Issue ${number}`, url: "", state: "OPEN", body: "", author: { login: "RonenMars" }, labels: { nodes: [] }, repository: { name: repo } },
});
/** Replies for every read sync makes: the 17 repos, their open issues, and a board holding mobile #1646. */
function syncReply({ method, path, query }) {
  if (method === "GET") {
    if (path.startsWith("users/")) return [];
    const [, repo, issues] = /^repos\/RonenMars\/([^/?]+)(\/issues)?/.exec(path);
    const list = RAW[repo] ?? [];
    return issues ? (/[?&]page=1(&|$)/.test(path) ? list : []) : { name: repo, archived: false, open_issues_count: list.length };
  }
  if (/projectsV2\(/.test(query)) return { data: { user: { projectsV2: { nodes: [{ id: "P1", number: 2, title: PROJECT_TITLE, closed: false }], pageInfo: { hasNextPage: false } } } } };
  if (/items\(first/.test(query)) return { data: { node: { items: { pageInfo: { hasNextPage: false }, nodes: [rawCard("threadbase-mobile", 1646)] } } } };
  return { data: { node: { id: "P1", number: 2, title: PROJECT_TITLE, fields: { nodes: FIELDS.map(rawField) }, repositories: { nodes: [] }, views: { nodes: [] } } } };
}

// ---------- 1 the dry run writes nothing ----------

test("a sync dry run through the real client sends only GET requests and no mutation", () => {
  let result;
  const calls = recordCalls(syncReply, (gh) => (result = main(["sync"], gh)));
  assert.deepEqual(writesIn(calls), []);
  assert.equal(result.dryRun, true);
  // Not vacuous: it read every repo's open issues and the board's cards.
  const issueReads = calls.filter((c) => /^repos\/RonenMars\/[^/]+\/issues\?state=open/.test(c.path ?? ""));
  assert.equal(new Set(issueReads.map((c) => c.path.split("/")[2])).size, 17);
  assert.ok(calls.some((c) => /items\(first/.test(c.query ?? "")));
});
