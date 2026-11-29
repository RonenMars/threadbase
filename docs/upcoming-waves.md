# Upcoming Waves

The user-facing preview of what is on its way to Threadbase.
This page holds the standing copy and the rules for writing it.
It lists no waves: the live list is the **Upcoming Waves** view of the [Threadbase Project](https://github.com/users/RonenMars/projects/2), once the board has its ThreadWave views ([`integration-qa-tracking.md`](integration-qa-tracking.md#a-board-made-before-threadwave)).

## Copy

> **See what's next for Threadbase.**
> Follow upcoming ThreadWaves as new features, improvements, and fixes progress through integration and validation before release.
>
> **Coming in the next wave**
> Changes that are planned or being built.
>
> **Currently being validated**
> Changes being tested and landed. They are not released yet.
>
> **Recently shipped**
> Changes available in a published release.

Short form, for a release post or a profile line: **Follow the next wave of Threadbase improvements.**

## Where a wave belongs

| Section | QA Stage |
|---|---|
| Coming in the next wave | Queued, Building, Blocked |
| Currently being validated | Ready for QA, In QA, Needs Fix, Validated, Landing, Merged |
| Recently shipped | Released |

`Released` requires a published release that contains the changes.
A wave that is validated or merged stays under "Currently being validated".
Where a release reaches users through a store or another rollout, confirm they can get it before calling it shipped.
Cancelled waves are not listed.

## Writing an entry

- One or two sentences on what a user will notice, in Mobile or Streamer terms they know.
- No dates and no promises.
- No branches, file names, hosts, build links, diagnostics, credentials or private QA notes.
- A change with nothing a user can notice is left out: publish its wave with `userFacing: false`.

| Write | Not |
|---|---|
| The next wave is ready for validation. | Get ready for something huge! |
| This wave is waiting for a Streamer dependency. | Blocked on an internal API. |
| The current wave has landed. | Shipped! (before there is a release) |

A wave's issue is public as soon as it is created, including its checklist and technical sections.
Upcoming Waves chooses what to show; it hides nothing ([What is public](integration-qa-tracking.md#what-is-public)).
