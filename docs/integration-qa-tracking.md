# ThreadWave tracking: integration and QA

Mobile and Streamer ThreadWaves (integration batches) are tracked as GitHub issues on one GitHub Projects (v2) board, **ThreadWave**, owned by `RonenMars` and linked to both repositories.
What ThreadWave is, and what changed when it got that name, is in [`threadwave.md`](threadwave.md).
A tester can read a checklist and record results away from the development machine, and an agent reads them back.

There is no server, database or scheduled job.
The tool is [`tb-qa.mjs`](../plugins/threadbase-skills/skills/integration-by-batches/tb-qa.mjs) in the shared `integration-by-batches` skill.
Spec format, commands, exit codes, dependency rules and conflict handling are in [`github-tracking.md`](../plugins/threadbase-skills/skills/integration-by-batches/github-tracking.md).
Terms, identifiers, issue titles, labels and spoken requests are in the skill's [`threadwave.md`](../plugins/threadbase-skills/skills/integration-by-batches/threadwave.md).

> **Partly verified against real GitHub.**
> On 2026-11-29, before the ThreadWave rename, `bootstrap` set up the real Project (description, readme, repository links, labels, fields and views), and a repeat run created nothing.
> Later that day `bootstrap --rename` ran on it and added the new title, labels and the Active Waves view.
> On 2026-11-30 the seven earlier views were renamed, and the Upcoming Waves filter set, with GraphQL `updateProjectV2View`.
> That was a one-off script: the view renaming that `bootstrap --rename` now does with the same mutation is tested only against the in-memory GitHub.
> Issue creation, a cross-repository blocked-by link and an unchanged repeat publish have run too.
> Adding batches to the board and setting their fields, resume, checkbox preservation, cycle detection and the guard against a duplicate on a quick retry are tested only against an in-memory GitHub.

## Architecture and source of truth

One batch has one issue, in the repository that owns the batch, labelled `tb-qa`.
The issue is also the card on the board.

| Fact | Authority |
|---|---|
| Manual results recorded remotely: ticks, notes, `/qa` comments | the batch issue |
| Where the batch stands | the card's `QA Stage` |
| What was executed, the evidence and the approval | the run's engineering log, on the development machine |
| What the batch contains | the batch's spec file, beside the log |
| Whether something may merge | the log's `qa_head` and `qa_verdict` lines, checked by `land-pr.sh` |

A ticked box, a card in `Validated` and a `/qa pass` comment are not permission to merge.
The tool never merges, never deploys, and never writes those two log lines.

## Setup and permissions

- `node` and an authenticated `gh`. The tool has no packages to install.
- The `repo` scope covers issues, labels and blocked-by links.
- Projects need the `project` scope, which `gh` does not request by default:

  ```bash
  gh auth refresh -h github.com -s project
  ```

Without it, `--no-project` keeps batch issues working, and there is no board.

## Bootstrap

Run from this repository's root:

```bash
T=plugins/threadbase-skills/skills/integration-by-batches/tb-qa.mjs
node $T bootstrap --dry-run
node $T bootstrap
```

It creates what is missing and leaves the rest: the project, its description and readme when both are empty, the repository links, the `tb-qa` and `threadwave` labels, the fields and their options, and the views.
Run it again at any time.
It never deletes anything, and touches only a project with this title or an earlier one.
A new project is private.

Before its first write it checks every field it needs: a field that exists with another type, or one named `Repo` or `Type` (names GitHub reserves), stops the run with nothing changed.
It also stops without guessing when two open projects carry any of the titles.
A view whose filter you changed is reported and left alone.

### A board made before ThreadWave

A project titled **Threadbase — ThreadWaves** or **Threadbase — Integration & QA** is used as it is: no second project is created, and a plain run does not rename it but warns.

```bash
node $T bootstrap --dry-run --rename
node $T bootstrap --rename
```

