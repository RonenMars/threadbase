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

### Summary

Replace the single pipeline written into `threadbase-multi-agent-orchestration`, `threadbase-streamer` and `threadbase-mobile` with flow definitions: ordered steps in which a checking step can send the work back to an earlier step.
Today's pipeline becomes the definition named `default`.
The phone starts a run of any flow, shows its steps, answers its decisions and its agents' questions, and can stop it.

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
- R11. Each step receives the latest output of every earlier agent step, each named by its step id, along with the original request and the session's history. A checker's notes travel only with a send-back (R13).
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

### Success Criteria

- With the orchestrator, the streamer and the app already built and installed, a flow that none of them has seen runs from the phone and through `start_run`: one added as a file with its own roles and step names, and one submitted at start. No repository changes, and nothing is built or released, between adding the flow and running it.
- That holds for a new flow, role, step name, label, instruction, decision question and any order of the three step kinds. A new step kind, a new action for a decision or a new kind of card in the app still needs a release of the repositories it touches.
- In those runs, one decision and one agent question are answered from the phone, and one run is stopped.
- The flows that prove these criteria use roles that only write text. A flow that edits code and runs tests on a real project is not a criterion of this work.
- `default` runs on the same builds, and an app build released before this work still shows both flows.
- The replay of the recorded run (R7) passes in all three repositories.

### Delivery Order

Each stage leaves `default` working (R34).

1. Shared types 1.2.0: definition types with step instructions, the validator and its list of faults, event fields (R1 to R6, R40, R41).
2. Orchestrator: definition files, `default`, a role named per step, step output passed on, send-back, stop, the catalogue and the run-state query, and the first recorded run, published in the types package (R7 to R15, R17, R18, R42).
3. Streamer: flow chosen per session at start, the retry key on a start, `flow` and `step` forwarded, catalogue route, stored flow and re-read state, stop, replay of the recorded run (R19 to R24, R27, R38).
4. App: flow choice, run view drawn from data, agent cards and navigation, stop control, how a run ended, shared types, the retry key sent with a start, replay of the recorded run (R28 to R33, R37, R38).
5. Agent questions, and the recorded run made again with a question (R16, using R6, R7 and R31).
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

**Deferred to Planning**

- Where an `agent-sdk` step's transcript is written, and whether the streamer's scanner reads that location. This decides whether the agent view in R30 reuses the conversation screen, as sub-agents do through `/api/conversations?include=subagents`, or renders from the step's output events.
- How running sessions replay after the workflow code changes: a patch marker, or letting old sessions finish on the old code.
- The definition format's field names and file layout, and whether definition files are re-read on each start as `roles.yaml` is.
- How stop reaches the workflow (R17, R24) under the rule in R42, and what the final event carries.
- Whether an older app build shows an agent's question correctly. It arrives as the same `permission` message as a decision, and the replay test (R7) should confirm it.
- Whether `MULTI_AGENT_FLOW` stays as the switch that makes flows available on a streamer.
- The numbers for the caps in R4.
- The retention period the namespace should have, because it bounds how long a finished run's steps stay readable (R42).
- What the app shows for a start approval when it is signed in with the shared API key and not with a device identity (R39).
- The error codes the validator reports (R41).
- Where the run view's step list sits against the chat, which step statuses it shows, and how the cards of a send-back are ordered and marked (R29, R30).

### Sources / Research

Paths are relative to the root of the repository named. They were read on 2026-12-17 at the commits shown.

- `threadbase-multi-agent-orchestration` at `3bec5cf`: `src/engine/pipeline.ts` (step kinds as data), `src/engine/run.ts` (the loop, where a rejecting review re-runs only the latest agent step), `src/threadbase/pipeline.ts` (the single spec and its patches), `src/threadbase/orchestrator.ts` (the session workflow, with one child workflow per message), `src/threadbase/stages.ts` (stage from step kind), `src/roles.ts` and `roles.yaml` (roles), `src/runtimes/agent-sdk.ts` (resume, fixed permission mode, read-only default tools).
- `threadbase-streamer` at `f6dbbfe`: `src/agent/agent-client.ts` (one workflow type name), `src/agent/agent-config.ts` (`MULTI_AGENT_FLOW`), `src/agent/handle-start-agent-session.ts` (the start call), `src/api/routes/progress.routes.ts` (webhook, stage-to-role map, decision to `permission` message), `cli/mcp/` (four read-only tools), issue #1176 (approval rule for MCP write tools).
- `threadbase-mobile` at `762f386`: `components/conversation/MultiAgentConversationView.tsx`, `components/terminal/QuestionCard.tsx`, `components/conversation/SubagentSection.tsx`, `hooks/useAllSubagents.ts`.
- `threadbase-agent-types` 1.1.0: `src/progress.ts`, `src/stage.ts`, `src/signal.ts`.
- Read on 2026-12-18. `threadbase-streamer` at `f6dbbfe`: `cli/mcp/client.ts` (the MCP server signs in with the shared API key), `src/services/security/capabilities.ts` (that key holds every capability), `src/api/middleware/auth.middleware.ts` (a device identity is told from the shared key). `threadbase-mobile` at `762f386`: `services/authed-fetch.ts` (the app signs in with its device identity after pairing).
- Temporal documentation, message passing: a closed workflow answers a query within the namespace's retention period, a terminated one does not, and a worker has to be running to answer.
