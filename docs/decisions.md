# Decisions

Status of each entry: **Decided** (recommended, PR1 asks for approval),
**Deferred** (to a named PR), or **Open** (needs the owner's input).

## Material decisions

### D1 — The design system lives in a new neutral repository — Decided
- **Decision:** `rkendel1/stack-ui`, created for this PR, owned by the platform owner.
- **Alternatives:** (a) packages in `rkendel1/appport`: rejected; FeltDB depends
  on no `@appport/*` package and would gain one, and the application boundary
  would also own presentation. (b) packages in one product repository: rejected;
  makes other products depend on a product, and Compute cannot publish npm
  packages from Cargo. (c) copy-paste per product: the current state; produced
  the drift in audit §5.

### D2 — Framework-neutral core, React as a thin binding — Decided
- **Why:** three of five product UIs have no framework (Compute, AppPort
  services, AppBoundry), and Compute has no build step (audit §2).
- **Alternatives:** React-only library (excludes three products); Web Components
  (requires JS for styling-only adoption, and server-rendered pages would need
  hydration; reconsider for interactive widgets in PR3 if `dom.js` grows).

### D3 — State is shown on independent axes — Decided
- Condition, operation outcome, goal, verification, freshness, capability
  (contract §6.1). **Why:** every product already distinguishes at least two of
  these (Compute complete/active/converged; FeltDB committed/integrity;
  AppBoundry active/verified) and every UI flattens them (audit §5.4).
- **Alternative:** a single status colour scale; rejected because it forces the
  inference of verification from health.

### D4 — Mappings are keyed by source field, not string — Decided
- **Why:** identical words differ by field (Compute `ready` is an in-progress
  release phase and also verified readiness, audit §5.2; Compute job `timed_out`
  is a definite failure while a request timeout is an unknown outcome).

### D5 — Shell builds on `AppPort/ui/1`; it links out, never embeds — Decided
- **Why:** a published, validated, tested protocol already exists
  (`appport:packages/protocol/src/ui.ts`, Compute host). Embedding would need a
  shared session or runtime; the brief forbids both.
- **Alternatives:** iframe or micro-frontend host (new runtime layer, auth
  coupling); a new registry service (new authority).

### D6 — Token values are finalized in PR2a, not PR1 — Deferred (PR2a)
- PR1 fixes names, categories, contrast thresholds and direction (contract §3).
  Values are chosen against rendered Compute and Studio screens.

### D7 — FeltDB's two Studios — Decided (2026-11-03)
- **Decision (owner):** rebuild the hosted Studio on `@feltdb/studio`. The website renders
  `HostedStudio` from `@feltdb/studio/hosted`, which shares its frame, navigation and
  components with `StudioApp`; the website's own 5,504-line Studio is deleted
  (rkendel1/flow_db#461 and this branch). Platform admin is a separate surface, in the
  shared `Shell`.
- **Original question:**
- `packages/studio` (architecturally governed, ships in `@feltdb/core`) vs
  `website/app/studio/page.tsx` (hosted). PR2 adopts in `packages/studio`.
  Whether the website Studio is replaced, embedded or kept is a FeltDB product
  decision.

### D8 — Dynamic product directory — Deferred (after PR6)
- `otherProducts` is static per deployment until at least three products
  publish `AppPort/ui/1` contributions.

### D9 — npm scope and repository name — Open (unchanged in 0.6.0)
- `@stack-ui/*` is a placeholder. Scope availability was not checked.
  Candidates: a new scope, or publishing under an existing owned scope.
- 0.6.0 describes the system publicly as "the Boundry design foundation (Stack
  UI)" in documentation only. Package names, CSS class prefixes (`stack-`),
  custom properties (`--stack-*`), the storage key and the global `StackUI`
  are unchanged. A rename would be breaking for six vendored consumers, so it
  waits for the owner's decision on the scope (for example `@boundry/ui`) and
  then ships as one major release with a migration note.

### D10 — AppBoundry's AppPort packages — Open (outside this programme, affects PR6)
- `rkendel1/appboundry` carries private 1.0.0 copies of `@appport/core` and
  `@appport/protocol` diverged from `rkendel1/appport` (published 1.0.4 / 1.0.3).
  PR6 needs only CSS, so it is not blocked, but AppBoundry cannot publish an
  `AppPort/ui/1` contribution until it consumes the published protocol.

### D11 — Visual regression — Deferred again (PR3 → after PR4)
- **Decision:** no screenshot baselines yet. Layout and accessibility are
  asserted instead: axe in both themes at 1280 and 640px in each product and
  also at 320px on the design-system shell page, no page-level horizontal
  scroll, and DOM parity between React and `dom.js`.
- **Why:** baselines are only stable when they are recorded on the same image
  that compares them. Font rasterization differs between a developer machine
  and the GitHub runner image, and the token font stack falls back to system
  fonts, so baselines recorded here would fail in CI for reasons unrelated to
  the code. Doing it properly means pinning a webfont in the gallery and
  recording baselines from a CI job, which is worth doing once a third product
  (AppPort services, PR4) consumes the components.
- **Revisit when:** PR4 lands, or sooner if a visual regression slips past
  review.

### D12 — Icons stay as text glyphs — Decided (PR3)
- **Decision:** the sort indicators (`▲ ▼ ↕`), status glyphs and the shell's
  product mark stay as text, marked `aria-hidden` where a word already says the
  same thing. No SVG icon set.
- **Why:** PR3 added tables and tabs but no menus, and every glyph sits next to
  text that carries the meaning, so an icon set would add assets and a
  licensing choice without changing what anyone can read. Revisit when a
  component needs an icon with no text beside it.

### D13 — Search is a product slot — Decided (PR3)
- **Decision:** the shell's `search` is a slot the product fills with its own
  control. A shared search component (input, result list, keyboard model) is
  deferred.
- **Why:** of the two hosts only Studio has a search, and its behaviour
  (entity paths, flow names) is its own. One implementation is not enough to
  design a shared component from. Revisit when a second product exposes a
  supported search interface.

### D14 — Server-delivered pages render in the browser — Decided (PR4)
- **Decision:** AppPort services' pages are HTML documents its server sends
  with the design system inlined and a JSON page description; the browser
  renders the shell, forms and tables with `dom.js`. The design system has no
  server-side HTML string renderer.
- **Why:** every page's content is read from the product's API in the
  browser, so only the frame could be rendered on the server; a second
  renderer that writes markup strings would need its own escaping and its
  own parity tests to save a frame that appears a moment earlier. The JSON
  description is escaped so it cannot end its script element (tested).
- **Revisit when:** a product needs pages that work without JavaScript.

### D15 — A stateless classic build — Decided (PR4)
- **Decision:** the static release ships `stack-ui-core-stateless.js` beside
  the full build: the same API without `theme.js`. A product that keeps
  nothing in browser storage vendors it, omits the shell's theme control and
  follows the operating system's colour scheme, which `tokens.css` already
  does.
- **Why:** AppPort services tests that its pages, including the credential
  page, contain no browser storage code at all. The theme preference is
  optional (product-shell §2), so the build that includes it must be too.

### D16 — Dialog state lives in the renderer, not the view — Decided (PR4)
- **Decision:** `Dialog` and `ConfirmAction` are stateless view trees like
  every component. Opening a modal and the typed confirmation text belong to
  the renderer: the `dom.js` helpers own the DOM they create (and also run the
  product's `action`, with its busy and error states), and the React binding
  opens the modal from `open` and keeps the typed text in state, while `busy`
  and `error` stay the product's props.
- **Why:** a view tree cannot call `showModal()`, and changing attributes a
  renderer owns underneath it is the bug PR3 fixed in Tabs. Keeping the view
  stateless keeps React and `dom.js` renders identical (criterion 1).

### D17 — Evidence without a check is a record — Decided (PR5)
- **Decision:** `EvidenceSummary` shows a claim's verification only when the
  product checked it. A summary with no checked claim says "Recorded facts ·
  not independently verified".
- **Why:** an AuthBoundry decision record is what the evaluator saw and
  concluded; nothing on it is re-checked when the page shows it (contract
  §6.3). Drawing it with verification badges would claim checks nobody made;
  leaving the distinction unstated would let a reader assume them.

### D18 — The AuthBoundry portal keeps its own shell for now — Resolved 2026-11-03
- **Resolution (2026-11-03):** the owner asked for every post-sign-in experience on the foundation. The portal now
  renders in the shared `Shell`: capability-filtered navigation and per-application scoping are unchanged, the
  application-context switcher sits in the `context` slot, and navigation becomes a scrolling strip below 768px
  (rkendel1/authboundry#136).
- **Original decision:**
- **Decision:** PR5 draws the portal's sidebar with the tokens and adds
  `aria-current`, but does not replace it with the shared `Shell`.
- **Why:** the portal's navigation projects capabilities, scopes links to one
  application, and has an application-context switcher with its own stored
  selection; moving those into `Shell` slots is a change to how people move
  through the portal, which PR5's scope (statuses, errors, evidence) does not
  include. The sidebar is fixed-width and not yet responsive.

### D19 — Stale portal tests are reported, not rewritten — Decided (PR5)
- **Decision:** the portal CI runs the five unit-test files that pass on
  `main` and the new browser tests. The source-text tests that already fail
  (`application-console`, `application-discovery`, `portal-navigation`) and
  the four that need a running portal on a fixed port are left out, and
  reported to the owner.
- **Why:** they fail without this PR. One of them
  (`portal-navigation`) expects members not to see `/authority`,
  `/credentials` and `/developer`, which they now do; whether that is a
  regression or a stale test is a security question for the AuthBoundry
  owner, not something a UI PR should settle by editing the assertion.

### D20 — `public/app.js` is the AppBoundry portal's source — Decided (PR6)
- **Decision:** the cloud portal client is edited as the hand-written file it
  is; PR6 changes it in place and adds no build step.
- **Why:** nothing in the repository generates it (no bundler config, no
  script writes it, and the single squashed history has no source beside it),
  and four test files assert its text. Introducing a build would be a second
  change riding on a UI adoption.

### D21 — String-rendered pages serialize stack-ui's DOM output — Decided (PR6)
- **Decision:** a page that renders HTML strings gets each state from
  `StackUI.dom.<Component>(props).outerHTML` (the AppBoundry portal's
  `status()` and `verifiedBy()` helpers), never from markup it writes itself.
- **Why:** it is the same `createElement`/`textContent` path as every other
  product, the browser does the escaping, and the parity test can compare a
  page's states with `StackUI.dom` exactly. A screen that moves off strings
  returns a view tree and is mounted by `toDom` (the executions screen first).

### D22 — Conformance has a mapping but no portal view — Decided (PR6)
- **Decision:** `appboundry.conformance.status` is mapped and tested, but the
  cloud portal shows no conformance badge.
- **Why:** conformance reports are produced by the CLI
  (`appboundry:packages/cli/src/conformance.ts`) and no portal route returns
  them; showing one would need a server change, which PR6 does not make.

### D23 — Static sites render the shared components to HTML at build time — Decided (0.6.0)
- **Decision:** `@stack-ui/core/html` (`html.js`) serializes view trees to
  HTML text, so a site built ahead of time in Node can include `SiteHeader`
  and `SiteFooter`. The output parses to exactly the DOM `dom.js` builds, and
  a browser test checks this for every fixture. Every text node and attribute
  is escaped, and handlers are dropped. It is not in the classic build.
- **Why:** this is the "revisit when" of D14. Marketing sites must read and
  navigate with JavaScript off, and boundry.company is generated by a
  zero-dependency Node script. Hand-copying the footer's markup into each
  site would be a fifth copy of the drift `portfolio-assessment.md` §2
  documents. React sites need no serializer, because server rendering is
  the binding.

### D24 — Identity has one home, separate from semantics — Decided (0.6.0)
- **Decision:** company and product identity live in `tokens/src/brand.json`
  (colours) and `core/src/brand.js` (`PORTFOLIO`: names, categories, links).
  They are exposed as `--stack-brand-*` and as `--stack-product-accent`
  scoped by `[data-stack-product]`. Status, evidence, notice and action
  styles must not reference them, and a test enforces this.
- **Alternatives:** per-product theme files that override `--stack-*`
  (rejected: they would let a product recolour shared states, which contract
  §3.6 forbids), or keeping the accents in the boundry site (rejected: the
  sites and shells that need them cannot depend on a website repository).

### D25 — The portfolio links only to verified destinations — Decided (0.6.0)
- **Decision:** a product's `href` is its own domain only where that domain
  was checked to serve HTTPS (2026-11-01: feltdb.com, getfeltkit.com,
  appboundry.com, authboundry.com, boundry.company). AppPort (no site)
  links to its boundry.company ecosystem entry. (AgentBoundry, first listed
  here, is not a Boundry product and was removed, owner 2026-11-01.)
- **Revisit when:** AppPort publishes a site. The change is one line
  in `brand.js`.

### D26 — ActionMenu, Drawer, Skeleton and Notification stay deferred — Decided (0.6.0)
- **Decision:** they are not implemented in 0.6.0. These components ship:
  `Alert` (4 local copies), `Checkbox`/`FieldGroup` (5 products with raw
  checkboxes), `ActivityTimeline` (2), and the header, footer and theme
  switch (5 and 4).
- **Why:** the contract promotes a component when two products need it.
  ActionMenu has one use (FeltDB's account menu), Skeleton none, and
  Notification none. Drawer has two uses (the FeltKit dashboard and FeltDB's
  hosted Studio), but neither surface consumes Stack UI yet, so nothing
  could prove the shared contract in a real product.
- **Revisit when:** the FeltKit dashboard or the hosted FeltDB Studio adopts
  the shell (Drawer); a second product needs a resource menu (ActionMenu).

### D27 — Portfolio products' shells carry the Boundry family by default — Decided (0.6.0)
- **Decision:** `Shell({ product: { id } })` with a portfolio id adds "A
  Boundry product" (linking to boundry.company) to the bar, and lists every
  sibling product plus "About Boundry" under "Other Boundry products". It
  also sets `data-stack-product`, so the mark takes the product accent. A
  product passes `otherProducts` to choose its own list, or `family: false`
  to omit the family. A shell without a portfolio id (Compute) is unchanged.
- **Why:** the owner asked that every surface, applications included, shows
  that it belongs to Boundry and links to the company. D8's static list
  remains the mechanism. Its source is now the shared portfolio instead of
  each deployment's configuration.

### D28 — The platform blue is the Boundry blue — Decided (0.6.0)
- **Decision:** light action, link and focus colours move from `#2f5bd8` to
  `#0a5ce8` (hover `#084dc4`, active `#063fa3`). Dark mode moves to `#6ea3ff`
  and `#8ab4ff`. Status tones are unchanged.
- **Why:** contract §3.5 already called for "one blue platform accent", and
  the company mark now defines it. All contrast pairs still pass (tested).
  Under §9 this is a patch-level visual change, applied in a minor release.

### D29 — The mark is a vector redraw until the master file is committed — Open
- The owner supplied the logo as an image in conversation. The SVG in
  `tokens/brand/` was drawn to match it and checked by eye. The owner should
  commit the master artwork (SVG preferred) and the wordmark, and confirm
  the dark-background (reversed) gradient, which was derived, not supplied.

### D30 — Product accents follow each product's existing identity — Decided, owner to confirm (0.6.0)
- **Decision:** FeltDB's accent is green (`#18754a` / `#42e58d`, its site's
  `--green` and text green), FeltKit's is teal (`#0b7f6e` / `#3fd8c4`, the
  teal of its logo and site), and AppBoundry's is violet (`#6a3fd0` /
  `#b49cf5`, from its logo). AuthBoundry and AppPort keep boundry.company's
  values, because they have no accent of their own.
- **Why:** the brief says each product keeps its own accent. The muted
  umber, ochre and forest values on boundry.company matched none of the
  real logos (blue-teal, blue-teal-green, and navy-blue-violet). FeltKit's
  blue primary was not chosen because it equals the company blue, so the
  product would be indistinguishable from Boundry. AppBoundry's site cyan
  was not chosen because it is nearly identical to FeltKit's teal; violet,
  also from its logo, keeps the two apart.
- **Owner to confirm:** these are identity choices. Changing one is a patch
  release, gated by the contrast tests.

### D31 — A version's contents are recorded and never change — Decided (0.6.1)
- **Decision:** `releases/<version>/{static,packages}.SHA256SUMS` record exactly what a version
  contains. CI fails when a build differs from its version's manifest
  (`scripts/check-release-manifest.mjs`). `scripts/check-registry.mjs` identifies the release each
  product vendors by checksum.
- **Why:** "0.6.0" named more than one set of files: two products vendored it before its type
  declarations were added. Until packages are published, a version string alone cannot tell a reviewer
  what a product runs.

### D32 — "Execution" on boundry.company is capability execution — Recommended, owner to decide
- **Finding:** AppBoundry executes one authorized capability per request and records it. It does not run
  agents. The agent loop is in stack-agent, and Compute is the agent-neutral machine; neither is a
  Boundry product. See `docs/execution-ownership.md`.
- **Recommendation:** rename the site's "Execution" foundation "Capability execution" (AppBoundry with
  AppPort). Describe no Boundry product as an agent runtime unless the owner brings one into the
  portfolio.

