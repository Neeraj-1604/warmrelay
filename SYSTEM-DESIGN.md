# WarmRelay Phase 3 system design

**Proposed for approval · One synthetic winter-relief campaign**

The approved product flow is to record usable stock, confirm a shelter request, approve a proposed allocation, assign a volunteer, record pickup and reconcile the shelter’s acknowledgement. This design makes each consequential change durable and gives the coordinator enough information to recover from a conflict. It covers the P0 requirements. Partial receipt settlement, verified returns and custody transfers remain prerequisites for using this workflow in a field pilot. [Product specification](PRODUCT-REQUIREMENTS.md), [research report](RESEARCH.md).

## 1. Architecture and decisions

```mermaid
flowchart LR
    Browser[Coordinator or volunteer browser]
    Hosting[Amplify Hosting]
    Cognito[Cognito user pool]
    Gateway[API Gateway HTTP API]
    Lambda[FastAPI on Lambda via Mangum]
    Table[(DynamoDB on-demand table)]
    Logs[CloudWatch]
    Hosting -->|Static React assets| Browser
    Browser <-->|Sign in with authorization code and PKCE| Cognito
    Browser -->|HTTPS with access token| Gateway
    Cognito -.->|JWT signing keys| Gateway
    Gateway -->|HTTP API v2 event| Lambda
    Lambda -->|Queries and conditional transactions| Table
    Gateway -->|Access logs| Logs
    Lambda -->|Application logs| Logs
```

