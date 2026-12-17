# ThreadWave board sync

Bring the [ThreadWave board](https://github.com/users/RonenMars/projects/2) level with the repositories: every open issue has a card, and every issue that is solved or partly solved says so.
It runs between Waves, never inside one, and it plans no batches: re-forming batches is [integration-by-batches](../integration-by-batches/SKILL.md) Step 1, in the session that runs the next Wave.

`TBQA` below is `node <threadbase-skills>/skills/integration-by-batches/tb-qa.mjs`.
Its rules for `sync` are in [github-tracking.md, Sync](../integration-by-batches/github-tracking.md#sync); read that section before the first `sync` call.

## Rules

- **Every write waits for the user's yes, asked per kind**: cards, closes, status comments.
  Ask with the question tool, one question per kind, with a recommendation.
- **A held issue stays held.** Name it by `repo#N` only, in questions, drafts, agent prompts and reports.
- **Wave-record drift belongs to the Wave's owner**: the session running that Wave fixes its stage with `publish --stage`.
  Send the drift to that session and report that you did; fix it here only when no Wave is running and the user says yes.
- Read code as it is on `origin/main` of a fetched checkout, never the working tree, and never pull.
- Close or comment only on issues the owner opened, in repositories the owner owns.

## Step 1: Re-scan

Fetch every checkout you will audit, then record each repository's `origin/main` sha and its counts of open issues and open pull requests.
Done when every repository in the report has a sha and two counts read this session.

## Step 2: Add the missing cards

Run `TBQA sync` (a dry run), show its counts, held issues, `unmapped` labels and `noPriority` list, and ask.
On yes, run `TBQA sync --apply` and quote its `added` and `repaired` lists.
Then run `TBQA sync --check`: exit 0 is level, exit 3 is drift.
Route each drift item by the rules above.
Done when `sync --check` lists nothing but routed Wave drift.

## Step 3: Audit the open issues

Find which open issues the default branch already solves.

1. **Hint.** For each issue, collect the pull requests and commits that mention it.
   The `issue-resolution-audit` skill's `xref.py` does this where it is installed; otherwise use `gh pr list --state all --search "<N>"` and `git log origin/main --grep "#<N>"`.
   Hints are leads, never proof.
2. **Audit the hinted issues.** Split them into batches of about 19 and give each batch to one read-only agent.
   Each agent reads the issue and its acceptance criteria, checks them against `origin/main`, proves an empty search can return something before trusting it, and returns one row per issue: `# | verdict | evidence | remaining`.
   Verdicts: SOLVED, SOLVED (likely), PARTLY, NOT, CANNOT-VERIFY (name the device run, log or decision it needs).
3. **Filter.** An issue needs a status comment only when its evidence merged after the issue's last comment; otherwise the issue already says it.
4. **Offer the sweep.** Few unhinted issues are fully solved (4 of 151 on the first pass, 3 of them still needing a device check), but some are partly done (7 of 151), so offer auditing them as a separate question that states the agent count.

Done when every audited issue has exactly one row, the row count matches the issue count, and each SOLVED or PARTLY row names a file and line on `origin/main` or a merged pull request.

## Step 4: Write

Draft each close and comment into its own file, outside every repository.
A close comment opens with "Verified on main on <date>" and names the evidence; a status comment opens with "Status on <date>:" and ends with "Remaining:".
Write one sentence per line, and grep the drafts for `/port-labs/` before posting.
Ask once per kind, then post with `gh issue comment <N> -R <repo> -F <file>` and close with `gh issue close <N> -R <repo> --reason completed`.
Done when each approved write has its comment URL or a `CLOSED` state read back with `gh issue view`.

## Step 5: Report

Per repository: the sha, issues audited, verdict counts, cards added, issues closed, comments posted (with their URLs), drift routed and to whom, and the CANNOT-VERIFY list with what each needs.
End with the next step: re-form the batches in the next Wave, after the running one has landed.