### D33 — Conformance has an app mode, and reads markup, not scripts — Decided (0.7.0)
- **Decision:** `conformance.mjs --product <id> --app` checks an application. Instead of `SiteHeader` and
  `SiteFooter` it requires the app shell (an element with class `stack-shell`, or the product's own frame
  marked `data-stack-shell`), a `<main>` landmark, and an `<a href="https://boundry.company">` whose visible
  text says "A Boundry product" (contract §10). In both modes the theme control must be a control element
  (`select`, `input`, `button`, `fieldset` or `role="radiogroup"`) carrying `data-stack-theme-control`, and
  every element check reads the page with `<script>`, `<style>`, `<template>` contents and comments
  removed. `THEME_INIT_SCRIPT` is still found in the whole file. `--company` with `--app` is refused.
- **Why:** applications have a shell, not a website footer, so their conformance tests allow-list the
  "missing SiteFooter" failure (the AppBoundry artifact portal and host console:
  `appboundry:packages/appboundry/test/portal-design-foundation.test.ts`,
  `appboundry:studio/test/stack-ui.test.ts`). The
  theme-control check was a text search: an inlined `stack-ui-core.js` names the attribute, so a page with
  no control passed (`docs/adoption-report.md`, 2026-11-03). A product's own frame is accepted with an
  explicit marker, not inferred, so a page cannot pass app mode by accident.
