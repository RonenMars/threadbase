// node --test plugins/threadbase-skills/tests/
// Numbers in test names are the required scenarios.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assertPublishable, findSensitive, getSection, logVerdict, parseState, parseVerdicts, validateSpec } from "../skills/integration-by-batches/qa-body.mjs";
import { createClient } from "../skills/integration-by-batches/qa-github.mjs";
import { PROJECT_TITLE, bootstrap, dependencies, findCycle, main, publish, pull, report } from "../skills/integration-by-batches/tb-qa.mjs";
import { fakeGitHub } from "./fake-github.mjs";
import { M, S, approve, dep, fails, mobileBuild, mobileSpec, newLog, read, sha, streamerBuild, streamerSpec, world } from "./fixtures.mjs";

const skill = join(dirname(fileURLToPath(import.meta.url)), "../skills/integration-by-batches");

test("1 first bootstrap creates a private project, links, fields, labels and views", () => {
  const w = fakeGitHub();
  const result = bootstrap(w.gh);
  const [p] = w.db.projects;
  assert.equal(p.title, PROJECT_TITLE);
  assert.equal(result.visibility, "private");
  assert.deepEqual(p.repositories, [`RonenMars/${M}`, `RonenMars/${S}`]);
  assert.deepEqual(p.fields.map((f) => f.name).slice(2), ["QA Stage", "Integration Run", "Build", "QA Scope"]);
  assert.equal(p.fields.find((f) => f.name === "QA Stage").options.length, 11);
  assert.deepEqual(p.views.map((v) => v.name), ["Integration Pipeline", "Mobile QA", "Streamer QA", "Ready for Testing", "Blocked", "Release Preview", "History"]);
  assert.deepEqual(p.views[0].columnBy, ["QA Stage"]);
  assert.ok(w.db.labels.has(`${S}:tb-qa`));
  assert.deepEqual(result.manual, []);
});

test("2 repeating bootstrap changes nothing; missing options are added without losing ids", () => {
  const w = fakeGitHub();
  bootstrap(w.gh);
  const before = structuredClone(w.db.projects);
  const again = bootstrap(w.gh);
  assert.deepEqual(again.created, []);
  assert.deepEqual(w.db.projects, before);

  const stage = w.db.projects[0].fields.find((f) => f.name === "QA Stage");
  stage.options = stage.options.slice(0, 3);
  stage.options[0].id = "KEEP-ME";
  bootstrap(w.gh);
  const after = w.db.projects[0].fields.find((f) => f.name === "QA Stage").options;
  assert.equal(after.length, 11);
  assert.equal(after[0].id, "KEEP-ME");
});

test("2b a refused view becomes a manual step; dry run writes nothing", () => {
  const dry = fakeGitHub();
  bootstrap(dry.gh, { dryRun: true });
  assert.deepEqual(dry.db.writes, []);
  const w = fakeGitHub();
  w.db.fail.set("createView", new Error("HTTP 404"));
  const result = bootstrap(w.gh);
  assert.equal(result.manual.length, 7);
  assert.match(result.manual[0], /Column by > QA Stage/);
});

test("3-6 mobile and streamer batch issues land in one project with fields set", () => {
  const w = world();
  const mlog = newLog();
  const slog = newLog();
  const m = publish(w.gh, mobileSpec(), { logPath: mlog });
  const s = publish(w.gh, streamerSpec({ build: streamerBuild() }), { logPath: slog });

  const mi = w.issue(M, m.issue);
  assert.match(mi.body, /^<!-- tb-qa:repo=threadbase-mobile;run=2026-11-29_12-00;batch=B1 -->/);
  assert.match(mi.body, /- \[ \] `T1` Open a session \*\*Expected:\*\* the status chip shows/);
  assert.deepEqual(mi.labels, ["tb-qa", "user-facing"]);
  assert.match(mi.body, /A result is not permission to merge|there is no build yet/);
  assert.match(w.issue(S, s.issue).body, /Deployed version: `1\.156\.0\+bbbbbbb`/);
  assert.equal(w.db.items.length, 2);
  assert.equal(new Set(w.db.items.map((i) => i.projectId)).size, 1);
  assert.deepEqual(w.db.items[1].values, { "Integration Run": "2026-11-29_12-00", Build: "bbbbbbb-r1", "QA Scope": "Streamer", "QA Stage": "Queued" });
  assert.match(read(mlog), new RegExp(`^qa_issue: B1 RonenMars/${M}#${m.issue} https://github\\.com/\\S+ item PVTI_\\d+$`, "m"));

  publish(w.gh, streamerSpec({ build: streamerBuild() }), { logPath: slog, stage: "Ready for QA" });
  assert.equal(w.stage(w.issue(S, s.issue).nodeId), "Ready for QA");
  assert.equal(report(w.gh, { run: "2026-11-29_12-00" }).total, 2);

  const log = read(mlog);
  const again = publish(w.gh, mobileSpec(), { logPath: mlog });
  assert.equal(again.action, "unchanged");
  assert.equal(read(mlog), log);
  assert.equal(w.db.issues.length, 2);
});

