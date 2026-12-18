---
title: Multi-Flow Agent Runs - Plan
type: feat
date: 2026-12-17
topic: multi-flow-runs
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Multi-Flow Agent Runs - Plan

## Goal Capsule

- **Objective:** A person adds a new multi-agent flow, with its own steps, roles and step names, by writing a definition. They start it from the phone or through the streamer's MCP tools, and answer its decisions and questions from the phone. No repository needs a code change and the app needs no new release.
- **Means:** The flow becomes data that travels with the run. The shared types package defines the format, the orchestrator runs any valid definition, the streamer relays step data without interpreting it, and the app draws what the data says.
- **Product authority:** Ronen Mars, owner of Threadbase. The Key Decisions listed as settled are the owner's. The ones listed as proposed were shown to the owner, who can overrule them.
- **Open blockers:** None.

---

## Product Contract

**Product Contract preservation:** planning on 2026-12-18 changed the meaning and the id of no existing requirement or acceptance example. It added R43 to R54 and AE16 to AE28 from the owner's answers, rewrote the Summary, added follow-up work to Scope Boundaries, and moved the planning questions into the Planning Contract.

### Summary

Replace the single pipeline written into `threadbase-multi-agent-orchestration`, `threadbase-streamer` and `threadbase-mobile` with flow definitions: ordered steps in which a checking step can send the work back to an earlier step.
Today's pipeline becomes the definition named `default`, and the phone starts a run of any flow, shows its steps, answers its decisions and its agents' questions, and can stop it.
The work ships in six stages across four repositories: a new send-back loop runs beside today's frozen loop, the definition travels in the workflow's input, the streamer relays step data unchanged, and the app draws its run view from the run's own state.

### Problem Frame

The three repositories can run one pipeline, and each of them has that pipeline's steps, roles and labels written into code.

In `threadbase-multi-agent-orchestration`, `src/threadbase/pipeline.ts` holds one spec constant: a worker step, a reviewer step with two reworks, a decision when the reworks run out, and a sign-off decision. Roles fall back to two built-in names. Every agent step receives the same base task, so a second agent step would get nothing from the first. Each variant of the spec needs its own versioning patch in workflow code.

In `threadbase-streamer`, one process-wide setting (`MULTI_AGENT_FLOW`, read in `src/agent/agent-config.ts`) decides whether sessions are multi-agent at all. `src/api/routes/progress.routes.ts` rebuilds every message field by field and maps each stage to one of three role names. The start call in `src/agent/handle-start-agent-session.ts` passes only the project path. The MCP server under `cli/mcp/` has four read-only tools.

In `threadbase-mobile`, `components/conversation/MultiAgentConversationView.tsx` knows three status labels, sits behind a setting that is off by default, and has no way to start a run. The app keeps hand-written copies of the event types.

The shared types package (`@threadbase-sh/agent-types` 1.1.0) lists seven fixed stages.

A second flow means editing three repositories and shipping an app release, and so does every flow after it.

The engine underneath is already driven by data. `src/engine/pipeline.ts` and `src/engine/run.ts` take a spec of agent, review and decision steps as plain values, the decision event already carries its prompt and option labels, and roles already live in `roles.yaml`. The fixed parts are the layers around that engine.

### Terms

- **Flow:** a definition of ordered steps.
- **Session:** one chat with the orchestrator. It is bound to one flow when it starts.
- **Run:** one pass through the session's flow, started by a message from the person.
- **Step and attempt:** a step is one entry in the flow. An attempt is one execution of that step within a run.
- **Decision and question:** a decision is a step in the flow that a person answers (`gate` in the engine). A question is asked by an agent in the middle of its step.
- **Checking step:** a step that ends with approve or reject plus notes (`review` in the engine).

### Key Decisions

**Settled by the owner**

