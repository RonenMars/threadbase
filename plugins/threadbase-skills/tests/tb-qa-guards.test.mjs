// One focused check per guard: the scenario tests alone let many of these be removed unnoticed.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildIdentity, canCarry, findSensitive, getSection, hash, ownPrs, parseState, validateSpec, verifyBuild, withState,
} from "../skills/integration-by-batches/qa-body.mjs";
import { createClient } from "../skills/integration-by-batches/qa-github.mjs";
import { PROJECT_TITLE, bootstrap, dependencies, fieldProblems, publish, pull, report, setStageAndFields, stageProblems } from "../skills/integration-by-batches/tb-qa.mjs";
import { fakeGitHub } from "./fake-github.mjs";
import {
  M, S, approve, boardReply, dep, fails, mobileBuild, mobileSpec, newLog, read, recordCalls, sha, streamerBuild, streamerSpec, world, writesIn,
} from "./fixtures.mjs";

test("spec validation rejects each malformed field", () => {
  const t = { id: "T1", text: "a", expected: "b" };
  const bad = [
    mobileSpec({ tests: [t, t] }),
    mobileSpec({ tests: [{ id: "T1", text: "a" }] }),
    mobileSpec({ dependsOn: [dep(1, { contract: "" })] }),
    mobileSpec({ dependsOn: [dep(1, { localPr: undefined })] }),
    mobileSpec({ dependsOn: [dep(1, { upstreamPr: "21" })] }),
    mobileSpec({ dependsOn: [dep(1, { condition: "closed" })] }),
    mobileSpec({ dependsOn: [dep(1, { condition: "released" })] }),
    mobileSpec({ build: mobileBuild("abc1234") }),
  ];
  for (const spec of bad) fails(() => validateSpec(spec), 2);
});

test("state and sections survive comment closers and CRLF", () => {
  const body = withState("x", { note: "a --> b" });
  assert.equal(body.match(/-->/g).length, 1);
  assert.equal(parseState(body).note, "a --> b");
  assert.equal(getSection("<!-- tb-qa:begin a -->\r\none\r\ntwo\r\n<!-- tb-qa:end a -->", "a"), "one\ntwo");
  assert.equal(hash("one\r\ntwo"), hash("one\ntwo"));
});

test("a tick carries only when the change is provably elsewhere", () => {
  const spec = mobileSpec({ build: mobileBuild(sha("e"), { changedFrom: sha("a"), changedPaths: ["components/chip.tsx"] }) });
  const previous = { sha: sha("a"), platforms: "ios" };
  const [t1, t2] = spec.tests;
  assert.equal(canCarry(t2, spec, previous), true);
  assert.equal(canCarry(t1, spec, previous), false, "its own path changed");
  assert.equal(canCarry(t2, spec, { ...previous, sha: sha("9") }), false, "diff starts elsewhere");
  assert.equal(canCarry(t2, spec, { ...previous, platforms: "android,ios" }), false);
  assert.equal(canCarry({ id: "T3" }, spec, previous), false, "no declared paths");
  const stray = { ...spec, build: { ...spec.build, changedPaths: ["lib/x.ts"] } };
  assert.equal(canCarry(t2, stray, previous), false, "a path nobody claims");
});

test("build identity and verification need every field", () => {
  assert.deepEqual(ownPrs(mobileSpec({ prs: [{ number: 1 }, { number: 2, repo: S }, { number: 3, repo: M }] })), [1, 3]);
  const other = mobileBuild();
  other.artifacts[0].buildNumber = 251;
  assert.notEqual(buildIdentity(other), buildIdentity(mobileBuild()));

  const missing = (spec) => verifyBuild(spec).join("; ");
  assert.equal(missing(mobileSpec({ build: mobileBuild() })), "");
  assert.match(missing(mobileSpec({ build: mobileBuild(sha("a"), { qaTag: "" }) })), /qaTag/);
  assert.match(missing(mobileSpec({ build: mobileBuild(sha("a"), { artifacts: [] }) })), /one per platform/);
  for (const k of ["appVersion", "buildNumber", "workflowRunId", "firebaseReleaseId"]) {
    const build = mobileBuild();
    delete build.artifacts[0][k];
    assert.match(missing(mobileSpec({ build })), new RegExp(`artifact ios ${k}`));
  }
  assert.equal(missing(streamerSpec({ build: streamerBuild() })), "");
  for (const k of ["version", "target", "checkpoint"]) {
    assert.match(missing(streamerSpec({ build: streamerBuild(sha("b"), { [k]: undefined }) })), new RegExp(`build\\.${k}`));
  }
  const v = streamerBuild().verification;
  assert.match(missing(streamerSpec({ build: streamerBuild(sha("b"), { verification: { ...v, dirty: true } }) })), /dirty false/);
  const unnamed = streamerBuild(sha("b"), { version: "1.156.0", verification: { healthVersion: "1.156.0", dirty: false } });
  assert.match(missing(streamerSpec({ build: unnamed })), /names the commit sha/);
  assert.equal(missing(streamerSpec({ build: { ...unnamed, target: "demo" } })), "");
  assert.match(missing(streamerSpec({ build: streamerBuild(sha("b"), { retired: true }) })), /retired/);
});

function published(extra = {}, options = {}) {
  const w = world();
  const log = newLog();
  const spec = mobileSpec({ build: mobileBuild(), ...extra });
  const m = publish(w.gh, spec, { logPath: log, ...options });
  const body = () => w.issue(M, m.issue).body;
  return { w, log, spec, n: m.issue, body };
}

