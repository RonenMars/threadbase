import assert from "node:assert/strict";
import { test } from "node:test";
import { REPOS } from "../skills/integration-by-batches/qa-body.mjs";
import { FIELDS, PROJECT_TITLE, main } from "../skills/integration-by-batches/tb-qa.mjs";
import { M, S, fails, recordCalls, world, writesIn } from "./fixtures.mjs";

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

// ---------- fake board ----------

/** An open issue in the fake; `pr: true` makes it a pull request. */
function issue(w, repo, number, extra = {}) {
  const i = { repo, number, id: number, nodeId: `I_${repo}_${number}`, title: `Issue ${number}`, body: "", labels: ["P2", "bug"], state: "open", author: "RonenMars", url: "", ...extra };
  w.db.issues.push(i);
  return i;
}
/** Puts an issue on the board without counting as a write. */
const card = (w, i) => w.db.items.push({ id: `PVTI_${i.repo}_${i.number}`, projectId: w.db.projects[0].id, contentId: i.nodeId, values: {} });
const run = (w, ...args) => {
  w.db.writes.length = 0;
  return main(["sync", ...args], w.gh);
};
const refs = (list) => list.map((a) => a.issue);

// ---------- 2 what sync would add ----------

test("sync lists open issues not yet on the board and skips pull requests, wave records, carded and excluded issues", () => {
  const w = world();
  issue(w, M, 1);
  issue(w, M, 2, { pr: true });
  issue(w, M, 3, { labels: ["tb-qa"] });
  issue(w, M, 4, { labels: ["threadwave:run"] });
  issue(w, M, 5, { labels: [], body: "<!-- tb-qa:repo=threadbase-mobile;run=r1;batch=B1 -->" });
  issue(w, M, 6, { state: "closed" });
  for (const n of [1646, 1647, 1648]) card(w, issue(w, M, n, { labels: [] }));
  issue(w, S, 7);
  issue(w, S, 8);
  issue(w, "threadbase-website", 9);
  const r = run(w, "--exclude", `${S}#7`);
  assert.equal(r.dryRun, true);
  assert.deepEqual(refs(r.add), [`${M}#1`, `${S}#8`, "threadbase-website#9"]);
  assert.deepEqual(r.counts[M], { issues: 7, pulls: 1, waves: 3, carded: 3, excluded: 0, held: 0, add: 1 });
  assert.deepEqual(r.counts[S], { issues: 2, pulls: 0, waves: 0, carded: 0, excluded: 1, held: 0, add: 1 });
  assert.deepEqual(w.db.writes, []);
});

test("sync reads its own 17 repositories and leaves REPOS as mobile and streamer", () => {
  const w = world();
  const r = run(w);
  assert.equal(Object.keys(r.counts).length, 17);
  assert.ok(["threadbase", "homebrew-threadbase", "threadbase-website", M, S].every((repo) => repo in r.counts));
  assert.ok(!Object.keys(r.counts).some((repo) => /zipzip/i.test(repo)));
  assert.deepEqual(REPOS, [M, S]);
});

test("sync stops before reading any issue when a repository is missing or archived", () => {
  for (const [meta, pattern] of [[null, /threadbase-relay is missing/], [{ archived: true }, /threadbase-relay is archived/]]) {
    const w = world();
    w.db.repoMeta.set("threadbase-relay", meta);
    w.db.fail.set("listOpenIssues", new Error("read issues before checking every repository"));
    fails(() => run(w), 1, pattern);
  }
});

test("a short read stops sync with nothing written", () => {
  const w = world();
  issue(w, S, 1);
  w.db.repoMeta.set(S, { openIssues: 2 });
  fails(() => run(w), 1, /threadbase-streamer: read 1 open issues and pull requests, GitHub counts 2/);
  assert.deepEqual(w.db.writes, []);
});

test("sync warns about an active owned threadbase repository it does not read", () => {
  const w = world();
  w.db.ownedRepos = [{ name: "threadbase-new", archived: false }, { name: "threadbase-cli", archived: true }, { name: "ZipZip", archived: false }, { name: M, archived: false }];
  assert.deepEqual(run(w).warnings, ['threadbase-new has "threadbase" in its name but is not on sync\'s list; its issues are not read']);
});

test("sync reads every page of open issues through the real client", () => {
  const many = Array.from({ length: 150 }, (_, k) => rawIssue(k + 1));
  const reply = (call) => {
    const m = /^repos\/RonenMars\/threadbase-mobile(\/issues)?/.exec(call.path ?? "");
    if (!m) return syncReply(call);
    if (!m[1]) return { name: M, archived: false, open_issues_count: 150 };
    return /[?&]page=1(&|$)/.test(call.path) ? many.slice(0, 100) : /[?&]page=2(&|$)/.test(call.path) ? many.slice(100) : [];
  };
  let r;
  const calls = recordCalls(reply, (gh) => (r = main(["sync"], gh)));
  assert.equal(r.counts[M].add, 150);
  assert.deepEqual(calls.filter((c) => c.path?.startsWith(`repos/RonenMars/${M}/issues`)).map((c) => c.path), [1, 2].map((p) => `repos/RonenMars/${M}/issues?state=open&per_page=100&page=${p}`));
});

