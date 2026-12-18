# WarmRelay Phase 2 product requirements

**18 December 2026 · Proposed for approval**

## 1. Objective and scope

Help a Delhi winter-relief coordinator allocate limited usable blankets against confirmed shelter demand and track each dispatch through receipt. Prove the workflow with one synthetic campaign, two collection points, three shelter requests, one coordinator and two invited volunteer identities. Use two volunteers to exercise the claim conflict and reassignment with the smallest realistic group.

The campaign view should tell the coordinator what can still be allocated, what remains unmet, who last took custody, and what the shelter acknowledged. The approved research identifies a local receipt and stock-register workflow and documents variation in shelter conditions. The frequency of duplicate claims and cancellations remains unverified, so the demonstration treats these as resilience tests. [Phase 1 research](PHASE-1-RESEARCH.md#8-validated-pain-points-and-hypotheses).

**MVP boundary.** One campaign and one item type. Use fictional operational locations and requests, with a persistent **Synthetic demo data** label. Public shelter locations and a map are optional context. Multi-campaign administration, donor intake, live routing, weather-based prioritization, automated messaging, continuous GPS and recipient records are deferred.

## 2. Primary persona and permissions

The primary user is a **campaign coordinator** who confirms requirements by phone or message, reconciles stock with collection point leads and makes the dispatch decision. They need a quick way to see which quantities are free, committed or in someone’s custody while keeping the existing communication channel usable. This persona is a research-backed hypothesis pending a walk-through of a real dispatch.

| Actor | MVP responsibilities | Access |
|---|---|---|
| Coordinator | Record physical counts and confirmed requests, review and approve allocation, supervise exceptions, and record receiving acknowledgements. | Authenticated campaign-wide view and authority to approve plans, release uncollected stock and record receipts. |
| Volunteer | Claim one available dispatch, report pickup when the physical handoff occurs, and give up the claim before pickup if needed. | Invited campaign account. Can see available dispatch summaries and act on their own claimed dispatch. Sees full receiving instructions for their current assignment. |
| Collection point lead | Provide usable count and hand goods to the assigned volunteer. | Works through the coordinator in the MVP. |
| Shelter caretaker | Confirm quantity needed and receiving window, then acknowledge quantity actually received. | Works through the coordinator in the MVP. Confirmation includes a role or organizational reference, time and channel. |

The demo uses three distinct authenticated identities. The public video and repository can show the workflow with synthetic records. Shared credentials, real participant records and household information stay out of the submission.

## 3. User stories

| ID | Persona and need | Outcome |
|---|---|---|
| US-1 | As a coordinator, I need to record a known usable stock count and each shelter’s confirmed request. | I can see where the stock sits, when each request was confirmed and how much is still uncovered. |
| US-2 | As a coordinator, I need to understand why a proposal gives stock to one shelter first. | I can review proposed quantities, the priority and deadline used, and the remaining shortfall before committing anything. |
| US-3 | As a coordinator, I need to approve the plan I reviewed. | A concurrent stock or demand change prompts review of a refreshed plan. An approval commits all movements in that plan together. |
| US-4 | As a volunteer, I need to know whether a trip is mine. | If another volunteer claims it first, I get a clear result and can return to the remaining trips. |
| US-5 | As a coordinator, I need to recover when a volunteer cancels. | Before pickup I can see the same dispatch available for a new volunteer. After pickup I can see the current custody and an exception I must reconcile. |
| US-6 | As a coordinator, I need a source-backed record of what arrived. | I can record the caretaker’s acknowledged quantity, see any discrepancy and distinguish it from a completed delivery. |

## 4. User journeys

### Plan and dispatch

1. The coordinator records usable counts at each collection point and creates a shelter request after receiving confirmation. The request includes a blanket quantity, urgency, a receiving window and a time and source for confirmation.
2. The coordinator previews an allocation. The view shows the proposed source, destination and quantity for each dispatch and the shortfall for each request. It shows what an oldest-confirmed-first policy would allocate using the same inputs.
3. The coordinator approves the proposal, or records updated facts and regenerates it. Approval creates reservations and active dispatches. Changed inputs or an elapsed receiving window require review of a refreshed plan before commitment.
4. An invited volunteer opens an available dispatch on their phone, claims it and records pickup after taking custody. The coordinator can see the owner, quantity and current state.
5. The receiving caretaker acknowledges delivery through the agreed channel. The coordinator records the acknowledgement. When the quantity matches the picked-up quantity, the dispatch closes as delivered and the request balance updates.

### Recover a trip before pickup

1. The volunteer gives up their claim, or the coordinator clears it after receiving the cancellation through an existing channel.
2. The same dispatch becomes available to other invited volunteers with the same reservation and quantity. The audit history retains the previous assignment and release.
3. A second volunteer claims it and completes the normal pickup journey. If the receiving window has elapsed or the destination no longer needs the goods, the coordinator can reconfirm the request or release the uncollected dispatch.

### Handle an interrupted handoff

If the volunteer reports a problem after pickup, or the caretaker reports fewer blankets than were picked up, the coordinator sees **Needs review** with the last recorded custodian and any reported receipt. The movement stays committed, with its quantity marked as pending reconciliation. A subsequent documented acknowledgement of the full dispatched quantity can close it. Resolving a confirmed short receipt, loss, physical return or custody transfer requires the P1 reconciliation scope before a field pilot. The hackathon prototype can record and hold those cases for manual follow-up.

## 5. Functional requirements and acceptance criteria

| ID | Priority | Requirement | Acceptance criteria |
|---|---|---|---|
| FR-1 | P0 | Record stock by collection point. Start with a counted balance and allow a coordinator adjustment with a reason. | Recounting free stock changes the available balance and is visible in history. Balances use nonnegative whole units. An adjustment that would invalidate a reservation is rejected. A shortage affecting reserved stock requires coordinator review and release of affected uncollected trips before lowering the count. |
| FR-2 | P0 | Record and update confirmed shelter requests with quantity, urgency, receiving window, and source and time of confirmation. | A request uses a positive whole-unit quantity and a receiving window whose end follows its start. A request with missing confirmation or an elapsed window is excluded from a new plan. A reduction below acknowledged units plus outstanding commitments is rejected until the coordinator resolves those commitments. Uncollected dispatches can be released first, with the reason recorded. |
| FR-3 | P0 | Suggest a deterministic allocation and show unmet demand. | Identical confirmed requests and available stock produce identical output. Each movement has a source, destination, quantity and explanation. Every proposed quantity fits its source balance and remaining demand. The view lists unsatisfied or ineligible requests with a reason. Preview leaves committed quantities unchanged. |
| FR-4 | P0 | Approve the complete preview and reserve stock. | If a relevant stock or request value changed after preview or a receiving window elapsed, approval commits zero movements and prompts regeneration. Overlapping approvals cannot over-reserve stock or allocate past requested quantity. Retrying the same approval produces one set of reservations and dispatches. |
| FR-5 | P0 | Let one invited volunteer claim each ready dispatch. | Two distinct volunteers attempting the same claim together result in one owner and one clear conflict. An ordinary retry by the successful volunteer retains the original outcome. A different volunteer cannot record pickup for that assignment. |
| FR-6 | P0 | Record pre-pickup release and reassignment, with a separate coordinator action to void an uncollected dispatch. | Releasing a claim changes ownership only and preserves the reservation. A later claim creates one new current owner. Coordinator void returns the quantity to available stock and restores the corresponding unmet demand. A pickup and a competing release or void result in a single valid next state. |
| FR-7 | P0 | Record current custody and authorized receipt. | Pickup moves the reserved quantity into custody once. A full acknowledgement through an authorized coordinator closes the dispatch once. Reported quantities are nonnegative whole units. A quantity discrepancy or a post-pickup report is visible and leaves stock unavailable. Acknowledgements after the window are recorded with their actual time and shown as late. |
| FR-8 | P0 | Keep a campaign summary and relevant audit history. | The coordinator can see free stock, reserved stock, in-transit and pending-reconciliation quantities, received totals and outstanding requests. A receipt links to its original dispatch and its quantity. History shows actor, time, action and reason for stock adjustments, urgency changes, releases and exceptions. Refreshing the page preserves the last committed state. |
| FR-9 | P0 | Compare the proposal with a first-come allocation using identical inputs and constraints. | The comparison is computed from the campaign snapshot and exposes overall, urgent and per-request proposed quantities. It labels them as planned allocations. Recorded receipts appear as operational outcomes separately. |
| FR-10 | P1 | Reconcile short receipts, verified returns and custody transfers. | A coordinator can account for all picked-up units with documented receipt, return, or loss. A verified return is the only outcome that can add returned units back to inventory. Outstanding demand reflects the amount supported by receipt and remaining dispatch commitments. |
| FR-11 | P1 | Provide a shareable dispatch summary and optional geographic context. | A compact summary includes the current window, acknowledgement status and quantity. Any map cites the permitted location source and marks demonstration locations. The dispatch workflow operates independently of the map. |
| FR-12 | P2 | Revisit outreach, multiple items and campaigns, transport optimization, and integrations after stakeholder validation. | Expansion follows demonstrated need and capacity. Candidate features include live weather context, driver availability, richer routes and cross-organization access. |

## 6. Operational rules

**Request and allocation policy.** A request starts after an authorized shelter contact provides a quantity and receiving window. The coordinator selects **Urgent** or **Routine**. Urgent requests are proposed first, then the earliest receiving cutoff and then the oldest confirmation within a tie, with stable record order as a final tie-breaker. Eligible collection points use a stable ordering. The same campaign inputs and source eligibility feed both policies. Allocation shows partial fulfillment and aged routine requests so the coordinator can see where a priority decision leaves a shortfall. This is a proposal for a transparent rule. Transport availability and the receiving window are coordinator-confirmed constraints for the demo. No travel time is inferred from map distance.

**Quantities and custody.** Only usable counted units are available for reservations. Reserving reduces available units, claiming changes ownership, pickup moves reserved units into custody, and a full acknowledged receipt moves that quantity from custody to received. Voiding an uncollected dispatch releases its commitment. An exception moves its units from ordinary in-transit stock to pending reconciliation, and the dashboard displays the reported receipt separately. For each request, show the following quantities.

- **Undelivered quantity** is requested minus acknowledged received.
- **Uncovered quantity** is requested minus acknowledged received minus active commitments. Active commitments include reserved, in-transit and pending-reconciliation units.
- The dashboard shows both amounts. A request with all its remaining units in transit still has an undelivered balance and an uncovered balance of zero.

**Receiving window and changed demand.** Show overdue work explicitly. An elapsed receiving window blocks new approval, claim or pickup until the coordinator records a current window or releases the uncollected dispatch. A real receipt after the window can still be recorded. An edit cannot silently resize reserved or picked-up quantities. The coordinator explicitly voids an uncollected dispatch before reducing the request below its commitment. Confirmation source and time remain visible so the coordinator can review data supplied over the phone.

**Dispatch lifecycle.** Request confirmation is a request milestone. Each approved source-to-shelter movement has its own dispatch status. The pickup action establishes custody and changes the display to **In transit** as one event.

| Current status | Authorized action | Next status and effect |
|---|---|---|
| Available to claim | Invited volunteer claims | **Assigned**. One owner. Stock stays reserved. |
| Assigned | Assigned volunteer or coordinator releases claim before pickup | **Available to claim**. Reservation remains. |
| Available to claim or Assigned | Coordinator voids dispatch before pickup | **Voided**. Stock and demand commitment released. |
| Assigned | Assigned volunteer records physical pickup | **In transit**. Stock moves from reservation to custody. |
| In transit | Coordinator records a full shelter acknowledgement | **Delivered**. Custody settles against the acknowledged quantity. |
| In transit | Assigned volunteer reports a problem, or coordinator records a discrepancy | **Needs review**. Custody and existing commitments remain visible. |
| Needs review | Coordinator records documented full receipt | **Delivered**. Exception remains visible in history. |

All writes should preserve the last committed state on retry or concurrent action. A volunteer cannot claim an already-owned dispatch through a repeated tap, an outdated screen, or another user's session. A coordinator cannot claim a receipt on a trip that has no recorded pickup. Product labels should expose receipt uncertainty without implying that an allocation or self-reported delivery equates to confirmed receipt.

## 7. Non-functional requirements

| Area | Requirement and verification |
|---|---|
| Correctness and reliability | Assert that accepted stock plus adjustments reconcile with available, reserved, in-transit, pending-reconciliation and received units. Run controlled races on approval, claims, repeated pickup, and pickup versus release or void. Confirm that revisiting the dashboard reflects the committed result. |
| Recovery and connectivity | A pending operation has visible status. When the client times out after submitting a write, refreshing or retrying the same action reveals the durable outcome. Show how to recover from a conflict on the next action. Phone and paper remain options for collecting confirmations outside the interface. |
| Authorization and privacy | Verify privileged actions at the server. Test unauthenticated, wrong-role and wrong-assignee access. Collect only campaign, location, quantity, actor role/account, timing and an optional operational reference. Avoid photos, recipient identities and volunteer position tracking. Keep credentials and real participant data out of public artifacts. |
| Accessibility and usability | A coordinator can follow one campaign view on a laptop. A volunteer can claim, report pickup or release a trip on a phone. Test at a 360-pixel viewport and with keyboard navigation. Use readable labels, visible focus, accessible status messages and text alongside color. Provide loading, empty, failure and conflict states. |
| Responsiveness and measurement | Record actual elapsed time for allocation preview and approval, plus the time from a pre-pickup cancellation to a replacement claim in the demo drill. Report sample sizes and data size with timings. No load or uptime claims until verified on a defined environment. |
| Deployment and observability | The hackathon demo should show the AWS-backed workflow and a durable state transition that can be checked after reload. Logs should let the developer trace failed writes and user-visible conflicts without recording private contact details. Actual cloud deployment still requires separate authorization. [Official submission rules](https://www.wemakedevs.org/aws/winter/rules). |

## 8. Priorities and delivery order

| Priority | Deliverable | Decision |
|---|---|---|
| P0 | A single coordinator workspace for counts, demand, explainable preview and approval, dispatch status and acknowledgement. A phone-friendly claim and pickup view, one pre-pickup disruption and a compact baseline comparison. | Build and verify the full vertical workflow before polishing any individual screen. |
| P1 | Quantity-level exception settlement, shareable dispatch summary, optional sourced map and measured comparisons across more scenarios. | Add only when the P0 flow and recording buffer are secure. Exception settlement takes precedence over a map for a real pilot. |
| P2 | Multi-campaign and cross-organization support, donor intake, volunteer scheduling, optimized routing, external messages and weather context. | Reassess with partner feedback and real operating needs. |

**Hackathon time box.** Use Saturday 19 December as the target for a working AWS-backed end-to-end rehearsal, subject to approvals and account readiness. Protect Sunday 20 December for verification, the write-up and the video ahead of midnight IST. A plain table and two focused views are sufficient for submission. The approved implementation milestones and phase gates still govern work. [Official schedule](https://www.wemakedevs.org/aws/winter), [official submission rules](https://www.wemakedevs.org/aws/winter/rules).

## 9. Demo and evaluation

**Synthetic fixture.** Collection Point A has 40 usable blankets and Collection Point B has 30. Seed three confirmed requests in the order below. Both sources can serve all three shelters within the assumption of the scenario. Each plan sees the same quantities, eligibility and windows. Both policies may make partial allocations.

| Request | Requested | Oldest-confirmed-first expected | Priority-first expected |
|---|---:|---:|---:|
| Shelter A · Routine · first confirmation | 40 | 40 | 0 |
| Shelter B · Urgent · earlier receiving cutoff | 40 | 30 | 40 |
| Shelter C · Urgent · later receiving cutoff | 30 | 0 | 30 |
| **Total** | **110** | **70** | **70** |

These figures are expected test outcomes. In the demo, urgent planned fill should be **30 of 70** under oldest-confirmed-first and **70 of 70** under priority-first. Overall planned fill should be **70 of 110** under both policies, and the routine shortfall should rise to **40** under priority-first. After running a synthetic dispatch in the prototype, show its recorded receipt and the changed balance. Label planned fill and acknowledged quantities separately.

**Rehearsal sequence.** Show the coordinator comparing plans, approve once, and open the same dispatch in two volunteer sessions. Show its single owner after competing claims, then release before pickup, reassign, pick up and record receipt. Refresh to verify persistence and show the audit trail. Capture the conflict test and other controlled tests as measured outcomes. The public video must run under three minutes. [Official submission rules](https://www.wemakedevs.org/aws/winter/rules).

**Pilot learning.** If practitioner contacts become available, walk through a recent real dispatch and check who confirms quantities, who can authorize urgency and whether drivers self-claim. Compare the time to assemble or reconstruct a dispatch with the existing process. Track confirmed on-time shelter receipt, unresolved discrepancies per dispatch and the rate at which operators bypass the tool. If participants predominantly use one collection point or send directly to street outreach, test whether the simpler stock and receipt workflow offers more value than multi-site allocation.

## 10. Assumptions and risks

| Assumption or risk | Decision for the MVP and validation signal |
|---|---|
| A single coordinator can confirm needs and make dispatch decisions. | Use one coordinator account. In a stakeholder walk-through, check whether a shelter or collection point needs independent approval authority. |
| Invited volunteers can take a specific trip when it is offered. | Use the claim and release flow for the demo. Validate whether volunteer self-claim, fixed routes or coordinator assignment best matches field practice. |
| Strict urgency sorting may repeatedly leave routine requests open. | Show the quantities and age of uncovered requests before approval. Ask coordinators when older routine requests should move up in priority. |
| A confirmed short receipt can tie up stock and demand until manually resolved. | Show a pending quantity and the last recorded custody information. Deliver quantity-level reconciliation before a field pilot. |
| The event deadline limits how much can be exercised end to end. | Prioritize the verified transaction, reassignment and receipt journey. Protect recording time and make secondary visuals conditional on that journey working. |

## 11. Decisions for approval

1. Use the coordinator as the primary account holder and record caretaker acknowledgements through the coordinator. Use two invited volunteer identities in the demo.
2. Use the proposed urgency-first rule with visible shortfalls and require human approval before reserving goods. Compare it with oldest-confirmed-first on the same inputs.
3. Make pre-pickup reassignment and exact-quantity receipts part of P0. Preserve custody for unresolved post-pickup exceptions and defer split receipt, return and transfer settlement to P1.
4. Keep maps and weather outside the deadline-critical workflow. Use one clearly labeled synthetic campaign and expose durable AWS-backed operations in the recording, subject to deployment authorization.

Phase 3 can translate these decisions into architecture, data consistency, API and test design after approval. Application coding and provisioning have their own later approval gates.
