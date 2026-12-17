// ThreadWave naming, and what must keep working for boards, records and skill names made before it.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { STAGES, getSection, parseChecklist, waveId, waveRunId } from "../skills/integration-by-batches/qa-body.mjs";
import { FIELDS, LEGACY_PROJECT_TITLES, PROJECT_TITLE, bootstrap, main, publish, pull, views } from "../skills/integration-by-batches/tb-qa.mjs";
import { fakeGitHub } from "./fake-github.mjs";
import { M, S, dep, fails, mobileBuild, mobileSpec, newLog, read, sha, streamerBuild, streamerSpec, world } from "./fixtures.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const skills = join(here, "../skills");

const OLD_TITLE = "Threadbase — Integration & QA";
const OLD_DESCRIPTION = "Threadbase integration batches and manual QA";
const OLD_README = `Integration batches and manual QA for Threadbase Mobile and Streamer.
Each card is an issue; its body holds the checklist and the build under test.
QA Stage is the status. Ready for QA, Validated, Merged and Released mean different things, and nothing before Released is available to users.
No card, checkbox or stage authorizes a merge.`;
// What the ThreadWaves bootstrap wrote, before the board became ThreadWave (Project #2 today).
const WAVES_TITLE = "Threadbase — ThreadWaves";
const WAVES_DESCRIPTION = "AI-orchestrated integration, cross-repository coordination, quality validation, and release readiness across the Threadbase ecosystem.";
const WAVES_README = `## ThreadWaves

Sequential integration. Coordinated validation.

See what's next for Threadbase.
Follow upcoming ThreadWaves as new features, improvements, and fixes progress through integration and validation before release.

- **Coming in the next wave:** stages Queued, Building and Blocked.
- **Currently being validated:** stages Ready for QA through Merged. Validated and merged changes are not released yet.
- **Recently shipped:** stage Released only.

Each card is an issue; its body holds the Wave Validation checklist and the Wave Build under test.
The QA Stage field is the status.
No card, checkbox or stage authorizes a merge or a deployment.`;
const OLD_VIEWS = {
  "Wave Pipeline": "Integration Pipeline",
  "Mobile Waves": "Mobile QA",
  "Streamer Waves": "Streamer QA",
  "Ready for Validation": "Ready for Testing",
  "Blocked Waves": "Blocked",
  "Upcoming Waves": "Release Preview",
  "Wave History": "History",
};
const OLD_PREVIEW = "label:user-facing -qa-stage:Released,Cancelled";
// The filters a board made before the wave-label filters carries (Project #2 today).
const OLD_FILTERS = {
  "Wave Pipeline": "",
  "Active Waves": "-qa-stage:Queued,Merged,Released,Cancelled",
  "Mobile Waves": "repo:RonenMars/threadbase-mobile -qa-stage:Merged,Released,Cancelled",
  "Streamer Waves": "repo:RonenMars/threadbase-streamer -qa-stage:Merged,Released,Cancelled",
  "Upcoming Waves": OLD_PREVIEW,
};
const WAVES = "label:threadwave,tb-qa";
const NEW_VIEWS = ["Wave Pipeline", "Active Waves", "Mobile Waves", "Streamer Waves", "Ready for Validation", "Blocked Waves", "Upcoming Waves", "Wave History"];
const PLANNING_VIEWS = ["Roadmap", "Features", "Backlog", "Release"];

/** A board exactly as the pre-ThreadWave bootstrap left it. */
function oldBoard() {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const [p] = w.db.projects;
  Object.assign(p, { title: OLD_TITLE, shortDescription: OLD_DESCRIPTION, readme: OLD_README });
  p.views = p.views
    .filter((v) => OLD_VIEWS[v.name])
    .map((v) => ({ ...v, name: OLD_VIEWS[v.name], filter: OLD_FILTERS[v.name] ?? v.filter }));
  w.db.writes.length = 0;
  return { w, p };
}

/** A board with today's view names and the filters from before the wave-label filters. */
function liveBoard() {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const [p] = w.db.projects;
  for (const v of p.views) v.filter = OLD_FILTERS[v.name] ?? v.filter;
  w.db.writes.length = 0;
  return { w, p };
}
const filterOf = (p, name) => p.views.find((v) => v.name === name).filter;