- **Runs start only through the streamer's API or MCP tools, and every run is controllable from the phone.** Governs R19, R25, R26, R31, R32. (session-settled: user-directed — chosen over also watching runs started outside the streamer: the owner limited this work to runs the streamer starts.)
- **Control during a run means decision steps, questions from an agent, and stop.** Governs R15, R16, R17, R31, R32. (session-settled: user-directed — chosen over also sending messages at any time during a run: the owner selected decisions and questions only, and messages during a run can be added later.)
- **A flow is ordered steps, and a step can send the work back to an earlier step.** Governs R1, R12, R13, R14, R15. (session-settled: user-directed — chosen over a task graph with branches that run at the same time: the owner's example needs a forward order and returns to an earlier step.)
- **Flows come from definition files and can also be submitted when a run starts.** Governs R8, R26. (session-settled: user-directed — chosen over registered definition files only: the owner wants an agent to be able to compose a flow and submit it, subject to validation and permissions.)
- **Navigation is chats, then the run, then one agent's run, and back.** Governs R30. The owner described this layout. Where an agent step's transcript is stored is still open and is listed under Outstanding Questions.
- **Every time an agent step runs again, the checking steps after it run again.** Governs R13, R34. (session-settled: user-directed — chosen over reopening the decision with no check in between, as the engine does today, and over letting `default` keep that rule: the owner wants review and tests to run on every new version of the work.)
- **Roles that edit code or run tests on a real project are follow-up work.** Governs the Success Criteria and the Scope Boundaries. (session-settled: user-approved — chosen over taking those roles and an isolated place to run them into this work: making agents safe on a real project is its own design, and the flow format needs no change when it lands.)
- **A start can be repeated safely, and only a paired phone approves a start requested through MCP.** Governs R38, R39. (session-settled: user-approved — chosen over leaving a retried start to open a second run, and over accepting the approval from any caller that holds `session:control`: the MCP server signs in with the shared API key, which holds every capability.)
- **A step can carry its own instructions and receives the results of every earlier agent step.** Governs R11, R40. (session-settled: user-approved — chosen over keeping every instruction in the roles file and passing on only the nearest result: a reviewer has to read the spec it checks against, and two flows that share roles need different instructions.)
- **Stopping a run closes its open card.** Governs R44. (session-settled: user-directed, 2026-12-18 — chosen over a confirm dialog and over hiding stop while a card is open: one tap always stops the run.)
- **Every attempt card returns when the person comes back to a run.** Governs R45. (session-settled: user-directed, 2026-12-18 — chosen over showing the step list alone and over an event store in the streamer: the orchestrator already holds the run.)
- **After a stopped or failed run the person chooses where the next run starts.** Governs R46. (session-settled: user-directed, 2026-12-18 — chosen over always starting from the first step: the earlier steps' results are still good. This is a new run, so pause and resume stays deferred.)
- **An agent's question shows suggested answers, a typed answer and "Stop the run".** Governs R47. (session-settled: user-directed, 2026-12-18 — chosen over the full terminal question card: "Chat about this" has no meaning for an orchestrated agent.)
- **An answer that arrives after its card closed is handled as today.** Governs R48. (session-settled: user-directed, 2026-12-18 — chosen over refusing it and keeping the typed text: no new state on the phone.)
- **A step that runs again receives its own latest output with the notes, in every flow.** Governs R49. (session-settled: user-directed, 2026-12-18 — chosen over leaving `default`'s rework prompt as it is: one rule for all flows.)
- **"Continue anyway" is not remembered.** Governs R50. (session-settled: user-directed, 2026-12-18 — chosen over remembering the choice for the rest of the run: each overrule stays a decision the person made.)
- **Roles are checked at each run start.** Governs R51. (session-settled: user-directed, 2026-12-18 — chosen over one check when the session starts: `roles.yaml` can change during a long session.)
- **Flows are offered only after a worker has shown it can list them.** Governs R52. (session-settled: user-directed, 2026-12-18 — chosen over offering flows whenever the setting is on: an older worker would silently run `default`.)
- **Both start shortcuts show the flow picker, and "Resume" on a Recent folder lists that folder's sessions that did not finish.** Governs R53. (session-settled: user-directed, 2026-12-18 — the owner's own wording, chosen over shortcuts that skip the picker.)
- **A question and its answer reach later attempts of the asking step and every later step.** Governs R54. (session-settled: user-directed, 2026-12-18 — chosen over keeping them inside the asking attempt: a later step would ask the same thing again.)

**Proposed, open to overrule**

- **Extend the engine on `main` rather than replace it.** Governs R2, R9, R12, R13. The existing loop already runs agent, review and decision steps from data, and sending work back to a named step is one addition to it.
- **Extend the existing session API and signed webhook rather than add a separate runs API.** Governs R19, R20, R21, R22, R23, R24. A run is a session's turn today, and the app already receives its events over the session's WebSocket.
- **A run started through MCP waits for an approval on the phone.** Governs R25, R36. This follows the rule the streamer already set for its MCP write tools in its issue #1176.
- **A submitted definition can only arrange existing roles.** Governs R26. Tools, permissions, model and budget stay in the roles file, which only the machine's owner edits. A step's instructions (R40) are text for the role and grant nothing.

### Actors

- A1. The person, on the phone or the web app. Starts runs, answers decisions and questions, stops runs, approves starts requested through MCP.
- A2. An MCP client, such as a coding agent on the same machine. Lists flows, asks to start a run, reads a run's state.
- A3. The streamer. The only entry point for starting and controlling runs. Relays events to the app.
- A4. The orchestrator. Validates and runs definitions and owns run state.
- A5. An agent step. Does the work of one step in a role. A role allowed to ask can put a question to A1.

```mermaid
flowchart TB
  D["Flow definition: a file, or submitted at start"] --> V["Shared validator"]
  V --> O["Orchestrator runs the steps"]
  O -->|"events with flow and step"| S["Streamer relays, stores flow and workflow id"]
  S -->|"WebSocket messages"| A["App draws steps, cards and questions"]
  A -->|"start, answer, stop"| S
  S -->|"start, signals, cancel, queries"| O
```

### Requirements

**Flow definition and shared types**

- R1. A flow definition has a name, an optional version, an optional plain-text description and an ordered list of steps. Each step has an id, a kind, a role where the kind needs one, and an optional label given as plain text or as text per language. An agent step or a checking step can also carry instructions (R40). A decision step also states its question and its options, each with an action, and can state a time limit and the option taken when the limit passes with no answer. A decision that states no such option ends the run as stopped when its limit passes, and one that states no limit waits 24 hours, as the engine does today. The actions are the engine's: continue, continue and skip later decisions, try again, try again on the role's stronger model, and stop. A checking step can state the same for its "what now?" decision (R15).
- R2. Step kinds are the three the engine already runs: an agent step, a checking step and a decision step. Review and automated tests are both checking steps and differ only in role.
- R3. One validator, published in the shared types package, decides whether a definition is valid. The orchestrator and the streamer both call it.
- R4. The validator rejects duplicate step ids, an unknown kind, a role the orchestrator does not have, a send-back target that is not an earlier agent step, and any field the definition format does not define, on the definition or on a step. It also caps the step count, each send-back limit and the length of a step's instructions (R40).
- R5. The five existing progress events gain an optional `flow` field holding the name and version, and an optional `step` field holding the id, label, kind, position, attempt and role, while `stage` stays populated. The package moves from 1.1.0 to 1.2.0 with additions only.
- R6. The decision answer gains optional `text`, and the decision-opened payload gains a field that tells a flow's decision from an agent's question. On a flow's decision the text accompanies a chosen option and becomes the notes the returning step receives on "try again". An answer of text alone is accepted only for an agent's question.
- R7. The package ships one recorded run of a non-default flow. The orchestrator records it in stage 2 of the Delivery Order with a send-back and a decision, and records it again in stage 5 with a question. Each repository's tests replay it.
- R40. An agent step or a checking step can carry instructions: plain text for that step, which the role receives together with its own instructions from the roles file. The instructions change no setting of the role, and the validator caps their length (R4).
- R41. The validator reports each fault with the path of the field, an error code and a plain-text message. The streamer returns the whole list when it rejects a start, over the API and through `start_run`, so the caller can correct the definition and submit it again.

**Orchestrator**

- R8. Flow definitions are files kept beside `roles.yaml`. Today's pipeline ships as the definition named `default`, and a start that names no flow runs `default`. `default` states today's decisions as they are: their labels, their actions, their 12-hour limits and the option each takes when its limit passes.
- R9. The orchestrator validates the definition when a session starts and carries it in the workflow's input, so adding or changing a flow needs no change to workflow code. A session keeps the definition it started with.
- R10. Every agent and checking step names its role, and the built-in fallback to the two default role names is removed.
- R11. Each step receives the latest output of every earlier agent step, each named by its step id. An agent step also receives the original request and the session's history. A checking step receives those outputs and the work it checks, so it judges the request through them, such as through an approved spec (R55). A checker's notes travel only with a send-back (R13).
- R12. A checking step can name an earlier agent step to return to and a limit on how many times it may do so. With no target named, the target is the nearest earlier agent step.
- R13. On reject, the run returns to the target step with the checker's notes and then runs forward again through every step after it, so a fix is reviewed again before it is tested again. A person's "try again" follows the same rule. On a decision step the run returns to the nearest earlier agent step, and on a "what now?" decision to the checking step's target (R12). From there it runs forward again through every step after it, so each check runs on the changed work before a decision reopens.
- R14. Each checking step counts its own rejections for the whole run. The count does not reset when the run passes through that step again.
- R15. When a checking step's limit is used up, the engine opens the existing "what now?" decision. A checking step that states no options gets three: continue anyway, try again, and stop. An option that tries again on the role's stronger model is offered only when the role has one, as today. When the time limit passes with no answer, the run ends as stopped unless a definition file states another option (R1).
- R16. A role allowed to ask can end a step with a question instead of a result. The engine opens the question to the person as it opens a decision, then resumes the same agent session with the answer. A question nobody answers within 24 hours, the engine's wait for a decision that states no limit, ends the run as stopped. Only roles on the `agent-sdk` runtime can be allowed to ask, because that runtime can resume a session.
- R17. Stopping cancels the step in progress and ends the run as stopped. The session stays open and accepts a new message.
- R18. Over the existing Temporal connection the orchestrator gives the streamer two things. The catalogue (the flows it can run, their steps and the role names in `roles.yaml`) comes from a short workflow that reads the files in an activity and returns them, because only a running workflow answers a query and none runs before the first session. One run's state is a query answered by that run's workflow. Run state holds the flow's step list, each step's status, attempts and output, and any open decision or question.
- R42. A finished run's state stays readable for as long as the orchestrator's Temporal namespace keeps closed workflows, which is its retention period, and only while a worker is running. After that period the streamer reports that the step list is no longer available, and the app shows the run's conversation without it. A stopped run's workflow ends through its own code with the outcome stopped and is never terminated, because Temporal does not answer a query for a terminated workflow.

**Streamer**

- R19. The start call states, per session, whether the session is multi-agent and which flow it runs. Terminal and multi-agent sessions run side by side, and `MULTI_AGENT_FLOW` stops deciding the type of every session.
- R20. The streamer still starts one workflow type by name and passes the flow's name, or a submitted definition, in the arguments.
- R21. The progress webhook forwards `flow` and `step` to the app unchanged, and no streamer code depends on a particular flow's step names or roles. The stage-to-role map in `src/api/routes/progress.routes.ts` is replaced by the role the event carries.
- R22. `GET /api/flows` returns the catalogue from R18, and `GET /api/info` reports that the streamer supports flows.
- R23. The session record stores the flow and the workflow id. After a streamer restart, the app and `get_run` receive a run's state re-read from the orchestrator (R18) instead of from memory.
- R24. The streamer accepts a stop request for a session's run in progress and passes it to the orchestrator (R17).
- R25. The MCP server gains `list_flows`, `start_run` and `get_run`. `start_run` returns at once with a pending request id, and `get_run` reports that request as awaiting approval, refused, expired or started with its session id. The streamer keeps the pending request and raises the needs-you notification for it, as it does for a decision. The session opens and its first message is sent only after the person approves on the phone. The approval shows the project folder, the full first message and the flow and, for a submitted definition, its steps, its roles and each step's instructions in full (R40). The session starts with exactly the project, message and definition the approval showed. An approval nobody answers expires as a refusal.
- R26. A session can start from a submitted definition in place of a flow name, through the API and through `start_run`. The definition can only arrange roles that exist: every setting of a role stays in the roles file, and the validator rejects a definition that carries any other field (R4). A submitted definition also cannot set a decision's time limit or the option taken when nobody answers, so an unanswered decision in a submitted flow ends the run as stopped. A submitted definition can carry step instructions (R40), which grant nothing: a role's tools and permissions stay what the roles file says. The streamer validates it and the orchestrator validates it again.
- R27. Authentication and the webhook's signature check apply unchanged to every new route, tool and message. Reading the flow catalogue and a run's state needs `history:read`. Starting a run, stopping it, answering a decision or a question, and answering a start approval need `session:control`, over HTTP and over the WebSocket alike. A start approval also has to come from a paired device (R39).
- R38. A start can carry a retry key chosen by the caller. A second start with the same key returns the session, or the pending request, that the first one made, and starts nothing new. A second start with the same key and a different project, first message or flow is refused. The streamer stores the key with the session record (R23) and with the pending request (R25), so it recognises a repeat after a restart. `start_run` requires the key. The API accepts a start without one, which behaves as it does today, and the app sends one with every start.
- R39. The streamer accepts the answer to a start approval (R25) only from a paired device signed in with its own device identity. It refuses an answer from a caller signed in with the shared API key, whatever capabilities that key holds, and no MCP tool answers a start approval.

**App**

- R28. With the multi-agent setting on and a streamer that reports flow support, a new session asks for the project and then the flow, chosen from the streamer's list. The list shows each flow's name, description and step count, with `default` selected first. When the list is empty or fails to load, the app says so and offers `default` alone.
- R29. The run view draws its steps from the run's own step list. A step shows its label in the app's language when the definition has one, then the plain label, then the id, always as plain text. A step kind the app does not know gets a generic row.
- R30. Each attempt of an agent or checking step is a card in the run's chat, more prominent than today's collapsed sub-agent rows. The card names the step and the attempt and, after a send-back, the reason. Tapping it opens that agent's run as its own conversation, and back returns to the run.
- R31. One question card serves flow decisions and agent questions. It shows the options when there are any, always accepts free text, and sends the answer with the decision's id. On a flow's decision the person picks an option and the text is optional (R6). The "what now?" card also shows the step that rejected, its attempt count against its limit, and the checker's notes.
- R32. The run view has a stop control (R24). While a run is in progress the message box stays disabled, as it is today.
- R33. The app takes event and definition types from the shared types package and drops its hand-written copies.
- R36. The app shows a pending start approval (R25) as a card with approve and refuse. Several pending approvals show oldest first.
- R37. The run view shows how a run ended: finished, stopped, or failed with the failing step and the reason. When the streamer cannot reach the orchestrator, the run view shows the last known state and says it may be out of date. The message box is enabled once a run has finished, stopped or failed, and the stop control shows only while a run is in progress.

**Compatibility**

- R34. The `default` flow produces the same events, decisions and outcomes as today's pipeline, with one intended difference: after "Request changes" at its sign-off, the reviewer checks the new answer before the sign-off reopens (R13).
- R35. An app build released before this work still shows a run of any flow, using `stage`.

**Settled with the owner during planning (2026-12-18)**

- R43. The validator in `threadbase-agent-types` also rejects a checking step with no agent step before it, a send-back target that is not an earlier agent step, and a decision that offers "try again" with no agent step before it. Only an agent step can end with a question: a checking step run by a role that may ask gives its verdict and opens no question.
- R44. Stopping a run closes any decision or question card that is open. The run ends as stopped and the message box opens. An answer sent to that card afterwards gets the streamer's existing "card closed" response.
- R45. When A1 opens a run's screen or the app reconnects, the app reads the run's state again and shows the step list and one card per attempt: the step, the attempt number, the checking step that sent the work back, and its notes. An attempt's output loads when its card is tapped. The orchestrator keeps one record per attempt, readable for as long as R42 allows.
- R46. After a run that stopped or failed, A1 chooses where the next run starts. When A1 sends the next message, a decision card offers "Start from the beginning" and "Continue from `<step>`". "Continue" keeps the results of the steps before `<step>` and gives the new message to `<step>` as notes. The stopped run's line also shows two buttons, "Run again from the start" and "Continue from `<step>`", which start a run without a new message. The card and the buttons name the same step: the one that was running or waiting when the run ended. No choice is offered when the run ended at its first step or its results can no longer be read. Each choice starts a new run and is not pause and resume.
- R47. An agent's question card shows the answers the agent suggested, a "Type something." row for a typed answer, and a "Stop the run" button. It has no "Chat about this" row.
- R48. An answer that arrives after its card was resolved is handled as it is today: the streamer gives its existing "card closed" response where it already knows the card is closed and otherwise accepts the answer, and an accepted answer that reaches the run too late is dropped. The app shows no new error and keeps no typed text.
- R49. A step that runs again receives its own latest output together with the notes, in every flow, `default` included. This changes `default`'s rework prompt and none of its events, and it is a second intended difference from today beside the one in R34.
- R50. "Continue anyway" is not remembered: each reject past the limit opens "what now?" again. A finished run lists the checks A1 overruled. "Continue and skip later decisions" skips the flow's remaining decision steps and never a "what now?". In `default`, "Request changes" after two reworks opens the reviewer's "what now?".
- R51. Each run checks its flow against the current roles before its first step. A run whose flow names a missing role fails at once and names the role and the step.
- R52. The streamer reports flow support in `GET /api/info` only after it has read the flow list from a worker once. Until then it refuses a start that names a flow other than `default` and gives the reason, and `default` still starts. A run that has sent no event yet shows "waiting for the worker" with a stop button.
- R53. "Resume" on an old conversation and a tap on a folder in "Recent" both show the flow picker, and a resumed conversation preselects the flow it last ran. "Resume" on a Recent folder lists that folder's sessions that did not finish. Assumption: a session did not finish when its latest run stopped, failed, or is still running or waiting.
- R54. A question and its answer are kept for the run and given to every later attempt of the asking step and to every later step.
- R55. The orchestrator ships a second flow, `build-feature`. A spec writer turns the request into a spec that quotes it. A reviewer sends an incomplete spec back to the writer, and a person approves it or sends it back with a note before the design and later steps run. An unanswered approval stops the run. The later checking steps receive the approved spec.

### Key Flows

- F1. Start a run from the phone
  - **Trigger:** A1 opens a new session.
  - **Actors:** A1, A3, A4
  - **Steps:** The app lists the flows the streamer reports. A1 picks a project and a flow and sends a first message. The streamer starts the workflow with the flow's name. The orchestrator validates the definition and runs the first step. Events reach the app through the streamer, and the run view shows the flow's steps.
  - **Covered by:** R8, R9, R19, R20, R22, R28, R29
- F2. Send-back
  - **Trigger:** A checking step rejects.
  - **Actors:** A4, A5
  - **Steps:** The engine checks the step's count against its limit. Under the limit, the run returns to the target step with the notes and runs forward from there. At the limit, the "what now?" decision opens and A1's answer decides the next move.
  - **Covered by:** R12, R13, R14, R15
- F3. A decision or a question
  - **Trigger:** The run reaches a decision step, a send-back limit is used up, or an agent ends its step with a question.
  - **Actors:** A1, A3, A4, A5
  - **Steps:** The orchestrator emits the decision-opened event. The streamer sends it to the app and raises the needs-you notification. A1 answers on the question card: an option, with optional text, for a decision, or free text for an agent's question. The streamer signals the answer. The run continues, or the agent's session resumes with the answer.
  - **Covered by:** R6, R15, R16, R31
- F4. Start through MCP
  - **Trigger:** A2 calls `start_run` with a flow name or a definition.
  - **Actors:** A1, A2, A3, A4
  - **Steps:** The streamer validates the request. When validation fails, nothing starts and the tool returns each fault with its field and error code. Otherwise the tool returns a pending request id at once, and a repeated call with the same retry key returns the same pending request. The phone shows an approval with the project folder, the first message and the flow, or the submitted steps, roles and instructions. On approval from a paired device the session starts as in F1 with exactly what the approval showed. On refusal, or when nobody answers before the approval expires, nothing starts. A2 reads the outcome with `get_run` and then follows the run with it.
  - **Covered by:** R25, R26, R36, R38, R39, R41
- F5. Stop
  - **Trigger:** A1 uses the stop control.
  - **Actors:** A1, A3, A4
  - **Steps:** The streamer passes the stop to the orchestrator. The step in progress is cancelled and the run ends as stopped. The app shows the run as stopped and enables the message box.
  - **Covered by:** R17, R24, R32, R42
- F6. Streamer restart during a run
  - **Trigger:** The streamer restarts while a run waits on a decision.
  - **Actors:** A1, A3, A4
  - **Steps:** The streamer reads the session's flow and workflow id from its record. The app reconnects and asks for the run's state. The streamer re-reads it from the orchestrator. The app shows the steps and the open decision, A1 answers, and the run continues.
  - **Covered by:** R18, R23

The send-back in F2, drawn for the example flow used in Acceptance Examples:

```mermaid
flowchart TB
  spec --> dev
  dev --> review
  review -->|"approve"| tests
  review -->|"reject, under the limit"| dev
  tests -->|"approve"| done["finished"]
  tests -->|"reject, under the limit"| dev
  review -->|"reject, limit used up"| ask{"What now?"}
  tests -->|"reject, limit used up"| ask
  ask -->|"try again"| dev
  ask -->|"continue anyway"| next["the step after the one that rejected"]
  ask -->|"stop"| stopped["stopped"]
```

### Acceptance Examples

The examples use this flow. The field names show the shape only.

```yaml
name: build-feature
steps:
  - { id: spec,   role: spec-writer }
  - { id: dev,    role: developer }
  - { id: review, role: reviewer, onReject: { backTo: dev, max: 2 } }
  - { id: tests,  role: tester,   onReject: { backTo: dev, max: 2 } }
```

In this example the `tester` role would carry the test tools and the Playwright tools in `roles.yaml`, so one step covers the functional tests and the visual review. Roles that edit code or run tests on a real project are follow-up work (see Scope Boundaries), so until then the example's roles only write text.

- AE1. **Covers R10, R11, R12, R13.** Given `build-feature`, when `review` rejects once and then approves, and `tests` approves, the steps run in this order: `spec`, `dev`, `review` (reject), `dev` attempt 2 with the reviewer's notes, `review` (approve), `tests` (approve), finished.
- AE2. **Covers R13, R14.** Given `review` has approved, when `tests` rejects, the run returns to `dev` with the test notes, then runs `review` again, then `tests` again. A reject from `review` on this pass counts against the same limit of 2 it had before.
- AE3. **Covers R15.** Given `review` has sent the work back twice, when it rejects again, the "what now?" decision opens. "Try again" runs `dev` and `review` once more, and `tests` after `review` approves. "Continue anyway" moves on to `tests`. "Stop" ends the run as stopped.
- AE4. **Covers R16, R31.** Given the `developer` role may ask, when `dev` ends with the question "Which database?", the phone shows the question card. A1 types an answer, the same `dev` session resumes with it and finishes, and the attempt number does not change.
- AE5. **Covers R3, R4, R26, R41.** Given a submitted definition that names a role missing from `roles.yaml`, or that carries a tools field, when A2 calls `start_run`, the streamer rejects it and names the field and the error code of each fault, the phone shows no approval, and no workflow starts.
- AE6. **Covers R25.** Given a valid `start_run` call, when A1 refuses the approval on the phone, or nobody answers before it expires, `get_run` reports the request as refused or expired and no workflow starts.
- AE7. **Covers R18, R23.** Given a run waiting on a decision, when the streamer restarts, the app reconnects and shows the steps and the open decision, A1 answers, and the run continues.
- AE8. **Covers R5, R34, R35.** Given an app build released before this work, when a `build-feature` run and a `default` run are in progress, the old build shows both with its existing stage labels, and the `default` run emits the same events it emits today.
- AE9. **Covers R29.** Given a flow whose steps have Hebrew and English labels, and one step whose kind was added after the app build was released, when the app is set to Hebrew, the steps show their Hebrew labels and the unknown kind shows as a generic row.
- AE10. **Covers R13, R34.** Given a `default` run at its sign-off, when A1 picks "Request changes" with a note, the worker runs again with the note, the reviewer checks the new answer, and the sign-off reopens. Given `build-feature` with a sign-off added after `tests`, the same choice runs `dev`, `review` and `tests` again before the sign-off reopens.

A second example, for a fix or a change to an existing website:

```yaml
name: fix-website
steps:
  - id: spec
    role: spec-writer
    instructions: "Read the existing site first. Write a spec for the requested change only, and list what has to stay as it is."
  - { id: fix,    role: developer }
  - { id: review, role: reviewer, onReject: { backTo: fix, max: 2 } }
  - { id: tests,  role: tester,   onReject: { backTo: fix, max: 2 } }
```

A person who wants to change an existing site opens a new session on the site's project folder, picks `fix-website` and sends the request as the first message (F1). `spec` reads the site and writes a spec for that request only: what changes, in which files, and what has to stay as it is. `fix` works from that spec. `tests` builds the site, runs its tests and checks the changed pages in Playwright. The steps have the same shape as `build-feature`. The difference is in the instructions: `spec` carries its own (R40), and each role keeps what `roles.yaml` tells it. A decision after `spec`, where the person approves the spec before any fix, or a sign-off after `tests`, is one more step in the definition.

The site is the session's project folder, which the start call already carries. A role on the `agent-sdk` runtime reads that folder with the Read, Grep and Glob tools unless `roles.yaml` gives it more. Until the follow-up work lands (see Scope Boundaries), the roles can only read: the flow reads a site in a local folder and returns the spec and a reviewed change as text, and a person leaves `tests` out of the definition. Applying the change, running the tests and starting from a repository belong to that follow-up.

- AE11. **Covers R1, R11, R13, R28, R40.** Given a new session on the project folder that holds the site, with `fix-website` picked and the request sent as the first message, `spec` receives the step's instructions and writes the spec for that request, `fix` receives the spec, and `review` receives the spec and the fix. When `review` rejects, `fix` runs again with the spec and the reviewer's notes, then `review` and `tests` run again. The run ends as finished when both approve.
- AE12. **Covers R38.** Given `start_run` returned a pending request and the reply never reached A2, when A2 calls `start_run` again with the same retry key, it receives the same pending request and the phone shows one approval. After A1 approves, another call with that key returns the started session. A call with that key and a different first message is refused.
- AE13. **Covers R27, R39.** Given a pending start approval, when a caller signed in with the shared API key sends an approving answer, the streamer refuses it and the request stays pending. When A1 approves on the paired phone, the session starts.
- AE14. **Covers R25, R26, R40.** Given a submitted definition in which one step carries instructions, when A2 calls `start_run`, the approval on the phone shows those instructions in full. After A1 approves, the step's role receives them together with its own.
- AE15. **Covers R42.** Given a run that A1 stopped, when the app opens it again inside the retention period, the run view shows its steps and that it was stopped. After the retention period, the run view shows the conversation and says the step list is no longer available.

Examples added in planning on 2026-12-18:

- AE16. **Covers R44, R48.** Given `build-feature` waiting on the "what now?" decision, when A1 taps stop, the card closes, the run ends as stopped and the message box opens. An answer to that card sent from a second phone afterwards gets the "card closed" response and changes nothing.
- AE17. **Covers R45.** Given `build-feature` where `review` sent `dev` back twice, when A1 closes the app and opens the run again, the screen shows the step list and the cards `dev` attempt 1, `dev` attempt 2 "sent back by `review`" with its notes, and `dev` attempt 3. Tapping attempt 2 loads that attempt's output.
- AE18. **Covers R46.** Given `build-feature` stopped while `dev` was running, when A1 sends "use the staging API", a card offers "Start from the beginning" and "Continue from `dev`". "Continue" runs `dev` with the kept `spec` result and the message as notes, then `review` and `tests`. Given the run stopped while `spec` was running, the message starts a run from `spec` and no card appears.
- AE19. **Covers R46.** Given the same stopped run, the run's line shows "Run again from the start" and "Continue from `dev`". Tapping the second starts a run at `dev` with no new message, and the conversation shows the button's label as A1's line.
- AE20. **Covers R16, R47.** Given `dev` asks "Which database?" and suggests "Postgres" and "SQLite", the card shows both suggestions, "Type something." and "Stop the run", and no "Chat about this". Tapping "Stop the run" ends the run as stopped.
- AE21. **Covers R49.** Given `review` rejects `dev` with notes, `dev` attempt 2 receives its attempt 1 output and the notes. Given `default`, the worker's rework receives its previous answer and the reviewer's notes, and the run's events match today's.
- AE22. **Covers R50.** Given A1 chose "Continue anyway" at `review`'s "what now?", when `tests` later sends the work back and `review` rejects again, "what now?" opens again. The finished run lists `review` as overruled. Given A1 chose "continue and skip later decisions" at a sign-off, a later sign-off is skipped and a later "what now?" still opens.
- AE23. **Covers R34, R50.** Given a `default` run whose answer was reworked twice, when A1 picks "Request changes" at the sign-off, the reviewer's "what now?" opens.
- AE24. **Covers R51.** Given a session bound to `build-feature`, when `tester` is removed from `roles.yaml` and A1 sends the next message, the run fails before `spec` and names the role `tester` and the step `tests`.
- AE25. **Covers R52.** Given a streamer that has reached no worker, or only a worker released before this work, `GET /api/info` reports no flow support, the app offers `default` alone, a start naming `build-feature` is refused with the reason, and a `default` start succeeds. Given a run with no event yet, the screen shows "waiting for the worker" and a stop button that works.
- AE26. **Covers R53.** Given a conversation that last ran `fix-website`, "Resume" shows the picker with `fix-website` selected. Given a Recent folder with one session whose latest run stopped and one whose run finished, "Resume" on the folder lists the first and not the second.
- AE27. **Covers R16, R54.** Given `dev` asked "Which database?" and A1 answered "Postgres", when `review` sends `dev` back, `dev` attempt 2 receives the question and the answer and does not ask again, and `tests` receives them too.
- AE28. **Covers R43.** Given a definition whose first step is a checking step, or whose `tests` step sends back to `review`, or whose only decision offers "try again" before any agent step, the validator rejects it and names the step and the fault code.

### Success Criteria

- With the orchestrator, the streamer and the app already built and installed, a flow that none of them has seen runs from the phone and through `start_run`: one added as a file with its own roles and step names, and one submitted at start. No repository changes, and nothing is built or released, between adding the flow and running it.
- That holds for a new flow, role, step name, label, instruction, decision question and any order of the three step kinds. A new step kind, a new action for a decision or a new kind of card in the app still needs a release of the repositories it touches.
- In those runs, one decision and one agent question are answered from the phone, and one run is stopped.
- The flows that prove these criteria use roles that only write text. A flow that edits code and runs tests on a real project is not a criterion of this work.
- `default` runs on the same builds, and an app build released before this work still shows both flows.
- The replay of the recorded run (R7) passes in all three repositories.

### Delivery Order

Each stage leaves `default` working (R34).

1. Shared types 1.2.0: definition types with step instructions, the validator and its list of faults, event fields (R1 to R6, R40, R41, R43).
2. Orchestrator: definition files, `default`, a role named per step, step output passed on, send-back, stop, the catalogue and the run-state query, and the first recorded run, published in the types package (R7 to R15, R17, R18, R42, R44 to R46, R49 to R51).
3. Streamer: flow chosen per session at start, the retry key on a start, `flow` and `step` forwarded, catalogue route, stored flow and re-read state, stop, replay of the recorded run (R19 to R24, R27, R38, R44 to R46, R48, R52, R53).
4. App: flow choice, run view drawn from data, agent cards and navigation, stop control, how a run ended, shared types, the retry key sent with a start, replay of the recorded run (R28 to R33, R37, R38, R44 to R46, R52, R53).
5. Agent questions, and the recorded run made again with a question (R16, R47, R54, using R6, R7 and R31).
6. Submitted definitions, the MCP tools, and the phone approval for `start_run`, accepted only from a paired device (R25, R26, R36, R39).

Stages 1 to 4 make a flow defined in a file run from the phone. Stages 5 and 6 build on them and can ship in either order.

### Scope Boundaries

**Deferred for later**

- Messages from the person at any time during a run, including redirecting a step in progress.
- Steps that run at the same time. Functional tests and visual review are one checking step, or two ordered ones.
- Artifacts and a live preview in a web view.
- Cost per run.
- Watching runs that were started outside the streamer.
- Pause and resume.
- An event journal stored in the streamer. Run state is re-read from the orchestrator (R23), within the limit in R42.
- Changing a session's flow after it starts.
- Tool-permission prompts from agent steps. A role's permissions stay fixed in `roles.yaml`.
- Roles that edit code or run tests on a real project, and the isolated place they run in. The orchestrator's `roles.code.yaml` is marked for a disposable container or VM today. Until this lands, a flow such as `build-feature` runs with roles that only write text, and `fix-website` with roles that only read. For a flow that changes an existing project, the follow-up also settles three things. The first is the working copy each run edits: a separate copy of a local folder, or a clone of a repository named at start. Nothing in the streamer or the orchestrator clones a repository today. The second is how the change comes back: a branch and a diff shown at the sign-off, or a pull request. The third is what the phone shows of the visual check.

**Outside this work**

- The graph-based engine written for another project. It is not on the orchestrator's `main` and is neither a source nor a constraint here.
- The terminal session path in the streamer and the app.
- A definition that grants tools, permissions, model or budget (R26).

**Considered and not built**

- A cap on questions per step.
- A cap on pending start approvals. The session-start rate limit already covers the request route.
- Naming the requesting agent on the approval card.
- Refusing `start_run` when no phone is paired.
- A new refusal state, or kept typed text, for an answer that arrives late (R48).
- "Chat about this" on multi-agent cards (R47).

#### Deferred to Follow-Up Work

- Deleting the frozen loop and the frozen pipeline workflow, once no older streamer and no open run can be on them.
- Opening an attempt in the full conversation screen. This work adds a read-only attempt screen.
- The flow name on the MCP tool `list_sessions`.
- Stopping a run, withdrawing a start request and sending a later message through MCP.
- A bounded wait on `get_run`.
- Recordings made by the Playwright `tests` step, once roles can run tests. The step follows these rules:
  - It records each page it checks at a mobile size (390×844, touch and mobile mode on) and a desktop size (1440×900), in each language the site has.
  - It takes full-page screenshots at 390, 1024, 1280, 1440 and 1920 wide, with animations turned off.
  - It starts recording only when nothing is still loading and the page's main content is on screen.
  - It scrolls smoothly: a steady, continuous scroll moved a few pixels every animation frame, easing in at the start and out at the end, with a short pause at the bottom and a smooth return to the top. It does not jump a third of the screen at a time.
  - It closes the page before saving its video, since Playwright finishes the file only on close.
  - It writes an H.264 MP4 (yuv420p, no audio) beside each WebM, and a failed conversion counts as an error.
  - It writes a `summary.json` listing every file it expects, and a missing or empty file fails the step.
  - It keeps each run's evidence under `<runs>/<runId>/evidence/{video,shots}` and never wipes an earlier run's.
  - CI writes placeholder files in place of real recordings, so only real runs record and encode video.

### Dependencies / Assumptions

- `@threadbase-sh/agent-types` 1.2.0 is published before the orchestrator, the streamer and the app can depend on it. The app does not depend on the package today.
- `start_run` needs the phone-approval path that streamer issue #1176 describes for MCP write tools. The streamer has no such path today, so this work builds it in stage 6 (R25, R36). The four read-only tools are pinned by an end-to-end test that has to change with them.
- Agent questions rely on session resume in the orchestrator's `src/runtimes/agent-sdk.ts`. The two shipped roles use the `text` runtime, so the first flow that asks questions needs at least one `agent-sdk` role.
- Sessions that are running when the new workflow code deploys must replay without a non-determinism error.
- The stage that older app builds show comes from the step's kind, as the orchestrator's `src/threadbase/stages.ts` derives it today, so it works for any flow.
- The orchestrator re-reads `roles.yaml` on each call, so a new role is available without a restart.
- The retention period is a setting of the Temporal namespace. The orchestrator's repository sets none, so the period the namespace was created with applies (R42).
- The start approval guards the `start_run` tool and not the shared API key. A process that holds that key can start a session directly through the API, as it can start a terminal session today (R39).
- The app signs in with its own device identity after pairing, and the streamer tells that identity from the shared key when it authenticates a request. R39 relies on both.

### Outstanding Questions

**Resolve Before Planning**

None.

**Resolved in planning**

- Where an attempt's output lives and what the agent view shows (R30): KTD11, KTD19.
- Replay after the workflow code changes: KTD1, KTD24.
- Definition format, field names, file layout and re-reading: KTD3.
- How stop reaches the workflow: KTD9.
- An older app build and an agent's question: KTD17.
- Whether `MULTI_AGENT_FLOW` stays: KTD13.
- The numbers for the caps: KTD4.
- The retention period: KTD23.
- Start approval when the phone signs in with the shared key: KTD21.
- The validator's error codes: KTD4.
- The run view's layout: KTD19.

**Deferred to Implementation**

- Whether the published `@threadbase-sh/streamer` 1.151.0, which the orchestrator's integration rig mounts, rejects unknown event fields. The current source does not (`src/api/routes/progress.routes.ts` parses the body without a schema).
- Whether Metro and jest-expo resolve the fixture subpath of the types package. If not, the fixture ships as a `.ts` module export.
- Whether Temporal's workflow bundler loads the validator from the types package without changes.
- The retention of the deployed Temporal namespace, and how many worker hosts run. More than one host breaks resuming an agent's session after a question (KTD17).
- The state of streamer pull requests #1317 and #1320, which add `post()` and per-tool annotations to the MCP shim (KTD22).
- Whether one `signalWithStart` call in the Temporal TypeScript SDK 1.27 can replace the separate start and first-message calls (KTD13).

### Sources / Research

Paths are relative to the root of the repository named. They were read on 2026-12-17 at the commits shown.

- `threadbase-multi-agent-orchestration` at `3bec5cf`: `src/engine/pipeline.ts` (step kinds as data), `src/engine/run.ts` (the loop, where a rejecting review re-runs only the latest agent step), `src/threadbase/pipeline.ts` (the single spec and its patches), `src/threadbase/orchestrator.ts` (the session workflow, with one child workflow per message), `src/threadbase/stages.ts` (stage from step kind), `src/roles.ts` and `roles.yaml` (roles), `src/runtimes/agent-sdk.ts` (resume, fixed permission mode, read-only default tools).
- `threadbase-streamer` at `f6dbbfe`: `src/agent/agent-client.ts` (one workflow type name), `src/agent/agent-config.ts` (`MULTI_AGENT_FLOW`), `src/agent/handle-start-agent-session.ts` (the start call), `src/api/routes/progress.routes.ts` (webhook, stage-to-role map, decision to `permission` message), `cli/mcp/` (four read-only tools), issue #1176 (approval rule for MCP write tools).
- `threadbase-mobile` at `762f386`: `components/conversation/MultiAgentConversationView.tsx`, `components/terminal/QuestionCard.tsx`, `components/conversation/SubagentSection.tsx`, `hooks/useAllSubagents.ts`.
- `threadbase-agent-types` 1.1.0: `src/progress.ts`, `src/stage.ts`, `src/signal.ts`.
- Read on 2026-12-18. `threadbase-streamer` at `f6dbbfe`: `cli/mcp/client.ts` (the MCP server signs in with the shared API key), `src/services/security/capabilities.ts` (that key holds every capability), `src/api/middleware/auth.middleware.ts` (a device identity is told from the shared key). `threadbase-mobile` at `762f386`: `services/authed-fetch.ts` (the app signs in with its device identity after pairing).
- Temporal documentation, message passing: a closed workflow answers a query within the namespace's retention period, a terminated one does not, and a worker has to be running to answer.

---

## Planning Contract

Repository state read on 2026-12-18: `threadbase-multi-agent-orchestration` at `3bec5cf`, `threadbase-agent-types` 1.1.0 at `c19d128`, `threadbase-streamer` 1.169.7 at `f6dbbfe8`, `threadbase-mobile` at `762f386e`.
Paths in this plan are relative to the repository each unit names.
A KTD marked `session-settled` was approved by the owner; every other KTD is the planner's choice and open to overrule.

### Key Technical Decisions

**Orchestrator and shared types**

KTD1. The send-back loop is new code beside today's loop. A new engine file `src/engine/flow.ts` holds the loop and a new workflow `flowRunWorkflow` in `src/threadbase/flow-run.ts` runs one run. `runPipeline`, `pipelineWorkflow` and `turnWorkflow` stay frozen, as `src/workflows/turn.ts` already is. The session workflow starts the new child only when it holds a definition, so histories recorded from today's code never reach a new command and no patch marker is needed. This is the `projectPath` pattern in `src/threadbase/pipeline.ts`. (session-settled: user-approved — chosen over editing `runPipeline` in place: three specs and five replay fixtures depend on its exact command order.)

KTD2. The definition travels in workflow input. The streamer puts `flow` (a name) or `definition` (a submitted definition) in the session workflow's options. The session workflow resolves the name and validates the definition once, in a local activity at session start, then keeps the definition in its state, in its `continueAsNew` arguments and in each child's arguments. When the name does not resolve or the definition fails validation, the session workflow starts no run and answers each message with `terminal_failure` carrying the fault list, so the streamer releases the turn lock and the app shows the reason. A session workflow started without either field keeps today's frozen pipeline. After this work the streamer never starts one that way (KTD13), so that path serves only sessions that were open across the upgrade, without R49 to R51. A worker released before this work ignores `flow` and runs today's pipeline, which is why `default` is safe to start before a worker has proved flow support (R52).

KTD3. A flow is one file `flows/<name>.yaml` beside `roles.yaml`, parsed with the `yaml` package already in use, with an environment variable that overrides the directory. Files are read again at each session start and each catalogue read, so no restart is needed. Fields: `name`, `version`, `description`, and `steps`, where each step has `id`, `role`, and optional `kind`, `label` (one string, or one per language), `instructions`, `onReject` (`backTo`, `max`), `onLimit` (`question`, `options`, `timeout` and `onTimeout`, which replace the defaults of "what now?" in KTD7), and for a decision `question`, `options` (`label`, `action`), `timeout` and `onTimeout`. An option's `action` is one of `continue`, `continue-skip-decisions`, `retry`, `retry-stronger` and `stop`, which are R1's five actions. No option names a step to return to, because R13 fixes the target. An omitted `kind` is read from the step: `onReject` makes a checking step, `options` makes a decision, anything else is an agent step. A role's permission to ask (`mayAsk`) and its optional `description` live in `roles.yaml`, and `mayAsk` is rejected on a role whose runtime is not `agent-sdk`.

KTD4. The validator is dependency-free TypeScript in `threadbase-agent-types` that uses no Node built-in. It takes the definition, the list of role names and a `submitted` flag, and returns a list of faults, each with `path`, `code` and `message`. Codes: `UNKNOWN_FIELD`, `MISSING_FIELD`, `INVALID_TYPE`, `DUPLICATE_STEP_ID`, `UNKNOWN_KIND`, `UNKNOWN_ROLE`, `INVALID_BACK_TO`, `NO_AGENT_STEP_BEFORE`, `LIMIT_EXCEEDED`, `NOT_ALLOWED_WHEN_SUBMITTED`, `UNKNOWN_ACTION`, `INVALID_ON_TIMEOUT`. Caps: 20 steps, 5 send-backs per checking step, 4,000 characters of instructions, 40 for an id, 80 for a label, 500 for a description or a question, 40 for an option label, 2 to 6 options. A submitted definition may not carry `timeout` or `onTimeout`. (session-settled: user-approved for the three caps on steps, send-backs and instructions; the other numbers are the planner's.)

KTD5. `src/engine/` stays free of Threadbase words. A test bans "threadbase", "streamer" and "stage" there, so the engine cannot import the types package. `src/threadbase/flow.ts` maps a validated definition to the engine's own step type, and the engine's file uses "step" throughout.

KTD6. Step data. The loop keeps a map of latest output by step id. An agent step receives the run's message, the outputs of every earlier agent step (R11), its own latest output and the notes when it runs again (R49), and the run's question-and-answer pairs (R54). Each output is cut to 64 KB, counted in bytes, and marked as cut before it is stored or passed. Twenty such outputs are 1.28 MB, and the same payloads also carry the session's history, which the streamer's guard allows up to 1.5 MB (`AGENT_PAYLOAD_LIMIT_BYTES`), the definition, the notes and the question-and-answer pairs. So one budget of 1.5 MB covers everything the session workflow passes to a child and the run passes to a step. When the total is over it, the oldest history turns are dropped first and then the oldest outputs are cut further, each marked as cut, which keeps every payload under Temporal's 2 MB limit.

KTD7. Counting and "what now?". Each checking step has one send-back counter for the run, held outside the step visit (R14). A reject past `max` opens "what now?" every time (R50). Its default options are "Try again", "Continue anyway", "Retry on a stronger model" when the send-back target's role has one, and "Stop", and it waits 24 hours before it ends the run as stopped (R15). A checking step's `onLimit` replaces the options and the limit (KTD3), which is how `default` keeps today's three options and 12 hours (U5). The loop records each overruled check and a flag for "continue and skip later decisions", which skips decision steps and never a "what now?". Attempts are numbered per step.

KTD8. Older app builds read `stage`, so every event keeps one, derived from the step's kind: an agent step emits `processing`, then `rework` from its second attempt; a checking step and "what now?" emit `review`; a decision and an agent's question emit `sign-off`; the last event emits `done`. New data rides in optional fields `flow`, `step` and `ending` (R5).

KTD9. Stop is a new signal sent to the session workflow `session-<sessionId>` with the run's `turnId`. The run's own workflow `turn-<turnId>` exists only after a worker has taken the message, so a signal sent to it before then finds nothing. The session workflow passes the stop to the running child. When the message is still queued, it drops the message and itself emits the final `agent_output` at `done` with `ending: 'stopped'`. The run wraps its loop in a `CancellationScope`, the handler sets a flag and cancels the scope, and the run sends its last events inside `CancellationScope.nonCancellable` and returns normally, so the child closes as completed and stays readable (R42). The flag tells a stop from a session cancel, which must still propagate. The last event carries `ending: 'stopped'` and still satisfies the turn-lock contract with `agent_output` at `done`. A stop for a run that has ended changes nothing, and the streamer answers it from the ending it stored (KTD14). A session workflow on a worker released before this work has no handler for the signal, so the streamer accepts a stop only for a run that has sent no event yet or whose events carry `flow` (U14).

KTD10. A step that fails after its retries is caught by the run workflow, which emits `terminal_failure` naming the step and the reason and returns normally with the ending `failed`, so the earlier results survive for R46. A failure of the workflow itself still reaches the session workflow's existing `terminal_failure`, and "continue" is then not offered.

KTD11. Run state is a query named `runState` on `turn-<turnId>`. It returns the flow's steps, the ordered attempt records (step id, attempt number, status, the checking step that sent it back, its notes), the question-and-answer pairs, the overruled checks, the open card and the ending. A second query returns one attempt's output. Cards are keyed by run, step id and attempt number. When live events and the query disagree, the query wins. The session workflow answers which run is the latest.

KTD12. Continuing from a step. The session workflow keeps `lastRun` in its state and its `continueAsNew` arguments: the run's id, message, ending, the step that was current, and the capped outputs. When the next run starts and `lastRun` stopped or failed past its first step, the run opens the where-to-start decision before its loop, with a 24-hour timeout that ends the run as stopped. The `userInput` signal gains an optional field that carries the choice from the two buttons, which skips the card. "Continue" starts at the recorded step with fresh counters, and a decision step reopens. A run that ends before it executes a step, such as a where-to-start card that is stopped or times out, leaves `lastRun` unchanged, so the kept results survive it. The choice from the buttons carries the id of the run it refers to. For a choice that names a run other than `lastRun`, the session workflow starts no run and answers the turn with `terminal_failure` and a code.

**Streamer**

KTD13. A start body that carries `flow` or `definition` makes a multi-agent session, and a body with neither makes a terminal session. `MULTI_AGENT_FLOW` stays and now means "multi-agent runs are available on this streamer". The hand-written body check becomes a zod schema under `src/schemas/`, which also accepts an optional first `message` and an optional `idempotencyKey`. The input and stop handlers branch on `session.currentTurnId !== undefined` in place of the process-wide flag. When the orchestrator cannot be reached the handler removes the session it just created, which today's code leaves behind. Starting the workflow and sending the first message should become one call. (session-settled: user-approved for "only a start that names a flow is multi-agent" — chosen over keeping the process-wide switch: one streamer then serves both kinds of session.)

KTD14. One SQLite table `agent_runs`, added by `src/db/runtime-migrations/012_create_agent_runs.sql`, stores per session: `session_id`, `conversation_id`, `project_path`, `flow` name and version, `workflow_id`, `retry_key` (unique), a hash of the request, `status`, the latest run's turn id, how the latest run ended, and `created_at`. A start request that awaits approval also keeps its first message and its definition in the row, because R25 starts the session with exactly what the approval showed, and both are cleared when the request leaves `awaiting_approval`. The streamer writes the row before it calls Temporal. The table serves the retry key (R38), recovery after a restart (R23), the not-finished list (R53) and pending MCP start requests (R25). The existing in-memory `IdempotencyStore` cannot serve R38, because it does not compare bodies and forgets after ten minutes.

KTD15. Worker proof. `GET /api/flows` asks a worker for the catalogue by running a short workflow with a time limit and answers 503 with a code when no worker replies. While `MULTI_AGENT_FLOW` is on, `GET /api/info` reports `flows: false` until a catalogue read has succeeded in this process and `flows: true` after it. With `MULTI_AGENT_FLOW` off it has no `flows` field. A start that names a flow other than `default`, or carries a definition, reads the catalogue first. A failed read refuses the start with a code and sets `flows` back to `false`, so a worker rolled back after the first proof is caught at the next such start. A name the catalogue does not list is refused with 400 and a code. The catalogue lists each flow's name, version, description and steps, and each role's name, description and whether it may ask.

KTD16. The streamer relays `flow`, `step` and the role field for field and holds no step vocabulary of its own (R21). Five places forward them: the four broadcast literals in `src/api/routes/progress.routes.ts` and the card replay at subscribe time in `src/server-wiring.ts`. A decision or question card also sends the needs-you push notification, which multi-agent cards do not send today.

KTD17. Answers. `OptionResponseSchema` in `src/schemas/prompt.schema.ts` forbids text beside an option today, so it gains an optional `text` that is accepted when the chosen option accepts a note. An option accepts one exactly when its action is `retry` or `retry-stronger`, because R6 gives the text to the step that runs again. `GateAnswerSignal` gains an optional `text`. An agent's question registers as a prompt with `intent: "question"` and `allowOther: true`, and `signoffAnswerAdapter` and the `/permission/answer` route change together. For builds released before this work, the legacy `permission` frame of a question carries the suggested answers plus a "Stop" option, because those builds cannot answer a card with no options. The orchestrator resumes the asking agent's session, which works only from the same host, home directory and working directory, so the release note requires one worker host until that changes.

KTD18. Late answers follow R48 with no new mechanism. The streamer's existing `closeGate` and its 409 `gate_closed` cover the cards it knows are closed, including every card a stop closed (R44). The orchestrator drops an answer whose signal arrives after the card resolved, as it does today.

KTD21. A `start_run` request is an `agent_runs` row with status `awaiting_approval`, a session id created in advance and an expiry 30 minutes later. Statuses: `awaiting_approval`, `started`, `refused`, `expired`, `failed_to_start` (with a code and a reason), then the run's own `running`, `waiting`, `finished`, `stopped`, `failed`. A repeated key returns the request's current status, including `refused` or `expired`, and a new attempt needs a new key. A definition that fails validation binds no key. Two requests are the same when the hash of project, message and flow or definition matches. Approval is a Hono-native route that accepts only a `device` principal that holds `session:control` (R27, R39). A phone signed in with the shared key sees the card with both buttons disabled and a line saying it must be paired.

KTD22. The MCP shim in `cli/mcp/` gains `post()` in `client.ts` and a per-tool read-only hint in `index.ts`, where the hint is hard-coded to true today. Three tools are added in one file each: `list_flows`, `start_run`, `get_run`. If pull request #1320 has merged, the unit rebases onto it and adds no second `post()`. The tools hold no logic the REST API lacks.

**App**

KTD19. The run view is drawn from data. A step strip sits under the header and the conversation below it stays in time order. Each attempt is a card titled with the step's label and attempt number, and from the second attempt "sent back by `<step>`" and the notes. Tapping a card opens a new read-only attempt screen that loads that attempt's output (session-settled: user-approved — chosen over reusing the conversation screen, which is follow-up work). A label resolver picks the app's language, then English, then the step id, and applies `firstStrongDirection` from `lib/rtl.ts`. Unknown kinds and frame fields fall to a default branch. The app adds no runtime frame validator, because `CLAUDE.md` forbids new `unknown` or `any`.

KTD20. The picker appears after the project is chosen, on all three paths: the browse flow, "Resume" on a conversation, and a tap on a Recent folder (R53). It appears when the `multiAgentSessions` setting is on and the server's info carries a `flows` field (R52). The app then loads the list, which is also the read that proves a worker (KTD15). While `flows` is `false`, or the list is empty or fails to load, the picker offers `default` alone and the start sends `flow: "default"`. The start sends no `flow` only when the field is absent or the setting is off, and that starts a terminal session (KTD13). The start call sends an `idempotencyKey` that the app makes once per start and reuses on every retry, including the retry after the screen's `attempt` counter changes.

**Across repositories**

KTD23. Retention is configuration, not code. The orchestrator's documents give the command that sets the namespace's retention and recommend 30 days. `docker-compose.yml` sets none today.

KTD24. Three kinds of test carry the change across repositories. The orchestrator records histories from today's code before any engine edit and replays them after each unit. A comparison test runs `default` through the new loop and asserts the same events as today's pipeline. One recorded run of `build-feature` is published as a fixture in the types package and replayed by the streamer and the app. (session-settled: user-approved — chosen over per-repository hand-written fixtures: one recording keeps the three repositories on the same frames.)

KTD25. Release order: types 1.2.0, then the orchestrator worker on every host, then the streamer, then the app. The streamer sends `flow: "default"` to any worker, and any other name or a definition only after a catalogue read has succeeded (KTD15). A worker is rolled back only after open multi-agent sessions are ended, and the orchestrator's release note says so. The streamer's release note tells operators to end open multi-agent sessions before upgrading. An app build released before this work sends no `flow`, so on a new streamer it starts terminal sessions only.

### High-Level Technical Design

These sketches give direction and are not code to copy.

Start, run and stop:

```mermaid
sequenceDiagram
    participant App
    participant Streamer
    participant Session as Session workflow
    participant Run as Run workflow
    App->>Streamer: POST /api/sessions/start (path, flow, message, idempotencyKey)
    Streamer->>Streamer: write agent_runs row
    Streamer->>Session: start with flow, send first message
    Session->>Session: local activity resolves and validates the definition
    Session->>Run: start child with the definition
    Run->>Streamer: progress events with flow and step
    Streamer->>App: frames, forwarded field for field
    App->>Streamer: answer (option, optional text)
    Streamer->>Run: gateAnswer signal
    App->>Streamer: POST /api/sessions/:id/cancel
    Streamer->>Session: stop signal with the turn id
    Session->>Run: stop
    Run->>Streamer: last events, ending stopped
    Run-->>Session: returns normally
```

Run states, as `get_run` and the app report them:

```mermaid
stateDiagram-v2
    direction TB
    [*] --> starting
    starting --> running: first event
    running --> waiting: card opens
    waiting --> running: answer or timeout
    running --> finished
    running --> stopped: stop
    waiting --> stopped: stop or "Stop" option
    running --> failed: step fails after retries
    starting --> stopped: stop
```

A definition file, with every field KTD3 names:

```yaml
name: build-feature
version: 1
description: Spec, build, review and test a feature.
steps:
  - id: spec
    role: spec-writer
    label: { en: Spec, he: מפרט }
    instructions: Write acceptance criteria first.
  - id: dev
    role: developer
  - id: review
    role: reviewer
    onReject: { backTo: dev, max: 2 }
  - id: sign-off
    kind: decision
    question: Release this answer?
    options:
      - { label: Approve, action: continue }
      - { label: Request changes, action: retry }
      - { label: Stop, action: stop }
    timeout: 12 hours
    onTimeout: 0
```

The loop's decision points:

```text
i = startIndex
while i < steps.length and not stopped:
  step = steps[i]
  agent:    run role with message, earlier outputs, own latest output + notes, Q&A
            while the result is a question: open card, wait, resume the same session
            store output; i += 1
  check:    verdict = run role on the target's latest output
            approve -> i += 1
            reject, count < max -> count += 1; notes = verdict; i = index(backTo)
            reject, count >= max -> choice = open "what now?"
                retry     -> notes = text; i = index(backTo)   (count unchanged)
                continue  -> record overruled; i += 1
                continue-skip-decisions -> record overruled; skipLaterDecisions = true; i += 1
                stop      -> stopped
  decision: skip when skipLaterDecisions; else open card, wait or time out
            continue -> i += 1; stop -> stopped
            retry    -> notes = text; i = index of the nearest earlier agent step
```

Run state, as the `runState` query returns it:

```text
{ flow: { name, version }, steps: [{ id, kind, role, label }],
  attempts: [{ step, attempt, status, sentBackBy?, notes? }],
  questions: [{ step, attempt, question, answer }],
  overruled: [stepId], openCard?: { id, kind, step, prompt, options: [{ label, acceptsNote }], allowsText },
  ending?: finished | stopped | failed, currentStep? }
```

The MCP tools:

```text
list_flows()                                   -> { flows: [...], roles: [{ name, description?, mayAsk }] }
start_run(projectPath, message, flow | definition, idempotencyKey)
                                               -> { requestId, status, sessionId, expiresAt, flow: { name, version } }
                                               |  { code: INVALID_FLOW_DEFINITION, faults: [{ path, code, message }] }
get_run(requestId | sessionId)                 -> the same envelope, plus the run state above once started;
                                                  the last stored status marked stale when the orchestrator is unreachable
```

### Sequencing

The phases follow the Delivery Order, and each phase leaves `default` working (R34).
Inside the orchestrator phase, U4 lands before any other change, because its recordings must come from today's code.
A unit that reads the recorded run waits for U10 to publish it.
U25 and U26 wait for the types release that carries U24's re-recorded run.
Phases 5 and 6 can ship in either order.

### Risks

- R39 is a courtesy gate. The shared key holds every capability, so a process with that key can call the REST start route directly and skip the approval. The gate stops an agent from starting a run by accident and does not stop a hostile local process.
- R49 changes the prompt `default`'s worker receives on a rework. Tests that pin the prompt change with it, and the comparison in KTD24 compares events, not prompts.
- A run older than the namespace's retention cannot be read, so its attempt cards and "continue" are gone (R42, R46).
- Resuming an agent's session after a question needs the same worker host (KTD17).
- A worker released before this work cannot stop a run. The release order puts the worker first (KTD25). If that order is broken, the app's stop is refused on that run, and a message stopped before its first event still runs there unseen until its sign-off times out, so only ending the session stops it (KTD9, U14).
- App builds released before this work stop starting multi-agent sessions on a new streamer (KTD25).
- The types package publishes on every push to `main` without running tests today. U3 adds the test step before the validator ships.

---

## Implementation Units

Every unit names its repository, and its paths are relative to that repository.
Each repository's work happens in a worktree at `~/dev/worktrees/<repo>/<slug>`, which for `threadbase-mobile` overrides the location its own `CLAUDE.md` gives.

### Unit Index

| Unit | Repository | Name | Depends on |
|---|---|---|---|
| U1 | agent-types | Definition types, event fields, answer text | none |
| U2 | agent-types | Validator and fault list | U1 |
| U3 | agent-types | Release gate, fixture path, consumers, documents | U2 |
| U4 | orchestrator | Record today's pipeline | none |
| U5 | orchestrator | Flow files, `default`, roles, catalogue | U3, U4 |
| U6 | orchestrator | Send-back loop | U4 |
| U7 | orchestrator | Run workflow and definition carried by the session | U5, U6 |
| U8 | orchestrator | Stop, endings, run state | U7 |
| U9 | orchestrator | Continue from a step | U8 |
| U10 | orchestrator | Recorded run, documents, retention | U9 |
| U11 | streamer | Start with a flow, `agent_runs`, retry key | U3 |
| U12 | streamer | Catalogue route, info flag, worker proof | U11 |
| U13 | streamer | Progress relay, endings, notification | U11 |
| U14 | streamer | Stop | U13 |
| U15 | streamer | Run-state read, restart recovery, not-finished list, rerun | U12, U14 |
| U16 | streamer | Decision answers with text | U13 |
| U17 | streamer | Replay of the recorded run, documents | U10, U15, U16 |
| U18 | mobile | Shared types and API client | U3 |
| U19 | mobile | Flow picker, shortcuts, not-finished list | U18 |
| U20 | mobile | Run view, attempt cards, attempt screen | U18 |
| U21 | mobile | Stop, endings, rerun buttons, waiting for the worker | U20 |
| U22 | mobile | Decision card with optional text | U20 |
| U23 | mobile | Replay of the recorded run, mock server, stories, design record | U10, U19, U21, U22 |
| U24 | orchestrator | Agent questions | U10 |
| U25 | streamer | Question prompts | U17, U24 |
| U26 | mobile | Question card | U23, U25 |
| U27 | streamer | Submitted definitions | U12, U17 |
| U28 | streamer | Start requests and paired-device approval | U27 |
| U29 | streamer | MCP tools | U28 |
| U30 | mobile | Approval card | U23, U28 |

### Phase 1: Shared types (`threadbase-agent-types`)

### U1. Definition types, event fields, answer text

**Goal:** the three consumers share one set of types for a flow, a step, a run's ending and an answer with text.

**Requirements:** R1, R2, R5, R6, R40.

**Dependencies:** none.

**Files:** `src/flow.ts` (new), `src/progress.ts`, `src/signal.ts`, `src/index.ts`, `test/flow.test.ts` (new), `test/progress.test.ts`, `test/signal.test.ts`.

**Approach:** add `FlowDefinition`, `FlowStep`, the step kinds and a label type that is one string or one per language (KTD3). Add optional `flow`, `step` and `ending` to the progress event, optional `text` to the answer signal, and a field on the decision-opened payload that tells a flow's decision from an agent's question. `stage` stays required (KTD8).

**Patterns to follow:** the existing one-file-per-concept layout and its type-level tests.

**Test scenarios:**

- An event written for 1.1.0, with no `flow`, `step` or `ending`, still type-checks against the 1.2.0 event type.
- An event with `step: { id, label, kind, position, attempt, role }` type-checks, and one with an unknown `stage` does not.
- An answer with `optionIndex` and `text` type-checks.

**Verification:** a consumer pinned to 1.1.0 types compiles unchanged against 1.2.0.

### U2. Validator and fault list

**Goal:** one function decides whether a definition is valid and names every fault.

**Requirements:** R3, R4, R26, R41, R43.

**Dependencies:** U1.

**Files:** `src/validate.ts` (new), `src/index.ts`, `test/validate.test.ts` (new), `test/index.test.ts`.

**Approach:** follow KTD4. The function is pure and deterministic and returns every fault, not the first. `test/index.test.ts` pins the runtime exports to `['STAGES']`, so it gains the validator's name.

**Execution note:** test-first; the fault codes are a frozen contract for the streamer and the MCP tools.

**Test scenarios:**

- Covers AE5. A definition naming a role missing from the list returns `UNKNOWN_ROLE` with the step's path, and one carrying a tools field returns `UNKNOWN_FIELD`.
- Covers AE28. A first step that is a checking step, a `backTo` naming a checking step or a later step, and a decision offering "try again" before any agent step each return their fault with the step's path.
- Two steps with one id return `DUPLICATE_STEP_ID`.
- 21 steps, `max: 6`, and 4,001 characters of instructions each return `LIMIT_EXCEEDED`; 20, 5 and 4,000 pass.
- With `submitted` set, a `timeout` or `onTimeout` returns `NOT_ALLOWED_WHEN_SUBMITTED`; the same definition passes without the flag.
- A definition with three faults returns three faults in step order.
- `build-feature` and `fix-website` as written in the Acceptance Examples return no fault.

**Verification:** the module imports nothing and uses no Node built-in.

### U3. Release gate, fixture path, consumers, documents

**Goal:** 1.2.0 ships tested, can carry the recorded run, and tells all three consumers.

**Requirements:** R7 (the path the recorded run ships on), R35.

**Dependencies:** U2.

**Files:** `package.json`, `.github/workflows/release.yml`, `.github/workflows/notify-consumers.yml`, `README.md`, `CLAUDE.md`, `fixtures/` (new).

**Approach:** add a test step before the publish step in `release.yml`. Add an `exports` subpath and a `files` entry for `fixtures/`. Add `threadbase-mobile` to `notify-consumers.yml`. `CLAUDE.md` says the package is types-only; correct it, since the validator is its first runtime export.

**Test expectation:** none -- release configuration and documents; the release workflow's own run is the check.

**Verification:** the packed tarball contains `fixtures/`, and a failing test stops the release job.

### Phase 2: Orchestrator (`threadbase-multi-agent-orchestration`)

### U4. Record today's pipeline

**Goal:** histories from today's code exist for every path the later units could break.

**Requirements:** R34.

**Dependencies:** none. This unit lands before any other change in this repository.

**Files:** `scripts/record-history.ts` (new), `test/fixtures/pipeline-request-changes-history.json` (new), `test/fixtures/pipeline-cap-retry-history.json` (new), `test/fixtures/pipeline-cap-accept-history.json` (new), `test/workflows/replay.test.ts`.

**Approach:** the repository has no recording script and no fixture for the current spec `threadbasePipeline`. Write a script that runs a scripted turn in Temporal's test environment and saves the history, then record "Request changes" at the sign-off and the rework-cap decision answered with retry and with accept (KTD24).

**Patterns to follow:** the five fixtures in `test/fixtures/` and their replay through `Worker.runReplayHistory`.

**Test scenarios:**

- Each new history replays without a non-determinism error against today's workflow bundle.
- After every later unit in this phase, all eight histories still replay.

**Verification:** the fixtures are committed before the first edit to `src/`.

### U5. Flow files, `default`, roles, catalogue

**Goal:** flows are files, `default` is one of them, and a worker can list them.

**Requirements:** R8, R9, R18, R40.

**Dependencies:** U3, U4.

**Files:** `flows/default.yaml` (new), `src/flows.ts` (new), `src/roles.ts`, `src/activities/agents.ts`, `src/activities/index.ts`, `src/threadbase/catalogue.ts` (new), `src/workflows/index.ts`, `roles.yaml`, `.env.example`, `test/flows.test.ts` (new), `test/runtimes/roles.test.ts`, `test/activities/registration.test.ts`.

**Approach:** follow KTD3. `default.yaml` states today's pipeline: worker, reviewer with a limit of 2 sending back to the worker, and the sign-off with today's prompt, options and 12-hour timeout. The reviewer's `onLimit` states today's limit card from `reworkCapGate` in `src/threadbase/pipeline.ts`: today's prompt, "Accept anyway" as `continue-skip-decisions`, "Retry on a stronger model" as `retry-stronger`, "Stop" as `stop`, and a 12-hour limit that takes "Stop" (R8). The loader validates with the types package's validator against the role names. `roles.yaml` entries gain optional `mayAsk` and `description`. The catalogue workflow runs one local activity and returns flows and roles (KTD15). An unknown role runs silently as text today (`src/roles.ts`); the validator now rejects it for flows.

**Patterns to follow:** `loadRoles` and its environment override; `roleRuntimes` as a local activity.

**Test scenarios:**

- A flows directory with `default.yaml` and `build-feature.yaml` lists both, with steps and versions.
- A file with a fault is left out of the list and its faults are logged with the file name; the other flows still load.
- A file edited between two reads is returned changed on the second read, with no restart.
- `mayAsk: true` on a role whose runtime is text is rejected when roles load.
- The catalogue workflow returns each role's name, description and `mayAsk`.

**Verification:** `default.yaml` passes the validator, and the registration test lists the new activity.

### U6. Send-back loop

**Goal:** an engine loop that runs steps in order and lets a checking step or a decision send the work back.

**Requirements:** R11, R12, R13, R14, R15, R49, R50, F2.

**Dependencies:** U4.

**Files:** `src/engine/flow.ts` (new), `test/engine/flow.test.ts` (new), `test/engine/run.test.ts`.

**Approach:** follow KTD1, KTD6 and KTD7 and the loop sketch. The loop is an index loop over the engine's own step type, with the per-check counters, the output map and the overruled list held outside the step visit. It takes a start index and starting outputs, which U9 uses. The word ban in `test/engine/run.test.ts` covers the new file.

**Execution note:** test-first against a fake IO, as the existing engine tests do, with no Temporal.

**Patterns to follow:** `PipelineIO` and `GateInbox` in `src/engine/`.

**Test scenarios:**

- Covers AE1. `review` rejects once then approves: the order is `spec`, `dev`, `review`, `dev` attempt 2 with the notes, `review`, `tests`.
- Covers AE2. After `review` approved, a reject from `tests` returns to `dev`, runs `review` again, and a `review` reject on that pass counts against `review`'s earlier count.
- Covers AE3. A third reject from `review` opens "what now?"; "Try again" runs `dev` and `review` once more, "Continue anyway" moves to `tests`, "Stop" ends as stopped.
- Covers AE21. `dev` attempt 2 receives its attempt 1 output and the notes.
- Covers AE22. After "Continue anyway", the next reject past the limit opens "what now?" again, the result lists `review` as overruled, and "continue and skip later decisions" skips a later decision and not a later "what now?".
- Covers AE10. A decision's "Request changes" with text sends the work back with the text as notes and the steps between run again before the decision reopens.
- An agent step receives the outputs of every earlier agent step, and an output over 64 KB arrives cut and marked.
- A decision that times out takes its `onTimeout` option; one that states no `onTimeout` ends the run as stopped, and one that states no `timeout` waits 24 hours (R1).
- A checking step with no `backTo` sends the work back to the nearest earlier agent step (R12).
- A checking step with `onLimit` opens "what now?" with that question, those options and that limit, and takes its `onTimeout` option when the limit passes.

**Verification:** `src/engine/` contains none of the banned words and `runPipeline` is unchanged.

### U7. Run workflow and definition carried by the session

**Goal:** a session bound to a flow runs each message through the new loop and emits events that old and new readers accept.

**Requirements:** R5, R8, R9, R10, R34, R35, R49, R50, R51, F1.

**Dependencies:** U5, U6.

**Files:** `src/threadbase/flow-run.ts` (new), `src/threadbase/flow.ts` (new), `src/threadbase/orchestrator.ts`, `src/threadbase/stages.ts`, `src/workflows/index.ts`, `src/shared/types.ts`, `test/threadbase/flow-run.test.ts` (new), `test/threadbase/default-parity.test.ts` (new), `test/workflows/continue-as-new.test.ts`, `test/workflows/project-path.test.ts`.

**Approach:** follow KTD1, KTD2, KTD5 and KTD8. `OrchestratorOptions` gains `flow` and `definition`; the session workflow resolves once and passes the definition to `continueAsNew` and to each child. Each run checks the definition against the current role names in a local activity before its first step (R51). The byte budget of KTD6 is applied where the session workflow builds a child's arguments and where the run builds a step's input. The fallbacks to the role names `weaver` and `burler` do not exist on the new path (R10). The mapping in `src/threadbase/flow.ts` turns steps into engine steps and engine events into progress events with `flow`, `step` and a `stage` from the kind. For `default` the rework prompt gains the previous answer (R49) and "Request changes" past two reworks reaches "what now?" (R50).

**Patterns to follow:** the `projectPath` handling in `orchestrator.ts` and its test `test/workflows/project-path.test.ts`; `toProgress` in `stages.ts`.

**Test scenarios:**

- Covers AE8. `default` through the new loop emits the same event sequence, stages and payloads as `pipelineWorkflow` for approve, one rework, sign-off timeout, and "Request changes", apart from the added optional fields.
- Covers AE23. `default` with two reworks done, then "Request changes" at the sign-off, opens the reviewer's "what now?".
- Covers AE24. A run whose definition names a role removed since session start fails before its first step with `terminal_failure` naming the role and the step, and the session accepts the next message.
- At the rework limit, `default` opens today's card with today's prompt, three options and 12-hour limit: "Accept anyway" finishes the run without the sign-off, "Retry on a stronger model" runs the worker on the stronger model, and no answer in 12 hours ends the run as stopped.
- A session started with no `flow` runs `pipelineWorkflow`, and all eight recorded histories replay.
- A session started with a flow name that does not resolve, or with a definition that has a fault, starts no run: each message is answered with `terminal_failure` carrying the fault list, and the session workflow stays open.
- A 20-step run with every output at the 64 KB cap and a session history of 1.5 MB keeps each child's arguments and each step's input within the budget: history turns are dropped first, and what was cut is marked.
- The definition survives `continueAsNew`: the run after it uses the same steps.
- Covers AE11. A `fix-website` run gives `spec` its step's instructions and the first message, `fix` the spec, and `review` the spec and the fix; when `review` rejects, `fix` runs again with the spec and the reviewer's notes, then `review` and `tests` run again, and the run ends as finished when both approve.
- A `build-feature` run emits `step.id`, `step.label`, `step.kind`, `step.position`, `step.attempt` and `step.role` on every event, with `stage` `processing`, `rework` and `review` as KTD8 states.

**Verification:** an event consumer that knows only `stage` reads a `build-feature` run without error.

### U8. Stop, endings, run state

**Goal:** a run can be stopped at any point, says how it ended, and can be read back while Temporal keeps it.

**Requirements:** R17, R18, R42, R44, R45, R48, F5.

**Dependencies:** U7.

**Files:** `src/threadbase/signals.ts`, `src/threadbase/flow-run.ts`, `src/threadbase/orchestrator.ts`, `src/client.ts`, `src/workflows/index.ts`, `test/threadbase/stop.test.ts` (new), `test/threadbase/run-state.test.ts` (new).

**Approach:** follow KTD9, KTD10, KTD11 and KTD18. Add the stop signal on the session workflow, which passes it to the running child or drops the message that is still queued (KTD9), and the `runState` and attempt-output queries. A step's failure is caught in the run and reported with `ending: 'failed'`. The session workflow records which run is latest and how it ended.

**Patterns to follow:** `gateAnswer` in `signals.ts`; `stageQuery`.

**Test scenarios:**

- Covers AE16. A stop while "what now?" is open closes the card, emits the last events with `ending: 'stopped'` and `agent_output` at `done`, and the child closes as completed; a later `gateAnswer` for that card is dropped.
- A stop while an agent activity runs cancels the activity at its next heartbeat and the run ends as stopped.
- A second stop, and a stop for a run that has ended, change nothing.
- A stop sent before a worker has taken the message: the message never runs, no child starts, and the session workflow emits `agent_output` at `done` with `ending: 'stopped'` for that turn.
- A session cancel during a run still cancels the child; the run does not report it as a stop.
- Covers AE17. After `review` sent `dev` back twice, `runState` returns three `dev` attempts with `sentBackBy: review` and the notes on attempts 2 and 3, and the attempt-output query returns attempt 2's output.
- Covers AE15. `runState` on a stopped run answers after the run closed.
- A step that fails after its retries ends the run as failed, names the step, and leaves the earlier outputs readable.

**Verification:** a stopped run's workflow shows as completed, not cancelled or terminated.

### U9. Continue from a step

**Goal:** after a stopped or failed run, the next run can start at the step that was current.

**Requirements:** R46.

**Dependencies:** U8.

**Files:** `src/threadbase/orchestrator.ts`, `src/threadbase/flow-run.ts`, `src/threadbase/signals.ts`, `src/shared/types.ts`, `test/threadbase/continue.test.ts` (new), `test/workflows/continue-as-new.test.ts`.

**Approach:** follow KTD12. The where-to-start card is an ordinary decision, so builds released before this work can answer it.

**Test scenarios:**

- Covers AE18. After a stop during `dev`, the next message opens the card; "Continue from `dev`" runs `dev` with the kept `spec` output and the message as notes, then `review` and `tests`; "Start from the beginning" runs `spec` first.
- Covers AE18. After a stop during `spec`, and after a finished run, the next message opens no card.
- Covers AE19. A `userInput` signal carrying the rerun choice "continue" starts at `dev` with no card and no notes.
- The card unanswered for 24 hours ends the run as stopped and leaves `lastRun` as it was, so the next message opens the card again with the same step and the same kept results.
- A stop while the card is open leaves `lastRun` as it was.
- A rerun choice that names a run other than `lastRun` starts no run and is answered with `terminal_failure` and a code.
- `lastRun` survives `continueAsNew`.
- After a workflow-level failure the next message starts from the first step with no card.

**Verification:** the send-back counters of a continued run start at zero.

### U10. Recorded run, documents, retention

**Goal:** one recorded `build-feature` run is published for the other repositories, and operators know what changed.

**Requirements:** R7, R42.

**Dependencies:** U9.

**Files:** `scripts/record-run.ts` (new), `test/integration/harness.ts`, `test/integration/README.md`, `README.md`, `docs/ROADMAP.md`, `docs/release-notes/` (one new note from `_template.md`), `roles.yaml` (header comment), `CLAUDE.md`, `test/fixtures/` (three new histories of the new path), `test/workflows/replay.test.ts`; in `threadbase-agent-types`: `fixtures/build-feature-run.json` (new).

**Approach:** record the progress events of a scripted run in which `review` rejects once, `tests` rejects once and a sign-off is answered, through the integration rig, and publish the file in the types package (KTD24). The README sections "How a session runs", "Roles", "Layout", "Configuration" and "Ending orphaned sessions" change. With U4's `scripts/record-history.ts`, also record three Temporal histories of the new path: a run with a send-back and an answered decision, a stopped run, and a session workflow that carries a definition. They join the replay test. From the release of this phase on, a change to `src/engine/flow.ts`, `src/threadbase/flow-run.ts` or the session workflow that alters the commands a workflow issues goes behind `patched()` or an input field, because runs of the released code may be open on a worker. The release note states the worker-first deploy rule and the rollback rule (KTD25) and the retention command with 30 days recommended (KTD23).

**Test scenarios:**

- The recorded file contains every event of the run in order, and each event passes the 1.2.0 event type.
- Re-running the script on unchanged code produces the same events apart from ids and times.
- The three histories of the new path replay against the current code, beside the eight from U4.

**Verification:** the fixture's types-package release is out before U17 and U23 start.

### Phase 3: Streamer (`threadbase-streamer`)

### U11. Start with a flow, `agent_runs`, retry key

**Goal:** a start that names a flow creates a multi-agent session bound to it, once per retry key.

**Requirements:** R19, R20, R38, R52, F1.

**Dependencies:** U3.

**Files:** `src/schemas/start-session.schema.ts` (new), `src/agent/handle-start-agent-session.ts`, `src/agent/handle-send-agent-input.ts`, `src/agent/handle-end-agent-session.ts`, `src/agent/agent-client.ts`, `src/agent/agent-config.ts`, `src/api/handlers/sessions.handlers.ts`, `src/db/runtime-migrations/012_create_agent_runs.sql` (new), `src/db/repositories/agent-runs.repository.ts` (new), `src/types.ts`, `docs/multi-agent-mode.md`, `__tests__/agent/handle-start-agent-session.test.ts`, `__tests__/agent/agent-runs-repository.test.ts` (new), `__tests__/agent/agent-client.test.ts`.

**Approach:** follow KTD13 and KTD14. The three process-wide `agentConfig.enabled` branches in `sessions.handlers.ts` become per-request and per-session. U12 adds the worker-proof check to this handler. The first `message`, when present, is sent with the start.

**Patterns to follow:** `src/db/repositories/recent-dirs.repository.ts`; zod schemas under `src/schemas/`.

**Test scenarios:**

- A body with `flow: "build-feature"` starts the session workflow with that flow and stores a row; a body with no `flow` starts a terminal session even with `MULTI_AGENT_FLOW` on.
- A body with `flow` while `MULTI_AGENT_FLOW` is off is refused with a code.
- The same `idempotencyKey` and body sent twice returns the first session and starts one workflow; the same key with another body is refused with a conflict code.
- An unknown body key returns 400 `INVALID_BODY`, as today.
- When the orchestrator is unreachable the answer is 503 `TEMPORAL_UNAVAILABLE` and no session remains in the store.
- A start with `message` delivers the message as the first run.

**Verification:** a terminal session and a multi-agent session run side by side on one streamer.

### U12. Catalogue route, info flag, worker proof

**Goal:** clients can list flows, and learn whether this streamer can run them.

**Requirements:** R22, R27, R52.

**Dependencies:** U11.

**Files:** `src/api/routes/flows.routes.ts` (new), `src/api/app.ts`, `src/api/routes/misc.routes.ts`, `src/agent/agent-client.ts`, `src/agent/handle-start-agent-session.ts`, `src/agent/errors.ts`, `src/services/security/capabilities.ts`, `contracts/shared.schema.json`, `docs/api-reference.md`, `__tests__/agent/flows-route.test.ts` (new), `__tests__/agent/handle-start-agent-session.test.ts`, `__tests__/capabilities.test.ts`, `__tests__/contracts/shared-contracts.test.ts`.

**Approach:** follow KTD15. `ROUTE_CAPABILITIES` gains `/api/flows` under `history:read`, or the capabilities test fails. The info field is written only while `MULTI_AGENT_FLOW` is on, as `handoff` is written conditionally, and it is `false` until a catalogue read succeeds. The start handler from U11 reads the catalogue before it writes a row for a flow other than `default`: a failed read refuses the start and sets the flag back to `false`, and a name the catalogue does not list is refused with 400. `default` starts without a read. Run `npm run update-schema` for the contract.

**Patterns to follow:** `src/api/routes/recent-dirs.routes.ts`; the `handoff` block in `misc.routes.ts`.

**Test scenarios:**

- Covers AE25. With `MULTI_AGENT_FLOW` on, `GET /api/info` has `flows: false` before any catalogue read succeeds and `flows: true` after one; with `MULTI_AGENT_FLOW` off it has no `flows` field.
- `GET /api/flows` returns flows with steps and roles with `mayAsk`.
- With no worker, `GET /api/flows` answers 503 with a code within the time limit.
- A worker released before this work does not know the catalogue workflow: the route answers 503 and the info flag stays `false`.
- Covers AE25. With no worker, or only a worker released before this work, a start with `flow: "build-feature"` is refused with the reason and writes no row, and a start with `flow: "default"` succeeds.
- A start naming a flow the catalogue does not list answers 400 with a code, writes no row and starts no workflow.
- After one successful read, a start with `flow: "build-feature"` whose catalogue read fails is refused, and `GET /api/info` reports `flows: false` again.

**Verification:** the route appears in `docs/api-reference.md` and the contract test passes.

### U13. Progress relay, endings, notification

**Goal:** step data reaches every client unchanged, and a card that needs the person notifies them.

**Requirements:** R21, R35, and the streamer's part of R37.

**Dependencies:** U11.

**Files:** `src/api/routes/progress.routes.ts`, `src/server-wiring.ts`, `src/session-store.ts`, `src/types.ts`, `src/services/push/waitingInputNotifier.ts`, `src/services/push/notificationCopy.ts`, `__tests__/agent/progress-route.test.ts`, `__tests__/agent/multi-agent-current-turn.test.ts`, `__tests__/agent/multi-agent-readback.test.ts`.

**Approach:** follow KTD16. `stageToRole` gives way to the role the event carries, with today's mapping as the fallback when it carries none. The session keeps the latest `flow`, `step` and `ending`, and writes the ending to `agent_runs`. A decision's notification uses fixed, localized copy, as `notificationCopy.ts` requires today: it carries no question, option label, flow name or step label.

**Test scenarios:**

- An event with `flow` and `step` is broadcast with both fields in each of the four frames, and a client that subscribes while a card is open receives the card with them.
- An event without them, from a worker released before this work, is broadcast exactly as today.
- An event whose `step.kind` the streamer has never seen is forwarded unchanged.
- A final event with `ending: 'stopped'` releases the turn lock and stores `stopped` on the row.
- A decision card sends one needs-you notification; a duplicate event sends none.
- The notification's title and body contain none of the card's question, its option labels, the flow's name or the step's label.

**Verification:** the streamer's source names no step id and no kind.

### U14. Stop

**Goal:** the person can stop a run without ending the session.

**Requirements:** R24, R44, R48, F5.

**Dependencies:** U13.

**Files:** `src/api/handlers/sessions.handlers.ts`, `src/agent/handle-stop-agent-run.ts` (new), `src/agent/agent-client.ts`, `src/agent/signoff-prompt.ts`, `docs/multi-agent-mode.md`, `docs/api-reference.md`, `__tests__/agent/handle-stop-agent-run.test.ts` (new), `__tests__/agent/agent-gate-answer.test.ts`.

**Approach:** `POST /api/sessions/:id/cancel` answers 400 for a multi-agent session today. Give `handleCancel` an agent arm when `session.currentTurnId !== undefined`. It sends the stop signal to the session workflow with the turn id (KTD9) and closes the open card through `closeGate` only after Temporal accepts the signal (KTD18), so a stop that fails leaves the card answerable. When the run has sent no event yet, the streamer also ends the run itself: it stores `stopped`, releases the turn lock and broadcasts the final frame, so the message box opens whether or not a worker is running (AE25), and it drops and logs any later event for that turn. When the run's events carry no `flow`, the worker was released before this work and cannot stop a run: the route answers 409 with a code and leaves the card open. `/stop` keeps ending the session.

**Patterns to follow:** the idempotent shape of `handle-end-agent-session.ts`.

**Test scenarios:**

- Covers AE16. A cancel while a card is open sends the stop signal to the session workflow with the turn id, then closes the card, and a later answer to that card gets 409 `gate_closed`.
- When Temporal does not accept the signal, the route answers 503, the card stays open and an answer to it still reaches the run.
- Covers AE25. A cancel for a run that has sent no event stores `stopped`, releases the turn lock and broadcasts the final frame; a later event for that turn is dropped and logged, and the session accepts the next message.
- A cancel for a run whose events carry no `flow` answers 409 with a code, sends no signal and leaves the card open.
- A cancel with no run in progress answers success and sends nothing.
- A cancel on a terminal session still sends the interrupt, as today.
- Two cancels in a row send one signal's worth of effect and both answer success.

**Verification:** after a stop the session accepts the next message.

### U15. Run-state read, restart recovery, not-finished list, rerun

**Goal:** the app can rebuild a run's screen at any time, and start a run from a stopped one.

**Requirements:** R23, R42, R45, R46, R53, F6.

**Dependencies:** U12, U14.

**Files:** `src/api/routes/sessions.routes.ts`, `src/agent/handle-run-state.ts` (new), `src/agent/handle-send-agent-input.ts`, `src/agent/agent-client.ts`, `src/agent/conversation-writer.ts`, `src/session-registry-boot.ts`, `src/api/routes/flows.routes.ts`, `docs/api-reference.md`, `__tests__/agent/handle-run-state.test.ts` (new), `__tests__/agent/handle-send-agent-input.test.ts`, `__tests__/agent/agent-restart-recovery.test.ts` (new).

**Approach:** add `GET /api/sessions/:id/run` (the latest run's state from `runState`) and `GET /api/sessions/:id/run/attempts/:step/:attempt` (one attempt's output), both under the existing `history:read` class for session routes. On boot, re-register each `agent_runs` session before the progress route accepts posts, because the worker's sender treats a 404 for an unknown session as final, and read its run state again (KTD14). The row holds the latest run's turn id, so the read knows which run to ask about with no worker running. One function brings a session in line with a run state: it registers the open card, sets or releases the turn lock and updates the row. It runs at boot, again with backoff when the boot read fails, and after every successful read of the run route, so a streamer that started while the orchestrator was unreachable recovers when the orchestrator returns, and one lost final event is corrected by the next read. When the orchestrator is unreachable or the run is past retention, the route returns the stored status marked stale. The input body gains an optional `rerun` of `start` or `continue` with the id of the run it refers to, forwarded in the `userInput` signal, and the conversation file records the button's label as the person's line (KTD12). A query parameter on the session list returns a folder's sessions whose row's ending is not `finished`. The conversation read that "Resume" uses returns the flow name and version of that conversation's latest `agent_runs` row, which the picker preselects (R53).

**Test scenarios:**

- Covers AE7. After a restart with a run waiting on a decision, the session is back in the store, the open card is registered, and an answer reaches the run.
- Covers AE17. The run route returns the attempt records, and the attempt route returns one output.
- Covers AE15. A run past retention returns the stored ending with a marker that the step list is no longer available.
- Covers AE19. An input with `rerun: "continue"`, the run's id and no text sends the signal with the choice and the id and writes the label to the conversation.
- Covers AE26. The not-finished list for a folder returns the session whose run stopped and omits the one whose run finished.
- Covers AE26. The read for a conversation that last ran `fix-website` returns that flow's name and version; a conversation with no row returns none.
- The streamer boots while the orchestrator is unreachable with a run waiting on a decision: the session is registered at once, a progress post for it is accepted, and once the orchestrator answers, the open card is registered and an answer reaches the run.
- A run whose final event was lost shows as running until the next read of the run route, which stores the ending and releases the turn lock.

**Verification:** killing and restarting the streamer mid-run loses no card.

### U16. Decision answers with text

**Goal:** an option can carry a note, end to end.

**Requirements:** R6, R13, F3.

**Dependencies:** U13.

**Files:** `src/schemas/prompt.schema.ts`, `src/services/prompts/promptRegistry.ts`, `src/agent/signoff-prompt.ts`, `src/api/routes/sessions.routes.ts`, `__tests__/prompt-schema.test.ts`, `__tests__/prompt-answer-route.test.ts`, `__tests__/agent/agent-signoff-prompts.test.ts`, `__tests__/push-gate-answers.test.ts`.

**Approach:** follow KTD17 for decisions. An option accepts a note exactly when its action tries again (KTD17). The card's event marks those options; the prompt draft carries that, and the adapter forwards `text` beside `optionIndex`.

**Test scenarios:**

- Covers AE10. "Request changes" with the note "shorter" reaches the orchestrator as that option's index and the text.
- An option with text on a question that allows no note is rejected, as today.
- On one card, text with "Request changes" is accepted and text with "Approve" or "Stop" is rejected.
- Text alone on a decision is rejected (R6).
- An answer from a notification action, which carries no text, still works.

**Verification:** terminal-session prompts validate exactly as before.

### U17. Replay of the recorded run, documents

**Goal:** the streamer proves it relays the recorded run faithfully.

**Requirements:** R7, R21.

**Dependencies:** U10, U15, U16.

**Files:** `__tests__/agent/recorded-run.test.ts` (new), `package.json` (types 1.2.x), `docs/multi-agent-mode.md`, `docs/compatibility/tb-mobile.md`, `CLAUDE.md`, `AGENTS.md`.

**Approach:** post each event of `fixtures/build-feature-run.json` to the progress route and compare the frames a subscribed client receives with the events (KTD24). The documents state what `MULTI_AGENT_FLOW` now means (KTD13) and the release order (KTD25).

**Test scenarios:**

- Every recorded event produces a frame whose `flow` and `step` equal the event's.
- A client that subscribes halfway and reads the run route ends with the same attempt list as one subscribed from the start.

**Verification:** the test fails if any of the five forwarding places drops `step`.

### Phase 4: App (`threadbase-mobile`)

### U18. Shared types and API client

**Goal:** the app reads frames and calls routes through the shared types.

**Requirements:** R33.

**Dependencies:** U3.

**Files:** `package.json`, `package-lock.json`, `ios/Podfile.lock`, `types/api.ts`, `services/api-client.ts`, `services/ws-client.ts`, `__tests__/unit/services/ws-client.test.ts`.

**Approach:** add `@threadbase-sh/agent-types` 1.2.x and replace the hand-written stage and event copies in `types/api.ts` with imports. Add client functions for the flows list, the run state, one attempt's output, stopping a run through the cancel route (`POST /api/sessions/:id/cancel`, never `/stop`, which ends the session), and the start body's `flow`, `message` and `idempotencyKey`. Add the optional boolean `flows` to the server-info type. A dependency change needs `bundle exec pod install` and the three files committed together, per `CLAUDE.md`.

**Test scenarios:**

- A frame with `flow` and `step` is delivered to subscribers with both fields typed.
- A frame of an unknown type is dropped, as today.
- A frame without `flow` or `step` is delivered unchanged.

**Verification:** `types/api.ts` holds no second definition of a stage or a progress event, and the `Native deps` check passes.

### U19. Flow picker, shortcuts, not-finished list

**Goal:** the person chooses a flow whenever they start a multi-agent session.

**Requirements:** R28, R38, R52, R53, F1.

**Dependencies:** U18.

**Files:** `components/browse/FlowPicker.tsx` (new), `components/browse/FlowPicker.stories.tsx` (new), `hooks/useFlows.ts` (new), `app/browse.tsx`, `app/session/new.tsx`, `app/conversation/[id].tsx`, `components/browse/RecentDirsModal.tsx`, `hooks/useBrowse.ts`, `locales/<lang>/common.json` for en, he, ar and ru, `__tests__/unit/components/browse/FlowPicker.test.tsx` (new), `__tests__/e2e/session-new-start.test.tsx`, `__tests__/e2e/browse-provider-flow.test.tsx`.

**Approach:** follow KTD20. `handleStartFromRecent` in `app/browse.tsx` skips added steps today, so the picker is wired into it explicitly. "Resume" on a Recent folder opens the folder's not-finished list from the streamer; picking a session opens it. "Resume" on a conversation preselects the flow that the conversation's read returns (U15). `useStartSession` has `retry: false`, and the key is made where the start is triggered so a manual retry reuses it.

**Patterns to follow:** `components/browse/ProviderSelector.tsx`.

**Test scenarios:**

- With the setting on and `serverInfo.flows` true, choosing a project shows the picker with each flow's name, description and step count and `default` selected.
- With `serverInfo.flows` absent, or the setting off, no picker shows and the start body has no `flow`.
- Covers AE25. With `serverInfo.flows` false, or a flows list that is empty or fails to load, the picker says so, offers `default` alone, and the start body has `flow: "default"`.
- The not-finished list shows a loading row, a line when the folder has none, and a line with a retry when it fails to load.
- Covers AE26. "Resume" on a conversation that last ran `fix-website` shows the picker with `fix-website` selected; a tap on a Recent folder shows the picker; "Resume" on that folder lists its not-finished sessions.
- Two taps on start, and a retry after a network error, send the same `idempotencyKey`.
- Flow names and descriptions render as plain text in a right-to-left language without mirroring Latin names.

**Verification:** every path that starts a multi-agent session passes through the picker.

### U20. Run view, attempt cards, attempt screen

**Goal:** a run of any flow shows its steps and one card per attempt, and comes back complete after the app was away.

**Requirements:** R29, R30, R35, R45, F2, F6.

**Dependencies:** U18.

**Files:** `components/conversation/MultiAgentConversationView.tsx`, `components/conversation/RunStepStrip.tsx` (new), `components/conversation/AttemptCard.tsx` (new), stories for both (new), `app/session/attempt.tsx` (new), `hooks/useRunState.ts` (new), `lib/stepLabel.ts` (new), `locales/<lang>/conversation.json`, `__tests__/unit/components/conversation/MultiAgentConversationView.test.tsx`, `__tests__/unit/lib/stepLabel.test.ts` (new).

**Approach:** follow KTD19 and KTD11. The view reads the run state when it mounts and on every reconnect and treats it as the truth over frames it has seen. The `stageLabel` switch stays as the fallback for a run that carries no `step`. Issue #1737, where a card disappears after a reload and the message box stays locked, is fixed by the same run-state read.

**Patterns to follow:** `components/ui/Card.tsx`; the resync block already in `MultiAgentConversationView.tsx`.

**Test scenarios:**

- Covers AE17. Run state with three `dev` attempts renders three cards, the second and third saying "sent back by" the checking step's label with its notes; tapping the second opens the attempt screen with that output.
- Covers AE9. A step with Hebrew and English labels shows Hebrew when the app is in Hebrew, English when it is in Russian, and the id when it has no label; a step of an unknown kind shows a generic row.
- Covers AE8. A run whose frames carry no `step` renders with the existing stage labels.
- Covers AE7. The view mounted while a decision is open shows the step strip and the open card.
- Frames that arrive before the run-state read finishes are not shown twice.
- An attempt whose output can no longer be read shows a line saying so.

**Verification:** the view's source names no step id, and the plural strings pass `__tests__/i18n-plural-forms.test.ts`.

### U21. Stop, endings, rerun buttons, waiting for the worker

**Goal:** the person can stop a run, sees how it ended, and can start the next run from the stopped one.

**Requirements:** R32, R37, R44, R46, R52, F5.

**Dependencies:** U20.

**Files:** `components/conversation/MultiAgentConversationView.tsx`, `components/conversation/RunEndedRow.tsx` (new, with a story), `hooks/useSessionActions.ts`, `app/session/[id].tsx`, `locales/<lang>/conversation.json`, `__tests__/unit/components/conversation/MultiAgentConversationView.test.tsx`, `__tests__/integration/components/SessionScreen.multiAgent.test.tsx`.

**Approach:** the header's `session-stop-button` sends Esc, which is wrong for a multi-agent session, so on these sessions it calls the cancel route (`POST /api/sessions/:id/cancel`), and never `/stop`, which ends the session. A stop the streamer refuses shows the reason and leaves the screen as it was. The ended row shows finished, stopped, or failed with the step and the reason, the overruled checks (R50), and for a stopped or failed run the two buttons, which send the `rerun` choice (U15). A run with no event yet shows "waiting for the worker". A stale run state shows the last known state and says it may be out of date.

**Test scenarios:**

- Covers AE16. Stop while a card is open removes the card, shows "stopped" and enables the message box.
- Covers AE19. A stopped run past its first step shows both buttons with the step's label; tapping "Continue from" sends `rerun: "continue"` with that run's id and no text.
- A run stopped at its first step, and a finished run, show no buttons.
- Covers AE25. A run with no frame yet shows "waiting for the worker" and a stop button that calls the cancel route; after the tap the session is still open and the message box sends a new message.
- A stop refused with 409 shows the reason, and the open card stays answerable.
- A failed run shows the failing step and the reason.
- A stop tapped twice sends one request while the first is in flight.

**Verification:** the message box is disabled exactly while a run is in progress.

### U22. Decision card with optional text

**Goal:** the person can add a note to an option, and "what now?" reads clearly.

**Requirements:** R6, R31, R46, R50, F3.

**Dependencies:** U20.

**Files:** `components/terminal/QuestionCard.tsx`, `hooks/useQuestionAnswer.ts`, `hooks/useSessionActions.ts`, `utils/mapPermissionToBlock.ts`, `types/api.ts`, `locales/<lang>/conversation.json`, `__tests__/unit/components/terminal/QuestionCard.test.tsx`, `__tests__/unit/hooks/useQuestionAnswer.test.tsx`, `__tests__/unit/hooks/useSessionActions.answerPermission.test.tsx`.

**Approach:** an option the card marks as accepting a note, which is every option that tries again (KTD17), opens a text field before it is sent, and the answer carries the option and the text (KTD17). `answerPermission` gains optional `text`. The where-to-start card (R46) and "what now?" (R50) arrive as ordinary decisions and need no layout of their own beyond their prompt.

**Test scenarios:**

- Covers AE10. Tapping "Request changes" opens the note field; sending "shorter" posts the option and the text.
- An option that accepts no note sends at once, as today.
- A note left empty sends the option alone.
- Covers AE22. A second "what now?" in one run renders as a new card.
- A card closed by the server while the note field is open closes the field and shows no error (R48).

**Verification:** terminal-session question cards behave exactly as before.

### U23. Replay of the recorded run, mock server, stories, design record

**Goal:** the app proves it renders the recorded run, and its test server can drive the new screens.

**Requirements:** R7.

**Dependencies:** U10, U19, U21, U22.

**Files:** `__tests__/unit/components/conversation/RecordedRun.test.tsx` (new), `e2e/mock-server.js`, `e2e/multi_agent_flow_run.yaml` (new), `package.json` (the `test:e2e:mock` list), `docs/design/multi-flow-runs.md` (new), `CONTEXT.md`.

**Approach:** feed the fixture's events through the test's fake socket `emit` and assert the cards (KTD24). The mock server gains `POST /api/sessions/start`, `/stop`, `/cancel` for a run, `GET /api/flows`, the info flag and the run routes. The design record follows `docs/design/subagent-board.md`, and `CONTEXT.md` gains flow, run, step and attempt.

**Test scenarios:**

- Replaying the fixture ends with the attempt cards, the answered decision and "finished" that the recording contains.
- The Maestro flow starts a `build-feature` run on the mock server, answers a decision and stops a second run.

**Verification:** the Maestro flow uses no `hideKeyboard`, per the repository's iOS 26 rule.

### Phase 5: Agent questions

### U24. Agent questions (`threadbase-multi-agent-orchestration`)

**Goal:** a role allowed to ask can end a step with a question and resume with the answer.

**Requirements:** R16, R43, R47, R54, R7, F3.

**Dependencies:** U10.

**Files:** `src/activities/agents.ts`, `src/runtimes/agent-sdk.ts`, `src/engine/flow.ts`, `src/threadbase/flow-run.ts`, `src/threadbase/flow.ts`, `scripts/record-run.ts`, `test/engine/flow.test.ts`, `test/threadbase/question.test.ts` (new); in `threadbase-agent-types`: `fixtures/build-feature-run.json`.

**Approach:** an agent step whose role may ask returns either a result or a question with suggested answers, through a structured output like `VERDICT_SCHEMA`. `runRole` never passes `resume` today; it now does, with the session id of the asking attempt. The question opens as a card with a "Stop the run" option, waits 24 hours as R16 states, and its pair is stored for the run (KTD6). A checking step never opens a question (R43). The recorded run is made again with one question. Runs of the code released in phase 2 may be open on a worker, so each change here to the commands a workflow issues goes behind `patched()` or an input field (U10).

**Test scenarios:**

- Covers AE4. `dev` ends with "Which database?"; the answer resumes the same session, the step finishes, and the attempt number is unchanged.
- Covers AE20. The question's card carries the suggested answers and "Stop the run"; that option ends the run as stopped.
- Covers AE27. After the answer, a send-back gives `dev` attempt 2 the pair, and `tests` receives it too.
- A role without `mayAsk` that returns a question has it treated as its result.
- A checking step run by a role that may ask returns a verdict and opens no card.
- An unanswered question follows R16 after 24 hours.
- A text-only answer is accepted for a question and rejected for a decision (R6).
- The eight histories from U4 and the three from U10 still replay.

**Verification:** the types release that carries the re-recorded fixture is out before U25 and U26 start.

### U25. Question prompts (`threadbase-streamer`)

**Goal:** an agent's question reaches every app build in a form it can answer.

**Requirements:** R6, R16, R35, R47, F3.

**Dependencies:** U17, U24.

**Files:** `src/agent/signoff-prompt.ts`, `src/api/routes/progress.routes.ts`, `src/services/push/waitingInputNotifier.ts`, `src/services/push/notificationCopy.ts`, `__tests__/agent/agent-question-prompts.test.ts` (new), `__tests__/push-gate-answers.test.ts`, `__tests__/agent/recorded-run.test.ts`, `package.json` (the types release with the re-recorded run).

**Approach:** follow KTD17. The push notification for a question carries no Allow and Deny actions, because its answer may be text. Its copy is fixed and localized and carries neither the question nor a suggested answer, as `notificationCopy.ts` requires today.

**Test scenarios:**

- A question registers a prompt with `intent: "question"` and `allowOther: true`, and a text answer reaches the orchestrator as text.
- The legacy `permission` frame of a question lists the suggested answers and "Stop"; a question with no suggestions lists "Stop" alone.
- A build released before this work that taps "Stop" on that frame stops the run.
- The question's notification has no action buttons, and its title and body contain neither the question nor a suggested answer.

**Verification:** the recorded-run test passes with the re-recorded fixture.

### U26. Question card (`threadbase-mobile`)

**Goal:** the person answers an agent's question with a suggestion or their own words, or stops the run.

**Requirements:** R31, R47, F3.

**Dependencies:** U23, U25.

**Files:** `components/terminal/QuestionCard.tsx`, `components/conversation/MultiAgentConversationView.tsx`, `hooks/useActiveQuestion.ts`, `utils/mapPromptToBlock.ts`, `locales/<lang>/conversation.json`, `__tests__/unit/components/terminal/QuestionCard.test.tsx`, `__tests__/integration/components/QuestionCardTerminalRows.test.tsx`, `__tests__/unit/components/conversation/RecordedRun.test.tsx`, `e2e/mock-server.js`, `package.json`, `package-lock.json` and `ios/Podfile.lock` (the types release with the re-recorded run).

**Approach:** the multi-agent view passes `ignorePromptContract: true` today, so it never shows the typed-answer row. It stops ignoring the contract. `offerTerminalRows` shows "Type something." only when both the other-answer and the chat handlers exist, so the card gains a way to show the first without the second. The card's cancel slot reads "Stop the run" and calls the cancel route, as the header's stop button does (U21).

**Test scenarios:**

- Covers AE20. A question with two suggestions shows both, "Type something." and "Stop the run", and no "Chat about this".
- Covers AE4. A typed answer is sent as text with the question's id.
- A question with no suggestions shows "Type something." and "Stop the run".
- A terminal session's question card still shows "Chat about this".
- Replaying the re-recorded fixture shows the question card and then its answer.

**Verification:** the Maestro flows `e2e/question_terminal_rows.yaml` and `e2e/question_card_lifecycle.yaml` still pass.

### Phase 6: Submitted definitions and MCP

### U27. Submitted definitions (`threadbase-streamer`)

**Goal:** a session can start from a definition sent with the start.

**Requirements:** R26, R41, R3.

**Dependencies:** U12, U17.

**Files:** `src/schemas/start-session.schema.ts`, `src/agent/handle-start-agent-session.ts`, `src/agent/errors.ts`, `docs/api-reference.md`, `__tests__/agent/handle-start-agent-session.test.ts`.

**Approach:** the handler reads the catalogue as U12 does for a named flow, and a failed read refuses the start. It validates a `definition` with the types package's validator, using the role names from that read (KTD15) and the `submitted` flag (KTD4), before it writes a row or calls Temporal. The orchestrator validates again at session start (R9).

**Test scenarios:**

- Covers AE5. A definition naming a missing role, or carrying a tools field, is refused with 400 `INVALID_FLOW_DEFINITION` and the full fault list, and no workflow starts.
- A valid definition starts a session whose row stores the definition's name.
- A body with both `flow` and `definition` is refused.
- A definition with `timeout` is refused with `NOT_ALLOWED_WHEN_SUBMITTED`.
- A rejected definition binds no retry key: the same key with a corrected definition starts.
- With no worker, or only a worker released before this work, a start carrying a definition is refused with the worker-proof code and writes no row.

**Verification:** the streamer and the orchestrator return the same faults for the same definition.

### U28. Start requests and paired-device approval (`threadbase-streamer`)

**Goal:** a start asked for by an agent waits for the person's approval on a paired phone.

**Requirements:** R25, R27, R36, R38, R39, F4.

**Dependencies:** U27.

**Files:** `src/api/routes/run-requests.routes.ts` (new), `src/api/app.ts`, `src/db/repositories/agent-runs.repository.ts`, `src/services/security/capabilities.ts`, `src/api/routes/ws.routes.ts`, `src/services/push/notificationCopy.ts`, `contracts/shared.schema.json`, `docs/api-reference.md`, `__tests__/agent/run-requests.test.ts` (new), `__tests__/capabilities.test.ts`.

**Approach:** follow KTD21. Routes: create a request, read one, list the pending ones, and answer one. In `requiredCapability()` the reads need `history:read` and the create and the answer need `session:control`, the split `/api/saved-items` has today (R27). The create route passes the session-start rate limit, `checkSessionStartRateLimit`, before it writes a row, because only the start handler calls that limit today and each request reaches the phone as a notification. The answer route is Hono-native so it can read the principal. It refuses a `legacy` principal, which is what the shared key and loopback without auth resolve to, and a device that lacks `session:control`. The read returns each step's kind, role and instructions, since the approval shows the roles (R25). A pending request is broadcast to the app and sends a notification whose copy is fixed and localized: it carries no project path, flow name, first message or instructions. Approval starts the session exactly as U11 does, and a start the handler refuses, such as a failed catalogue read (U12), reports `failed_to_start`.

**Test scenarios:**

- Covers AE6. A refused request reports `refused`, one left for 30 minutes reports `expired`, and neither starts a workflow.
- An approval from a `device` principal starts the session and the request reports `started` with the session id.
- Covers AE13. An approval from the shared key is refused with 403, whatever capabilities the key holds, and the request stays `awaiting_approval`; a later approval from a paired device starts the session.
- Covers AE14. A request made from a submitted definition returns each step's kind, role and instructions in full when the app reads it, and after approval the step's role receives them together with its own.
- A create past the session-start rate limit answers 429 and leaves no row, no broadcast and no notification.
- An answer from a device that holds only `history:read` is refused with 403 `MISSING_CAPABILITY`, and the request stays `awaiting_approval`.
- The request's notification contains none of the project path, the flow's name, the first message or a step's instructions.
- Covers AE12. The same key and body sent twice returns one pending request and one broadcast to the app; after approval the same key returns the started session; the same key with a different first message is refused; the same key after `refused` returns `refused`.
- A start that fails after approval reports `failed_to_start` with a code and a reason.
- Pending requests survive a streamer restart with their expiry.

**Verification:** no route other than the answer route can move a request out of `awaiting_approval`, apart from expiry.

### U29. MCP tools (`threadbase-streamer`)

**Goal:** an agent can list flows, ask for a run and read it.

**Requirements:** R25, R26, R27, R41, F4.

**Dependencies:** U28.

**Files:** `cli/mcp/list-flows.ts` (new), `cli/mcp/start-run.ts` (new), `cli/mcp/get-run.ts` (new), `cli/mcp/index.ts`, `cli/mcp/client.ts`, `docs/agents/tooling.md`, `__tests__/mcp-client.test.ts`, `__tests__/e2e/mcp-e2e.test.ts`.

**Approach:** follow KTD22 and the tool sketch. `get_run` takes exactly one of `requestId` and `sessionId`; by session id it reports the latest run and names it. An expected state, such as `awaiting_approval`, is a normal result and not an error.

**Patterns to follow:** one kebab-case file per tool exporting `<name>Tools`, as `cli/mcp/list-sessions.ts` does.

**Test scenarios:**

- The server lists seven tools in a fixed order, and only `start_run` lacks the read-only hint. The e2e test pins four tools today and changes with this unit.
- Covers AE5. `start_run` with an invalid definition returns the fault list as a one-line error result.
- Covers AE6. `get_run` on a refused request returns `refused` as a normal result.
- `get_run` with both ids, or neither, returns an error result.
- `get_run` while the orchestrator is unreachable returns the stored status marked stale.
- No tool answers a start approval (R39).

**Verification:** the tools reach the streamer over loopback only, and no secret appears in a result.

### U30. Approval card (`threadbase-mobile`)

**Goal:** the person approves or refuses a requested start on the phone.

**Requirements:** R36, R39, F4.

**Dependencies:** U23, U28.

**Files:** `components/sessions/now/StartApprovalCard.tsx` (new, with a story), `hooks/useRunRequests.ts` (new), `services/api-client.ts`, `services/push.ts`, `app/_layout.tsx`, `locales/<lang>/common.json`, `e2e/mock-server.js`, `__tests__/unit/components/sessions/StartApprovalCard.test.tsx` (new), `__tests__/unit/services/push.test.ts`.

**Approach:** the card shows the project, the flow's name and step count, the first message and the expiry (KTD21). For a submitted definition it also lists each step with its role and its instructions in full, since the person approves text an agent wrote (R25, R40). `selectCredential(server).kind === 'shared'` tells a shared-key sign-in, in which case both buttons are disabled and a line says the phone must be paired. The notification for a request carries no session id, so `sessionRouteFromNotificationData` gains a route to the card.

**Patterns to follow:** `components/sessions/now/LiveCard.tsx`.

**Test scenarios:**

- Two pending requests show oldest first.
- Covers AE14. A request made from a submitted definition shows each step's role beside its label and its instructions in full, scrollable when they pass one screen.
- Approve calls the answer route and the card is replaced by the started session; refuse removes the card.
- With a shared-key sign-in both buttons are disabled and the pairing line shows.
- A request that expires while on screen disappears.
- Tapping the request's notification opens the card.

**Verification:** an approval is sent only with the device identity.

---

## Verification Contract

Each repository's checks run from that repository's worktree and must pass before its unit is done.

- `threadbase-agent-types`: `npm test` and `npm run build`.
- `threadbase-multi-agent-orchestration`: `npm run typecheck` and `npm test`. The test run includes the replay of all recorded histories (U4, U10) and the `default` comparison (U7).
- `threadbase-streamer`: `npm run lint && npm test`, and `npm run update-schema` with no resulting diff after a contract change. The MCP e2e test runs only against a build.
- `threadbase-mobile`: `npm run lint`, `npm run typecheck`, `npm run test:ci` and `npm run test:scripts`, and the `test:e2e:mock` Maestro list for U23 and U26.

Report real pass and fail counts.
A check that fails intermittently is rerun once unchanged and reported as flaky with the test's name.
For the validator (U2) and the loop (U6), break each non-trivial changed line once and confirm a test fails.

Across repositories, one manual pass per phase on a real phone and a local stack:

- After phase 4: start `build-feature` from the phone, let a check send the work back, answer a decision with a note, close and reopen the app mid-run, stop the run, and continue from the stopped step. Then add `fix-website.yaml` to the worker host's flows directory and start it from the phone with nothing built, released or restarted in between (Success Criterion 1). Then start `default` from the new build, and follow that run and answer its card from an app build released before this work, which cannot start a multi-agent session on the new streamer (KTD25).
- After phase 5: answer an agent's question with a typed answer, and stop a run from a question card.
- After phase 6: call `start_run` from an MCP client with a definition that none of the four components has seen, approve it on a paired phone, read it with `get_run`, and confirm a shared-key sign-in cannot approve.

---

## Definition of Done

- Every requirement from R1 to R55 is covered by a passing test that its unit names, and AE1 to AE28 each have a test scenario.
- `default` emits the same events as today's pipeline, shown by the comparison test, with the two intended differences in R34 and R49.
- Every history recorded from today's code still replays, and so does every history U10 recorded from the new run workflow.
- The recorded `build-feature` run replays in the orchestrator, the streamer and the app.
- An app build released before this work shows a run of any flow and can answer every card it is shown.
- Each repository's checks in the Verification Contract pass, and the three manual passes are done.
- Each repository's documents, release note and API reference state the new behaviour, and the streamer's contract file is regenerated.
- Releases went out in the order in KTD25.
- Cleanup: no scratch recording, debug logging or unused export is left behind, each merged branch's worktree is removed with `git worktree remove`, and the frozen loop stays in place as Deferred to Follow-Up Work states.