`--rename` changes the title, and replaces the description and the readme only while each is still exactly a text an earlier bootstrap wrote; a text you edited stays.
On a board already titled ThreadWave, an earlier description or readme is reported by a plain run and replaced by `--rename`.
It renames the earlier views, and replaces a view's filter only while it is still one an earlier bootstrap generated: the Upcoming Waves filter (earlier Release Preview), and the Wave Pipeline, Active Waves, Mobile Waves and Streamer Waves filters from before the wave-label filters.
Any other filter is reported and left alone, and a second run changes nothing.
`publish` no longer applies `user-facing`, so that earlier filter misses new records.
It also does everything a plain run does, so it adds the new labels, fields and views.
On a public Project all of it is public at once.

It does not recolor the `QA Stage` options.
To do that in the web page: gray Queued and Cancelled, blue Building, red Blocked and Needs Fix, purple Ready for QA, yellow In QA, green Validated and Released, orange Landing, pink Merged.

An earlier record gets its new title, headings and labels the next time it is published.
Its `user-facing` label stays.

### Manual UI steps

The output's `manual` list names whatever the tool did not do, with the exact values.
Expect to check these in the Project's web page:

1. **Wave Pipeline** grouped by QA Stage: open the view, open its view menu, choose **Column by > QA Stage**, then **Save changes**.
2. **A view the API refused:** **New view**, choose Board or Table, rename it, paste the filter from the table below, then **Save changes**.
3. **GitHub's built-in `Status` field and project workflows** are not used or changed by the tool. `QA Stage` is the stage the tool tracks.
   Under the Project's **Workflows**, keep **Auto-close issue** on and set to `Status: Done`, so that setting a card's `Status` to `Done` closes its issue.
   Closing an issue this way does not change its `QA Stage`, and the tool does not reopen it.
   The workflow accepts one `Status` value.
   For work you will not do, choose **Close as not planned** on the issue itself.
   Dragging a card on **Wave Pipeline** changes `QA Stage`, not `Status`, so this workflow does not close the issue.
   Closing through this workflow has not been tested on a real card.

## Fields and views

| Field | Type | Values |
|---|---|---|
| QA Stage | single select | Queued, Building, Blocked, Ready for QA, In QA, Needs Fix, Validated, Landing, Merged, Released, Cancelled |
| Integration Run | text | the run id |
| Build | text | the build key, `<sha7>-r<n>` |
| QA Scope | single select | CI only, Device, Streamer, Paired |
| Roadmap | single select | Now, Next, Later |
| Feature Stage | single select | Idea, Planned, In Progress, QA, Pre-release, Released, Cancelled |
| Priority | single select | P0, P1, P2, P3 |
| Repos | multi select | `threadbase` and each `threadbase-*` repository, plus `homebrew-threadbase` |
| Work Type | multi select | bug, enhancement, documentation, tech-debt, question |
| Tags | multi select | ux, provider, security, performance, observability, native, platform, e2e, ci, needs-triage, ready-for-human, ready-for-agent |

The repository an issue lives in is GitHub's own `Repository` field; `Repos` names every repository the work touches.
Roadmap, Feature Stage and Priority are single select because a board column needs one; Repos, Work Type and Tags are multi select.
`bootstrap` adds a missing option and keeps the options you added and every option's id.

| Stage | Means |
|---|---|
| Queued | planned |
| Building | being built or deployed |
| Blocked | waiting on something named in the issue |
| Ready for QA | the exact build is verified as available to test |
| In QA | being tested |
| Needs Fix | testing failed |
| Validated | the user approved this exact build; not merged |
| Landing | being merged |
| Merged | on the default branch; not necessarily available to users |
| Released | in a published release |
| Cancelled | dropped |

