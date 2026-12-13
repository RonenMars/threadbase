import assert from "node:assert/strict";
import { test } from "node:test";
import { REPOS } from "../skills/integration-by-batches/qa-body.mjs";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIELDS, PROJECT_TITLE, main, sync } from "../skills/integration-by-batches/tb-qa.mjs";
import { M, S, fails, newLog, read, recordCalls, world, writesIn } from "./fixtures.mjs";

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
  const calls = recordCalls(syncReply, (gh) => (result = main(["sync", "--journal", journalPath()], gh)));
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
  return main(["sync", "--journal", journalPath(), ...args], w.gh);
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
  const calls = recordCalls(reply, (gh) => (r = main(["sync", "--journal", journalPath()], gh)));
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

// ---------- 5 --apply ----------

const NOW = "2026-12-02T10:00:00.000Z";
const LATER = "2026-12-02T10:05:00.000Z";
/** A journal path that does not exist yet, outside any repository. */
const journalPath = () => newLog().replace(/log\.md$/, "state/sync-journal.log");
function apply(w, journal, { gh = w.gh, now = NOW, ...opts } = {}) {
  w.db.writes.length = 0;
  const sleeps = [];
  const r = sync(gh, { apply: true, journal, now, sleep: (ms) => sleeps.push(ms), ...opts });
  return { r, sleeps, writes: [...w.db.writes] };
}
const cardOf = (w, i) => w.db.items.find((c) => c.contentId === i.nodeId);
/** w.gh, except the nth setField fails with `error`. */
function failingSetField(w, n, error) {
  let calls = 0;
  return new Proxy(w.gh, { get: (t, name) => (name === "setField" ? (...a) => (++calls === n ? (() => { throw error; })() : t.setField(...a)) : t[name]) });
}
const RATE = new Error("setField: GitHub refused the request. API rate limit exceeded for user. retry-after: 30");

test("--apply adds each card and sets only Repos, Priority, Work Type and Tags, pacing every write after the first", () => {
  const w = world();
  const i = issue(w, M, 1, { labels: ["P1", "bug", "ux", "wontfix"] });
  const journal = journalPath();
  const { r, sleeps, writes } = apply(w, journal);
  assert.equal(r.dryRun, false);
  assert.deepEqual(writes, ["addItem", "setField", "setField", "setField", "setField"]);
  assert.deepEqual(sleeps, [1000, 1000, 1000, 1000]);
  const c = cardOf(w, i);
  assert.deepEqual(c.values, { Repos: [M], Priority: "P1", "Work Type": ["bug"], Tags: ["ux"] });
  assert.deepEqual(i.labels, ["P1", "bug", "ux", "wontfix"]);
  assert.equal(read(journal), `adding: ${M}#1 ${NOW}\nadded: ${M}#1 ${c.id}\nfields: ${M}#1 ${c.id}\n`);
  assert.deepEqual(r.added, [`${M}#1`]);
});

test("a dry run writes no journal, and a second --apply adds nothing", () => {
  const w = world();
  issue(w, M, 1);
  issue(w, S, 2);
  const journal = journalPath();
  run(w, "--journal", journal);
  assert.equal(existsSync(journal), false);
  apply(w, journal);
  const again = apply(w, journal, { now: LATER });
  assert.deepEqual(again.writes, []);
  assert.deepEqual(again.r.added, []);
  assert.equal(again.r.counts[M].carded, 1);
});

