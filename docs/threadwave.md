# ThreadWave

**Sequential integration. Coordinated validation.**
*Independent changes. One validated wave.*

ThreadWave is Threadbase's method for AI-assisted integration, validation and release readiness, part of the Threadbase ecosystem.
A *thread* is an individual change: a pull request or a session.
A *wave* is a set of them taken through integration, validation and delivery together.
It is more than a pull request stack, a release candidate or a sprint.

"ThreadWave" names the method; "a ThreadWave" is one batch of changes.
Agents discover, group, plan, build, write checklists, keep the board in step and record findings.
A person approves: no name, stage, tick or checkbox authorizes a merge or a deployment.

## Where things are

| For | Read |
|---|---|
| terms, identifiers, issue titles, labels, status names, spoken requests, tone | [`threadwave.md`](../plugins/threadbase-skills/skills/integration-by-batches/threadwave.md) in the shared skill |
| the method's steps and hard rules | [the shared skill](../plugins/threadbase-skills/skills/integration-by-batches/SKILL.md) |
| the board, setup, moving an earlier board, phone QA | [`integration-qa-tracking.md`](integration-qa-tracking.md) |
| the user-facing preview | [`upcoming-waves.md`](upcoming-waves.md) |

The shared Project is **ThreadWave**: "Roadmap, features and backlog, plus AI-orchestrated integration, cross-repository coordination, quality validation, and release readiness across the Threadbase ecosystem."
Next to the wave views it holds the Roadmap, Features, Backlog and Release views ([fields and views](integration-qa-tracking.md#fields-and-views)).
It covers Mobile and Streamer; another repository is one entry in `REPO_INFO` in `qa-body.mjs`, plus its own repo skill and views.

For example, say "Plan a Wave Run for all open PRs.", "What should I validate?" or "Which Streamer Wave is blocking Mobile?".

## Visual identity

The mark is three flowing parallel lines.
No logo file is committed here; use the approved artwork when there is one.
Follow the Threadbase design system and its tokens in light and dark: no separate palette, heavy gradients, animation or AI imagery.

Where a surface has icons, use the icon library it already has, with these meanings:

| Concept | Icon |
|---|---|
| ThreadWave | waves |
| Wave Run | layers |
| Wave Build | package |
| Wave Validation | clipboard check |
| Wave Dependency | git branch |
| Wave Finding | bug |
| Wave History | history |

| Meaning | Colour | On the GitHub board |
|---|---|---|
| Queued | gray | `GRAY` |
| Building | blue | `BLUE` |
| Ready for QA | purple | `PURPLE` |
| In QA | amber | `YELLOW`, GitHub's closest |
| Blocked, Needs Fix | red | `RED` |
| Validated, Released | green | `GREEN` |

The other stages: Landing is `ORANGE`, Merged is `PINK` so it can't be taken for Released, and Cancelled is `GRAY`.
Colour never carries a status alone; the stage name is always shown.

## Compatibility

ThreadWave renames what people read.
What tools and earlier records depend on is unchanged:

| Unchanged | Why |
|---|---|
| the `integration-by-batches` skills, their folders and invocation phrases | existing workflows keep working |
| `tb-qa.mjs`, its commands and exit codes | scripts and skills call it |
| the `tb-qa` label, body markers and stored state | how a record is found and merged |
| `qa_head`, `qa_verdict`, `qa_issue`, `qa_creating` log lines | `land-pr.sh` and resume read them |
| spec keys, including `run` and `batch` | earlier specs and run directories stay readable |
| fields `QA Stage`, `Integration Run`, `Build`, `QA Scope` and the stage names | renaming a field or option risks item values and breaks filters |
| build keys, `<sha7>-r<n>` | verdicts name them |

New skill names are aliases, not copies:

| Alias | Runs |
|---|---|
| `threadwave` | `integration-by-batches` |
| `threadwave-mobile` | `integration-by-batches-mobile` |
| `threadwave-streamer` | `integration-by-batches-streamer` |

An alias runs only when you type its name.
Spoken requests are matched by the original skills, whose descriptions now mention ThreadWave.
Later areas (`threadwave-scanner`, `-relay`, `-review`, `-release`) get a skill when they have a workflow.

What changes for an earlier board or record:

- A board with an earlier title is used as it is, and `bootstrap --rename` moves it ([how](integration-qa-tracking.md#a-board-made-before-threadwave)). It also renames the earlier views, but does not recolor stages.
- The first publish of an earlier record rewrites its headings and its tool-made title, adds the `threadwave` labels and keeps ticks, notes, history and the build key. A title or section edited by hand is not overwritten: a section raises a conflict.
- Run directories, plans, logs and reports from earlier runs are not rewritten. A run resumes in its own directory.
- Mobile and Streamer mirror the shared skills at a pinned commit, so their Codex and Cursor copies change when each pin moves.

## Choices that differ from the original brief

- **Wave ids are `TW-M<n>` and `TW-S<n>`, not `TW-001`.** A global sequence would mean counting issues, which two sessions can do at once. `<n>` is the issue's GitHub number, which is unique and permanent in its repository; the letter separates the repositories. Ids therefore have gaps.
- **Run ids are `WR-<run directory timestamp>`**, not a date with a counter, for the same reason.
- **No data model rename.** `batch` and `run` stay; `publish` and `pull` also print `wave`, `waveRun` and `revision`.
- **`threadwave:preview` replaces `user-facing`** for new publishes and the Upcoming Waves view.

## Limitations

- `publish` creates wave and dependency issues only. Finding and run issues are made by hand, and the tool does not add them to the board.
- `bootstrap` does not recolor existing stage options. It changes an existing view only with `--rename`: the earlier name, and a filter an earlier bootstrap generated.
- A wave has no `TW` id until its issue exists, and its title shows `[TW]` for the moment between creating the issue and numbering it.
- The `label:"threadwave:preview"` and `label:threadwave,tb-qa` view filters, and the planning views' `no:`, `-no:` and `feature-stage:` filters, have not been tried on a real board.
- Whether Codex and Cursor honor the alias's `disable-model-invocation` setting has not been checked.
- "ThreadWave" has not been checked for trademark or name availability.
- The limits in [`integration-qa-tracking.md`](integration-qa-tracking.md#limitations) still apply.
