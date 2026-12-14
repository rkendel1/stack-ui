# The stack-ui API for the EVE control plane

Status: **0.11.0 (prepared on branch `claude/eve-control-plane-foundation`, not published; implemented as
described below)**. Base: 0.10.0, published on npm and checksum-identical to
`releases/0.10.0/packages.SHA256SUMS`. This is the exact surface the Organizational EVE control plane
(`rkendel1/org-agent`) may use. Anything not listed here is not shared: it is either a product extension
(`eve-*` classes, `--eve-*` tokens, composed from the components below) or a proposal that has to go through
stack-ui's promotion rule (contract §9: two real product uses).

Requirements come from org-agent's audit (`docs/control-plane/STACK-UI-AND-BOUNDARY-CONSISTENCY.md`, CP-31 to
CP-37). Settled there: product id `eve`, name `EVE`, accent = the Boundry company accent.

Legend: **0.10.0** = exists in the published 0.10.0 with these props. **New in 0.11.0** = added on this branch
(planned signature, final once released). **Product extension** = not provided, with the reason.

Imports: `@stack-ui/react` (React components and helpers), `@stack-ui/core/states` (mapping functions),
`@stack-ui/tokens/tokens.css` then `@stack-ui/core/core.css` then the product's CSS.

## 1. Shell, sidebar and product identity

| Need | API | Status |
|---|---|---|
| Application frame: bar, grouped left sidebar, `<main>`, skip link | `Shell({ product: { id, name, homeHref, mark? }, navigation: ShellNavItem[], context?, search?, account?, theme?, onNavigate?, narrowNavigation?: 'strip' \| 'menu', navigationOpen?, onNavigationToggle?, sidebarCollapsed?, onSidebarToggle?, sidebarLabel?, mainId?, otherProducts?, family?, activityHref? })` | 0.10.0 |
| Sidebar rows | `ShellNavItem { id, label, href, group?, order?, current?, detail?, meta?, action? }`; the product filters by permission (`navFor(can)`) and passes the result | 0.10.0 |
| Organization switcher (`TenantSwitcher`), user, sign out | Shell `context` and `account` slots. The controls themselves stay FeltKit's | 0.10.0 (slots) |
| Focus after a route change | `focusMain(id?)` after `onNavigate` routing | 0.10.0 |
| EVE's portfolio identity | `PORTFOLIO` entry (mark, category and href are proposals, see the next row) `{ id: 'eve', name: 'EVE', mark: 'EV', category: 'Organizational agent', href: 'https://boundry.company/ecosystem/#eve' }`; `portfolioProduct('eve')`; `PortfolioId` includes `'eve'`. `Shell({ product: { id: 'eve', name: 'EVE', homeHref: '/' } })` then renders `data-stack-product="eve"`, "A Boundry product" and the sibling products | **New in 0.11.0** |
| Entry fields still to confirm | **Owner actions.** (1) `href`: `https://boundry.company/ecosystem/` was fetched on 2026-12-02 and has entries `#feltkit`, `#feltdb`, `#appport`, `#appboundry`, `#authboundry` and **no `#eve`**, so the anchor is dangling until an EVE entry is added to `rkendel1/boundry` `content/products.json` (which `PORTFOLIO` mirrors). (2) `mark: 'EV'` and `category: 'Organizational agent'` are **proposals** of this release awaiting the owner's confirmation; only id, name and accent were decided. (3) No logo artwork exists; the Shell shows the text mark | Open |
| EVE's accent | `brand.json` `products.eve` = the company `brand-accent` (`#0a5ce8` light, `#8ab4ff` dark), checked equal by the token build and a unit test; `--stack-product-accent` inside `[data-stack-product="eve"]` | **New in 0.11.0** (no new colour) |
| Theme | `THEME_INIT_SCRIPT` in `<head>`; the Shell theme select (`theme: { preference, onChange }`) with `readThemePreference`/`setThemePreference`; attribute `data-stack-theme`, key `stack-ui.theme` | 0.10.0 |
| Family navigation in other products | Adding `eve` lists EVE under "Other Boundry products" in every product Shell and in every `SiteFooter` once that product upgrades | **New in 0.11.0** (portfolio-wide effect). From 0.13.0 the list appears only where a product passes `otherProducts` (D47) |

## 2. Page headers, breadcrumbs, contextual navigation

