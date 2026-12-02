# Product identities and UX direction

The foundation keeps products recognizably Boundry, and this document keeps each one purpose-built. For every
product it records the accent, what the product's interface is for, which shared components carry its
domain, and what must stay product-owned. A shared component is promoted only when two products need the
same one (contract §9).

Accents and ids are in `docs/brand.md` §3.2. Surfaces and their current adoption are in
`docs/portfolio-assessment.md`.

## FeltDB — durable state (`feltdb`, green)

- **Optimize for:** inspecting data, collections and schema; operations and history; integrity and evidence;
  administrative workflows.
- **Shared vocabulary:** `MetadataList` for record facts, `ResourceIdentity` for ids and digests,
  `VerificationBadge` for `integrity_verified` (check: content hash), `FreshnessLabel` for snapshot staleness,
  `Unavailable` for capabilities the deployment does not support, and `ActivityTimeline` for operation history.
- **Product-owned:** record and schema browsers, diff viewers, query consoles, the reconciliation view, and
  data-specific visualizations.
- **Voice:** exact and evidential. Say *committed* or *verified*, never "saved!".

## FeltKit — integrated developer platform (`feltkit`, teal)

- **Optimize for:** projects, creating applications, configuration, services, development loops, builds,
  deployment, managed infrastructure.
- **Shared vocabulary:** `Shell`, `PageHeader`, `Tabs`, `DataTable` for services and deployments, `StepList`
  (when promoted) and `StatusIndicator` for builds and deploys, `Form` and `Checkbox` for configuration,
  `Alert` for environment notices.
- **Product-owned:** the project canvas, code and command blocks, log streaming, and the service topology.
  FeltKit should read as a developer tool, with dense, code-forward screens, not as a generic admin
  dashboard.
- **Voice:** direct and imperative ("Deploy", "Connect FeltDB").

## AppBoundry — application boundaries (`appboundry`, violet)

- **Optimize for:** application boundaries, portability, compatibility, conformance, artifact inspection,
  verification evidence.
- **Shared vocabulary:** `EvidenceSummary` and `VerificationBadge` for attestation and conformance
  (`appboundry.*` mappings), `ResourceIdentity` for artifacts and digests, and `ActivityTimeline` for the
  execution ledger.
- **Product-owned:** contract and boundary diagrams, compatibility matrices, artifact explorers.
- **Rule:** compatible is not verified, and verified is not active. Each is shown on its own axis
  (contract §6.1).

## AuthBoundry — authority and delegation (`authboundry`, terracotta)

- **Optimize for:** principals, authority, grants, policies, delegation, authorization decisions, audit
  evidence.
- **Shared vocabulary:** `StatusIndicator` for decisions, with `deny` critical when it answers the user and
  neutral when it is history. `EvidenceSummary` shows decision records, which are recorded facts and never
  "verified" (D17). `ActivityTimeline` is the audit trail. `ConfirmAction` is for revoking.
- **Product-owned:** the policy editor, delegation graphs, and the grant explorer.
- **Rule:** trust comes from explicitness. Every allow or deny names who, what, which policy and when. An
  authority timeout is an unknown outcome, never a denial.

## AppPort — capability discovery (`appport`, steel blue)

- **Status:** a protocol and libraries. It will not have a public site (owner, 2026-11-03); boundry.company presents it and links its npm packages. AppPort services ships packaged
  management pages, which already use the foundation.
- **Optimize for:** catalogs, contracts, semantic metadata, invocation, integrations, configuration.
- **Rule:** discovering a capability does not authorize invoking it. Catalog views never show an invoke
  action as available unless the caller's authority says so. When authority is unknown, the view says
  unknown.

## Boundry — the company (company blue)

- boundry.company is the corporate destination, not a product. It leads with the mark and the thesis
  ("Boundry builds infrastructure for applications and agents"), presents the portfolio as one architecture,
  and links to every product's own site.

## EVE — the organization's agent and its control plane (`eve`, the Boundry company accent)

Organizational EVE (`rkendel1/org-agent`), added in 0.11.0 (D41). Id, name and accent are the owner's
decision; the mark `EV` and the category "Organizational agent" are proposals awaiting confirmation.

- **Optimize for:** what EVE may do and for whom (applications, capabilities, policies, approvals), what it
  did and with what outcome (runs, calls, decisions, evidence), what it knows (knowledge and memory), and
  what it costs (providers, usage, budget).
- **Shared vocabulary:** the `Shell` with grouped navigation (organization switcher in `context`, account in
  `account`); `DataTable` + `FilterBar` + `Pagination` for every list; `PageHeader` + `Breadcrumbs` + `Tabs`
  + `MetadataList` + `ResourceIdentity` for details; `StatusIndicator` with the `orgeve.*` mappings;
  `EvidenceSummary` for what an application reported (a record, not a verification) and `ActivityTimeline`
  for history; `ConfirmAction` for every revoke, rotate, withdraw, forget and delete; charts for usage. The
  exact API is `docs/eve-control-plane-api.md`.
- **Product-owned:** the work-sequence lanes, memory and knowledge cards, the role matrix, the input form
  built from a capability's schema, and a searchable picker, all as `eve-*` extensions composing shared
  components.
- **Voice:** truthful about outcomes. Say *the application reported success*, *outcome unknown*, *nothing
  changed*; never "done" for a call whose result is unknown.