| View | Layout | Filter |
|---|---|---|
| Wave Pipeline | board by QA Stage | `label:threadwave,tb-qa` |
| Active Waves | table | `label:threadwave,tb-qa -qa-stage:Queued,Merged,Released,Cancelled` |
| Mobile Waves | table | `label:threadwave,tb-qa repo:RonenMars/threadbase-mobile -qa-stage:Merged,Released,Cancelled` |
| Streamer Waves | table | `label:threadwave,tb-qa repo:RonenMars/threadbase-streamer -qa-stage:Merged,Released,Cancelled` |
| Ready for Validation | table | `qa-stage:"Ready for QA","In QA"` |
| Blocked Waves | table | `qa-stage:Blocked` |
| Upcoming Waves | table | `label:"threadwave:preview" -qa-stage:Released,Cancelled` |
| Wave History | table | `qa-stage:Merged,Released,Cancelled` |
| Roadmap | board by Roadmap | `-no:roadmap` |
| Features | board by Feature Stage | `-no:feature-stage` |
| Backlog | table | `is:open no:roadmap -label:threadwave -label:tb-qa` |
| Release | table | `feature-stage:Pre-release,Released` |

The board also holds cards that are not waves, so the first four views select wave records by label.
`label:threadwave,tb-qa` matches either label: records published before the `threadwave` label carry only `tb-qa`.
Every view shows Title and Repos; the four planning views each show their own other fields.
These label filters, and the `no:`, `-no:` and `feature-stage:` filters, have not been tried on a real board yet.

## Sync

`sync` adds the open issues of the Threadbase repositories to the board as cards, so the planning views have something to show.

```bash
node $T sync                       # dry run: what it would add, hold and repair
node $T sync --apply               # adds the cards
node $T sync --check               # read-only: where the board and the issues disagree
node $T sync --rollback            # dry run: the cards it would archive
node $T sync --rollback --apply    # archives the cards sync added
```

It reads the 17 repositories in `BOARD_REPOS` in `tb-qa.mjs`: `threadbase`, `homebrew-threadbase` and the `threadbase-*` repositories.
A missing or archived one stops it before any issue is read, and an active owned repository with "threadbase" in its name that is not on the list is reported as a warning.
A read that returns fewer issues and pull requests than GitHub counts stops it with nothing written.

