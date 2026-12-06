# Roadmap and Project Status

Threadbase is under active development.

Open work, its status, priority and roadmap stage live on the [ThreadWave board](https://github.com/users/RonenMars/projects/2).
New work starts as a GitHub issue in the component repo it belongs to.
This page keeps the ecosystem-level picture and the reasoning behind it, not a status list.

## Current status

| Area | Status |
|---|---|
| Mobile app | Beta |
| Streamer | Active |
| Scanner | Active |
| VS Code / IntelliJ / Electron clients | Active / evolving |
| Menubar | Lightweight utility |
| Multi-agent orchestration | Experimental |

## Near-term focus

- improve onboarding and pairing,
- harden streamer security and connectivity,
- clarify and expand provider support,
- improve cross-client session experience,
- strengthen local history search,
- roll out automated Claude PR reviews (GitHub Action, `/review` trigger) across component repos ([#35](https://github.com/RonenMars/threadbase/issues/35)).

## Longer-term ideas

- richer provider adapters ([streamer#535](https://github.com/RonenMars/threadbase-streamer/issues/535), [streamer#1203](https://github.com/RonenMars/threadbase-streamer/issues/1203), [streamer#1052](https://github.com/RonenMars/threadbase-streamer/issues/1052)),
- better session replay ([#37](https://github.com/RonenMars/threadbase/issues/37)),
- optional sync and team workflows (sync: [mobile#617](https://github.com/RonenMars/threadbase-mobile/issues/617); team: [#25](https://github.com/RonenMars/threadbase/issues/25)),
- orchestration dashboards ([#38](https://github.com/RonenMars/threadbase/issues/38)).

Future features should be explicitly marked as roadmap or experimental rather than current functionality.