test("a damaged or disagreeing record stops the write", () => {
  const a = published();
  fails(() => publish(a.w.gh, mobileSpec(), { logPath: a.log }), 5, /records a build but the spec has none/);

  const b = published();
  b.w.issue(M, b.n).body = b.body().replace(/<!-- tb-qa-state:.*-->/, "");
  fails(() => publish(b.w.gh, b.spec, { logPath: b.log }), 5, /no tb-qa-state comment/);

  const c = published();
  c.w.issue(M, c.n).body = c.body().replace(/<!-- tb-qa:begin checklist -->[\s\S]*?<!-- tb-qa:end checklist -->/, "");
  fails(() => publish(c.w.gh, c.spec, { logPath: c.log }), 5, /checklist: removed on GitHub/);

  const d = published();
  d.w.edit(M, d.n, "- [ ] `T1`", "- [ ] `T2` copy\n- [ ] `T1`");
  fails(() => publish(d.w.gh, d.spec, { logPath: d.log }), 5, /duplicate test ids/);
});

test("checklist wording, notes, removals and extra lines", () => {
  const a = published();
  a.w.edit(M, a.n, "Open a session **Expected:**", "Open any session **Expected:**");
  a.w.edit(M, a.n, "Notes go on indented lines under it.\n\n", "Notes go on indented lines under it.\n\nTest on the old phone.\n\n");
  publish(a.w.gh, a.spec, { logPath: a.log });
  assert.match(a.body(), /Open any session/);
  assert.match(a.body(), /Test on the old phone\./);
  const reworded = { ...a.spec, tests: [{ ...a.spec.tests[0], text: "Open the newest session" }, a.spec.tests[1]] };
  fails(() => publish(a.w.gh, reworded, { logPath: a.log }), 5, /T1: wording edited on GitHub and changed locally/);

  const b = published();
  b.w.edit(M, b.n, "- [ ] `T1`", "- [x] `T1`");
  const redefined = { ...b.spec, tests: [{ ...b.spec.tests[0], expected: "the chip turns green" }, b.spec.tests[1]] };
  assert.deepEqual(publish(b.w.gh, redefined, { logPath: b.log }).resetTests, ["T1"]);
  assert.match(b.body(), /- \[ \] `T1` .*turns green/);
  assert.match(getSection(b.body(), "history"), /`T1` was redefined/);
  assert.match(getSection(b.body(), "history"), /<\/details>$/);

  const c = published();
  c.w.edit(M, c.n, "- [ ] `T2`", "- [x] `T2`");
  fails(() => publish(c.w.gh, { ...c.spec, tests: [c.spec.tests[0]] }, { logPath: c.log }), 5, /T2: has a result or notes but is no longer in the spec/);
});

test("history is append-only and old notes leave with their build", () => {
  const a = published();
  a.w.edit(M, a.n, "the status chip shows", "the status chip shows\n  note from build one");
  const next = (c, from) => mobileSpec({ build: mobileBuild(sha(c), { changedFrom: sha(from) }) });
  publish(a.w.gh, next("e", "a"), { logPath: a.log });
  assert.doesNotMatch(getSection(a.body(), "checklist"), /note from build one/);
  publish(a.w.gh, next("f", "e"), { logPath: a.log });
  const history = getSection(a.body(), "history");
  assert.match(history, /note from build one/);
  assert.match(history, /`aaaaaaa-r1`[\s\S]*`eeeeeee-r2`[\s\S]*`fffffff-r3`/);
  assert.match(history, /<\/details>$/);
  // Even with the closing tag deleted by hand, new entries are not lost.
  a.w.edit(M, a.n, "\n</details>\n<!-- tb-qa:end history -->", "\n<!-- tb-qa:end history -->");
  publish(a.w.gh, next("c", "f"), { logPath: a.log });
  assert.match(getSection(a.body(), "history"), /superseded by `ccccccc-r4`/);
});

test("each sanitizer rule fires on its own", () => {
  const cases = {
    "opaque credential": "Ab3".repeat(15),
    "Firebase distribution": "app 1:123456789012:ios:0a1b2c3d4e5f",
    "private host": "box.local",
    "secret assignment": "password=hunter2hunter2",
    "IP address": "10.0.0.7",
    "local path": "/home/dev/x",
    "device identifier": "adb -s R5CT123ABC",
    "email address": "a@example.org",
    token: "Bearer abcdefghijklmnop1234",
    "URL outside the public allowlist": "https://example.org/a",
  };
  for (const [rule, text] of Object.entries(cases)) assert.ok(findSensitive(text).includes(rule), rule);
  assert.ok(findSensitive("see appdistribution.firebase.dev").includes("Firebase distribution"));
  assert.ok(findSensitive(`gho_${"x9".repeat(18)}`).includes("token"));
});

test("bootstrap refuses ambiguity, reports drift, and a dry run never writes", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const [p] = w.db.projects;
  p.fields = p.fields.filter((f) => f.name !== "Build");
  p.repositories = [];
  w.db.writes.length = 0;
  bootstrap(w.gh, { dryRun: true });
  assert.deepEqual(w.db.writes, []);
  bootstrap(w.gh);

  p.views.find((v) => v.name === "Blocked Waves").filter = "qa-stage:Queued";
  p.views.find((v) => v.name === "Wave Pipeline").columnBy = [];
  p.public = true;
  const result = bootstrap(w.gh);
  assert.match(result.warnings.join(), /"Blocked Waves" has a different filter/);
  assert.match(result.warnings.join(), /PUBLIC/);
  assert.match(result.manual.join(), /"Wave Pipeline": View menu > Column by > QA Stage/);
  assert.equal(result.visibility, "public");

  p.fields.find((f) => f.name === "Build").dataType = "NUMBER";
  fails(() => bootstrap(w.gh), 5, /exists as NUMBER/);
  w.db.projects.push({ ...p, id: "P-dup" });
  assert.equal(w.db.projects.filter((x) => x.title === PROJECT_TITLE).length, 2);
  fails(() => bootstrap(w.gh), 5, /2 open projects/);
});