test("a rate limit stops --apply cleanly, and the rerun repairs only that card's empty fields and continues", () => {
  const w = world();
  const one = issue(w, M, 1, { labels: ["P2", "bug"] });
  const two = issue(w, M, 2, { labels: ["P3", "ux"] });
  const byHand = issue(w, S, 3, { labels: ["P1", "bug"] });
  card(w, byHand);
  const journal = journalPath();
  fails(() => apply(w, journal, { gh: failingSetField(w, 2, RATE) }), 4, /rate limit after 2 writes; nothing else was written\. Rerun the same command in 30 seconds to continue/);
  assert.deepEqual(cardOf(w, one).values, { Repos: [M] });
  assert.equal(cardOf(w, two), undefined);

  cardOf(w, one).values.Repos = [S]; // changed by hand: not empty, so not repaired
  const { r, writes } = apply(w, journal, { now: LATER });
  assert.deepEqual(writes, ["setField", "setField", "addItem", "setField", "setField", "setField"]);
  assert.deepEqual(cardOf(w, one).values, { Repos: [S], Priority: "P2", "Work Type": ["bug"] });
  assert.deepEqual(cardOf(w, two).values, { Repos: [M], Priority: "P3", Tags: ["ux"] });
  assert.deepEqual(cardOf(w, byHand).values, {});
  assert.deepEqual(r.repaired, [{ issue: `${M}#1`, fields: ["Priority", "Work Type"] }]);
  assert.deepEqual(r.added, [`${M}#2`]);
  // Done: a third run touches nothing, not even fields emptied by hand since.
  cardOf(w, one).values = {};
  assert.deepEqual(apply(w, journal, { now: LATER }).writes, []);
});

test("a rate limit with no retry-after asks for a minute", () => {
  const w = world();
  issue(w, M, 1);
  fails(() => apply(w, journalPath(), { gh: failingSetField(w, 1, new Error("API rate limit exceeded")) }), 4, /after 1 writes.*in 60 seconds/);
});

test("a journal card not listed yet waits two minutes, and one removed from the board is not added back", () => {
  const w = world();
  issue(w, M, 1);
  issue(w, M, 2);
  issue(w, M, 3);
  issue(w, M, 4, { labels: ["security"] });
  const journal = journalPath();
  mkdirSync(join(journal, ".."), { recursive: true });
  writeFileSync(journal, `adding: ${M}#1 2026-12-02T09:59:00.000Z\nadding: ${M}#2 2026-12-02T09:00:00.000Z\nadded: ${M}#2 PVTI_gone\nadding: ${M}#3 2026-12-02T09:00:00.000Z\nadding: ${M}#4 2026-12-02T09:00:00.000Z\n`);
  const { r, writes } = apply(w, journal);
  // #3's add never finished, so it is added; #4 was approved then and is held again without --approve.
  assert.deepEqual(r.added, [`${M}#3`]);
  assert.deepEqual(refs(r.held), [`${M}#4`]);
  assert.deepEqual(writes.filter((x) => x === "addItem"), ["addItem"]);
  assert.deepEqual(r.warnings, [
    `${M}#1: added under two minutes ago and not listed yet; not added again. Rerun in two minutes.`,
    `${M}#2: sync added it before and it is no longer on the board; not added again`,
  ]);
});

test("the journal must live outside every repository", () => {
  const w = world();
  issue(w, M, 1);
  const repo = join(newLog(), "..");
  mkdirSync(join(repo, ".git"));
  fails(() => apply(w, join(repo, "deep", "journal.log")), 2, /inside a git repository/);
  assert.deepEqual(w.db.writes, []);
});

// ---------- 6 --rollback ----------

/** Two cards sync added and one added by hand. */
function syncedWorld() {
  const w = world();
  const ours = [issue(w, M, 1), issue(w, S, 2)];
  const byHand = issue(w, M, 3);
  const journal = journalPath();
  apply(w, journal, { exclude: [`${M}#3`] });
  card(w, byHand);
  return { w, journal, ours, byHand };
}
const rollback = (w, journal, ...args) => {
  w.db.writes.length = 0;
  return main(["sync", "--rollback", "--journal", journal, ...args], w.gh);
};

test("sync --rollback is a dry run that lists only the cards sync added", () => {
  const { w, journal } = syncedWorld();
  const r = rollback(w, journal);
  assert.equal(r.dryRun, true);
  assert.deepEqual(r.archive, [`${M}#1`, `${S}#2`]);
  assert.deepEqual(w.db.writes, []);
});