| Need | API | Status |
|---|---|---|
| Page title, status, actions | `PageHeader({ eyebrow?, title, description?, status?, actions?, meta?, headingLevel? })` | 0.10.0 |
| Resource path | `Breadcrumbs({ items: [{ label, href? }], label? })` | 0.10.0 |
| Sections of one resource | `Tabs({ tabs: [{ id, label, disabled?, reason?, badge? }], active?, onSelect?, label?, idPrefix?, panelId? })` + `TabPanel({ id, idPrefix?, active?, children })`. Tabs are for sections of one resource inside `<main>`, never product navigation (conformance rule `tab-navigation`) | 0.10.0 |
| Resource action menu (Rotate, Revoke, Renew) | Not provided. Use a row of `Button`s in `PageHeader.actions` or a table's actions column. `ActionMenu` stays deferred (D26); see §10 | Product: Buttons |

## 3. Tables, filtering, pagination, detail views

| Need | API | Status |
|---|---|---|
| Lists | `DataTable({ label, columns: [{ id, header, sortable?, align? }], rows: [{ key, cells, onSelect?, selected? }], sort?, onSort?, captionVisible?, loading?, loadingWhat?, error?, noMatch?, noMatchTitle?, noMatchBody?, emptyTitle?, emptyBody?, emptyAction? })`. Row actions are cells holding `Button`s | 0.10.0 |
| Filters | `FilterBar({ filters: [{ id, label, type?: 'text' \| 'select', value?, options? }], live?, onChange?, onSubmit?, onClear?, applied?, result? })` | 0.10.0 |
| Paging (cursor) | `Pagination({ hasPrevious?, hasNext?, onPrevious?, onNext?, summary? })`; no invented totals | 0.10.0 |
| Facts | `MetadataList({ items: [{ label, value?, hint?, mono? }] })` (missing → `—`) | 0.10.0 |
| Ids, refs, digests | `ResourceIdentity({ kind?, name?, id?, length?, href? })` (copyable full value) | 0.10.0 |
| Searchable picker (people, roles, applications, capabilities) | Not provided: one product needs it. Use `Select` or `Checkbox` in `FieldGroup` fed by existing queries; a search-as-you-type picker is an `eve-*` extension until a second product asks | Product extension |

## 4. Forms and validation

| Need | API | Status |
|---|---|---|
| Form with submit state | `Form({ label?, submitLabel?, submitVariant?, busy?, onSubmit?, actions?, layout? })` | 0.10.0 |
| Fields | `TextField({ label, name?, hint?, error?, required?, readOnly?, disabled?, value?, onChange?, type?, multiline?, rows?, … })`, `Select({ label, options, value?, onChange?, error?, … })`, `Checkbox({ label, checked?, onChange?, hint?, error? })`, `FieldGroup({ legend, hint?, error?, required?, children })`. Labels are always visible; `error` and `hint` are wired with `aria-describedby`; server errors go in `error` from the product's `code` | 0.10.0 |
| Labelled input built from a capability's JSON schema | Not provided: one product needs it. Compose `TextField`/`Select`/`Checkbox` | Product extension |

## 5. Dialogs and confirmation (replacing `confirm()` / `prompt()`)

| Need | API | Status |
|---|---|---|
| Destructive or authority-changing action | `ConfirmAction({ title, description?, consequences?: ReactNode[], confirmLabel, cancelLabel?, requireText?, requireTextLabel?, typed?, onTypedChange?, busy?, error?, onConfirm?, onCancel?, open? })`. `confirmLabel` names the action ("Withdraw approval"), never "OK"; `requireText` for irreversible deletes of named resources | 0.10.0 |
| Action that needs input (withdraw reason, reconcile evidence and note) | `Dialog({ title, description?, role?, open?, onClose?, actions?, children })` containing `Form` fields | 0.10.0 |
| Two choices (rotate: keep until expiry / end now) | `Dialog` with two `Button`s in `actions`, each naming its action | 0.10.0 |
| Framework-free pages | `confirmAction(props) → Promise<boolean>`, `formDialog({ title, fields, action? }) → Promise<values \| null>`, `openDialog(dialogEl)` | 0.10.0 |
| Enforcement | `confirm(` / `prompt(` in source fail conformance (rule `browser-dialog`) | **New in 0.11.0** |

## 6. Status, loading, empty, error, unavailable, freshness