// ---------- 3 held issues ----------

/** Three held issues whose title, body and author must never be printed. */
function heldWorld() {
  const w = world();
  issue(w, M, 21, { title: "HELD-TITLE-21", body: "see /Users/alice/private-notes" });
  issue(w, M, 22, { title: "HELD-TITLE-22", labels: ["security", "P1"] });
  issue(w, S, 23, { title: "HELD-TITLE-23", author: "someone-else", body: "<!-- tb-qa:repo=threadbase-streamer;run=r;batch=B9 -->" });
  issue(w, S, 24, { title: "plain" });
  return w;
}
const SECRETS = ["HELD-TITLE", "/Users/alice", "private-notes", "someone-else"];
const leaks = (out) => SECRETS.filter((x) => JSON.stringify(out).includes(x));

test("sensitive, security-labelled and non-owner issues are held by number and rule, never by value", () => {
  const w = heldWorld();
  const r = run(w);
  assert.deepEqual(refs(r.add), [`${S}#24`]);
  assert.deepEqual(r.held, [
    { issue: `${M}#21`, rules: ["local path"] },
    { issue: `${M}#22`, rules: ["security label"] },
    { issue: `${S}#23`, rules: ["author is not the owner"] },
  ]);
  assert.equal(r.counts[M].held, 2);
  assert.deepEqual(leaks(r), []);
});

test("--approve adds a held issue without printing its title; on anything else it is ignored with a warning", () => {
  const w = heldWorld();
  issue(w, M, 25, { labels: ["tb-qa"] });
  const r = run(w, "--approve", `${M}#21`, "--approve", `${S}#23`, "--approve", `${S}#24`, "--approve", `${M}#25`);
  assert.deepEqual(r.add.map(({ fields, ...a }) => a), [{ issue: `${M}#21`, approved: true }, { issue: `${S}#23`, approved: true }, { issue: `${S}#24`, title: "plain" }]);
  assert.deepEqual(refs(r.held), [`${M}#22`]);
  assert.deepEqual(r.warnings, [`--approve ${S}#24 ignored: it is not a held issue`, `--approve ${M}#25 ignored: it is not a held issue`]);
  assert.deepEqual(leaks(r), []);
});

// ---------- 4 labels to fields ----------

test("each P label sets Priority and every other label sets the option of the same name in Work Type or Tags", () => {
  const options = (name) => FIELDS.find((f) => f.name === name).options.map((o) => o.name);
  const rows = [
    ...options("Priority").map((l) => [l, { Priority: l }]),
    ...options("Work Type").map((l) => [l, { "Work Type": [l] }]),
    ...options("Tags").map((l) => [l, { Tags: [l] }]),
  ];
  assert.equal(rows.length, 4 + 5 + 12);
  const w = world();
  rows.forEach(([label], k) => issue(w, M, k + 1, { labels: [label, ...(label.startsWith("P") ? [] : ["P3"])] }));
  // security also holds the issue; approving it shows the mapping.
  const sec = rows.findIndex(([l]) => l === "security") + 1;
  const r = run(w, "--approve", `${M}#${sec}`);
  assert.deepEqual(r.held, []);
  rows.forEach(([label, want], k) => {
    const priority = label.startsWith("P") ? {} : { Priority: "P3" };
    assert.deepEqual(r.add[k].fields, { Repos: [M], ...priority, ...want }, label);
  });
  assert.deepEqual(r.unmapped, {});
  assert.deepEqual(r.noPriority, []);
});

test("no P label leaves Priority empty and is listed; a label with no option is listed, not dropped silently", () => {
  const w = world();
  issue(w, S, 1, { labels: ["bug", "ux", "wontfix"] });
  issue(w, S, 2, { labels: ["P1", "enhancement", "wontfix", "later"] });
  const r = run(w);
  assert.deepEqual(r.add.map((a) => a.fields), [
    { Repos: [S], "Work Type": ["bug"], Tags: ["ux"] },
    { Repos: [S], Priority: "P1", "Work Type": ["enhancement"] },
  ]);
  assert.deepEqual(r.noPriority, [`${S}#1`]);
  assert.deepEqual(r.unmapped, { wontfix: [`${S}#1`, `${S}#2`], later: [`${S}#2`] });
});