- **Compatibility:** the site-mode arguments and failure messages are unchanged, and the boundry.company,
  appboundry.com and authboundry.com builds in the checkouts pass the new checker as they passed the old
  one. A page whose only theme control is rendered by a script now fails; that is the false positive
  being removed. Client-rendered apps pass a snapshot of the rendered document.
- **Alternatives:** inferring an app from the absence of a footer (rejected: a website that lost its footer
  would silently pass as an app), or parsing scripts for rendered markup (rejected: undecidable, and the
  point is what the page actually shows).

### D34 — The Shell theme select carries data-stack-theme-control — Decided (0.7.0)
- **Decision:** the `Shell` theme `select` gets the same `data-stack-theme-control` attribute as
  `ThemeSwitch`, in the shared view tree, so the dom, html and React bindings all render it. The class
  `stack-shell__theme` stays.
- **Why:** app-mode conformance recognises a theme control by that attribute. Products already select
  `[data-stack-theme-control],.stack-shell__theme` (AuthBoundry's theme script), so the addition breaks no
  selector. Adding an attribute is a minor change under contract §9.

### D35 — Deployment and Studio states are foundation mappings — Decided, owners to confirm (0.7.0)
- **Decision:** four condition fields, each mapping exactly what the product emits; any other value
  renders `unknown` with its raw word.

  | Field | Value → tone (label) |
  |---|---|
  | `appboundry.deployment.status` | running → positive; available → neutral; stopped → neutral |
  | `appboundry.deployment.step` | complete → positive; failed → critical; pending → neutral ("Not run") |
  | `authboundry.studio.attached` | true → positive ("Attached"); false → attention ("Not attached") |
  | `authboundry.studio.protection` | active → positive; inactive → neutral; unreachable → attention ("Upstream unreachable") |

- **Sources:** `appboundry:packages/cli/src/commands.ts` — host catalog entries are `running | stopped`
  (what `/appboundry/api/applications` and host discovery report), deployment records `running |
  available`, source-deployment steps `pending | complete | failed`. `authboundry:crates/cli/src/studio.rs`
  — the attachment endpoint answers `attached` and `reachable` booleans; Studio's page shows protection
  Active, Inactive, or Inactive with "upstream unreachable".
- **Why these tones:** they keep the local choices of the AppBoundry portal and console and of Studio,
  except in two places. A step left `pending` in a finished response never ran (an earlier step failed),
  so it is "Not run", not the console's "In progress". An attached application whose upstream does not
  answer is a problem a person can act on, so it is attention, not Studio's neutral "Inactive". AppBoundry
  writes no failed deployment status; failure is the operation outcome and the failed step, so no failed
  value is invented for the status field.
- **Names:** `authboundry.studio.*` keeps the existing `authboundry.<entity>.<field>` form, and keeps
  Studio's local application apart from the control-plane `authboundry.application.status`. Protection is
  per attached application, not per route, so it is not `authboundry.route.*`.
- **Not mapped yet:** host discovery `lifecycle.observed` (`running | stopped | unknown`) and
  `lifecycle.authority` (`running | stopped | recoverable`); no screen shows them.

## Verified facts versus unresolved questions

| Verified (see audit citations) | Unresolved |
|---|---|
| Compute UI is vanilla JS embedded in the binary; 149 API routes; parity-tested | Whether a stale condition can be induced from the browser harness (acceptance 10 uses a unit test + the existing Rust test) |
| FeltDB Studio is React with honest-unavailable primitives; no browser tests | Which Studio users reach (D7); driving a reconciliation through the UI in a browser test (PR2 tests the committed card by server rendering instead) |
| AppPort core/SDK/protocol are in `rkendel1/appport`; `AppPort/ui/1` is published | Whether `appport()` serves management HTML (Compute docs say no) |
| AuthBoundry portal is Next + Tailwind with no tokens; not in CI | Runtime behaviour of `/authorization` (shape mismatch verified in source only) |
| AppBoundry portal is a 99 KB string-template SPA, dark only, two badge tones | `public/app.js` is hand-written (D20) |
| No a11y or visual regression tests anywhere | Real keyboard/screen-reader behaviour (nothing was run) |

## Intentionally deferred until implementation

- Exact token values and the product-mark treatment (PR2a).
- Icon set: evaluated in PR3 and kept as glyphs (D12).
- Data table virtualization, charting, diff viewers (product-owned until two
  products need the same one).
- Internationalization: all products are English-only today; components accept
  product-supplied text so localization stays possible.
- Hygiene items found during the audit (AuthBoundry committed credentials and
  `node_modules`, stale lockfiles and docs) are reported to owners, not fixed here.

### D36 — Embedded components are checked on their host page — Decided (0.7.0 docs)
- **Decision:** contract §10 applies to pages. A component embedded in another product's
  page (the embedded FeltDB `StudioApp`) is checked as part of that page and may be drawn
  in one theme without a theme control; standalone and hosted pages always offer
  system, light and dark.
- **Why:** `product-shell.md` §2 allowed one-theme products to omit the control while
  §10 required one on every page. The only one-theme surface is an embed, whose host
  owns the theme; theming the embed would push its dark rules into third-party pages.

### D37 — The Shell offers an opt-in narrow menu; the strip stays the default — Decided (owner, 2026-11-11; released in 0.8.0)
- **Decision:** `Shell` takes `narrowNavigation: 'strip' | 'menu'` (default `'strip'`).
  Menu mode hides the navigation behind a button in the bar below 768px and needs the
  product to own the open state (`navigationOpen`, `onNavigationToggle`). It changes
  nothing above 768px and nothing for products that do not opt in.
- **Why:** a browser extension's side panel (PersonalOS, about 400px wide all the time)
  is never wide enough for the sidebar, and a strip there shows two or three of eight
  destinations. The owner asked for a menu, governed by the shared Shell rather than
  built per app, while keeping the existing behaviour available: the strip by default,
  a menu where the host is narrow by nature.
- **Uses:** one so far (the PersonalOS extension panel). It is a mode of an existing
  component, not a new component; a second use is expected from other products'
  narrow hosts and should be recorded here when it lands.
- **Kept out:** no state inside the shell, no storage, no focus trap (the menu is
  inline under the bar, not modal), no automatic open/close on resize.
- **0.8.0 (minor, additive):** `narrowNavigation`, `navigationOpen`, `onNavigationToggle`, `menuLabel` on
  `Shell` (React and `dom.js`), the `stack-shell__menu-button` part and the `stack-shell--menu` /
  `stack-shell--menu-open` modifiers. Fixes shipped with it: Escape on the menu button closes the menu;
  the skip link stays clipped until focused wherever the shell sits. Nothing changes for products that do
  not opt in.

### D38 — The foundation is MIT-licensed — Decided (owner, 2026-11-11; released in 0.8.1)
- **Decision:** `@stack-ui/tokens`, `@stack-ui/core` and `@stack-ui/react` are MIT (`LICENSE` at the
  repository root and in each package, so vendored and packed copies carry it). Copyright as FeltKit's.
- **Why:** open-source products vendor the foundation (PersonalOS, an open-source FeltKit starter), and
  an `UNLICENSED` copy cannot be redistributed. It also settles the license item in
  `release-readiness.md` for npm publishing.
- **0.8.1 (patch):** license only; no code, token, class or DOM change.


### D39 — Agent control primitives are foundation components — Decided (owner, 2026-11-19; released in 0.10.0)
- **Decision:** `AgentStatus`, `AgentControls`, `AgentUpdateComposer` and `AgentUpdateList`, with the field
  mappings `appport.agent.phase` and `appport.agent.instruction.state`, are foundation components. They render
  AppPort's `appport.agent-control/1` (`appport:spec/agent-control-1.md`): a task's phase, work in flight,
  updates coming and queued, and each update's state and the agent's resolution. Every state is a prop from
  the platform; no component infers state from its own clicks, and callbacks only report intent.
- **Pause, interrupt and stop stay separate buttons**, enabled from the phase. They show SVG icons (20-unit grid,
  `currentColor`, so they follow the button variant and theme); each button's name is its accessible name and
  tooltip, and `labels: true` shows the words beside the icons. Font glyphs were tried first and rendered too
  small and inconsistently across fonts.
- **The controls live in the composer, as in a chat box.** `AgentUpdateComposer` with `controls` is one box: the
  text on top and a toolbar along its bottom edge, "update coming" on the left and pause or resume, interrupt, stop
  and send on the right, send last. Enter sends, Shift+Enter is a new line. `AgentControls` remains for products that
  place the controls elsewhere; both use one button builder. Send reads the field itself, so it works without the
  product re-rendering on every keystroke, and blank text is never sent. Only phases the contract
  defines enable anything. Stop ends the task, so products confirm it (`ConfirmAction`) before calling the
  platform.
- **Received is not queued plus something else.** The platform has one state for an update that has arrived
  and waits for the agent's next checkpoint; the label says both ("Received, queued") rather than inventing a
  second state the platform does not have. The progress track (Coming → Received → Incorporating →
  Incorporated) shows where an update is on the normal path; a conflict, withdrawal or abandonment is off it.
- **Exception to the two-products rule (contract §9), by the owner's direction.** The uses are the FeltKit
  Studio Agent screen and FeltKit applications' own agent surfaces, both FeltKit-built; AppPort defines the
  contract so other providers can serve it, but no second provider exists yet. The owner directed these be
  reusable foundation primitives rather than FeltKit-only components. Revisit if a second product needs a
  different shape.
- **Minor release (0.10.0) when published:** four new components and two mappings; no existing class, DOM
  structure or tone mapping changes. Products pinned to 0.9.0 (FeltKit Studio) adopt them on upgrade.

### D40 — Shell sidebar rows can carry detail, a count and an action; the sidebar collapses — Decided (owner, 2026-11-19; released in 0.10.0)
- **Problem seen in a product:** sidebar rows built by the product (a name, a second line, a count or a Track
  button) drew past the sidebar's edge over the page, because the Shell only offered a label and nothing kept
  richer rows inside its 220px column.
- **Decision:** a navigation item may have `detail` (a muted second line), `meta` (a trailing count) and `action`
  (a control beside the link, never inside it). The row is a grid whose text column shrinks and wraps
  (`overflow-wrap: anywhere`), so the count and action always fit; the sidebar clips anything still wider instead
  of drawing over `<main>`. A plain item renders exactly as before (its label is the link's own text), so this is
  not a DOM change for existing products.
- **Collapse:** with `onSidebarToggle` the bar shows a button that hides the sidebar at 768px and wider and gives
  the page the whole width; `sidebarCollapsed` is the product's state (it may remember it; the foundation keeps no
  storage), as with the narrow menu (D37). Below 768px the strip or menu applies and the button is not shown.
- **Minor (0.10.0, with D39).**

### D41 — EVE is a portfolio product with the company accent, and its states are foundation mappings — Decided (owner, 2026-12-02; 0.11.0)
- **Decision (owner):** Organizational EVE (`rkendel1/org-agent`) joins the portfolio as id `eve`, name `EVE`,
  with the Boundry company accent (`--stack-brand-accent`: `#0a5ce8` light, `#8ab4ff` dark) as its product
  accent. No new colour, no EVE-only design system, no change to any other product's accent.
- **Implementation:** `brand.json` `products.eve` repeats the company values with `"$accent": "company"`;
  the token build fails if they differ, and a unit test checks that EVE alone uses the company accent. The
  entry stays plain hex so `rkendel1/boundry` and other readers of `brand.json` need no change.
- **Proposals awaiting the owner** (not decided by the owner): `mark: 'EV'`, `category: 'Organizational
  agent'`, and `href: 'https://boundry.company/ecosystem/#eve'` (AppPort's precedent for a product with no
  site, D25). On 2026-12-02 `boundry.company/ecosystem/` had no `#eve` entry, so the link lands on the
  ecosystem page without an anchor until an EVE entry is added to `rkendel1/boundry`
  `content/products.json`. No logo artwork exists; the Shell shows the text mark.
- **Portfolio-wide effect:** every product that upgrades to 0.11.0 lists EVE under "Other Boundry products"
  in its Shell and in the `SiteFooter` family list, and site-mode conformance then expects a footer link
  to EVE's href (which `SiteFooter` renders).
- **Mappings:** ten condition fields, each mapping exactly the values org-agent's enum declares
  (`orgeve.invocation.status`, `orgeve.approval.status`, `orgeve.knowledge.lifecycle`,
  `orgeve.memory.status`, `orgeve.connection.status`, `orgeve.grant.status`, `orgeve.capability.state`,
  `orgeve.run.status`, `orgeve.decision.outcome`, `orgeve.provider.health`; contract §6.3). `conflict` is
  `attention` (nothing changed), never `critical`; `unknown` is `unknown`; `used` approvals are `neutral`
  (approved is not executed); a recorded `deny` is `neutral` while the refusal that answered a call is the
  invocation's `refused` (`critical`). The field prefix `orgeve` follows org-agent's audit; the portfolio id
  is `eve`. Owners to confirm the tones, as with D35.
- **Promotion rule:** mappings are data a product adds in the same release cycle (contract §9), not
  components, so the two-uses rule does not apply. No component was added for EVE.

### D42 — Conformance checks foundation use, with recorded exceptions — Decided (owner requirement, 2026-12-02; 0.11.0)
- **Problem:** the checker caught redefined tokens and restyled state classes, but not a product's own status
  badges, tables, dialogs, tabs, sidebar or theme switch, nor `confirm()`/`prompt()` (org-agent's audit,
  §0.3). "Never use local badges" was a convention, not a check.
- **Decision:** every check has a rule id. In app mode the checker also reads the rendered pages and the
  product's CSS for local status badges, tables, dialogs, tabs, navigation outside the Shell, tabs used as
  product navigation, local themes, unprefixed tokens, palette references, hard-coded colours and restyled
  shared components; `--source` reads the product's own source for the same patterns plus `confirm(`,
  `prompt(`, explicit `StatusIndicator` tones and status-to-colour maps (contract §10). `--exceptions`
  names a JSON register: an unlisted violation fails, an entry that matches nothing fails, and an entry
  without a reason or retirement condition fails. Nothing depends on a product declaring that it conforms.
- **Why default-on in app mode:** an opt-in flag could be left out; the owner's requirement is that a
  developer cannot add these without an explicit exception. Site mode is unchanged (marketing pages
  legitimately have content tables), and `--source` applies in either mode when given.
- **Compatibility (minor, as D33 was):** existing app-mode adopters may see new failures when they upgrade;
  each is fixed or registered as an exception in the upgrade PR. A run on AppBoundry's studios source and
  on org-agent's console (2026-12-02) found the patterns the audit lists and no rule firing on the shared
  components themselves; a vendored copy of stack-ui passed as `--source` is reported, so vendored code
  stays out of `--source` (as `vendor/` directories already are).
- **Limits:** the checks are patterns over markup, CSS and source, not a parser of every framework: a
  recreated component with neutral class names and no table, dialog, tab or nav semantics is still a
  review item (org-agent IMPLEMENTATION-PLAN §7a).

### D43 — ActionMenu stays deferred in 0.11.0 — Decided (0.11.0)
- **Considered:** EVE needs per-resource actions (rotate, revoke, renew), and D26 records FeltDB's account
  menu as the first use.
- **Why not now:** FeltDB's use is an account menu, not a resource menu, and its source could not be read to
  confirm a shared shape; EVE's actions work today as `Button`s, which conformance allows. Building it from
  one confirmed shape would be the speculative component the promotion rule exists to prevent.
- **Revisit when:** a second product's resource menu is documented (props and keyboard model), or FeltDB's
  menu is confirmed to share EVE's shape.

### D44 — Collab Space states are foundation mappings — Proposed (needs owner confirmation; 0.12.0)
- **Problem:** Collab Space (a FeltKit application outside the Boundry portfolio) shows session, decision and
  commitment statuses. With no mapping, `StatusIndicator` renders them in the unknown tone with "?", and
  conformance forbids the product from choosing a tone itself (`direct-tone`).
- **Decision:** `collab.session.status` (completed positive, active good, planned neutral),
  `collab.decision.status` (accepted positive, proposed good, rejected and superseded neutral) and
  `collab.commitment.status` (completed positive, in_progress good, blocked attention, open and cancelled
  neutral). Listed in the contract's "Collab Space" table; unit tests pin every value.
- **Why in the foundation:** D4 keys mappings by source field so that a tone is decided once, here, not per
  product. The alternative — the product mapping states to colours — is exactly what `direct-tone` forbids.
- **Open for the owner:** whether a non-portfolio product's fields belong in `states.js` (the `collab.`
  prefix keeps them apart), and whether "superseded" should be neutral or attention.

