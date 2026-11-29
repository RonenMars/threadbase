# Integration and QA tracking

Mobile and Streamer integration batches are tracked as GitHub issues on one GitHub Projects (v2) board, **Threadbase — Integration & QA**, owned by `RonenMars` and linked to both repositories.
A tester can read a checklist and record results away from the development machine, and an agent reads them back.

There is no server, database or scheduled job.
The tool is [`tb-qa.mjs`](../plugins/threadbase-skills/skills/integration-by-batches/tb-qa.mjs) in the shared `integration-by-batches` skill.
Spec format, commands, exit codes, dependency rules and conflict handling are in [`github-tracking.md`](../plugins/threadbase-skills/skills/integration-by-batches/github-tracking.md).

> **Partly verified against real GitHub.**
> On 2026-11-29, `bootstrap` set up the real Project (description, readme, repository links, labels, fields and views), and a repeat run created nothing.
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

It creates what is missing and leaves the rest: the project, its description and readme when both are empty, the repository links, the `tb-qa` and `user-facing` labels, the fields and their options, and the views.
Run it again at any time.
It never deletes anything and touches no project with another title.
A new project is private.

It stops without guessing when two open projects have the title, or when a field exists with another type.
A view whose filter you changed is reported and left alone.

### Manual UI steps

The output's `manual` list names whatever the API did not do, with the exact values.
Expect to check these in the Project's web page:

1. **Integration Pipeline** grouped by QA Stage: open the view, open its view menu, choose **Column by > QA Stage**, then **Save changes**.
2. **A view the API refused:** **New view**, choose Board or Table, rename it, paste the filter from the table below, then **Save changes**.
3. **GitHub's built-in `Status` field and project workflows** are not used or changed by the tool. `QA Stage` is the status; hide `Status` from views if it distracts.
   A new Project can have GitHub's **Auto-close issue** workflow on, which acts on `Status`.
   Turn it off under the Project's **Workflows** so that moving a card by `Status` does not close a QA issue.

## Fields and views

| Field | Type | Values |
|---|---|---|
| QA Stage | single select | Queued, Building, Blocked, Ready for QA, In QA, Needs Fix, Validated, Landing, Merged, Released, Cancelled |
| Integration Run | text | the run id |
| Build | text | the build key, `<sha7>-r<n>` |
| QA Scope | single select | CI only, Device, Streamer, Paired |

The repository is GitHub's own `Repository` field.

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
| Integration Pipeline | board by QA Stage | none |
| Mobile QA | table | `repo:RonenMars/threadbase-mobile -qa-stage:Merged,Released,Cancelled` |
| Streamer QA | table | `repo:RonenMars/threadbase-streamer -qa-stage:Merged,Released,Cancelled` |
| Ready for Testing | table | `qa-stage:"Ready for QA","In QA"` |
| Blocked | table | `qa-stage:Blocked` |
| Release Preview | table | `label:user-facing -qa-stage:Released,Cancelled` |
| History | table | `qa-stage:Merged,Released,Cancelled` |

## Batch issue format

The first line of the body is a hidden marker naming the repository, run and batch, which is how a retry finds the issue instead of making another.

| Part | Holds |
|---|---|
| overview | run and batch ids, user-facing summary, pull requests, QA scope |
| build | build key and exact build identity |
| validation | automated results |
| checklist | one box per scenario, with a stable id and the expected behavior |
| dependencies | both pull requests, the level, the condition and the technical contract |
| findings | known issues and QA findings |
| verdict | the verdict for the current build, and how to record a result |
| release | squash commits and the release |
| history | collapsed, append-only: results from earlier builds and replaced text |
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

1. Open the Project or the batch issue, and note the **build key** in the checklist heading. Check that the build you installed or are connected to is the one listed.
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
4. Check that nothing reads as a promise: `Validated` and `Merged` are not releases, and `Release Preview` is planned or in progress work with no date.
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
- `land-pr.sh` does not enforce dependencies.
- The installed skill gets the tool only after this repository's change is merged and the plugin is updated. Repositories that mirror the shared skill get it when they move their pinned commit.

## Tests

From `plugins/threadbase-skills`:

```bash
node --test tests/*.test.mjs
```

They use an in-memory GitHub and make no network calls.