It skips pull requests, wave records (the `tb-qa` label, a `threadwave*` label, or the owner's tool marker), issues already on the board (matched by repository and number), and each `--exclude repo#N`.
Closed issues are not read, except by `--check` for those that already have a card.

It holds an issue until `--approve repo#N` when its title or body breaks a sensitive-content rule, when it carries the `security` label, or when someone other than the owner opened it.
The dry run names a held issue by repository, number and rule only; its title and the matched text are never printed, even once it is approved.
`--approve` on an issue that is not held, a wave record included, is ignored with a warning.

| Card field | Set from |
|---|---|
| Repos | the issue's repository |
| Priority | a P0, P1, P2 or P3 label; empty without one, and the issue is listed under `noPriority` |
| Work Type, Tags | each label with an option of the same name |

A label with no option is listed under `unmapped` and stays only on the issue.
`sync` never sets Status or QA Stage, and never edits, labels or closes an issue.
The board's "Item added to project" workflow may still set Status on a new card.

`--apply` writes one change at a time, a second apart.
A rate limit stops it and says how many writes were done; rerun the same command after the seconds it names.
The journal, `~/.local/state/tb-qa/sync-journal.log` (`--journal` moves it, but never into a repository), holds each card's `repo#number`, card id and the time its add started, nothing else.
A rerun adds nothing that is already on the board, and fills only the empty fields of a card whose earlier run stopped before its fields were set; a card added by hand, or finished, is not touched.
A card added under two minutes ago and not listed yet is not added again, and a card `sync` added that was removed since is not added back.

Expect extra cards: the board's "Auto-add sub-issues to project" workflow may add the sub-issues of each issue `sync` adds (on 2026-12-01, 7 open issues had sub-issues).
Those cards come from GitHub, not `sync`, so they are not in the journal: they get no fields, and `--rollback` leaves them.

`--rollback` archives only the cards the journal records that are still on the board, matched by card id, and deletes nothing.
An archived card can be restored from the project's archived items; a later `sync` does not add it back.

`--check` only reads, and exits 3 when its `drift` list is not empty. It reports:

- an open issue or wave record with no card, and a card `sync` added but did not finish
- an open issue whose Status is Done, and a closed one whose Status is not
- an open wave whose own pull requests are all merged but whose QA Stage is before Merged
- an open wave at Merged when the repository's latest release contains every one of its merges

Held issues are listed under `held` and are not drift; `--exclude repo#N` leaves out an open issue that should have no card.
It does not look for open issues that the code already solves.
It repairs nothing: `sync --apply` adds cards, `publish --stage` moves a wave, and Status is changed on the board.
The board's "Item closed" workflow sets Status to Done, so a reopened issue keeps Done unless the project's "Item reopened" workflow is on.

## Batch issue format

The title is `[TW-M12] Mobile — <title>`, or `[TW-S14] Dependency — <title>` for an availability record; the number is the issue's own.
A title edited on GitHub is left alone.

The first line of the body is a hidden marker naming the repository, run and batch, which is how a retry finds the issue instead of making another.

| Part | Holds |
|---|---|
| overview | Wave Run and batch ids, user-facing summary, pull requests, QA scope |
| build | Wave Build: build key, Wave Revision and exact build identity |
| validation | automated results |
| checklist | Wave Validation: one box per check, with a stable id and the expected behavior |
| dependencies | Wave Dependencies: both pull requests, the level, the condition and the technical contract |
| findings | Wave Findings and known issues |
| verdict | the Wave Verdict for the current build, and how to record a result |
| release | squash commits and the release |
| history | Wave History, collapsed and append-only: results from earlier builds and replaced text |
| `## QA notes` | yours; the tool never edits it |

The tool's parts sit between `tb-qa` HTML comments, and a last hidden comment stores what it wrote, so it can tell your edits from its own.
Don't remove those comments.

### Build identity

| | Mobile | Streamer |
|---|---|---|
| Identity | commit, QA tag, and per platform: app version, build number, Actions run id, Firebase release id | commit, deployed version, target (`local` or `demo`), deployment checkpoint |
| Verification before `Ready for QA` | the Firebase release list shows that release id and build number | the health endpoint reports that version from a clean tree |

The tool checks that this evidence is recorded and consistent.
It does not query Firebase or the server itself; the repository skill has the agent do that.

A rebuild gets a new key.
Old results move to history, and approval does not carry over.

## Dependencies

The tool uses GitHub's own **Blocked by** links between batch issues, across repositories.
A link is added for `qa`, `merge` and `release` dependencies, not for `advisory` ones.
The tool does not remove links; remove an obsolete one in the issue's sidebar and delete the entry from the spec.

The link shows the relationship.
Whether it is satisfied comes from a verified deployed build, a merged pull request or a published release, never from the blocking issue being closed.
A publish that would create a cycle is refused.

Dependencies are evaluated when the skill runs `pull`, `deps`, or a `publish --stage` that has a dependency gate.
Only `deps --apply` moves a card because of one.
There is no GitHub Actions automation: it would need a long-lived token with Project access stored as a secret in two public repositories.

## QA workflows

Both follow the shared skill's steps, with the repository skill's own build and deploy rules.

**Mobile:** publish the plan, build, push the test tag as that skill describes, confirm in the Firebase release list that each platform's expected release exists, then publish `Ready for QA`.
Pairing and streamer compatibility rules are unchanged; a needed backend is a recorded dependency.

**Streamer:** publish the plan, build, confirm the target with the user, deploy locally or to the demo app, verify the reported version, then publish `Ready for QA`.
After restoring or replacing that deployment, publish the build as retired, which also takes the card out of `Ready for QA` or `In QA`.

In both, a pass leads to the freeze question.
Only the user's answer creates the approval, and landing still goes through `land-pr.sh` with its own confirmation.
`land-pr.sh` does not read dependencies, so the skill runs `publish --stage Landing` and `deps --gate merge` before it.

## Recording QA from your phone

1. Open the Project or the wave's issue, and note the **build key** in the Wave Validation heading. Check that the build you installed or are connected to is the one listed.
2. Tick each scenario that passed. Add notes on indented lines under it, or under `## QA notes`.
3. Comment the result:

   ```
   /qa pass 1a2b3c4-r1
   /qa fail 1a2b3c4-r1 T2 the list stays empty after reconnecting
   /qa block 1a2b3c4-r1 the build does not install
   ```

Only comments from the repository owner count.
A comment naming an older key is kept as history and does not apply to the current build.

Ticking and editing in the GitHub Mobile app has not been tested.
If boxes can't be ticked there, change `[ ]` to `[x]` in the description, or record the result as a comment.

## Resuming from another agent session

Give the agent the run directory:

```
Resume the integration run in <run directory>. Pull each batch's QA record, tell me what changed and what conflicts, and change nothing until I answer.
```

Starting a run:

```
/integration-by-batches-mobile
/integration-by-batches-streamer
```

`/threadwave-mobile` and `/threadwave-streamer` are the same skills under the ThreadWave name.

The shared skill's resume steps are in `github-tracking.md`.
A session needs the run directory (specs and log).
There is no command that rebuilds those from the issues, so a machine without them can read results but cannot resume the run.

## What is public

Both repositories are public, so **every batch issue is public as soon as it is created**, whether or not the Project is.
That includes the summary, scenarios, ticks, notes, comments, build identity, pull request numbers, dependency text and history, including earlier text in GitHub's edit history.

The tool scans the title, the sections it generates and the scenario text, and refuses to publish on a match.
Its rules are patterns, so they can miss things, and they do not see anything typed on GitHub.
Never write tokens, keys, distribution links, private or LAN or tunnel addresses, local paths, device identifiers, raw logs or personal information.

### Making the Project public

A public Project additionally shows the board, views, filters, field values, description and readme.

1. Open every item, including closed and archived ones, and read its body, comments and edit history.
2. Check that there are no draft items and no items from a private repository.
3. Read the description, readme, view names and text field values.
4. Check that nothing reads as a promise: `Validated` and `Merged` are not releases, and `Upcoming Waves` is planned or in progress work with no date ([`upcoming-waves.md`](upcoming-waves.md)).
5. Project **Settings > Visibility > Public**. This is the owner's decision; the tool never changes visibility.

## Troubleshooting and recovery

| Symptom | Do |
|---|---|
| Scope or permission error (exit 4) | `gh auth refresh -h github.com -s project`; for a rate limit, wait |
| `project "…" not found` or a missing field or option | run `bootstrap` |
| A publish failed part way | run it again; the issue reference is logged before the Project writes |
| "an issue create was started under two minutes ago" | wait two minutes and run it again |
| Two issues carry one batch's marker | keep the one with results; close the other and remove its `tb-qa` label |
| Log lost the issue reference | publish or pull; the issue is found by label and marker |
| `tb-qa-state` comment missing or invalid | restore the body from the issue's edit history |
| Conflict (exit 5) | see Conflicts in `github-tracking.md` |
| Sensitive content (exit 6) | rewrite the named part |

## Limitations

- GitHub has no conditional issue update. The tool re-reads the body just before writing, which leaves a very short window in which a simultaneous edit can be overwritten; GitHub's edit history keeps it.
- A new issue can be missing from GitHub's list for several seconds. The two-minute guard relies on the run log; if the log is lost in that window, a duplicate can be made, and the next publish reports it.
- With `--no-project`, a card moved by hand cannot be detected.
- Dependency state changes only when the skill runs.
- `sync` has run only against the in-memory GitHub. Adding the same issue twice returned the same card on a temporary project, but a rate limit and the sub-issues workflow's extra cards have not been seen on the real board.
- `land-pr.sh` does not enforce dependencies.
- The installed skill gets the tool only after this repository's change is merged and the plugin is updated. Repositories that mirror the shared skill get it when they move their pinned commit.

## Tests

From `plugins/threadbase-skills`:

```bash
node --test tests/*.test.mjs
```

They use an in-memory GitHub and make no network calls.