| Need | API | Status |
|---|---|---|
| One state value | `StatusIndicator({ field, value, label?, detail? })` (mapped) or `({ tone, label })` (explicit; the 0.11.0 gate reports an explicit tone in source as `direct-tone`, so it needs a registered exception). Six tones; text always rendered | 0.10.0 |
| EVE's state fields | `field` values in §6.1 (`orgeve.*`), resolved by `resolve(field, value)`; unmapped values render `unknown` with the raw word | **New in 0.11.0** |
| Page states | `Loading({ what?, long? })`, `EmptyState({ variant?: 'empty' \| 'no-match', title?, body?, action?, headingLevel? })`, `ErrorPanel({ title?, message?, code?, requestId?, onRetry?, retryLabel?, actions? })`, `Unavailable({ status?: 'partial' \| 'unsupported', capability?, title?, reason?, headingLevel? })`, `Alert({ tone?: 'info' \| 'attention' \| 'critical', title?, actions?, children })` | 0.10.0 |
| Stale or disconnected data | `FreshnessLabel({ freshness: 'live' \| 'cached' \| 'stale' \| 'unknown', asOf?, source? })` | 0.10.0 |
| Request outcome (submitted … outcome_unknown) | `OUTCOMES`, `OUTCOME_LABELS` from `@stack-ui/core/states` for the words; shown in an `Alert` (`critical` for failed or rejected, `attention` for outcome_unknown, `info` otherwise) or as `Form`/`ConfirmAction` `busy` and `error`. A stored call outcome is `orgeve.invocation.status` | 0.10.0 |
| Skeleton placeholders, transient toasts | Not provided (`Skeleton`, `Notification` deferred, D26: no second use). Use `Loading` and `Alert` | Product: existing components |

### 6.1 EVE field mappings (new in 0.11.0)

Keyed by source field; each value set is copied from org-agent's enum (cited) and tested to match exactly.
Tone rules applied: `conflict` is never `critical` (nothing changed), `unknown` is never `positive`, deliberate end
states are `neutral`, and nothing becomes `positive` by default.

| Field (org-agent source) | positive | progress | attention | critical | neutral | unknown |
|---|---|---|---|---|---|---|
| `orgeve.invocation.status` (`feltkit/app.ts` invocations `status`) | succeeded | dispatched ("Awaiting result") | conflict ("Conflict: nothing changed") | failed, refused | — | unknown ("Outcome unknown") |
| `orgeve.approval.status` (`feltkit/app.ts` approvals `status`, BL-5) | approved | pending ("Pending approval") | invalidated ("No longer valid") | denied | used, withdrawn, expired | — |
| `orgeve.knowledge.lifecycle` (`feltkit/_knowledge.ts` `LIFECYCLE`) | accepted | proposed | disputed | — | superseded, rejected, withdrawn, retracted, archived, expired | — |
| `orgeve.memory.status` (`feltkit/_memory.ts` `STATUSES`) | active | proposed | disputed | — | superseded, expired, archived | — |
| `orgeve.connection.status` (`feltkit/app.ts` connections `status`) | active | pending | — | — | revoked | — |
| `orgeve.grant.status` (`feltkit/app.ts` capabilityGrants `status`) | authorized | — | — | — | revoked | — |
| `orgeve.capability.state` (`feltkit/apps.ts` `capabilityView`) | authorized | — | expired, unavailable | — | available, revoked | — |
| `orgeve.run.status` (`feltkit/app.ts` runs `status`) | completed | queued, running | waiting ("Waiting for approval") | failed | cancelled | — |
| `orgeve.decision.outcome` (`feltkit/app.ts` decisions `outcome`; a recorded decision) | allow ("Allowed") | — | approval_required ("Approval required") | — | deny ("Denied"), unsupported ("Not supported") | — |
| `orgeve.provider.health` (`feltkit/app.ts` provider `Health.state`) | ok ("Working") | — | rate_limited | auth_failed ("Key refused"), quota ("No credit"), rejected | — | unverified ("Not verified"), unavailable ("Unreachable") |

Notes:
- `dispatched` is in progress only while within its deadline; past it, org-agent itself reports `unknown`
  (`feltkit/apps.ts`), so the product passes the reported status, never a guess.
- An approval's `expired` *flag* on a pending or approved row (`feltkit/policy.ts`) is passed as the value
  `expired`; the stored status is otherwise shown as is.
- A refused call is the answer to the request (`critical`); the recorded decision that refused it is history
  (`orgeve.decision.outcome` `deny` → `neutral`), as AuthBoundry's live and recorded decisions are (contract §6.3).
- "Succeeded" is the application's report. A reconciliation or "verified with EVE" is an `EvidenceSummary` claim
  (without `verification` unless checks are listed), never a `VerificationBadge` `verified` on its own.
- Not mapped (derived in the UI, no stored enum): credential `ok/expiring/expired/replaced/unknown`, API key
  `expiring`, delegation `ok/expiring/expired`. Pass explicit `tone` + `label` from the product's one mapping
  module and register it (rule `direct-tone`), or add the field to stack-ui when it is stored.

## 7. Evidence, verification, timeline, session steering