### D45 — Conformance for independent applications (`--independent <id>`) — Proposed (0.12.0)
- **Problem:** 0.11.0 refuses `--product` ids outside the portfolio, so an application that adopts stack-ui
  but is not a Boundry product (Collab Space) cannot run the gate at all — and an unchecked adopter is the
  case D42 exists to prevent.
- **Decision:** `--independent <id>` (app mode only) runs every app-mode check except the product-id check,
  and adds `family-claim`: the page must not carry the "A Boundry product" family link. Ids in the portfolio,
  the company site, ids starting with `stack` and malformed ids are refused, so the flag cannot be used to
  skip a portfolio product's identity check. A non-portfolio `--product` error now names the flag.
- **Limits:** the id is not registered anywhere; it only labels output. Four unit tests cover acceptance,
  refusal of portfolio ids, refusal without `--app`, and `family-claim`.

### D46 — Collab Space cross-product standings — Proposed (needs owner confirmation; 0.12.0)
- **Problem:** Collab Space's Slice 4 shows, for a decision promoted from another product, what the last read
  of that product found, and whether another product's reading of a decision is stale. Without mappings these
  render as label-only "?" indicators: `unavailable` (the source did not answer) and `inaccessible` (the source
  refused) then look alike, though one is the network and the other is the source's authorization.