| Decision | Proposed design and rationale |
|---|---|
| ADR-001 · Backend runtime | Python 3.13, FastAPI and one on-demand Lambda function on x86-64. Mangum adapts HTTP API v2 events to the same ASGI application used by Uvicorn locally. Python 3.13 is supported on Lambda’s Amazon Linux 2023 runtime. Pin dependency versions after checking Fedora and compiling the Lambda package. Package compatible Boto3 dependencies with the application so local and cloud builds use the same SDK versions. [Lambda runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html), [Mangum](https://mangum.fastapiexpert.com/), [Lambda Python packaging](https://docs.aws.amazon.com/lambda/latest/dg/python-package.html). |
| ADR-002 · HTTP entry point | API Gateway HTTP API supplies managed JWT verification, HTTPS, throttling and access logs at the lower HTTP API price. FastAPI performs request validation. Features such as API keys and usage plans can be revisited if an actual integration requires them. [AWS SAM HTTP API](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-httpapi.html), [HTTP API pricing](https://aws.amazon.com/api-gateway/pricing/). |
| ADR-003 · System of record | One DynamoDB Standard table in on-demand mode. The approved reads have known keys or campaign prefixes and the main writes need conditional checks across several records. A single campaign partition keeps the MVP queries simple and creates a per-campaign write bottleneck that is acceptable at demo scale. Revisit the database choice if cross-campaign reporting and ad hoc joins become core operations. [DynamoDB transaction isolation](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html). |
| ADR-004 · Frontend | React, TypeScript, Vite, Tailwind and shadcn/ui, with React Router and TanStack Query. Use Node.js 24 LTS as the proposed frontend build target. Amplify Hosting serves the static Vite output. P0 uses accessible tables, status text and forms. Recharts and Leaflet fit P1 when there is a measured comparison or permitted geography to visualize. [Node release schedule](https://nodejs.org/en/about/previous-releases), [Vite requirements](https://vite.dev/guide/), [Amplify Hosting manual deployments](https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html). |
| ADR-005 · Workflow execution | Each operation is a short request with a durable DynamoDB result. A coordinator action or volunteer cancellation changes availability in the same transaction. Retry recovery uses the saved result. SQS, EventBridge, S3 attachments and automated alerts are future options when product requirements justify background work. |

## 2. Components and local setup

| Component | Responsibility |
|---|---|
| FastAPI routers and Pydantic schemas | Translate validated HTTP input into application commands, attach the authenticated principal, and return role-appropriate results and problem responses. |
| Application services | Orchestrate counts, requests, snapshots, approvals and dispatch actions. Check authorization and idempotency and decide which records must change together. |
| Domain and allocation modules | Own the stock and commitment rules, dispatch transitions and pure allocation policy. Accept the current time as an input for deterministic tests. |
| DynamoDB repository | Map domain fields to item keys, use strong reads where needed, and issue transactions with version and business predicates. Map conditional failures into application conflicts. |
| Runtime and configuration | Pydantic Settings for table, endpoint and environment. Run Uvicorn locally. A Lambda entry point adapts the gateway event with Mangum. Use synchronous FastAPI handlers for blocking Boto3 calls. Reuse the SDK client across warm invocations while keeping campaign state in DynamoDB. Production startup requires the managed API identity path and uses the Lambda execution role. |
| React routes | `/operations` for the coordinator, `/dispatches` and `/dispatches/:id` for the volunteer, and `/auth/callback` for Cognito. TanStack Query fetches committed state, invalidates affected queries on writes and refreshes after conflicts. Show pending actions and retain the same request key through network recovery. Clear campaign cache and pending commands on account change. |

Use Docker Compose for DynamoDB Local, Uvicorn and Vite for local app processes, and a separate table/seed per test run. Local configuration specifies a loopback DynamoDB endpoint and dummy SDK credentials scoped to the local SDK client. A local-only runner or test fixture supplies synthetic identities through the FastAPI dependency boundary. Exclude that runner from the Lambda artifact and exercise the deployed sign-in and authorization paths with real Cognito test accounts. [DynamoDB Local usage notes](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.UsageNotes.html).

## 3. DynamoDB records and access patterns

Use `PK` and `SK` strings on a single table. All rows for a campaign use `PK = CAMPAIGN#<campaign_id>`. Generated UUIDs identify requests, plans and dispatches. The synthetic seed defines collection points, shelter reference locations and campaign members. Database rows and API fields use whole units and UTC timestamps. Store window cutoffs as numerical epochs for comparisons and format them as offset-bearing timestamps in the API. Display campaign times in IST.

| Sort key | Record and essential attributes |
|---|---|
| `META` | Campaign title, data provenance, `state_revision`, `allocation_revision`. |
| `MEMBER#<principal_sub>` | Active membership and `COORDINATOR` or `VOLUNTEER` role. Principal subject comes from the accepted Cognito issuer. |
| `STOCK#<collection_point_id>` | Collection point label, pickup instructions, `version`, `available`, `reserved`, `in_transit`, `pending_reconciliation`, `received`, and `net_accepted` (initial count plus signed count adjustments). One usable blanket stock record per point. |
| `SHELTER#<shelter_id>` | Fictional label and facility-level receiving instructions. |
| `REQUEST#<request_id>` | Shelter ID, `requested`, `committed`, `received`, priority, receiving window, confirmation source and time, eligible collection point IDs, `version`. |
| `PLAN#<plan_id>` | `PREVIEW` or `APPROVED`, source allocation revision, server creation time, earliest eligible-request cutoff, policy version, immutable compared inputs and results, and approval metadata. Each proposed movement has a stable ID from the plan, used as its dispatch ID on approval. |
| `DISPATCH#<dispatch_id>` | Plan ID, stock ID, request ID, positive quantity, status, assignee, last recorded custodian, `version`, pickup time and cutoff recorded at pickup, latest issue or receipt summary. |
| `EVENT#<zero-padded_state_revision>` | One event per accepted operational command, with event type, actor subject/role, time, reason, affected record IDs and relevant quantity changes. Events are appended by the application. AWS operator access remains outside that application guarantee. |
| `COMMAND#<principal_sub>#<idempotency_key>` | Canonical request digest, response status and compact result, linked record IDs and creation time. Keep the row through the campaign’s lifetime. |

| Access pattern | Read plan |
|---|---|
| Authorize scoped request, check retry outcome, open a plan or fetch one trip | Strong base-table `GetItem` by full key. Dispatch details also read the related request and location as required. |
| Coordinator workspace | Strong `Query` calls for `STOCK#`, `REQUEST#` and `DISPATCH#`, with known location lookups. Read `META` strongly before and after assembling the workspace. If `state_revision` differs, retry the view within a bounded budget. |
| Allocation preview | Read `allocation_revision`, query `STOCK#` and `REQUEST#` with strong consistency and re-read `allocation_revision`. Use only allocation-relevant fields. A conditional write saves the plan only if the allocation revision still matches. |
| Volunteer list | Strong query over the campaign’s bounded `DISPATCH#` set. Return only claimable summaries and the caller’s active or recently completed assignments. Check each candidate against its current receiving window. Only the assignee and coordinator can read full receiving instructions. |
| Coordinator audit | Strong descending `Query` on `EVENT#` with a bounded page and opaque cursor tied to the campaign. An approval event links to the plan and affected dispatches. |

Use the primary key for P0 and add no secondary index. A `Query` spanning multiple items has read-committed isolation. The revision comparisons give the small views a way to detect concurrent writes. The transaction conditions are the authority for mutations. Volunteer list filtering will become expensive as dispatch history grows. A later sparse status or assignee GSI could serve discovery while the base-table claim checks remain authoritative. [DynamoDB transaction isolation](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html), [DynamoDB read consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html).

## 4. Allocation policy

Build a snapshot of available usable stock and confirmed requests with positive uncovered units and a receiving window ending after the server’s evaluation time. Each request has a set of eligible collection points, defaulting to all seeded points in the demo. The point order is stable. Use coordinator-provided eligibility and receiving times. These inputs establish which sources may serve a request and when it can receive goods. They carry no predicted driving time.

1. **Priority policy.** Sort requests by `URGENT` before `ROUTINE`, earliest receiving cutoff, earliest confirmation time, then stable request ID.
2. **Baseline.** Sort by oldest confirmation and then stable request ID. Use the same as-of time, eligible sources, stock, dispatch constraints and partial-fill rules as the priority policy.
3. **Allocate.** For each request, visit its eligible sources in stable order and assign the lesser of that source’s remaining available units and the request’s remaining uncovered units. Subtract the proposed quantity from the corresponding balances in the planning snapshot.
4. **Explain.** Return priority, cutoff, allocated quantity and remaining shortfall for each request, including exclusion reasons and the age of uncovered requests. Return planned total and urgent fill as numerators and denominators. A zero eligible denominator produces an empty rate. The coordinator approves the saved proposal by ID. The browser cannot submit its own quantities as an approval.

For `R` requests, `C` collection points and `L` generated legs, one run takes `O(R log R + R × C)` time and `O(R + C + L)` additional working space given constant-time eligibility lookups and presorted inputs for the source order. Sorting the sources adds `O(C log C)` if they arrive unsorted. Both policies share the same allocation procedure. The two sorts and two scans have the same asymptotic cost. Each step preserves nonnegative planning balances. A flexible urgent request can consume the only eligible stock for a later request. Showing per-request shortfalls makes that trade-off reviewable. If varying eligibility introduces meaningful avoidable shortfalls in field cases, compare the greedy results with min-cost flow before choosing a heavier solver.

For the approved 70-blanket fixture, planned urgent fill should be **70/70** for priority-first and **30/70** for the baseline. Each allocates **70/110** overall. Shelter A’s routine request receives zero in the priority plan. The demo shows those as planned quantities and reports receipt only after dispatch and acknowledgement. [Approved fixture](PRODUCT-REQUIREMENTS.md#9-demo-and-evaluation).

## 5. Dispatch states and quantity rules

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE: Plan approved
    AVAILABLE --> ASSIGNED: Volunteer claims
    ASSIGNED --> AVAILABLE: Claim released before pickup
    AVAILABLE --> VOIDED: Coordinator voids
    ASSIGNED --> VOIDED: Coordinator voids before pickup
    ASSIGNED --> IN_TRANSIT: Assignee records pickup
    IN_TRANSIT --> DELIVERED: Coordinator records full acknowledgement
    IN_TRANSIT --> NEEDS_REVIEW: Issue or receipt discrepancy
    NEEDS_REVIEW --> DELIVERED: Coordinator records full acknowledgement
    VOIDED --> [*]
    DELIVERED --> [*]
```

| Transition or command | Inventory and demand effect |
|---|---|
| Initial count or recount | The coordinator enters physical on-hand stock, which includes reserved units still at the collection point. Reject a count below reservations. Set `available` to physical count minus reserved, adjust `net_accepted` by the change in total on-hand stock and record a reason. |
| Confirm or edit request | Confirm against the caretaker’s inputs. Preserve commitment and receipt totals. A revised count must be at least `committed + received`. Void an uncollected dispatch before reducing a request below its current commitments. |
| Approve plan | Move each approved quantity from `available` to `reserved`, increase request `committed` and create one `AVAILABLE` dispatch per leg. |
| Claim or release | Change current ownership and bump dispatch `version`. Retain the reservation. Coordinators may release a claim recorded through another channel. |
| Void before pickup | Move `reserved` back to `available`, decrease request `committed` and leave the dispatch auditable as `VOIDED`. |
| Pickup | Require the current assignee and open receiving window. Move `reserved` to `in_transit`, keep request `committed`, and save the assignee as the last custodian. Record the cutoff in force at pickup for the delivery timing metric. |
| Issue or discrepant report | Move `in_transit` to `pending_reconciliation` once and retain the active request commitment. Record the reported count separately. Additional coordinator acknowledgements can update the reported count while held. The last recorded custodian identifies the prior handoff. |
| Full acknowledged receipt | From `IN_TRANSIT` or `NEEDS_REVIEW`, move all dispatched units from the applicable bucket to `received`. Reduce request `committed` and add its `received` in the same write. Keep the acknowledgement time and compare it to the cutoff at pickup. An actual late acknowledgement can still be recorded. |

**Invariants.** Every bucket is nonnegative. For each point, `net_accepted = available + reserved + in_transit + pending_reconciliation + received`. For each request, `requested >= committed + received`. Undelivered is `requested - received` and uncovered is `requested - received - committed`. `committed` equals the sum of requests’ own dispatches in `AVAILABLE`, `ASSIGNED`, `IN_TRANSIT` or `NEEDS_REVIEW`. Coordinator acknowledgement identifies a facility handoff and records a role or reference, channel and the actual time without beneficiary records or photographs.

### Write consistency and retry behavior

- **Two campaign revisions.** Every stock, request or dispatch mutation increments `state_revision`. Changes that alter allocator inputs also increment `allocation_revision`. Those include accepted count changes, request creation or edits, reservation approval and pre-pickup void. A claim, release, pickup, issue or receipt leaves `allocation_revision` unchanged because free stock, uncovered quantity and planner eligibility are unchanged. A receipt moves units between `committed` and `received` together. Preview excludes breakdown fields that can change independently of allocator inputs.
- **Approve exactly what was reviewed.** Read the saved plan and evaluate server time against its earliest eligible-request cutoff. Require the original `allocation_revision`, an unapproved plan, and per-stock and per-request capacity predicates. Aggregate movements by source and by request before constructing the transaction. Atomically check membership, update `META` and the plan, update affected stock and requests, put dispatches, append an audit event and save the command outcome. For `S` changed stock records, `R` changed requests and `L` legs, the transaction has `S + R + L + 5` actions on distinct items. DynamoDB caps a transaction at 100 actions and 4 MB, with a 400 KB limit per item. Validate sizes before saving or approving oversized plans. The priority fixture uses 11 approval actions. A displayed empty plan has no approval action. [TransactWriteItems limits](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_TransactWriteItems.html).
- **Revalidate claims and custody.** Include the expected dispatch version and allowed state in each transition’s conditional update. Claim also requires no assignee, pickup requires that the subject is the assignee, and both guard the live request cutoff using server time evaluated for the command. Request edits and cutoff checks use the same transactional state. A competing release, void or pickup can win once. This version check also stops an old pickup request from succeeding if the same person releases and later reclaims the trip.
- **Commit the result with the change.** Each mutation receives a client-generated UUID `Idempotency-Key`. After authorization, strongly read the caller’s command key. Replay the stored status and payload for the same canonical method, resource and validated input digest. Reject a key reused with different input. Write the command record with a create-only condition in the same transaction as the operation. If the response is lost, the command endpoint or the same request key recovers the result. Clients then refresh current state because the original successful response may describe an earlier dispatch version.
- **Retry only under stable intent.** The `META` update checks the state revision read by the command before claiming the next revision and event key. On a transaction cancellation, first check for a stored outcome. If another mutation changed the desired state, expected record version or relevant allocation revision, return the applicable conflict. If only an unrelated write raced on the `META` revision, re-read and retry within a small bounded budget using fresh predicates. DynamoDB’s `ClientRequestToken` can cover transport retries of an identical transaction request. Its ten-minute window is separate from the saved application command outcome. Use a new AWS attempt token if rebuilding a transaction with different inputs. [DynamoDB transaction isolation](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html), [request-token behavior](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_TransactWriteItems.html).

Window eligibility is evaluated using server time immediately before a write attempt. The transaction guards that cutoff and the relevant input revision. A command admitted at the edge of the window may commit slightly after evaluation. Store the evaluation time in the audit event, and use the caretaker’s actual acknowledgement time for delivery reporting. Show overdue uncollected trips with their reservation still held until the coordinator reconfirms the window or voids the trip.

## 6. REST and schema contract

Public health is `GET /health` and returns `200` with `status: "ok"` for process liveness. All campaign routes require a bearer access token and campaign membership. Prefix the campaign routes below with `/v1/campaigns/{campaign_id}`. Every mutation takes an `Idempotency-Key`. Commands that target a record already on screen also take `expected_version` where shown.

| Method and relative path | Authorized actor | Request | Success |
|---|---|---|---|
| `GET /me` | Member | — | `200 Membership` |
| `GET /overview` | Coordinator | — | `200 CampaignOverview` |
| `PUT /stock/{collection_point_id}/count` | Coordinator | `StockCount` | `200 Stock` |
| `POST /requests` | Coordinator | `RequestInput` | `201 ShelterRequest` |
| `PATCH /requests/{request_id}` | Coordinator | `RequestUpdate` | `200 ShelterRequest` |
| `POST /plans` | Coordinator | Empty body or empty JSON object | `201 PlanComparison` |
| `GET /plans/{plan_id}` | Coordinator | — | `200 PlanComparison` |
| `POST /plans/{plan_id}/approve` | Coordinator | Empty body or empty JSON object | `200 ApprovedPlan` |
| `GET /dispatches` | Member | Role-filtered list | `200 DispatchList` |
| `GET /dispatches/{dispatch_id}` | Coordinator or assignee, with summary for eligible waiting volunteers | — | `200 DispatchDetail` or `DispatchSummary` |
| `POST /dispatches/{dispatch_id}/claim` | Volunteer | `VersionedAction` | `200 DispatchDetail` |
| `POST /dispatches/{dispatch_id}/release` | Assignee or coordinator | `ReasonedAction` | `200 DispatchSummary` |
| `POST /dispatches/{dispatch_id}/void` | Coordinator | `ReasonedAction` | `200 DispatchDetail` |
| `POST /dispatches/{dispatch_id}/pickup` | Assignee | `VersionedAction` | `200 DispatchDetail` |
| `POST /dispatches/{dispatch_id}/issue` | Assignee or coordinator after pickup | `ReasonedAction` | `200 DispatchDetail` |
| `POST /dispatches/{dispatch_id}/receipt` | Coordinator | `ReceiptInput` | `200 DispatchDetail` with `DELIVERED` or `NEEDS_REVIEW` |
| `GET /audit?cursor=…&limit=…` | Coordinator | Cursor and optional limit | `200 AuditPage` |
| `GET /commands/{idempotency_key}` | Command owner with current membership | — | `200 CommandOutcome` or `404` for an outcome absent at read time |

| Schema | Fields and constraints |
|---|---|
| `Membership` | `campaign_id`, `role` and current actor `id`. |
| `StockCount` and `Stock` | Input `counted_on_hand` nonnegative integer, `reason` nonblank, `expected_version` positive integer. Output point ID, label, all quantity buckets, `net_accepted` and `version`. |
| `RequestInput`, `RequestUpdate` and `ShelterRequest` | Create takes `shelter_id`, positive integer `quantity`, enum `priority`, `receive_from`, `receive_by`, `confirmation`, and optional nonempty `eligible_collection_point_ids`. Update takes `expected_version`, `reason` and allowed changes to quantities, priority, windows, confirmation and eligible points. A changed quantity or receiving window needs a current confirmation. Output adds ID, `version`, `committed`, `received`, `undelivered` and `uncovered`. |
| `Confirmation` | Required `actor_reference`, `channel` (`PHONE`, `MESSAGE` or `IN_PERSON`) and `confirmed_at` timestamp. A concise role or organizational reference suffices. |
| `PlanComparison` and `ApprovedPlan` | Plan includes `plan_id`, `status`, `allocation_revision`, `generated_at`, `valid_before` where planning had eligible requests, and two results. Each policy result has policy version, source and request movement lines, per-request outcome and reason codes, and urgent/overall numerators and denominators. Approval includes `plan_id`, dispatch IDs, `approved_at` and the new `state_revision`. |
| `VersionedAction`, `ReasonedAction`, `ReceiptInput` | Versioned action takes `expected_version`. Reasoned action also takes nonblank `reason`. Receipt adds a nonnegative integer `acknowledged_quantity`, required `confirmation`, and a note for discrepancies. Acknowledgement time falls between recorded pickup and the current server time. |
| `DispatchSummary`, `DispatchDetail`, `DispatchList` | Summary has ID, display labels, quantity, status, receiving window and version. Detail includes authorized pickup and receiving instructions, current owner or last custodian as appropriate, pickup and acknowledgement timestamps, reported quantity and late flag. List wraps summaries plus the caller’s eligible active details. Never include other volunteers’ personal contact fields. |
| `CampaignOverview`, `AuditPage`, `CommandOutcome` | Overview wraps the campaign label and provenance, revision, stocks, shelters, request projections and dispatch summaries. Audit page returns structured event entries plus `next_cursor`. Command outcome returns original `status_code`, replayable `result` and `committed_at` as applicable. Its response projection follows the caller’s current role and dispatch access. |

Pydantic rejects undeclared fields, invalid enums, fractional blanket counts and timestamps without offsets. The planner and repositories only accept membership-scoped IDs. Audience-facing reasons use short stable codes with readable labels. Sensitive receiving instructions are omitted from replayable results and fetched through the current authorized dispatch projection. All authenticated responses use `Cache-Control: no-store`.

## 7. Authentication and authorization

Use one Cognito user pool with invitation-only sign-in. Provision three demo users through an authorized operator, and bind their verified `sub` values to seeded membership items. Use a public OAuth app client with no secret, authorization code plus PKCE and validated OAuth state. Use the pool-hosted sign-in UI. Configure a `warmrelay/api` resource-server scope on the protected API routes. The API Gateway JWT authorizer verifies issuer, app client and scope. Use a normal Cognito access token without a resource-binding override so Gateway can validate its `client_id` when `aud` is absent. FastAPI trusts identity claims only from the gateway integration context and requires `token_use=access`. [Cognito authorization endpoint](https://docs.aws.amazon.com/cognito/latest/developerguide/authorization-endpoint.html), [Cognito scopes](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-define-resource-servers.html), [HTTP API JWT checks](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html).

FastAPI looks up active campaign membership and enforces role and assignment ownership per operation. Include the membership condition in mutations so a concurrent deactivation prevents a write. React uses role information for navigation. Campaign paths and route guards in the browser carry no authorization authority. Keep the backend reachable through the authorized API Gateway integration, and scope Lambda invocation permission to that API. Keep the app’s logs clear of tokens and request content. Explicitly allow the hosted frontend origin and intended headers and methods in API Gateway CORS, including `Authorization` and `Idempotency-Key`. For local development, allow only the loopback UI origin in the local app. [HTTP API CORS behavior](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-cors.html).

## 8. Errors, recovery and observability

FastAPI errors use a consistent JSON envelope with `code`, `message`, `request_id` and optional field-safe `details`. Map Gateway-generated authentication, throttling and upstream failures separately in the frontend, since they can have another response shape.

| Condition | Behavior |
|---|---|
| Missing or invalid token, wrong role, or missing scoped record | `401` to sign in, `403` for forbidden campaign actions, `404` for unavailable or hidden records. |
| Validation failure | `422` with field errors. Preserve entered values and focus the affected field. |
| Stock/request changed after preview or receiving window elapsed | `409` with `PLAN_STALE` or `WINDOW_CLOSED`. Refresh affected records and ask the coordinator to regenerate or reconfirm. |
| A competing claim or state transition wins | `409` with `CLAIM_TAKEN`, `STALE_VERSION` or `INVALID_TRANSITION`. Refresh the trip and use the committed state. |
| Same key with different input | `409 IDEMPOTENCY_KEY_REUSED`. Keep the original operation outcome. |
| Transaction conflict on independent work, throttling or transient database failure | Retry bounded transient attempts with jitter. Return `429` or `503` if exhausted, with retry guidance. Reuse the original command key. |
| Connection dies after submission | Show an unresolved action and look up the command record or resend the original intent with the same key. A temporarily missing command outcome can mean the write is still in progress. |
| Exception after pickup | Keep the dispatch visible to the coordinator with unsettled quantity and previous custody. Add the report to the audit trail. Resolve the full receipt when it can be confirmed. |

Trace requests with a gateway/request ID and a command ID. Log route, duration, result code and error class. Use the append-only domain events for changes to stock, priority, custody and receipt. Retain development cloud log groups for seven days. During rehearsal, inspect API 5xx, Lambda errors, duration and throttles, DynamoDB throttles and transaction conflicts, and sampled application conflict codes. Measure real approval latency and elapsed cancellation-to-reclaim time on the synthetic fixture. Report the measured environment and samples.

## 9. Infrastructure as code and deployment plan

Propose an AWS SAM stack with an `AWS::Serverless::Function`, `AWS::Serverless::HttpApi`, `AWS::DynamoDB::Table` on-demand, Cognito pool/client/domain/resource server, CloudWatch log groups and an Amplify Hosting `WEB` app and branch for static assets. Parameterize environment and the Cognito domain prefix. Derive the HTTPS hosting origin from the Amplify app’s default domain and branch, and use the exact callback URL in the user pool client and origin in CORS. Include a 200 SPA rewrite for client routes while serving real asset files directly. Limit the Lambda role to `GetItem` and `Query` on its table, and `PutItem`, `UpdateItem` and `ConditionCheckItem` for transactions on the same table. Give it log stream/write access for the named application group. Cognito user administration and data seeding belong to the authorized deployment operator. CloudFormation outputs expose public API and OAuth configuration. Use CloudFormation retention for the table on deletion or replacement so accidental stack changes preserve campaign history. [SAM HTTP API resource](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-httpapi.html), [DynamoDB transaction IAM](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html), [Amplify CloudFormation app](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-amplify-app.html), [Amplify SPA rewrites](https://docs.aws.amazon.com/amplify/hosting/userguide/redirect-rewrite-examples.html).

The backend artifacts and hosting resources are managed as infrastructure. Build the static frontend locally and upload the compiled `dist` contents to Amplify Hosting during the first authorized deployment. This avoids granting repository access for the hackathon. Document the managed hosting flow before deployment, and use a hosting-only manual app if the account’s CloudFormation support or rollout differs. [Amplify Hosting manual deployment](https://docs.aws.amazon.com/amplify/hosting/userguide/manual-deploys.html).

1. **Local verification.** Resolve and lock dependencies. Use a containerized SAM build matching the Lambda architecture, validate the template and run the local integration suite. CI runs only checks. Keep local fixture identity code out of the Lambda package.
2. **Account and approval.** At the deployment milestone, verify the AWS CLI identity and configured region, then check service availability on that account’s Free Plan, available credits and regional rates. Present the resources in the validated local template, any SAM artifact bucket and managed stack, and projected costs before requesting deployment approval. The account plan and region require verification. [AWS Free Tier limits](https://aws.amazon.com/free/free-tier-faqs/).
3. **Deploy and seed.** After authorization, package and upload the SAM artifact, create a CloudFormation change set and verify that it matches the approved resource list before executing it. Provision synthetic users, bind their Cognito subjects, seed stock and requests, and upload the SPA with stack outputs as public configuration. Use receiving windows relative to rehearsal time so repeated setup keeps its dates valid. Keep all credentials out of artifacts and source control.
4. **Verify deployed behavior.** Check hosted routes and callback, anonymous rejection, member and assignee permissions, CORS, and the 70-blanket walkthrough with two authorized volunteer sessions. Confirm audit and inventory state after refresh and inspect CloudWatch for the corresponding requests. Save the checkpoints and measured results for the write-up. Review resource retention and cleanup with the user after the event.

## 10. Cost and scaling

Illustration at **US East (N. Virginia) public list rates**, using a month at the stated demo volumes. The row values are usage estimates before credits, with the published Cognito direct-sign-in allowance applied. The table excludes small artifact and API data transfer charges, taxes, and optional features such as additional alarms or backups. The actual AWS account, region, feature availability and rates still require verification.

| Service | Monthly modeling assumption | Approximate USD |
|---|---|---:|
| API Gateway | 10,000 HTTP API calls at $1.00 per million | $0.01 [Pricing](https://aws.amazon.com/api-gateway/pricing/) |
| Lambda | 10,000 x86-64 calls, 512 MB and 250 ms average for 1,250 GB-seconds | $0.023 [Pricing](https://aws.amazon.com/lambda/pricing/) |
| DynamoDB | 100,000 billable read units and 20,000 billable write units after transactional and size multipliers, plus 0.02 GB-month | $0.03 [Pricing](https://aws.amazon.com/dynamodb/pricing/) |
| Amplify Hosting | 1 GB served and 0.02 GB-month hosted, with a locally built artifact | $0.15 [Hosting pricing](https://aws.amazon.com/amplify/amplifyhosting/) |
| CloudWatch | 0.1 GB of log ingestion and up to 0.1 GB-month of storage | $0.053 [Pricing](https://aws.amazon.com/cloudwatch/pricing/) |
| Cognito | Three direct sign-in monthly active users | $0 with the published applicable Lite allowance [Pricing](https://aws.amazon.com/cognito/pricing/) |
| **Modeled total** | Sum at these volumes | **About $0.27 per month** |

Start with a memory and timeout configuration suitable for short synchronous API work, and assess it with the packaged Lambda and observed traffic. Cap route traffic and log retention for the demo. The first scaling pressure is repeated writes to the campaign metadata item, followed by queries over historical dispatches and planning reads as site count grows. Different campaigns have different partition keys. For higher load within one campaign, narrow the allocation revision to planning writes, maintain only per-entity versions on independent dispatch transitions and revisit the dashboard snapshot guarantee. Add status/owner indexes once filtering costs are measurable. A larger atomic plan needs a different approval strategy with explicit failure semantics. Present those trade-offs for approval if the campaign stops fitting one transaction.

## 11. Verification plan and next gate

| Test level | Required evidence |
|---|---|
| Domain unit tests | State transition matrix, all quantity conservation cases, equal-priority tie breaks, repeated deterministic outputs, exhausted stock, expired windows, partial coverage and the fixture’s expected comparison. Include an eligibility bottleneck where greedy leaves an otherwise avoidable shortfall. |
| API and repository integration | Create/edit a request, approve and replay it, reject altered data with the same request key, reject stale plans and double reservations, and compare records before and after a rejected transaction. Verify invalid roles and stale or mismatching assignee versions. |
| Controlled concurrency | Start two distinct clients against one claim, overlapping approvals, duplicate keys, and pickup racing release and void. Assert one allowed outcome per conflicting action, stock conservation and one durable event per committed operation. Simulate a timeout after the transaction response is lost and retry the original request. |
| Runtime and deployment verification | Exercise real Cognito and API Gateway access, the packaged FastAPI handler, CORS, Amplify deep links, durable reads after refresh and the same correctness scenarios on AWS after authorization. DynamoDB Local does not reproduce service transaction-conflict exceptions. Inject those failures in repository tests and verify the cloud behavior separately. [DynamoDB Local differences](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.UsageNotes.html). |

**Decisions for approval.** Adopt the single-table design and campaign revisions, batch approval as one transaction, the hosted Cognito plus campaign membership authorization model, and priority-first allocation with the approved baseline. Keep the compact AWS Hosting deployment path and the P0 custody hold for exceptions.

If approved, the next milestone is **Phase 4, Milestone 1 – Foundation**. Its scope is Fedora environment inspection, using the existing repository, version and dependency setup, FastAPI and React scaffolding, test/format commands, and a basic health endpoint. The inventory and dispatch implementation and AWS provisioning remain later approval gates.