| Need | API | Status |
|---|---|---|
| Claims and their checks | `EvidenceSummary({ title?, outcome?, claims: [{ label, value?, verification?, checks?, evidenceHref?, mono? }], source?, recordedAt? })`; a claim without `verification` is a record | 0.10.0 |
| A verification with checks | `VerificationBadge({ state, checks?, at?, evidenceHref? })`; `verified` needs ≥ 1 check | 0.10.0 |
| History, audit | `ActivityTimeline({ items: [{ at?, actor?, summary, status?, detail?, href? }], hasMore?, moreHref?, onMore?, loading?, error?, emptyTitle? })` | 0.10.0 |
| Run steering (pause, resume, interrupt, stop) | `AgentStatus`, `AgentControls`, `AgentUpdateComposer`, `AgentUpdateList` for `appport.agent-control/1` phases (D39). Whether EVE's FeltKit evidence states fit them is CP-34's comparison; phases the contract does not define enable nothing | 0.10.0 |
| Multi-step progress | `StepList` deferred (D26). Use `ActivityTimeline` with `StatusIndicator` per item | Product: existing components |

## 8. Charts and usage

| Need | API | Status |
|---|---|---|
| Daily cost, usage by application | `BarChart`, `StackedBarChart`, `LineChart`, `AreaChart` (`{ title, series, xType?, format?, table?, loading?, error?, … }`) | 0.10.0 |
| Inline trend | `Sparkline({ label, data, format? })` | 0.10.0 |
| Budget meter (spent / budget) | Not provided: no second product needs a meter. Show `MetadataList` values plus a horizontal `BarChart` (`orientation: 'horizontal'`, spent vs budget) | Product: existing components |

## 9. Accessibility and responsive behaviour

Built into every component above (contract §8): WCAG 2.2 AA, axe in both themes in stack-ui's CI, keyboard paths for
dialogs and tabs, usable at 320px, Shell strip or menu below 768px and a collapsible sidebar from 768px. EVE's own
pages keep their axe run; nothing extra is needed from stack-ui.

## 10. Conformance gate (new in 0.11.0)

```sh
stack-ui-conformance --product eve --app --html <rendered snapshots> --css <eve css> --source src --exceptions <file>
```

| Rule id | Catches |
|---|---|
| `theme-script`, `theme-control`, `product-id`, `app-shell`, `main-landmark`, `family-link` | the 0.10.0 app-mode markers (messages unchanged) |
| `token-redefinition`, `restyled-semantics` | the 0.10.0 CSS checks |
| `restyled-component`, `local-token`, `palette-reference`, `literal-colour` | other `.stack-*` classes restyled; custom properties not `--eve-*`; `--stack-palette-*`; hard-coded colours (CSS and inline styles) |
| `local-status-badge`, `direct-tone` | badge/pill/status classes or status-to-colour maps; `StatusIndicator` with `tone` or a status-to-tone map (E-2 until the product uses `orgeve.*` fields) |
| `local-table`, `local-dialog`, `local-tabs`, `local-navigation`, `local-component` | recreated table, dialog, tabs, sidebar/nav, and button/alert/loader/empty/timeline |
| `tab-navigation` | a tablist outside `<main>` (top-tab navigation, even with shared `Tabs`) |
| `local-theme` | own theme attribute, control, storage key, selectors, or OS-only theme rules |
| `browser-dialog` | `confirm(` / `prompt(` |

Exceptions file: `{ "exceptions": [ { "id", "rule", "path", "reason", "retiredBy", "finding"?, "owner"? } ] }`, `path`
a glob relative to where the gate runs. Unlisted violations fail; entries matching nothing fail; entries without a
reason or retirement condition, with an unknown rule or a repeated id, fail. Full table: contract §10.1; CI steps:
`docs/release.md`. org-agent's current `stack-exceptions.json` uses prose in `rule` and `path`; it needs rule ids and
globs to be read by the gate, and `E-1`/`E-2` retire with 0.11.0.

## 11. What 0.11.0 does not add, and why

- **`ActionMenu`.** D26 records one use (FeltDB's account menu, a different shape from a resource menu) and the
  FeltDB source could not be read to confirm the shape. EVE's resource actions work as `Button`s now. Propose it
  with both uses' shapes; until then no local menu component (the conformance rules do not forbid buttons).
- **`Drawer`, `Notification`, `Skeleton`, `List`, `StepList`.** Still no second product use recorded (D26).
- **No EVE-only components, colours or tokens.** Domain views (work lanes, memory and knowledge cards, role
  matrix) are `eve-*` extensions that compose the components above.