test("only an owner-authored record for this batch is trusted", () => {
  const a = published();
  fails(() => publish(a.w.gh, { ...a.spec, run: "another-run", batch: "B1" }, { logPath: a.log }), 5, /not this batch's record/);
  a.w.issue(M, a.n).author = "someone-else";
  fails(() => publish(a.w.gh, a.spec, { logPath: a.log }), 5, /not this batch's record/);
  fails(() => publish(a.w.gh, a.spec, {}), 2, /--log is required/);
});

test("each dependency condition is judged on its own evidence", () => {
  const w = world();
  const slog = newLog();
  const s = publish(w.gh, streamerSpec({ build: streamerBuild(sha("b"), { verification: { healthVersion: "other", dirty: false } }) }), { logPath: slog });
  const check = (extra) => dependencies(w.gh, mobileSpec({ dependsOn: [dep(s.issue, extra)] }), {}).dependencies[0];
  assert.match(check().evidence, /no verified deployment/);
  assert.equal(check({ level: "advisory", condition: undefined }).satisfied, true);
  assert.equal(check({ level: "merge", condition: "merged" }).satisfied, false);
  const released = { level: "release", condition: "released", version: "v2" };
  w.db.releases.set(`${S}:v2`, { draft: false });
  w.db.history.add(`${S}:null:v2`);
  assert.equal(check(released).satisfied, false, "an unmerged PR is in no release");
  w.pull(S, 21, sha("2"), { merged: true, mergeCommitSha: sha("d") });
  assert.equal(check(released).satisfied, false);
  w.db.history.add(`${S}:${sha("d")}:v2`);
  assert.equal(check(released).satisfied, true);
  w.db.releases.set(`${S}:v2`, { draft: true });
  assert.equal(check(released).satisfied, false);

  publish(w.gh, streamerSpec({ build: streamerBuild(sha("c"), { contains: [] }) }), { logPath: slog });
  assert.equal(check().satisfied, false, "merged, but the deployed build does not include it");
  w.db.history.add(`${S}:${sha("d")}:${sha("c")}`);
  assert.equal(check().satisfied, true);
  publish(w.gh, streamerSpec({ build: streamerBuild(sha("c"), { contains: [], retired: true }) }), { logPath: slog });
  assert.match(check().evidence, /no longer deployed/);

  w.issue(S, s.issue).author = "someone-else";
  assert.match(check({ level: "advisory", condition: undefined }).evidence, /not a batch record/);
  fails(() => publish(w.gh, mobileSpec({ dependsOn: [dep(s.issue)] }), { logPath: newLog() }), 3, /not a batch record/);
});

test("Merged, Landing and Released each have their own guard", () => {
  const w = world();
  const s = publish(w.gh, streamerSpec(), { logPath: newLog() });
  const why = (spec, stage) => stageProblems(w.gh, spec, stage, { log: "qa_verdict: B1 approved build k-r1\n", key: "k-r1", verdicts: [] }).join("; ");
  assert.match(why(mobileSpec({ prs: [] }), "Merged"), /lists no pull request/);
  const merge = mobileSpec({ dependsOn: [dep(s.issue, { level: "merge", condition: "merged" })] });
  assert.match(why(merge, "Landing"), /merge dependency/);
  w.pull(M, 11, sha("1"), { merged: true, mergeCommitSha: sha("d") });
  w.db.releases.set(`${M}:v9`, { draft: false });
  const release = mobileSpec({ release: { version: "v9" }, dependsOn: [dep(s.issue, { level: "release", condition: "merged" })] });
  assert.match(why(release, "Released"), /does not contain #11/);
  assert.match(why(release, "Released"), /release dependency/);
});

test("publish keeps hand-edited titles, adds late labels, and a dry run writes nothing", () => {
  const a = published({ userFacing: false });
  a.w.issue(M, a.n).title = "My own title";
  publish(a.w.gh, { ...a.spec, userFacing: true, title: "Renamed" }, { logPath: a.log });
  assert.equal(a.w.issue(M, a.n).title, "My own title");
  assert.ok(a.w.issue(M, a.n).labels.includes("threadwave:preview"));

  const w = world();
  w.db.writes.length = 0;
  const log = newLog();
  assert.match(publish(w.gh, mobileSpec(), { logPath: log, dryRun: true }).body, /tb-qa:repo=/);
  assert.deepEqual(w.db.writes, []);
  assert.equal(read(log), "# QA log\n");
});

test("deps --apply restores only what it blocked, and only as far as the evidence goes", () => {
  const setup = () => {
    const w = world();
    const slog = newLog();
    const s = publish(w.gh, streamerSpec({ build: streamerBuild() }), { logPath: slog });
    const spec = mobileSpec({ dependsOn: [dep(s.issue)], build: mobileBuild() });
    const log = newLog();
    const m = publish(w.gh, spec, { logPath: log, stage: "Ready for QA" });
    const node = w.issue(M, m.issue).nodeId;
    const card = () => w.db.items.find((i) => i.contentId === node).values;
    const retire = (retired) => publish(w.gh, streamerSpec({ build: streamerBuild(sha("b"), { retired }) }), { logPath: slog });
    return { w, spec, log, n: m.issue, card, retire, state: () => parseState(w.issue(M, m.issue).body) };
  };

  const a = setup();
  assert.equal(dependencies(a.w.gh, a.spec, { logPath: a.log }).dependencies[0].nativeLink, true);
  a.card()["QA Stage"] = "Blocked"; // by hand, dependencies fine
  assert.equal(dependencies(a.w.gh, a.spec, { logPath: a.log, apply: true }).change, null);
  a.card()["QA Stage"] = "Needs Fix";
  a.retire(true);
  assert.equal(dependencies(a.w.gh, a.spec, { logPath: a.log, apply: true }).change, null);

  const b = setup();
  b.retire(true);
  dependencies(b.w.gh, b.spec, { logPath: b.log, apply: true });
  b.retire(false);
  assert.equal(dependencies(b.w.gh, b.spec, { logPath: b.log, apply: true }).change, "Blocked -> Ready for QA");
  assert.equal(b.state().autoBlocked, undefined);

  for (const spoil of [(x) => ({ ...x.spec, build: mobileBuild(sha("e")) }), (x) => (x.w.pull(M, 11, sha("9")), x.spec)]) {
    const c = setup();
    c.retire(true);
    dependencies(c.w.gh, c.spec, { logPath: c.log, apply: true });
    c.retire(false);
    assert.equal(dependencies(c.w.gh, spoil(c), { logPath: c.log, apply: true }).change, "Blocked -> Building");
  }

  // Leaving Blocked through publish forgets the automatic block.
  const d = setup();
  d.retire(true);
  dependencies(d.w.gh, d.spec, { logPath: d.log, apply: true });
  publish(d.w.gh, d.spec, { logPath: d.log, stage: "Building" });
  assert.equal(d.state().autoBlocked, undefined);

  const e = setup();
  e.retire(true);
  const getIssue = e.w.gh.getIssue;
  let own = 0;
  e.w.gh.getIssue = (repo, n) => {
    if (repo === M && (own += 1) === 2) e.w.edit(M, e.n, "- [ ] `T1`", "- [x] `T1`");
    return getIssue(repo, n);
  };
  fails(() => dependencies(e.w.gh, e.spec, { logPath: e.log, apply: true }), 5, /changed while reading/);
});

test("pull names the right next step", () => {
  const next = (x, spec = x.spec) => pull(x.w.gh, spec, { logPath: x.log }).next;
  const move = (x, stage) => (x.w.db.items[0].values["QA Stage"] = stage);

  const a = published({}, { stage: "Ready for QA" });
  a.w.comment(M, a.n, "/qa fail aaaaaaa-r1 broken");
  assert.match(next(a), /QA failed/);
  a.w.comment(M, a.n, "/qa block aaaaaaa-r1 no device", { at: "2026-11-29T11:00:00Z" });
  assert.match(next(a), /blocker/);
  a.w.comment(M, a.n, "/qa pass 9999999-r9");
  assert.equal(pull(a.w.gh, a.spec, { logPath: a.log }).remoteResults.current.length, 2);

  const b = published({}, { stage: "Ready for QA" });
  approve(b.log, "B1", "aaaaaaa-r1");
  assert.match(next(b), /Ask before landing/);
  move(b, "Merged");
  assert.match(next(b), /The batch is Merged/);

  const c = published();
  move(c, "Needs Fix");
  assert.match(next(c), /Fix the findings/);

  const w = world();
  const s = publish(w.gh, streamerSpec(), { logPath: newLog() });
  const spec = mobileSpec({ dependsOn: [dep(s.issue)] });
  const log = newLog();
  publish(w.gh, spec, { logPath: log });
  assert.match(pull(w.gh, spec, { logPath: log }).next, /Waiting on/);
  publish(w.gh, streamerSpec({ batch: "S2", run: "other" }), { logPath: newLog() });
  assert.equal(report(w.gh, { run: "other" }).total, 1);
});

test("the client reads real response shapes", () => {
  const seen = [];
  const client = (reply) =>
    createClient({
      exec: (args, input) => {
        seen.push({ args, input });
        return JSON.stringify(reply(args.at(-1), input ? JSON.parse(input) : null));
      },
    });
  const raw = (n, extra = {}) => ({ number: n, id: n, node_id: `n${n}`, title: "t", body: "", user: { login: "RonenMars" }, labels: [], ...extra });

  const paged = client((path) => (path.endsWith("&page=1") ? Array.from({ length: 100 }, (_, i) => raw(i)) : [raw(100), raw(101, { pull_request: {} })]));
  assert.equal(paged.listQaIssues(M).length, 101);

  let status = "ahead";
  const compare = client(() => ({ status }));
  assert.equal(compare.contains(M, "a", "b"), true);
  status = "diverged";
  assert.equal(compare.contains(M, "a", "b"), false);

  // GitHub reports a test merge sha even for an unmerged PR.
  const open = client(() => ({ number: 1, state: "open", merged_at: null, merge_commit_sha: sha("f"), head: { sha: sha("1") } }));
  assert.deepEqual(open.getPull(M, 1), { number: 1, state: "open", merged: false, mergeCommitSha: null, headSha: sha("1") });

  fails(() => client(() => ({ errors: [{ type: "FORBIDDEN" }] })).addItem("p", "c"), 4);

  const node = (title, closed) => ({ id: title, title, closed });
  const projects = client(() => ({ data: { user: { projectsV2: { nodes: [node("ZipZip", false), node(PROJECT_TITLE, true), node(PROJECT_TITLE, false)], pageInfo: { hasNextPage: false } } } } }));
  assert.deepEqual(projects.findProjects(PROJECT_TITLE), [node(PROJECT_TITLE, false)]);

  seen.length = 0;
  client(() => ({ data: {} })).setField("p", "i", "f", { text: "" });
  assert.match(JSON.parse(seen[0].input).query, /clearProjectV2ItemFieldValue/);

  const missing = createClient({
    exec: () => {
      throw Object.assign(new Error("HTTP 404"), { notFound: true });
    },
  });
  fails(() => missing.getIssue(M, 1), 1);
  assert.equal(missing.hasLabel(M, "user-facing"), false);

  seen.length = 0;
  const labelled = client(() => ({ name: "user-facing" }));
  assert.equal(labelled.hasLabel(M, "user-facing"), true);
  assert.equal(labelled.ensureLabel(M, "user-facing", "0e8a16", "d"), false);
  assert.ok(seen.every((c) => c.args.includes("GET") && !c.input), "an existing label is only read");
});

// Seen live: the issue list trails a create by a few seconds.
test("a retry while the issue list lags does not create a duplicate", () => {
  const w = world();
  const log = newLog();
  const create = w.gh.createIssue;
  const list = w.gh.listQaIssues;
  w.gh.createIssue = (...args) => {
    create(...args);
    throw new Error("connection reset after GitHub accepted the create");
  };
  assert.throws(() => publish(w.gh, mobileSpec(), { logPath: log, now: "2026-11-29T11:00:00.000Z" }), /connection reset/);
  w.gh.createIssue = create;
  w.gh.listQaIssues = () => [];
  fails(() => publish(w.gh, mobileSpec(), { logPath: log, now: "2026-11-29T11:00:30.000Z" }), 5, /not listed yet/);
  fails(() => publish(w.gh, mobileSpec(), { logPath: log, now: "2026-11-29T11:01:59.000Z" }), 5, /not listed yet/);
  assert.equal(w.db.issues.length, 1);

  w.gh.listQaIssues = list;
  assert.equal(publish(w.gh, mobileSpec(), { logPath: log, now: "2026-11-29T11:02:30.000Z" }).issue, w.db.issues[0].number);
  assert.equal(w.db.issues.length, 1);

  // Past the window with nothing listed, the create evidently never happened.
  const other = newLog();
  w.gh.createIssue = () => {
    throw new Error("refused");
  };
  const spec = mobileSpec({ batch: "B2" });
  assert.throws(() => publish(w.gh, spec, { logPath: other, now: "2026-11-29T11:00:00.000Z" }), /refused/);
  w.gh.createIssue = create;
  assert.equal(publish(w.gh, spec, { logPath: other, now: "2026-11-29T11:02:01.000Z" }).action, "created");
});

test("retiring a deployment takes the batch off the testing stages", () => {
  const w = world();
  const log = newLog();
  const live = streamerSpec({ build: streamerBuild() });
  const retired = streamerSpec({ build: streamerBuild(sha("b"), { retired: true }) });
  for (const stage of ["Ready for QA", "In QA"]) {
    publish(w.gh, live, { logPath: log, stage });
    assert.equal(publish(w.gh, live, { logPath: log }).stage, stage, "a live deployment keeps its stage");
    const r = publish(w.gh, retired, { logPath: log });
    assert.equal(r.stage, "Building", stage);
    assert.equal(w.stage(w.issue(S, r.issue).nodeId), "Building");
  }
  const key = publish(w.gh, live, { logPath: log, stage: "Ready for QA" }).build;
  approve(log, "S1", key);
  publish(w.gh, live, { logPath: log, stage: "Validated" });
  assert.equal(publish(w.gh, retired, { logPath: log }).stage, "Validated", "an approval of what was tested stands");
});

test("the bootstrap preview lists the labels it would create", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  assert.deepEqual(bootstrap(w.gh, { dryRun: true }).created, [], "existing labels are not listed");
  w.db.labels.delete(`${S}:threadwave:preview`);
  w.db.writes.length = 0;
  assert.deepEqual(bootstrap(w.gh, { dryRun: true }).created, [`label threadwave:preview in ${S}`]);
  assert.deepEqual(w.db.writes, []);
});

// Seen live: the docs say {user_id}, but the numeric id answers 404 under users/…/projectsV2.
test("a view is created under the owner's login", () => {
  const calls = [];
  const gh = createClient({
    exec: (args, input) => {
      calls.push({ args, input });
      return JSON.stringify({ id: 7413072 });
    },
  });
  gh.createView(2, { name: "Blocked", layout: "table" });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.includes("users/RonenMars/projectsV2/2/views"), calls[0].args.join(" "));
  assert.ok(calls[0].args.includes("POST"));
  assert.deepEqual(JSON.parse(calls[0].input), { name: "Blocked", layout: "table" });
});

// A write method the fake does not list as a read must show up in db.writes, even one it cannot model.
test("the fake counts every method outside its read list as a write", () => {
  const w = fakeGitHub();
  w.gh.findProjects("x");
  w.gh.listQaIssues(M);
  w.gh.hasLabel(M, "x");
  w.gh.contains(M, "a", "b");
  w.gh.getRelease(M, "v1");
  assert.deepEqual(w.db.writes, []);
  assert.throws(() => w.gh.closeIssue(M, 1), /fake GitHub has no closeIssue/);
  assert.deepEqual(w.db.writes, ["closeIssue"]);
});

test("report sends only GET requests and GraphQL queries", () => {
  const item = { type: "ISSUE", content: { number: 1, title: "t", url: "u", state: "OPEN", body: "", author: { login: "RonenMars" }, labels: { nodes: [{ name: "tb-qa" }] }, repository: { name: M } } };
  const calls = recordCalls(boardReply([item]), (gh) => report(gh));
  assert.equal(calls.length, 5, "three title lookups, the project, the items");
  assert.deepEqual(writesIn(calls), []);
  // The check itself sees both kinds of write.
  assert.deepEqual(writesIn(recordCalls(() => ({}), (gh) => gh.addLabels(M, 1, ["x"]))), [{ method: "POST", path: `repos/RonenMars/${M}/issues/1/labels` }]);
  assert.equal(writesIn(recordCalls(() => ({ data: {} }), (gh) => gh.updateProject("P1", {}))).length, 1);
});

const ISSUE_ITEM = {
  id: "PVTI_7",
  type: "ISSUE",
  content: { number: 7, title: "t", url: "u", state: "OPEN", body: "b", author: { login: "RonenMars" }, labels: { nodes: [{ name: "tb-qa" }, { name: "P1" }] }, repository: { name: M } },
  status: { name: "Todo" }, stage: { name: "Queued" }, run: { text: "r1" }, build: null, scope: null,
};
const ISSUE_SHAPE = { id: "PVTI_7", type: "ISSUE", repo: M, number: 7, state: "open", status: "Todo", title: "t", url: "u", body: "b", author: "RonenMars", labels: ["tb-qa", "P1"], stage: "Queued", run: "r1", build: "", scope: "", priority: "", repos: [], workType: [], tags: [] };

// A PR and a draft come back with empty content under the Issue fragment; a card you cannot see has none.
test("listItems returns issues with labels, body and author, and counts what it skips", () => {
  const items = [ISSUE_ITEM, { type: "PULL_REQUEST", content: {} }, { type: "DRAFT_ISSUE", content: {} }, { type: "REDACTED", content: null }];
  let result;
  recordCalls(boardReply(items), (gh) => (result = gh.listItems("P1")));
  assert.deepEqual(result, { items: [ISSUE_SHAPE], skipped: { PULL_REQUEST: 1, DRAFT_ISSUE: 1, REDACTED: 1 } });
});

test("the fake's listItems has the client's shape and skips PRs and drafts", () => {
  const w = world();
  publish(w.gh, mobileSpec(), { logPath: newLog() });
  const projectId = w.db.projects[0].id;
  w.db.items.push({ id: "PVTI_pr", projectId, type: "PULL_REQUEST", values: {} }, { id: "PVTI_d", projectId, type: "DRAFT_ISSUE", values: {} });
  const { items, skipped } = w.gh.listItems(projectId);
  assert.deepEqual(skipped, { PULL_REQUEST: 1, DRAFT_ISSUE: 1 });
  assert.equal(items.length, 1);
  assert.deepEqual(Object.keys(items[0]).sort(), Object.keys(ISSUE_SHAPE).sort());
  assert.ok(items[0].labels.includes("tb-qa") && items[0].body.includes("tb-qa:repo=") && items[0].author === "RonenMars");
});

// The live board holds backlog cards (#1646-#1648) and wave records labelled only tb-qa.
test("report counts only wave records, keeps stageless ones, and prints the same fields as before", () => {
  const w = world();
  const projectId = w.db.projects[0].id;
  const marker = `<!-- tb-qa:repo=${M};run=r;batch=B9 -->`;
  const card = (labels, { body = "", author = "RonenMars", stage } = {}) => {
    const issue = w.gh.createIssue(M, { title: "x", body, labels });
    w.issue(M, issue.number).author = author;
    w.gh.addItem(projectId, issue.nodeId);
    if (stage) w.db.items.at(-1).values["QA Stage"] = stage;
    return issue.number;
  };
  card([], { stage: "Queued" }); // a backlog card with a stage, like #1646
  card(["bug"]);
  card([], { body: marker, author: "someone-else" });
  w.db.items.push({ id: "PVTI_pr", projectId, type: "PULL_REQUEST", values: { "QA Stage": "Merged" } });
  const onlyTbQa = card(["tb-qa"], { stage: "In QA" });
  const stageless = card(["threadwave"]);
  const repoLabel = card(["threadwave:mobile"], { stage: "Queued" });
  const byMarker = card([], { body: marker });

  const r = report(w.gh);
  const numbers = Object.fromEntries(Object.entries(r.byStage).map(([stage, list]) => [stage, list.map((i) => i.number)]));
  assert.deepEqual(numbers, { "In QA": [onlyTbQa], "(no stage)": [stageless, byMarker], Queued: [repoLabel] });
  assert.equal(r.total, 4);
  assert.deepEqual(Object.keys(r.byStage["In QA"][0]).sort(), ["build", "number", "repo", "run", "scope", "stage", "title", "url"]);
});

// Schema checked live: ProjectV2MultiSelectField.multiSelectOptions, ProjectV2ItemFieldMultiSelectValue.options, multiSelectOptionIds.
test("multi-select fields send their own inputs; single-select and text send what they did before", () => {
  const sent = (reply, run) => {
    const inputs = [];
    const gh = createClient({
      exec: (args, input) => {
        const body = JSON.parse(input);
        inputs.push(body);
        return JSON.stringify(reply(body));
      },
    });
    run(gh);
    return inputs;
  };
  const input = (run) => sent(() => ({ data: {} }), run).map((b) => b.variables.input);
  const opt = (name, id) => ({ ...(id ? { id } : {}), name, color: "GRAY", description: "" });

  assert.deepEqual(input((gh) => gh.createField("P1", { name: "Tags", dataType: "MULTI_SELECT", options: [opt("ux")] })), [
    { projectId: "P1", name: "Tags", dataType: "MULTI_SELECT", multiSelectOptions: [opt("ux")] },
  ]);
  assert.deepEqual(input((gh) => gh.createField("P1", { name: "QA Scope", dataType: "SINGLE_SELECT", options: [opt("Paired")] })), [
    { projectId: "P1", name: "QA Scope", dataType: "SINGLE_SELECT", singleSelectOptions: [opt("Paired")] },
  ]);
  assert.deepEqual(input((gh) => gh.createField("P1", { name: "Build", dataType: "TEXT" })), [{ projectId: "P1", name: "Build", dataType: "TEXT" }]);
  assert.deepEqual(input((gh) => gh.updateFieldOptions("F1", [opt("ux", "o1"), opt("ci")], "MULTI_SELECT")), [
    { fieldId: "F1", multiSelectOptions: [opt("ux", "o1"), opt("ci")] },
  ]);
  assert.deepEqual(input((gh) => gh.updateFieldOptions("F2", [opt("Paired", "s1")], "SINGLE_SELECT")), [{ fieldId: "F2", singleSelectOptions: [opt("Paired", "s1")] }]);

  // A rerun reads a multi-select field's options under the same `options` key as a single-select one.
  const tags = { __typename: "ProjectV2MultiSelectField", id: "F1", databaseId: 1, name: "Tags", dataType: "MULTI_SELECT", multiSelectOptions: [opt("ux", "o1")] };
  const node = { id: "P1", number: 2, title: PROJECT_TITLE, fields: { nodes: [tags] }, repositories: { nodes: [] }, views: { nodes: [] } };
  let project;
  const [read] = sent(() => ({ data: { node } }), (gh) => (project = gh.getProject("P1")));
  assert.match(read.query, /\.\.\. on ProjectV2MultiSelectField \{ multiSelectOptions \{ id name color description \} \}/);
  assert.deepEqual(project.fields, [{ __typename: "ProjectV2MultiSelectField", id: "F1", databaseId: 1, name: "Tags", dataType: "MULTI_SELECT", options: [opt("ux", "o1")] }]);

  const fields = [
    { id: "F1", name: "Tags", dataType: "MULTI_SELECT", options: [opt("ux", "o1"), opt("ci", "o2")] },
    { id: "F2", name: "QA Stage", dataType: "SINGLE_SELECT", options: [opt("Queued", "s1")] },
    { id: "F3", name: "Build", dataType: "TEXT" },
  ];
  const board = { id: "P1", field: (name) => fields.find((f) => f.name === name) };
  assert.deepEqual(input((gh) => setStageAndFields(gh, board, "I1", { Tags: ["ci", "ux"], "QA Stage": "Queued", Build: "b1" })), [
    { projectId: "P1", itemId: "I1", fieldId: "F1", value: { multiSelectOptionIds: ["o2", "o1"] } },
    { projectId: "P1", itemId: "I1", fieldId: "F2", value: { singleSelectOptionId: "s1" } },
    { projectId: "P1", itemId: "I1", fieldId: "F3", value: { text: "b1" } },
  ]);
  fails(() => setStageAndFields(createClient({ exec: () => "{}" }), board, "I1", { Tags: ["ux", "nope"] }), 1, /no option "nope"/);

  const item = { ...ISSUE_ITEM, repos: { options: [{ name: M }, { name: S }] }, workType: null, tags: { options: [{ name: "ux" }] } };
  let result;
  const [list] = sent(boardReply([item]), (gh) => (result = gh.listItems("P1")));
  assert.match(list.query, /repos: fieldValueByName\(name:"Repos"\)\{[^\n]*?ProjectV2ItemFieldMultiSelectValue \{ options \{ name \} \} \} workType:/);
  assert.match(list.query, /workType: fieldValueByName\(name:"Work Type"\)/);
  assert.match(list.query, /tags: fieldValueByName\(name:"Tags"\)/);
  assert.deepEqual(result.items, [{ ...ISSUE_SHAPE, repos: [M, S], workType: [], tags: ["ux"] }]);
});

test("the fake stores multi-select options and values the way the client reads them", () => {
  const w = world();
  const p = w.db.projects[0];
  const tags = w.gh.getProject(p.id).fields.find((f) => f.name === "Tags");
  const pick = ["ci", "ux"].map((n) => tags.options.find((o) => o.name === n).id);
  const { itemId } = publish(w.gh, mobileSpec(), { logPath: newLog() });
  w.gh.setField(p.id, itemId, tags.id, { multiSelectOptionIds: pick });
  const [listed] = w.gh.listItems(p.id).items;
  assert.deepEqual([listed.tags, listed.repos, listed.workType], [["ci", "ux"], [], []]);
});

test("bootstrap checks every field before its first write: one bad field among several stops with nothing sent", () => {
  const field = ([name, dataType], i) => ({ __typename: "x", id: `F${i}`, databaseId: i, name, dataType, ...(dataType === "SINGLE_SELECT" ? { options: [] } : {}) });
  const live = [["QA Stage", "SINGLE_SELECT"], ["Integration Run", "TEXT"], ["Build", "NUMBER"], ["QA Scope", "SINGLE_SELECT"]].map(field);
  const reply = (call) => {
    const r = boardReply([])(call);
    if (r.data.node) r.data.node.fields.nodes = live;
    return r;
  };
  const calls = recordCalls(reply, (gh) => fails(() => bootstrap(gh), 5, /field "Build" exists as NUMBER, expected TEXT/));
  assert.equal(calls.length, 4, "three title lookups and the project, then the stop");
  assert.deepEqual(writesIn(calls), []);

  assert.deepEqual(fieldProblems([{ name: "Type", dataType: "TEXT" }, { name: "repo", dataType: "TEXT" }, { name: "Repos", dataType: "MULTI_SELECT" }], []), [
    'field "Type" is a name GitHub reserves; choose another',
    'field "repo" is a name GitHub reserves; choose another',
  ]);
  assert.deepEqual(fieldProblems([{ name: "Build", dataType: "TEXT" }], live), ['field "Build" exists as NUMBER, expected TEXT; rename it in the UI']);
  assert.deepEqual(fieldProblems([{ name: "Build", dataType: "TEXT" }], [field(["Build", "TEXT"], 1)]), []);
});

test("bootstrap adds the six roadmap and feature fields with their exact options; a rerun writes nothing and keeps added options", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const shape = (f) => [f.name, f.dataType, f.options?.map((o) => o.name)];
  const repos = ["threadbase", "homebrew-threadbase", ...["agent-types", "ci-dashboard", "core", "electron", "intellij", "marketing", "menubar", "mobile", "multi-agent-orchestration", "relay", "scanner", "streamer", "ui", "vscode", "website"].map((r) => `threadbase-${r}`)];
  assert.equal(repos.length, 17);
  assert.deepEqual(w.db.projects[0].fields.slice(6).map(shape), [
    ["Roadmap", "SINGLE_SELECT", ["Now", "Next", "Later"]],
    ["Feature Stage", "SINGLE_SELECT", ["Idea", "Planned", "In Progress", "QA", "Pre-release", "Released", "Cancelled"]],
    ["Priority", "SINGLE_SELECT", ["P0", "P1", "P2", "P3"]],
    ["Repos", "MULTI_SELECT", repos],
    ["Work Type", "MULTI_SELECT", ["bug", "enhancement", "documentation", "tech-debt", "question"]],
    ["Tags", "MULTI_SELECT", ["ux", "provider", "security", "performance", "observability", "native", "platform", "e2e", "ci", "needs-triage", "ready-for-human", "ready-for-agent"]],
  ]);

  w.db.writes.length = 0;
  assert.deepEqual(bootstrap(w.gh).created, []);
  assert.deepEqual(w.db.writes, []);

  // Someone added an option by hand and one of ours went missing: ours comes back, theirs and every id stay.
  const tags = w.db.projects[0].fields.find((f) => f.name === "Tags");
  tags.options = [...tags.options.filter((o) => o.name !== "ci"), { id: "MINE", name: "design", color: "BLUE", description: "mine" }];
  const ids = Object.fromEntries(tags.options.map((o) => [o.name, o.id]));
  assert.deepEqual(bootstrap(w.gh).created, ["options ci on Tags"]);
  const after = w.db.projects[0].fields.find((f) => f.name === "Tags").options;
  assert.equal(after.length, 13);
  for (const [name, id] of Object.entries(ids)) assert.equal(after.find((o) => o.name === name).id, id, name);
  w.db.writes.length = 0;
  bootstrap(w.gh);
  assert.deepEqual(w.db.writes, []);
});