test("sync --rollback --apply archives only the journal's cards and deletes nothing", () => {
  const { w, journal, ours, byHand } = syncedWorld();
  const before = read(journal);
  const r = rollback(w, journal, "--apply");
  assert.deepEqual(r.archived, [`${M}#1`, `${S}#2`]);
  assert.deepEqual(w.db.writes, ["archiveItem", "archiveItem"]);
  assert.deepEqual(ours.map((i) => cardOf(w, i).archived), [true, true]);
  assert.equal(cardOf(w, byHand).archived, undefined);
  assert.deepEqual(w.db.issues.map((i) => i.state), ["open", "open", "open"]);
  assert.equal(read(journal), `${before}archived: ${M}#1 ${cardOf(w, ours[0]).id}\narchived: ${S}#2 ${cardOf(w, ours[1]).id}\n`);
  // Archived cards are no longer listed: a second rollback has nothing to do, and sync does not add them back.
  assert.deepEqual(rollback(w, journal, "--apply").archived, []);
  assert.deepEqual(w.db.writes, []);
  assert.deepEqual(sync(w.gh, { journal, now: LATER }).add, []);
});

test("rollback sends GitHub the archive mutation, never a delete", () => {
  const journal = journalPath();
  mkdirSync(join(journal, ".."), { recursive: true });
  writeFileSync(journal, `adding: ${M}#1646 ${NOW}\nadded: ${M}#1646 PVTI_1646\nadding: ${M}#9 ${NOW}\nadded: ${M}#9 PVTI_9\n`);
  let r;
  const calls = recordCalls(syncReply, (gh) => (r = sync(gh, { rollback: true, apply: true, journal, sleep: () => {} })));
  assert.deepEqual(r.archived, [`${M}#1646`]);
  const writes = writesIn(calls);
  assert.equal(writes.length, 1);
  assert.match(writes[0].query, /archiveProjectV2Item\(input:\{projectId:\$projectId,itemId:\$itemId\}\)/);
  assert.ok(!calls.some((c) => /delete/i.test(c.query ?? c.path ?? "")));
});

// ---------- check ----------

const check = (w, ...args) => run(w, "--check", ...args);
const setCard = (w, i, values) => {
  card(w, i);
  w.db.items.at(-1).values = values;
};
const wave = (w, repo, number, stage, prs, extra = {}) => {
  const body = `<!-- tb-qa:begin overview -->\n## Pull requests\n\n${prs.map((p) => `- ${p}`).join("\n")}\n<!-- tb-qa:end overview -->\n- #999 outside the overview`;
  const i = issue(w, repo, number, { labels: ["tb-qa"], body, ...extra });
  setCard(w, i, { "QA Stage": stage, Status: "Todo" });
  return i;
};

test("sync --check through the real client reads each card's issue state and Status, and sends no write", () => {
  const reply = (call) => {
    const out = syncReply(call);
    const card = out.data?.node?.items?.nodes[0];
    if (card && /status: fieldValueByName\(name:"Status"\)/.test(call.query)) card.status = { name: "Done" };
    return out;
  };
  let result;
  const calls = recordCalls(reply, (gh) => (result = main(["sync", "--check", "--journal", journalPath()], gh)));
  assert.deepEqual(writesIn(calls), []);
  assert.match(result.drift.find((d) => d.issue === `${M}#1646`).problem, /open.*Done/);
});

test("--check reports nothing on a board that matches, and never writes", () => {
  const w = world();
  setCard(w, issue(w, M, 1), { Status: "Todo" });
  setCard(w, issue(w, M, 2), { Status: "In Progress" });
  setCard(w, issue(w, M, 3, { state: "closed" }), { Status: "Done" });
  const path = journalPath();
  const result = main(["sync", "--check", "--journal", path], w.gh);
  assert.deepEqual(result.drift, []);
  assert.equal(existsSync(path), false);
  assert.deepEqual(check(w).drift, []);
  assert.deepEqual(w.db.writes, []);
});