- **Decision:** `collab.source.standing` — current positive; changed and inaccessible attention (a person
  should look; a refusal is an access fact, not a failure, so nothing is critical, as D44); unavailable
  unknown (undetermined, like Compute's unreachable); retired neutral (history). `collab.consumer.state` —
  current positive, stale attention. Unit tests pin every value and that the two refusals differ in label.
- **Open for the owner:** the same as D44, and whether `inaccessible` should be critical.

### 0.12.0 fixes found by Collab Space adoption
- **React SVG presentation attributes:** `toReact` passed `stroke-width` through unchanged and React warned
  on every Shell render (sidebar toggle icon). Hyphenated attributes other than `aria-*`/`data-*` are now
  camel-cased; a browser parity test fails without the fix.
- **TextField date types:** the core already rendered `type="date" | "time" | "datetime-local"`; the React
  declaration did not allow them, so adopters had to cast. The types, a fixture and a type test now cover
  them. No DOM change.
- **`--source` false positive on the shared Dialog:** `<Dialog role="alertdialog">` (Dialog's own prop) was
  reported as `local-dialog`. Role attributes inside a `Dialog` or `ConfirmAction` opening tag are no longer
  reported; the same role on a product's own element still is (unit test fails without the fix).

### D47 — The shell's portfolio coupling is one link; the product list is opt-in — Decided (owner direction, 2026-12-14; 0.13.0)
- **Supersedes part of D27.** A portfolio product's shell still links to boundry.company with "A Boundry
  product" (conformance requires it, contract §10), but the link sits at the foot of the sidebar instead of the
  bar, and the "Other Boundry products" list is no longer added by default. A product that wants a product
  switcher passes `otherProducts`.
- **Why:** the owner's modernization brief asked for no product or internal names in navigation unless needed,
  and for a header that carries only identity, branding, account and global actions. Every product listing
  every sibling in its primary navigation put six or more foreign destinations next to the product's own.
- **Effect:** visible in every portfolio product that upgrades; no conformance change. `SiteFooter` on marketing
  sites still lists the family (brand.md §7).

### D48 — Shell 0.13.0: identity, account menu, icon rail, nested navigation, drawer, Icon — Decided (owner direction, 2026-12-14; 0.13.0)
- **Decision:** the Shell takes `user` (from the product's authenticated session; nothing is invented), an
  `accountMenu` in a native `popover` that also holds the theme control, branding (`product.logo`, `icon`,
  light/dark variants, hex `accent`), `actions`, nested navigation with disclosure, an icon rail as the default
  collapsed sidebar (`sidebarCollapse: 'hide'` keeps the old behaviour), and a modal drawer for
  `narrowNavigation: 'menu'`. `Icon` is a new component with 32 named icons.
- **State stays with the product** (D37, D40). `useShellState()` and `mountShell()` are optional helpers that
  hold it. The collapsed preference is stored through `theme.js` (`stack-ui.sidebar`), so `theme.js` remains the
  only storage module, and the stateless classic build has no persistence.
- **Native platform first:** the popover API gives Escape, light dismiss and focus return without script; the
  drawer sets `inert` on the header and `<main>` while open. No bottom navigation: no product has shown a need.
- **Exception to the two-products rule (contract §9) for `Icon`, by the owner's direction:** the shell rail and
  account menu need icons in every product, and products should not each draw their own. Revisit if products
  need icons outside this set.
- **Minor (0.13.0)** with the visible changes listed in [shell-0.13-migration.md](shell-0.13-migration.md) §2.

### D49 — AppBoundry's hosted-application states are foundation mappings — Decided (0.14.0)

The AppBoundry cloud portal now centres the organization's hosted application. It shows one state and one health per
application, derived by `apps/cloud-portal/src/application-status.ts` from the hosting records, and the deployment records
behind them. Until now it rendered those, the holder's lifecycle outcomes and runtime reports, access states and hosting
stages with a local tone map. That was registered as the exception `appboundry-tone-without-field`, retired by "stack-ui
adds fields for these states".

0.14.0 adds the fields:

- `appboundry.application.state`
- `appboundry.application.health`
- `appboundry.deployment.state`
- `appboundry.lifecycle.outcome`
- `appboundry.runtime.state`
- `appboundry.access.state`
- `appboundry.hosting.stage`
- `appboundry.network.grant`

Each value is mapped from the source type it comes from. Lifecycle (state) and health stay two fields, because a running
application can be unhealthy. A failed update while the previous version serves is `running` plus an attention item in the
product, not `failed`. `unknown` health is "Not reported", never positive. A stop asked for and not yet confirmed by the host is `stopping` (progress): the application still serves. A minor release: new mappings only.