test("bootstrap adds the Roadmap, Features, Backlog and Release views; wave views keep their fields; a rerun creates nothing", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const views = w.db.projects[0].views;
  const shape = (v) => [v.name, v.layout, v.filter, v.columnBy, v.visibleFields];
  assert.deepEqual(views.slice(8).map(shape), [
    ["Roadmap", "board", "-no:roadmap", ["Roadmap"], ["Title", "Repos", "Feature Stage", "Priority"]],
    ["Features", "board", "-no:feature-stage", ["Feature Stage"], ["Title", "Repos", "Roadmap", "Priority"]],
    ["Backlog", "table", "is:open no:roadmap -label:threadwave -label:tb-qa", [], ["Title", "Repos", "Priority", "Work Type", "Tags"]],
    ["Release", "table", "feature-stage:Pre-release,Released", [], ["Title", "Repos", "Feature Stage", "Roadmap"]],
  ]);
  assert.deepEqual(views.slice(0, 8).map((v) => v.visibleFields), [[], ...Array(7).fill(["Title", "Repository", "QA Stage", "QA Scope", "Integration Run", "Build"])]);

  w.db.writes.length = 0;
  assert.deepEqual(bootstrap(w.gh).created, []);
  assert.deepEqual(w.db.writes, []);

  views.find((v) => v.name === "Backlog").filter = "is:open label:bug";
  const result = bootstrap(w.gh, { rename: true });
  assert.match(result.warnings.join(), /view "Backlog" has a different filter than the default `is:open no:roadmap -label:threadwave -label:tb-qa`; left as is/);
  assert.equal(views.find((v) => v.name === "Backlog").filter, "is:open label:bug");
});