test("--check finds an open issue marked Done, a closed one not marked Done, and open issues with no card", () => {
  const w = world();
  setCard(w, issue(w, M, 1), { Status: "Done" });
  setCard(w, issue(w, S, 2, { state: "closed" }), { Status: "In Progress" });
  setCard(w, issue(w, S, 3, { state: "closed" }), {});
  issue(w, M, 4);
  issue(w, M, 5, { labels: ["tb-qa"] });
  issue(w, M, 6);
  issue(w, M, 8, { labels: ["tb-qa"] });
  const { drift } = check(w, "--exclude", `${M}#6`, "--exclude", `${M}#8`);
  assert.deepEqual(refs(drift).sort(), [`${M}#1`, `${M}#4`, `${M}#5`, `${S}#2`, `${S}#3`]);
  assert.deepEqual(w.db.writes, []);
});

test("--check lists a held issue by rule only and does not count it as drift", () => {
  const w = world();
  issue(w, M, 7, { title: "Secret title", labels: ["security"] });
  const result = check(w);
  assert.deepEqual(result.drift, []);
  assert.deepEqual(result.held, [{ issue: `${M}#7`, rules: ["security label"] }]);
  assert.doesNotMatch(JSON.stringify(result), /Secret title/);
});

test("--check finds a wave whose own pull requests have all merged, and leaves one with an open pull request", () => {
  const w = world();
  w.pull(M, 30, "h", { merged: true, mergeCommitSha: "m30" });
  w.pull(M, 31, "h", { merged: true, mergeCommitSha: "m31" });
  w.pull(M, 32, "h");
  wave(w, M, 40, "Queued", ["#30", "#31 second half", `RonenMars/${S}#21 counterpart`]);
  wave(w, M, 41, "In QA", ["#30", "#32"]);
  wave(w, M, 42, "Queued", []);
  wave(w, M, 43, "Cancelled", ["#30"]);
  wave(w, M, 44, "Queued", ["#30"], { state: "closed" });
  w.db.items.at(-1).values.Status = "Done";
  wave(w, M, 45, "", ["#30"], { labels: ["bug"] }); // an ordinary issue, not a wave record
  const { drift } = check(w);
  assert.deepEqual(refs(drift), [`${M}#40`]);
  assert.match(drift[0].problem, /Queued.*merged/);
  assert.deepEqual(w.db.writes, []);
});

test("--check finds a Merged wave only when the latest release contains every merge", () => {
  const w = world();
  for (const n of [30, 31]) w.pull(S, n, "h", { merged: true, mergeCommitSha: `m${n}` });
  w.db.releases.set(`${S}:latest`, { tag_name: "v2.0.0" });
  w.db.history.add(`${S}:m30:v2.0.0`);
  wave(w, S, 50, "Merged", ["#30"]);
  wave(w, S, 51, "Merged", ["#30", "#31"]);
  wave(w, S, 52, "Released", ["#30"], { state: "closed" });
  w.db.items.at(-1).values.Status = "Done";
  w.pull(M, 33, "h", { merged: true, mergeCommitSha: "m33" });
  wave(w, M, 53, "Merged", ["#33"]); // mobile has no release at all, so nothing may be asked about one
  w.db.history.add(`${M}:m33:undefined`);
  const { drift } = check(w);
  assert.deepEqual(refs(drift), [`${S}#50`]);
  assert.match(drift[0].problem, /v2\.0\.0/);
});

test("--check refuses --apply and --rollback", () => {
  const w = world();
  fails(() => check(w, "--apply"), 2, /--check/);
  fails(() => check(w, "--rollback"), 2, /--check/);
  assert.deepEqual(w.db.writes, []);
});

test("--check finds a card sync added and did not finish", () => {
  const w = world();
  const i = issue(w, M, 60);
  setCard(w, i, { Status: "Todo" });
  const path = journalPath();
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, `adding: ${M}#60 2026-01-01T00:00:00Z\nadded: ${M}#60 PVTI_${M}_60\n`);
  const before = read(path);
  assert.deepEqual(refs(main(["sync", "--check", "--journal", path], w.gh).drift), [`${M}#60`]);
  assert.equal(read(path), before);
});

test("the client asks GitHub for the repository's latest release", () => {
  const calls = recordCalls(() => ({ tag_name: "v1" }), (gh) => assert.equal(gh.getLatestRelease(S).tag_name, "v1"));
  assert.deepEqual(calls, [{ method: "GET", path: `repos/RonenMars/${S}/releases/latest` }]);
});