test("a new board carries the ThreadWave identity, the eight wave views and the planning views", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const [p] = w.db.projects;
  assert.equal(p.title, "ThreadWave");
  assert.match(p.shortDescription, /^Roadmap, features and backlog, plus AI-orchestrated integration/);
  assert.match(p.readme, /^## ThreadWave\n/);
  assert.match(p.readme, /See what's next for Threadbase/);
  for (const view of ["Roadmap", "Features", "Backlog", "Release"]) assert.match(p.readme, new RegExp(`\\*\\*${view}:\\*\\*`), view);
  assert.deepEqual(p.views.map((v) => v.name), [...NEW_VIEWS, ...PLANNING_VIEWS]);
  const filter = (name) => views("o").find((v) => v.name === name).filter;
  assert.equal(filter("Upcoming Waves"), 'label:"threadwave:preview" -qa-stage:Released,Cancelled');
  assert.equal(filter("Active Waves"), "label:threadwave,tb-qa -qa-stage:Queued,Merged,Released,Cancelled");
  for (const name of ["threadwave", "threadwave:run", "threadwave:finding", "threadwave:dependency", "threadwave:cross-repo", "threadwave:preview"]) {
    assert.ok(w.db.labels.has(`${M}:${name}`) && w.db.labels.has(`${S}:${name}`), name);
  }
  assert.ok(w.db.labels.has(`${M}:threadwave:mobile`) && w.db.labels.has(`${S}:threadwave:streamer`));
  assert.ok(!w.db.labels.has(`${M}:threadwave:streamer`) && !w.db.labels.has(`${S}:threadwave:mobile`));
});

test("stage colours follow the ThreadWave meaning; the stage names are unchanged", () => {
  const colors = Object.fromEntries(FIELDS[0].options.map((o) => [o.name, o.color]));
  assert.deepEqual(FIELDS[0].options.map((o) => o.name), STAGES);
  assert.deepEqual(
    [colors.Queued, colors.Building, colors["Ready for QA"], colors["In QA"], colors.Blocked, colors["Needs Fix"], colors.Validated, colors.Released],
    ["GRAY", "BLUE", "PURPLE", "YELLOW", "RED", "RED", "GREEN", "GREEN"],
  );
  assert.notEqual(colors.Merged, colors.Released, "merged must not look released");
});

test("a board with the old title is used, never duplicated or renamed without --rename", () => {
  assert.deepEqual(LEGACY_PROJECT_TITLES, [WAVES_TITLE, OLD_TITLE]);
  const { w, p } = oldBoard();
  const result = bootstrap(w.gh);
  assert.equal(w.db.projects.length, 1);
  assert.deepEqual([p.title, p.shortDescription, p.readme], [OLD_TITLE, OLD_DESCRIPTION, OLD_README]);
  assert.match(result.warnings.join(), /still titled "Threadbase — Integration & QA".*--rename/);
  const published = publish(w.gh, mobileSpec(), { logPath: newLog() });
  assert.ok(published.itemId, "publish finds the old board");
});

test("old view names count as present: only Active Waves is new, and nothing is renamed without --rename", () => {
  const { w, p } = oldBoard();
  const result = bootstrap(w.gh);
  assert.deepEqual(p.views.map((v) => v.name), [...Object.values(OLD_VIEWS), "Active Waves", ...PLANNING_VIEWS]);
  assert.deepEqual(result.created.filter((c) => c.startsWith("view ")), ["Active Waves", ...PLANNING_VIEWS].map((v) => `view ${v}`));
  for (const [now, old] of Object.entries(OLD_VIEWS)) assert.match(result.manual.join("\n"), new RegExp(`View "${old}": bootstrap --rename renames it to "${now}"`));
  assert.equal(p.views.find((v) => v.name === "Release Preview").filter, OLD_PREVIEW);
  assert.doesNotMatch(result.manual.join("\n"), /cannot/);
});

test("--rename renames the earlier views and moves the old preview filter, and a repeat does nothing", () => {
  const { w, p } = oldBoard();
  const ids = p.views.map((v) => v.id);
  const dry = bootstrap(w.gh, { rename: true, dryRun: true });
  assert.deepEqual(w.db.writes, []);
  assert.ok(dry.created.includes('rename view "Release Preview" to "Upcoming Waves"'));
  assert.ok(dry.created.includes('filter of view "Upcoming Waves"'));

  const result = bootstrap(w.gh, { rename: true });
  assert.deepEqual(p.views.map((v) => v.name), [...Object.keys(OLD_VIEWS), "Active Waves", ...PLANNING_VIEWS]);
  assert.deepEqual(p.views.slice(0, ids.length).map((v) => v.id), ids, "renamed in place, not recreated");
  for (const want of views("RonenMars")) assert.equal(p.views.find((v) => v.name === want.name).filter, want.filter, want.name);
  assert.doesNotMatch([...result.manual, ...result.warnings].join("\n"), /rename|different filter/);
  assert.deepEqual(bootstrap(w.gh, { rename: true }).created, []);
});

test("--rename keeps a filter a person changed", () => {
  const { w, p } = oldBoard();
  p.views.find((v) => v.name === "Release Preview").filter = "label:mine";
  p.views.find((v) => v.name === "Blocked").filter = "label:also-mine";
  const result = bootstrap(w.gh, { rename: true });
  assert.equal(p.views.find((v) => v.name === "Upcoming Waves").filter, "label:mine");
  assert.equal(p.views.find((v) => v.name === "Blocked Waves").filter, "label:also-mine");
  assert.equal(result.warnings.filter((x) => /different filter/.test(x)).length, 2);
});

test("an old preview filter on a view already renamed by hand moves only with --rename", () => {
  const { w, p } = oldBoard();
  const preview = p.views.find((v) => v.name === "Release Preview");
  preview.name = "Upcoming Waves";
  bootstrap(w.gh);
  assert.equal(p.views.find((v) => v.name === "Upcoming Waves").filter, OLD_PREVIEW);
  bootstrap(w.gh, { rename: true });
  assert.equal(p.views.find((v) => v.name === "Upcoming Waves").filter, 'label:"threadwave:preview" -qa-stage:Released,Cancelled');
});

test("a refused view update is reported as a manual step and the rest still run", () => {
  const { w, p } = oldBoard();
  const update = w.gh.updateView;
  w.gh.updateView = (id, input) => {
    if (input.name === "Mobile Waves") throw new Error("boom");
    return update(id, input);
  };
  const result = bootstrap(w.gh, { rename: true });
  assert.ok(p.views.some((v) => v.name === "Mobile QA") && p.views.some((v) => v.name === "Wave History"));
  assert.match(result.manual.join("\n"), /View "Mobile QA".*rename it to "Mobile Waves".*boom/);
  assert.ok(!result.created.includes('rename view "Mobile QA" to "Mobile Waves"'));
});

test("--rename moves an old board to the new identity and keeps text a person wrote", () => {
  const dry = oldBoard();
  assert.match(bootstrap(dry.w.gh, { rename: true, dryRun: true }).created.join(), /rename project/);
  assert.deepEqual(dry.w.db.writes, []);

  const a = oldBoard();
  bootstrap(a.w.gh, { rename: true });
  assert.equal(a.p.title, PROJECT_TITLE);
  assert.match(a.p.shortDescription, /^Roadmap, features and backlog/);
  assert.match(a.p.readme, /ThreadWave/);

  const b = oldBoard();
  b.p.readme = "Written by hand.";
  main(["bootstrap", "--rename"], b.w.gh);
  assert.equal(b.p.title, PROJECT_TITLE);
  assert.equal(b.p.readme, "Written by hand.");
});

test("an old and a new board side by side is a conflict, not a silent pick", () => {
  const { w, p } = oldBoard();
  w.db.projects.push({ ...structuredClone(p), id: "P-new", title: PROJECT_TITLE });
  fails(() => bootstrap(w.gh), 5, /2 open projects/);
});

test("wave and run ids come from GitHub's issue number and the run folder, not from counting", () => {
  assert.equal(waveId(M, 1630), "TW-M1630");
  assert.equal(waveId(S, 1333), "TW-S1333");
  assert.equal(waveRunId("2026-11-29_19-21"), "WR-2026-11-29_19-21");
  assert.equal(waveRunId("WR-2026-11-29-01"), "WR-2026-11-29-01");
});

test("a wave keeps its id through retries and rebuilds; each build is a new revision", () => {
  const w = world();
  const log = newLog();
  const first = publish(w.gh, mobileSpec({ build: mobileBuild() }), { logPath: log });
  const id = `TW-M${first.issue}`;
  assert.equal(w.issue(M, first.issue).title, `[${id}] Mobile — Subagent status`);
  assert.deepEqual([first.wave, first.waveRun, first.revision], [id, "WR-2026-11-29_12-00", `${id}/R1`]);
  assert.deepEqual(w.issue(M, first.issue).labels, ["tb-qa", "threadwave", "threadwave:mobile", "threadwave:cross-repo", "threadwave:preview"]);
  const again = publish(w.gh, mobileSpec({ build: mobileBuild() }), { logPath: log });
  assert.equal(again.action, "unchanged");
  const second = publish(w.gh, mobileSpec({ build: mobileBuild(sha("c")), title: "Subagent status, renamed" }), { logPath: log });
  assert.deepEqual([second.wave, second.revision], [id, `${id}/R2`]);
  assert.equal(w.issue(M, first.issue).title, `[${id}] Mobile — Subagent status, renamed`);
  assert.match(w.issue(M, first.issue).body, /Wave Revision R2/);
  assert.equal(pull(w.gh, mobileSpec({ build: mobileBuild(sha("c")), title: "Subagent status, renamed" }), { logPath: log }).revision, `${id}/R2`);
});

test("a title still unnumbered after a failed second write is numbered on retry", () => {
  const w = world();
  const log = newLog();
  w.db.fail.set("updateIssue", new Error("HTTP 502"));
  assert.throws(() => publish(w.gh, mobileSpec(), { logPath: log }), /502/);
  w.db.fail.delete("updateIssue");
  const [issue] = w.db.issues;
  assert.equal(issue.title, "[TW] Mobile — Subagent status");
  assert.match(read(log), /qa_issue: B1 /, "the retry finds the same issue");
  publish(w.gh, mobileSpec(), { logPath: log });
  assert.equal(w.db.issues.length, 1);
  assert.equal(issue.title, `[TW-M${issue.number}] Mobile — Subagent status`);
});

test("an availability record is a Wave Dependency; a dependency marks both sides cross-repo", () => {
  const w = world();
  const a = publish(w.gh, streamerSpec({ kind: "availability", title: "Workspace API availability" }), { logPath: newLog() });
  assert.equal(w.issue(S, a.issue).title, `[TW-S${a.issue}] Dependency — Workspace API availability`);
  assert.deepEqual(w.issue(S, a.issue).labels, ["tb-qa", "threadwave", "threadwave:streamer", "threadwave:dependency"]);
  const m = publish(w.gh, mobileSpec({ scope: "Device", userFacing: false, dependsOn: [dep(a.issue)] }), { logPath: newLog() });
  assert.ok(w.issue(M, m.issue).labels.includes("threadwave:cross-repo"));
  const alone = publish(w.gh, streamerSpec({ batch: "S2", build: streamerBuild() }), { logPath: newLog() });
  assert.ok(!w.issue(S, alone.issue).labels.includes("threadwave:cross-repo"));
});

test("a record written before the rename is updated in place and keeps its results", () => {
  const old = JSON.parse(readFileSync(join(here, "legacy-record.json"), "utf8"));
  const w = world();
  const log = newLog();
  const issue = w.gh.createIssue(M, { title: old.title, body: old.body.replace("- [ ] `T1`", "- [x] `T1`"), labels: old.labels });
  const spec = mobileSpec({ build: mobileBuild() });

  const before = pull(w.gh, spec, { logPath: log });
  assert.deepEqual(before.conflicts, []);
  assert.equal(before.checklist[0].passed, true);

  const result = publish(w.gh, spec, { logPath: log });
  assert.equal(w.db.issues.length, 1);
  assert.equal(result.issue, issue.number);
  assert.equal(result.build, "aaaaaaa-r1", "the same build keeps its key");
  const now = w.issue(M, issue.number);
  assert.equal(now.title, `[TW-M${issue.number}] Mobile — Subagent status`);
  assert.ok(now.labels.includes("user-facing") && now.labels.includes("threadwave:preview"), "old labels are never removed");
  const list = parseChecklist(getSection(now.body, "checklist"));
  assert.equal(list.items[0].checked, true);
  assert.ok(!now.body.includes("## Manual QA checklist"), "the old heading is replaced, not kept above the new one");
  assert.match(now.body, /## Wave Validation — build `aaaaaaa-r1`/);

  publish(w.gh, mobileSpec({ build: mobileBuild(sha("c")) }), { logPath: log });
  const history = getSection(w.issue(M, issue.number).body, "history");
  assert.match(history, /results for build `aaaaaaa-r1`[\s\S]*\[x\] `T1`/);
  assert.doesNotMatch(history, /> ## (Final|Wave) [Vv]erdict/);
});

test("an old record rebuilt on its first publish files the old verdict without its old heading", () => {
  const old = JSON.parse(readFileSync(join(here, "legacy-record.json"), "utf8"));
  const w = world();
  const issue = w.gh.createIssue(M, { title: old.title, body: old.body, labels: old.labels });
  const result = publish(w.gh, mobileSpec({ build: mobileBuild(sha("c")) }), { logPath: newLog() });
  assert.equal(result.issue, issue.number);
  const history = getSection(w.issue(M, issue.number).body, "history");
  assert.match(history, /Verdict at that time:\n\n> Pending for build `aaaaaaa-r1`/);
});

test("a Wave Validation heading edited on GitHub is not kept as a second heading", () => {
  const w = world();
  const log = newLog();
  const first = publish(w.gh, mobileSpec({ build: mobileBuild() }), { logPath: log });
  const issue = w.issue(M, first.issue);
  issue.body = issue.body.replace("## Wave Validation — build `aaaaaaa-r1`", "## Wave Validation (iPhone)");
  publish(w.gh, mobileSpec({ build: mobileBuild(), title: "Subagent status, again" }), { logPath: log });
  assert.equal(w.issue(M, first.issue).body.match(/^## Wave Validation/gm).length, 1);
});

test("the ThreadWave skill name is an alias; the old name and phrases still trigger the skill", () => {
  const alias = readFileSync(join(skills, "threadwave/SKILL.md"), "utf8");
  assert.match(alias, /^---\nname: threadwave\n/);
  assert.match(alias, /\ndisable-model-invocation: true\n/);
  const target = /\]\((\.\.\/integration-by-batches\/SKILL\.md)\)/.exec(alias)?.[1];
  assert.ok(target && existsSync(join(skills, "threadwave", target)));
  assert.ok(alias.includes("](board-sync.md)") && existsSync(join(skills, "threadwave/board-sync.md")));

  const shared = readFileSync(join(skills, "integration-by-batches/SKILL.md"), "utf8");
  const frontmatter = shared.split("\n---\n")[0];
  assert.match(frontmatter, /name: integration-by-batches\n/);
  for (const phrase of ["batch the open PRs", "integrate in batches", "group the PRs and QA each group", "bulk process the PRs", "ThreadWave", "Wave Run"]) {
    assert.ok(frontmatter.includes(phrase), phrase);
  }
  assert.ok(shared.includes("(threadwave.md)"));
  assert.ok(existsSync(join(skills, "integration-by-batches/threadwave.md")));
});

// The fake cannot run filters: these assert the exact strings; what they select is checked on a temporary board.
test("each wave view filters on the wave labels and lists the filters it replaces", () => {
  const row = (name) => {
    const v = views("RonenMars").find((x) => x.name === name);
    return [v.filter, v.legacyFilters];
  };
  assert.deepEqual(row("Wave Pipeline"), [WAVES, [""]]);
  assert.deepEqual(row("Active Waves"), [`${WAVES} -qa-stage:Queued,Merged,Released,Cancelled`, ["-qa-stage:Queued,Merged,Released,Cancelled"]]);
  assert.deepEqual(row("Mobile Waves"), [
    `${WAVES} repo:RonenMars/threadbase-mobile -qa-stage:Merged,Released,Cancelled`,
    ["repo:RonenMars/threadbase-mobile -qa-stage:Merged,Released,Cancelled"],
  ]);
  assert.deepEqual(row("Streamer Waves"), [
    `${WAVES} repo:RonenMars/threadbase-streamer -qa-stage:Merged,Released,Cancelled`,
    ["repo:RonenMars/threadbase-streamer -qa-stage:Merged,Released,Cancelled"],
  ]);
  assert.deepEqual(row("Upcoming Waves"), ['label:"threadwave:preview" -qa-stage:Released,Cancelled', [OLD_PREVIEW]]);
  for (const name of ["Ready for Validation", "Blocked Waves", "Wave History"]) assert.equal(row(name)[1], undefined, name);
});

test("--rename moves each recognised old wave filter, keeps an unknown one with a warning, and a second run writes nothing", () => {
  const { w, p } = liveBoard();
  p.views.find((v) => v.name === "Streamer Waves").filter = "label:mine";
  const result = bootstrap(w.gh, { rename: true });
  assert.deepEqual(result.created, ['filter of view "Wave Pipeline"', 'filter of view "Active Waves"', 'filter of view "Mobile Waves"', 'filter of view "Upcoming Waves"']);
  assert.equal(filterOf(p, "Wave Pipeline"), WAVES);
  assert.equal(filterOf(p, "Active Waves"), `${WAVES} -qa-stage:Queued,Merged,Released,Cancelled`);
  assert.equal(filterOf(p, "Mobile Waves"), `${WAVES} repo:RonenMars/threadbase-mobile -qa-stage:Merged,Released,Cancelled`);
  assert.equal(filterOf(p, "Upcoming Waves"), 'label:"threadwave:preview" -qa-stage:Released,Cancelled');
  assert.equal(filterOf(p, "Streamer Waves"), "label:mine");
  assert.deepEqual(result.warnings.filter((x) => /different filter/.test(x)), [
    `view "Streamer Waves" has a different filter than the default \`${WAVES} repo:RonenMars/threadbase-streamer -qa-stage:Merged,Released,Cancelled\`; left as is`,
  ]);
  assert.deepEqual(w.db.writes, ["updateView", "updateView", "updateView", "updateView"]);

  w.db.writes.length = 0;
  const again = bootstrap(w.gh, { rename: true });
  assert.deepEqual([again.created, w.db.writes], [[], []]);
  assert.equal(again.warnings.filter((x) => /different filter/.test(x)).length, 1, "only the unknown filter is warned about");
});

test("a filter already in the new form is left alone, and without --rename no old filter moves", () => {
  const { w, p } = liveBoard();
  p.views.find((v) => v.name === "Mobile Waves").filter = views("RonenMars").find((v) => v.name === "Mobile Waves").filter;
  const result = bootstrap(w.gh);
  assert.deepEqual(w.db.writes, []);
  assert.equal(filterOf(p, "Wave Pipeline"), "");
  assert.equal(filterOf(p, "Streamer Waves"), OLD_FILTERS["Streamer Waves"]);
  const warned = result.warnings.filter((x) => /different filter/.test(x)).map((x) => /^view "([^"]+)"/.exec(x)[1]);
  assert.deepEqual(warned, ["Wave Pipeline", "Active Waves", "Streamer Waves", "Upcoming Waves"]);
});

test("each earlier title is found and used; --rename moves it to ThreadWave", () => {
  assert.equal(PROJECT_TITLE, "ThreadWave");
  for (const title of [WAVES_TITLE, OLD_TITLE]) {
    const { w, p } = oldBoard();
    p.title = title;
    const result = bootstrap(w.gh);
    assert.equal(w.db.projects.length, 1, title);
    assert.equal(p.title, title);
    assert.match(result.warnings.join(), new RegExp(`still titled "${title}".*--rename`));
    assert.ok(publish(w.gh, mobileSpec(), { logPath: newLog() }).itemId, `publish finds "${title}"`);
    bootstrap(w.gh, { rename: true });
    assert.equal(p.title, "ThreadWave", title);
  }
});

test("each earlier description and README is replaced under --rename, even on a board already titled ThreadWave", () => {
  const texts = [
    ["shortDescription", WAVES_DESCRIPTION],
    ["shortDescription", OLD_DESCRIPTION],
    ["readme", WAVES_README],
    ["readme", OLD_README],
  ];
  for (const [key, text] of texts) {
    const w = fakeGitHub();
    bootstrap(w.gh);
    const [p] = w.db.projects;
    const now = p[key];
    p[key] = text;
    w.db.writes.length = 0;
    assert.match(bootstrap(w.gh).warnings.join(), /earlier .*--rename/, text.slice(0, 30));
    assert.equal(p[key], text, "left without --rename");
    assert.deepEqual(w.db.writes, []);
    bootstrap(w.gh, { rename: true });
    assert.equal(p[key], now, text.slice(0, 30));
    assert.equal(p.title, "ThreadWave");
  }
});

test("--rename leaves a text a person edited, and a board titled ThreadWave is found, not duplicated", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const [p] = w.db.projects;
  p.shortDescription = `${WAVES_DESCRIPTION} Edited.`;
  p.readme = WAVES_README.replace("Sequential integration.", "Our integration.");
  w.db.writes.length = 0;
  const result = bootstrap(w.gh, { rename: true });
  assert.deepEqual(w.db.writes, []);
  assert.deepEqual(result.created, []);
  assert.equal(p.shortDescription, `${WAVES_DESCRIPTION} Edited.`);
  assert.match(p.readme, /Our integration\./);
  assert.equal(w.db.projects.length, 1);
  assert.equal(p.title, "ThreadWave");
  assert.ok(publish(w.gh, mobileSpec(), { logPath: newLog() }).itemId, "publish finds ThreadWave");
});