test("5b Ready for QA needs the verified build", () => {
  const w = world();
  const log = newLog();
  fails(() => publish(w.gh, mobileSpec(), { logPath: log, stage: "Ready for QA" }), 3, /no build recorded/);
  const unverified = mobileBuild();
  delete unverified.artifacts[0].verification;
  fails(() => publish(w.gh, mobileSpec({ build: unverified }), { logPath: log, stage: "Ready for QA" }), 3, /Firebase release-list line/);
  fails(() => publish(w.gh, streamerSpec({ build: streamerBuild(sha("b"), { verification: { healthVersion: "1.0.0", dirty: false } }) }), { logPath: log, stage: "Ready for QA" }), 3, /healthVersion/);
  assert.equal(w.db.issues.length, 0);
  w.pull(M, 11, sha("9"));
  fails(() => publish(w.gh, mobileSpec({ build: mobileBuild() }), { logPath: log, stage: "Ready for QA" }), 3, /#11 has moved/);
  w.pull(M, 11, sha("1"));
  assert.equal(publish(w.gh, mobileSpec({ build: mobileBuild() }), { logPath: log, stage: "Ready for QA" }).stage, "Ready for QA");
});

test("7 cross-repo dependency is recorded natively and in the body", () => {
  const w = world();
  const s = publish(w.gh, streamerSpec(), { logPath: newLog() });
  const spec = mobileSpec({ dependsOn: [dep(s.issue)] });
  const log = newLog();
  const m = publish(w.gh, spec, { logPath: log });
  publish(w.gh, spec, { logPath: log });
  assert.deepEqual(w.db.edges, [{ from: `${M}#${m.issue}`, to: `${S}#${s.issue}` }]);
  assert.match(w.issue(M, m.issue).body, /\*\*qa\*\* \(needs: deployed\): #11 depends on RonenMars\/threadbase-streamer#21, tracked by .*Contract: GET \/api\/sessions returns subagentStatus/);

  const advisory = mobileSpec({ batch: "B2", dependsOn: [dep(s.issue, { level: "advisory", condition: undefined })] });
  publish(w.gh, advisory, { logPath: newLog() });
  assert.equal(w.db.edges.length, 1);
});

test("8 a circular dependency is refused with its path", () => {
  const w = world();
  const slog = newLog();
  const s = publish(w.gh, streamerSpec(), { logPath: slog });
  const m = publish(w.gh, mobileSpec({ dependsOn: [dep(s.issue)] }), { logPath: newLog() });
  const back = streamerSpec({ dependsOn: [{ repo: M, issue: m.issue, level: "merge", condition: "merged", localPr: 21, upstreamPr: 11, contract: "mobile ignores the field" }] });
  const before = w.issue(S, s.issue).body;
  fails(() => publish(w.gh, back, { logPath: slog }), 3, /circular dependency.*availability/s);
  assert.equal(w.issue(S, s.issue).body, before);
  assert.equal(w.db.edges.length, 1);
  assert.equal(findCycle(w.gh, { repo: S, number: s.issue }, { repo: M, number: m.issue }), null);
});

test("9-10 blocked until the exact backend build is verified; cards and closed issues prove nothing", () => {
  const w = world();
  const slog = newLog();
  const s = publish(w.gh, streamerSpec(), { logPath: slog });
  const spec = mobileSpec({ dependsOn: [dep(s.issue)], build: mobileBuild() });
  const log = newLog();
  const m = publish(w.gh, spec, { logPath: log });
  const node = w.issue(M, m.issue).nodeId;

  fails(() => publish(w.gh, spec, { logPath: log, stage: "Ready for QA" }), 3, /no backend build is recorded/);
  assert.equal(dependencies(w.gh, spec, { logPath: log, apply: true }).change, "Queued -> Blocked");
  assert.equal(w.stage(node), "Blocked");

  // Closing the upstream issue and moving its card are not evidence.
  w.issue(S, s.issue).state = "closed";
  w.db.items.find((i) => i.contentId === w.issue(S, s.issue).nodeId).values["QA Stage"] = "Merged";
  assert.equal(dependencies(w.gh, spec, { logPath: log, apply: true }).change, null);
  fails(() => dependencies(w.gh, spec, { logPath: log, gate: "qa" }), 3, /qa gate closed/);

  // A deployment holding an older head does not count.
  publish(w.gh, streamerSpec({ build: streamerBuild(sha("b"), { contains: [{ pr: 21, head: sha("8") }] }) }), { logPath: slog, overwrite: ["stage"] });
  assert.match(dependencies(w.gh, spec, { logPath: log }).dependencies[0].evidence, /older head/);

  publish(w.gh, streamerSpec({ build: streamerBuild(sha("c")) }), { logPath: slog, stage: "Ready for QA", overwrite: ["stage"] });
  const resolved = dependencies(w.gh, spec, { logPath: log, apply: true, gate: "qa" });
  assert.equal(resolved.change, "Blocked -> Queued");
  assert.equal(resolved.dependencies[0].satisfied, true);
  assert.equal(w.db.edges.length, 1, "history of the dependency is kept");
  publish(w.gh, spec, { logPath: log, stage: "Ready for QA" });

  // The backend is restored to main afterwards: the same dependency closes again.
  publish(w.gh, streamerSpec({ build: streamerBuild(sha("c"), { retired: true }) }), { logPath: slog });
  assert.equal(dependencies(w.gh, spec, { logPath: log, apply: true }).change, "Ready for QA -> Blocked");
});

test("10b merge and release conditions need their own evidence", () => {
  const w = world();
  const s = publish(w.gh, streamerSpec(), { logPath: newLog() });
  const spec = mobileSpec({ dependsOn: [dep(s.issue, { level: "release", condition: "released", version: "v1.157.0" })] });
  const check = () => dependencies(w.gh, spec, {}).dependencies[0];
  assert.match(check().evidence, /not merged/);
  w.pull(S, 21, sha("2"), { merged: true, mergeCommitSha: sha("d") });
  assert.match(check().evidence, /not a published release/);
  w.db.releases.set(`${S}:v1.157.0`, { draft: false });
  assert.match(check().evidence, /does not contain/);
  w.db.history.add(`${S}:${sha("d")}:v1.157.0`);
  assert.equal(check().satisfied, true);
});

test("11 a changed spec keeps ticks, notes, outside text, extra items and comments", () => {
  const w = world();
  const log = newLog();
  const spec = mobileSpec({ build: mobileBuild() });
  const m = publish(w.gh, spec, { logPath: log });
  w.edit(M, m.issue, "- [ ] `T1` Open a session **Expected:** the status chip shows", "- [X] `T1` Open a session **Expected:** the status chip shows\n  worked on the second try\n- [x] `EXTRA` added from my phone");
  w.edit(M, m.issue, "The tooling never edits anything outside its marked sections.", "The tooling never edits anything outside its marked sections.\n\nmy own note");
  w.comment(M, m.issue, "looks good so far");
  // GitHub's web editor saves CRLF.
  w.issue(M, m.issue).body = w.issue(M, m.issue).body.replace(/\n/g, "\r\n");

  publish(w.gh, { ...spec, knownIssues: ["chip flickers"], validation: ["jest: 10 passed"] }, { logPath: log });
  const body = w.issue(M, m.issue).body;
  assert.match(body, /- \[x\] `T1` .*\n  worked on the second try\n/);
  assert.match(body, /- \[x\] `EXTRA` added from my phone/);
  assert.match(body, /my own note/);
  assert.match(body, /chip flickers/);
  assert.equal(w.db.comments.get(`${M}#${m.issue}`).length, 1);
  const out = pull(w.gh, spec, { logPath: log });
  assert.deepEqual(out.checklist.map((c) => [c.id, c.passed]), [["T1", true], ["T2", false], ["EXTRA", true]]);
  assert.equal(out.userNotes.endsWith("my own note"), true);
});

test("12 an interrupted run resumes without duplicates, with or without the log", () => {
  const w = world();
  const log = newLog();
  w.db.fail.set("addItem", Object.assign(new Error("HTTP 502")));
  assert.throws(() => publish(w.gh, mobileSpec(), { logPath: log }), /502/);
  assert.match(read(log), /qa_issue: B1 .* item none/);
  w.db.fail.clear();
  publish(w.gh, mobileSpec(), { logPath: log });
  const lost = newLog();
  publish(w.gh, mobileSpec(), { logPath: lost });
  assert.equal(w.db.issues.length, 1);
  assert.equal(w.db.items.length, 1);
  assert.match(read(lost), /item PVTI_/);
  assert.match(pull(w.gh, mobileSpec(), { logPath: lost }).next, /Build or deploy/);

  const impostor = { ...w.db.issues[0], number: 999, id: 9990, nodeId: "I_999" };
  w.db.issues.push(impostor);
  fails(() => publish(w.gh, mobileSpec(), { logPath: newLog() }), 5, /2 issues carry/);
  impostor.author = "someone-else";
  publish(w.gh, mobileSpec(), { logPath: newLog() });
});

test("12b remote results drive the next step and are recorded once, never as a verdict", () => {
  const w = world();
  const log = newLog();
  const spec = mobileSpec({ build: mobileBuild() });
  const m = publish(w.gh, spec, { logPath: log, stage: "Ready for QA" });
  w.comment(M, m.issue, "/qa pass aaaaaaa-r1", { author: "stranger", association: "NONE" });
  let out = pull(w.gh, spec, { logPath: log });
  assert.deepEqual(out.remoteResults.current, []);
  assert.match(out.warnings.join(), /other accounts were ignored/);
  assert.match(out.next, /Waiting for a manual QA result/);

  w.comment(M, m.issue, "/qa pass `aaaaaaa-r1`");
  out = pull(w.gh, spec, { logPath: log });
  pull(w.gh, spec, { logPath: log });
  assert.equal(out.remoteResults.current[0].result, "pass");
  assert.match(out.next, /Ask the freeze question/);
  assert.match(out.warnings.join(), /unticked/);
  assert.equal(read(log).match(/^qa_remote: /gm).length, 1);
  assert.doesNotMatch(read(log), /^qa_(verdict|head):/m);
});

test("13 conflicting edits stop the write until someone chooses", () => {
  const w = world();
  const log = newLog();
  const m = publish(w.gh, mobileSpec(), { logPath: log });
  w.edit(M, m.issue, "Shows what a subagent is doing.", "My wording.");
  publish(w.gh, mobileSpec(), { logPath: log }); // only the user changed it: kept
  assert.match(w.issue(M, m.issue).body, /My wording\./);

  const changed = mobileSpec({ summary: "Agent wording." });
  const before = w.issue(M, m.issue).body;
  fails(() => publish(w.gh, changed, { logPath: log }), 5, /overview: edited on GitHub and changed locally/);
  assert.equal(w.issue(M, m.issue).body, before);
  assert.match(pull(w.gh, changed, { logPath: log }).next, /Resolve the conflicts/);
  publish(w.gh, changed, { logPath: log, keepRemote: ["overview"] });
  assert.match(w.issue(M, m.issue).body, /My wording\./);
  publish(w.gh, mobileSpec({ summary: "Newer agent wording." }), { logPath: log, overwrite: ["overview"] });
  assert.match(getSection(w.issue(M, m.issue).body, "history"), /replaced a hand-edited `overview`[\s\S]*My wording/);
});

test("13b a card moved by hand to a hold stage, and a mid-publish edit, are respected", () => {
  const w = world();
  const log = newLog();
  const spec = mobileSpec({ build: mobileBuild() });
  const m = publish(w.gh, spec, { logPath: log });
  w.db.items[0].values["QA Stage"] = "Needs Fix";
  publish(w.gh, spec, { logPath: log });
  assert.equal(w.stage(w.issue(M, m.issue).nodeId), "Needs Fix");
  publish(w.gh, spec, { logPath: log }); // a second routine publish must not adopt the hold either
  fails(() => publish(w.gh, spec, { logPath: log, stage: "Ready for QA" }), 5, /moved to "Needs Fix"/);
  publish(w.gh, spec, { logPath: log, stage: "Ready for QA", overwrite: ["stage"] });
  // A hold the tool set itself is its own to leave.
  publish(w.gh, spec, { logPath: log, stage: "Needs Fix" });
  publish(w.gh, spec, { logPath: log });
  publish(w.gh, spec, { logPath: log, stage: "Building" });
  w.db.items[0].values["QA Stage"] = "Needs Fix";

  const original = w.gh.getIssue;
  let reads = 0;
  w.gh.getIssue = (...args) => {
    reads += 1;
    if (reads === 2) w.edit(M, m.issue, "- [ ] `T2`", "- [x] `T2`"); // ticked while publishing
    return original(...args);
  };
  publish(w.gh, mobileSpec({ build: mobileBuild(), validation: ["lint ok"] }), { logPath: log });
  assert.match(w.issue(M, m.issue).body, /- \[x\] `T2`/);
  assert.match(w.issue(M, m.issue).body, /lint ok/);
});

test("14 a rebuild archives results, resets what it cannot vouch for, and drops the approval", () => {
  const w = world();
  const log = newLog();
  const first = mobileSpec({ build: mobileBuild() });
  const m = publish(w.gh, first, { logPath: log, stage: "Ready for QA" });
  const tick = () => {
    for (const id of ["T1", "T2"]) w.edit(M, m.issue, `- [ ] \`${id}\``, `- [x] \`${id}\``);
  };
  tick();
  w.comment(M, m.issue, "/qa pass aaaaaaa-r1");
  approve(log, "B1", "aaaaaaa-r1");
  publish(w.gh, first, { logPath: log, stage: "Validated" });
  assert.match(w.issue(M, m.issue).body, /Approved for build `aaaaaaa-r1`/);

  w.pull(M, 11, sha("3"));
  const second = mobileSpec({
    build: mobileBuild(sha("e"), { contains: [{ pr: 11, head: sha("3") }], changedFrom: sha("a"), changedPaths: ["components/chip.tsx"] }),
  });
  const result = publish(w.gh, second, { logPath: log });
  const body = w.issue(M, m.issue).body;
  assert.equal(result.build, "eeeeeee-r2");
  assert.equal(result.stage, "Building");
  assert.deepEqual(result.resetTests, ["T1"]);
  assert.match(body, /- \[ \] `T1`/);
  assert.match(body, /- \[x\] `T2` .*carried from `aaaaaaa-r1`, not retested/);
  assert.match(getSection(body, "history"), /results for build `aaaaaaa-r1`[\s\S]*- \[x\] `T1`[\s\S]*remote verdict: pass/);
  assert.match(getSection(body, "verdict"), /Pending for build `eeeeeee-r2`/);
  fails(() => publish(w.gh, second, { logPath: log, stage: "Validated" }), 3, /not an approval naming build eeeeeee-r2/);
  assert.match(pull(w.gh, second, { logPath: log }).warnings.join(), /does not carry over/);

  // Uncertain impact: a path no scenario claims resets everything.
  const third = mobileSpec({ build: mobileBuild(sha("f"), { contains: [{ pr: 11, head: sha("3") }], changedFrom: sha("e"), changedPaths: ["services/api-client.ts"] }) });
  assert.deepEqual(publish(w.gh, third, { logPath: log }).resetTests, ["T2"]);
  assert.doesNotMatch(getSection(w.issue(M, m.issue).body, "checklist"), /\[x\]/);

  // A stale session cannot put an old build back.
  fails(() => publish(w.gh, first, { logPath: log }), 5, /newer one already replaced/);
  assert.equal(pull(w.gh, first, { logPath: log }).build.local, "local spec is behind GitHub");
});

test("14b the approval match is exact and the latest verdict line wins", () => {
  const log = "qa_verdict: B1 approved build aaaaaaa-r10 x\n";
  assert.equal(logVerdict(log, "B1", "aaaaaaa-r1").current, false);
  assert.equal(logVerdict(log, "B1", "aaaaaaa-r10").current, true);
  assert.equal(logVerdict(`${log}qa_verdict: B1 rejected build aaaaaaa-r10\n`, "B1", "aaaaaaa-r10").current, false);
});

test("15 missing scope and API failures stop with a clear error and prove nothing", () => {
  const scoped = createClient({
    exec: () => {
      throw new Error("Your token has not been granted the required scopes ... ['read:project'] INSUFFICIENT_SCOPES");
    },
  });
  fails(() => scoped.findProjects(PROJECT_TITLE), 4, /gh auth refresh -h github\.com -s project/);
  const forbidden = createClient({
    exec: () => {
      throw new Error("gh: Forbidden (HTTP 403)");
    },
  });
  fails(() => forbidden.getIssue(M, 1), 4, /refused/);
  const broken = createClient({
    exec: () => {
      throw new Error("gh: Server Error (HTTP 500)");
    },
  });
  fails(() => broken.getRelease(M, "v1"), 1);
  const gone = createClient({
    exec: () => {
      throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { notFound: true });
    },
  });
  assert.equal(gone.getRelease(M, "v1"), null);

  const w = world();
  const s = publish(w.gh, streamerSpec(), { logPath: newLog() });
  const spec = mobileSpec({ dependsOn: [dep(s.issue, { level: "merge", condition: "merged" })] });
  w.db.fail.set("getPull", Object.assign(new Error("HTTP 500"), { code: 1 }));
  assert.throws(() => dependencies(w.gh, spec, { gate: "merge" }), /500/);
  w.db.fail.clear();
  assert.throws(() => publish(fakeGitHub().gh, mobileSpec(), { logPath: newLog() }), /run: tb-qa\.mjs bootstrap/);
  assert.equal(publish(w.gh, mobileSpec(), { logPath: newLog(), project: false }).project, "not updated (--no-project)");
});

test("15b the client builds argument arrays and sends bodies on stdin", () => {
  const calls = [];
  const gh = createClient({
    exec: (args, input) => {
      calls.push({ args, input });
      return JSON.stringify({ number: 1, id: 2, node_id: "n", title: "t", body: null, user: { login: "RonenMars" }, labels: [] });
    },
  });
  gh.createIssue(M, { title: "$(rm -rf /)", body: "`x`", labels: [] });
  assert.deepEqual(calls[0].args.slice(0, 3), ["api", "-X", "POST"]);
  assert.equal(JSON.parse(calls[0].input).title, "$(rm -rf /)");
  assert.ok(!calls[0].args.join(" ").includes("rm -rf"));
});

test("16 sensitive content is refused before anything is written, without echoing it", () => {
  const samples = {
    token: `ghp_${"A1b2".repeat(9)}`,
    streamerKey: `tb_${"0123456789abcdef".repeat(2)}`,
    bearer: "Bearer abcdefghijklmnop1234",
    lan: "reach it at 192.168.1.20",
    tailnet: "my-mac.tail1234.ts.net",
    tunnel: "https://abc.trycloudflare.com/x",
    custom: "wss://streamer.example.org/ws",
    firebase: "https://appdistribution.firebase.dev/i/abc123",
    appId: "1:123456789012:ios:0a1b2c3d4e5f",
    path: "see /Users/someone/dev/log.txt",
    tilde: "see ~/dev/log.txt",
    udid: "00008110-001A2D3E4F50801E",
    uuid: "123e4567-e89b-12d3-a456-426614174000",
    email: "someone@example.com",
    pair: "apiKey: abcd1234efgh5678",
  };
  for (const [name, value] of Object.entries(samples)) {
    assert.notDeepEqual(findSensitive(value), [], name);
    assert.throws(() => assertPublishable({ x: value }), (e) => e.code === 6 && !e.message.includes(value), name);
  }
  assert.deepEqual(findSensitive(`See https://github.com/RonenMars/${M}/pull/1, version 1.156.0+3674b4f, sha ${sha("a")}, @threadbase/streamer@1.2.3, GET /api/info`), []);
  const w = world();
  for (const bad of [{ summary: samples.lan }, { knownIssues: [samples.token] }, { title: samples.path }, { tests: [{ id: "T1", text: samples.tunnel, expected: "ok" }] }]) {
    fails(() => publish(w.gh, mobileSpec(bad), { logPath: newLog() }), 6);
  }
  assert.equal(w.db.issues.length, 0);
  assert.throws(() => validateSpec(streamerSpec({ build: streamerBuild(sha("b"), { target: "my-mac.local" }) })), /never a hostname/);
  assert.throws(() => validateSpec(mobileSpec({ summary: "x <!-- tb-qa:end overview -->" })), /comment markers/);
});

test("17 ticks, cards and remote passes never authorize a merge", () => {
  const w = world();
  const log = newLog(`qa_head: B1 #11 ${sha("1")}\n`);
  const spec = mobileSpec({ build: mobileBuild() });
  const m = publish(w.gh, spec, { logPath: log, stage: "Ready for QA" });
  w.edit(M, m.issue, "- [ ] `T1`", "- [x] `T1`");
  w.edit(M, m.issue, "- [ ] `T2`", "- [x] `T2`");
  w.comment(M, m.issue, "/qa pass aaaaaaa-r1");
  w.db.items[0].values["QA Stage"] = "Validated";
  pull(w.gh, spec, { logPath: log });
  fails(() => publish(w.gh, spec, { logPath: log, stage: "Landing" }), 3, /not an approval/);
  fails(() => publish(w.gh, spec, { logPath: log, stage: "Merged" }), 3, /#11 is not merged/);
  assert.doesNotMatch(read(log), /^qa_verdict:/m);
  assert.deepEqual(Object.keys(w.gh).filter((k) => /merge|deploy|dispatch|push|delete/i.test(k)), []);

  // The real merge gate, given the same log, still holds.
  const bin = mkdtempSync(join(tmpdir(), "tbqa-bin-"));
  writeFileSync(join(bin, "gh"), "#!/bin/sh\necho 'gh must not be called' >&2\nexit 1\n");
  chmodSync(join(bin, "gh"), 0o755);
  assert.throws(
    () => execFileSync("bash", [join(skill, "land-pr.sh"), "11", "--log", log], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, encoding: "utf8", stdio: "pipe" }),
    (e) => e.status === 3 && /RESULT=HELD no 'qa_verdict: B1 approved'/.test(e.stdout),
  );

  // A later remote failure beats an earlier approval.
  approve(log, "B1", "aaaaaaa-r1");
  w.comment(M, m.issue, "/qa fail aaaaaaa-r1 T1 crashes", { at: "2026-11-29T11:00:00Z" });
  fails(() => publish(w.gh, spec, { logPath: log, stage: "Landing" }), 3, /latest remote result .* "fail"/);
  fails(() => publish(w.gh, spec, { logPath: log, stage: "Landing", overwrite: ["stage"] }), 3, /latest remote result/);
  assert.match(pull(w.gh, spec, { logPath: log }).conflicts.join(), /latest remote result is "fail"/);
});

test("17b Released needs a published release that contains the merge", () => {
  const w = world();
  const log = newLog();
  const spec = mobileSpec({ release: { version: "ios-v250" } });
  const m = publish(w.gh, spec, { logPath: log });
  w.pull(M, 11, sha("1"), { merged: true, mergeCommitSha: sha("d") });
  fails(() => publish(w.gh, spec, { logPath: log, stage: "Released" }), 3, /not a published release/);
  w.db.releases.set(`${M}:ios-v250`, { draft: false });
  w.db.history.add(`${M}:${sha("d")}:ios-v250`);
  publish(w.gh, spec, { logPath: log, stage: "Released" });
  assert.equal(w.issue(M, m.issue).state, "closed");
});

test("verdict parsing and the CLI's own argument checks", () => {
  const { verdicts } = parseVerdicts([{ author: "RonenMars", association: "OWNER", body: "ran it\r\n/qa fail abcdef1-r2 T3 wrong colour\r\n", createdAt: "t", url: "u" }], "RonenMars");
  assert.deepEqual(verdicts[0], { result: "fail", key: "abcdef1-r2", note: "T3 wrong colour", at: "t", url: "u" });
  fails(() => main(["nonsense"], {}), 2, /usage/);
  fails(() => main(["publish"], {}), 2, /--spec is required/);
  fails(() => main(["deps", "--gate", "ship"], {}), 2);
});

test("the stored state survives text that looks like it closes the comment", () => {
  const w = world();
  const m = publish(w.gh, mobileSpec({ dependsOn: [] }), { logPath: newLog() });
  assert.equal(parseState(w.issue(M, m.issue).body).v, 1);
});
