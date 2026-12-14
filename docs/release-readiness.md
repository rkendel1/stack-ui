# Release readiness — 0.6.1 to 0.13.0

Status (2026-12-14): **0.12.0 is the `latest` on npm. 0.13.0 is prepared on a branch, not tagged and not
published** ([0.13.0](#0130-minor)); publishing needs the owner. Earlier status, kept as written:

Status (2026-12-02): **0.10.0 is published on npm** (`latest`; tarballs identical to
`releases/0.10.0/packages.SHA256SUMS`). **0.11.0 is prepared on a branch, not tagged and not published**: both
need the owner after merge. The 0.6.1 notes below are kept as they were written.

## What was checked (2026-11-01)

| Check | Result |
|---|---|
| Branch applies to `main` | Rebased onto `main` (d3c19a2) with no conflicts |
| Full suite (`pnpm test`) | Build, boundary check, types, unit tests and browser tests: all pass (numbers in the PR) |
| Packages consumable by an independent project | `pnpm pack` tarballs installed into an empty project outside the workspace. React server rendering, `html.js`, `states`, `brand` and `THEME_INIT_SCRIPT` all work. TypeScript resolves the types under `nodenext` and under `bundler` with a DOM lib. `tokens.css` and `core.css` resolve for bundlers (Node itself cannot import CSS, as expected) |
| Framework-neutral core, thin binding | Unchanged. `core` has no dependencies, and `react` peers on `react` and `@stack-ui/core` only. The boundary check passes (no network, storage outside `theme.js`, markup parsing or product imports) |
| Conformance through the installed bin | **Defect found and fixed.** Run through `node_modules/.bin/stack-ui-conformance` (a symlink), it skipped every check and exited 0. It now compares real paths. A test runs it through a symlink and expects failure |
| Conformance messages | **Improved.** A missing footer was reported as 10 failures, 9 of them consequences of the first. It is now one message that names the fix. Out-of-date family links are reported in one line that points at a stale vendored copy |
| Version identity | **Defect found and fixed.** "0.6.0" named more than one set of files: two products vendored it before the type declarations existed. Each version's contents are now recorded in `releases/<version>/`. CI fails if a build differs from the recorded manifest for its version (`scripts/check-release-manifest.mjs`). The registry identifies each product's copy by checksum |
| Release automation | `.github/workflows/release.yml`. On a `v*` tag it verifies the tag against the package version, runs the full suite, checks the manifest, and attaches the static release and the three package tarballs to a GitHub release. npm publishing is a separate job that runs only when `NPM_PUBLISH` is `true` and `NPM_TOKEN` exists |

## Changes in 0.6.1 (patch)

- The conformance checker works through its installed bin link.
- Conformance reports a missing footer once.
- `releases/0.6.0` and `releases/0.6.1` manifests.
- `scripts/vendor-packages.mjs`: the supported way to vendor the packages until npm.
- The portfolio registry and its checker.

Component APIs, tokens and DOM structure are unchanged from 0.6.0.

## 0.6.2 (patch)

- **Defect found while adopting the feltdb.com blog and docs.** The conformance checker failed every page whose
  shared header React rendered on the server. The renderer separates adjacent text nodes with `<!-- -->`
  markers, so "A Boundry product" was never found as one string. The checker now ignores HTML comments. A
  test renders `SiteHeader` and `SiteFooter` with `react-dom/server` and checks the result. Earlier sites
  passed only because their family link was hand-written JSX.

## 0.7.0 (minor)

- **Conformance app mode.** `conformance.mjs --product <id> --app` checks an application: the app shell
  (`Shell`, or a frame marked `data-stack-shell`), a `<main>` landmark, the "A Boundry product" link and
  the theme control, with no `SiteFooter` (D33). Apps no longer allow-list a failure.
- **Theme control check fixed.** It was a text search for `data-stack-theme-control`, which an inlined
  `stack-ui-core.js` or theme script satisfied. It now requires a control element carrying the attribute
  in the page's markup, in both modes; element checks ignore `<script>`, `<style>` and `<template>`
  contents (D33). The site-mode messages and arguments are unchanged.
- **`Shell` theme select carries `data-stack-theme-control`** (dom, html and React, from the shared view
  tree; D34). Its class `stack-shell__theme` is unchanged.
- **New mappings** `appboundry.deployment.status`, `appboundry.deployment.step`,
  `authboundry.studio.attached` and `authboundry.studio.protection` (D35).

## 0.11.0 (minor)

Prepared 2026-12-02 for the Organizational EVE control plane (org-agent CP-31, CP-32, CP-36, CP-37).

**New**
- **EVE in the portfolio (D41).** `PORTFOLIO` gains `{ id: 'eve', name: 'EVE', mark: 'EV', category:
  'Organizational agent', href: 'https://boundry.company/ecosystem/#eve' }`; `PortfolioId` includes `'eve'`;
  `brand.json` `products.eve` equals the company accent (`#0a5ce8` / `#8ab4ff`, `"$accent": "company"`,
  enforced by the token build). No new colour; no other product's accent changes.
  - **Portfolio-wide effect:** every Boundry product that upgrades lists EVE in its Shell's "Other Boundry
    products" and in its `SiteFooter` family list; site-mode conformance then expects that footer link.
  - **Owner actions:** confirm the proposed `mark` and `category`; add an EVE entry to `rkendel1/boundry`
    `content/products.json` (on 2026-12-02 `boundry.company/ecosystem/` had no `#eve` entry, so the href's
    anchor is dangling until then); supply logo artwork if EVE gets one (none is held).
- **EVE field mappings (D41):** `orgeve.invocation.status`, `orgeve.approval.status`,
  `orgeve.knowledge.lifecycle`, `orgeve.memory.status`, `orgeve.connection.status`, `orgeve.grant.status`,
  `orgeve.capability.state`, `orgeve.run.status`, `orgeve.decision.outcome`, `orgeve.provider.health`
  (contract §6.3), each tested to map exactly its source enum.
- **Conformance gate (D42, contract §10.1).** Rule ids on every check; app mode checks foundation use on
  rendered pages and product CSS; `--source` checks the product's own source; `--exceptions` reads a register
  in which unlisted violations, stale entries and entries without a reason or retirement condition fail. The
  JavaScript API adds `conformanceReport()` and `RULES` next to `checkConformance()`.
- **stack-ui's own CI** runs `pnpm test:conformance` (an EVE fixture rendered on the server, 23 mutations,
  each failing for its own rule and passing only when registered) and a browser test that snapshots the
  fixture rendered by React in Chromium.

**Changed behaviour**
- `conformance.mjs --app` reports violations it did not report in 0.10.0 (D42). `checkConformance()` still
  returns strings, and every 0.10.0 message is unchanged; the command line appends ` [rule]` to them.
- Nothing else: no component, class, DOM structure, token or existing tone mapping changed.

**Migration**
- An application upgrading to 0.11.0 runs the gate with `--source` and `--exceptions` and fixes or registers
  what it reports (`docs/release.md`). Vendored copies of stack-ui stay out of `--source`.
- org-agent: retire `E-1` (EVE is in the portfolio) and `E-2` (use `field="orgeve.…"`), and move its
  exception register to the format above (`rule` must be a rule id, `path` a glob).

**Prepared artefacts (2026-12-02, Node 22.23.5, pnpm 10.28.0).** `releases/0.11.0/packages.SHA256SUMS` and
`static.SHA256SUMS` recorded by `scripts/release-manifest.mjs`; `check-release-manifest.mjs` passes. `pnpm pack`
of each package is reproducible and its contents equal the packages manifest file for file:

| Tarball | SHA-256 |
|---|---|
| `stack-ui-core-0.11.0.tgz` | `185f3c0c072d8e79c3dfb33889cda12bf03f6b072c8f916be23505c41f83aa41` |
| `stack-ui-react-0.11.0.tgz` | `3b88c7fbba483972c7c70d6382769652c5dad603340db7508093f5a1f96e767a` |
| `stack-ui-tokens-0.11.0.tgz` | `bbf2eaade281625697bb84c8ea0ca381a70e7426f355b1f364244081b2c60193` |

To release after merge (owner): tag `v0.11.0`; the release workflow re-verifies and attaches the tarballs;
npm publishing stays the opt-in job.

**Not in 0.11.0:** `ActionMenu` (D43), `Drawer`, `Notification`, `Skeleton`, `List`, `StepList` (D26); a
searchable picker, a budget meter and a schema-driven input form (one product each). Nothing was published.

## 0.12.0 (minor)

**New**
- Collab Space state mappings `collab.session.status`, `collab.decision.status`, `collab.commitment.status`
  (D44, awaiting owner confirmation).
- `conformance.mjs --independent <id>` for applications outside the portfolio, with rule `family-claim` (D45).
- Collab Space cross-product mappings `collab.source.standing` and `collab.consumer.state` (D46, awaiting owner
  confirmation).

**Fixed**
- React: hyphenated SVG attributes are camel-cased (no `stroke-width` warning from the Shell sidebar toggle).
- React types: `TextField` accepts `type` `date`, `time` and `datetime-local` (the core already rendered them).
- Conformance `--source`: a `role` passed to the shared `Dialog`/`ConfirmAction` is no longer `local-dialog`.

**Changed behaviour:** none for existing adopters; no component, class, token or existing mapping changed.
Versioned 0.12.0 because the new mappings and flag make it minor.

## 0.13.0 (minor)

Migration guide, breaking changes and the product-by-product checklist: [shell-0.13-migration.md](shell-0.13-migration.md).

**New**
- Shell identity and account menu: `user`, `accountMenu`, `accountLabel`; the theme control moves into the menu
  (native `popover`). Branding: `product.logo`, `product.icon` (light/dark), `product.accent`. `actions` slot (D48).
- Icon rail as the default collapsed sidebar, with tooltips and flyouts; nested navigation with disclosure;
  item icons; current-page indicator (D48).
- `narrowNavigation: 'menu'` is a modal drawer: scrim, close button, focus trap, `inert` page, Escape (D48).
- `useShellState()` (React) and `StackUI.dom.mountShell()`; `readSidebarPreference`/`storeSidebarPreference` in
  `theme.js`.
- `Icon` and `ICON_NAMES`.
- Tokens: `color-bg-hover`, `color-bg-selected`, `motion-duration-slow`, `motion-ease-emphasized`,
  `motion-ease-exit`; radii 6/8/12px; quieter canvas and borders; refined shadows (contrast tests: 123 pairs).
- Reference application `examples/app` (`pnpm example:app`) with the shell and the agent controls (D39), tested
  in a real browser (`tests/browser/app.test.mjs`).

**Changed behaviour** (details in the migration guide §2): theme control location; nav link structure;
`sidebarCollapsed` shows the rail; "Other Boundry products" opt-in and the family link moves to the sidebar
foot (D47); menu mode is modal; React 19 image preload hints; `product.accent` must be hex.

**Fixed for React 18** (found while preparing this release, before it shipped): the binding writes
`popovertarget` and `inert=""` under React 18, which knows neither prop. Checked by hand with React 18.3.1; the
automated suite runs React 19.

**Not changed:** component names, existing class names, token names, state mappings, `SiteHeader`,
`SiteFooter`, conformance rules. No consuming product has been updated (see the checklist).

## Decisions needed before npm publishing

*(Written for 0.6.1. Since then the packages were published under `@stack-ui` from 0.8.1, with the MIT
license; D9's rename question remains open.)*

1. **Scope (D9).** Neither `@stack-ui` nor `@boundry` exists on the npm registry
   (`registry.npmjs.org/-/org/stack-ui/package` answers "Scope not found"). Availability can only be
   confirmed by creating the org under the owner's account. Publishing under `@stack-ui` keeps every
   import in the six consuming products unchanged. Publishing as `@boundry/*` is a rename: a major
   release with a migration note.
2. **License.** Decided: MIT (owner, 2026-11-11; released in 0.8.1). Each package carries its `LICENSE`.
3. **Credentials.** An `NPM_TOKEN` secret and the `NPM_PUBLISH` repository variable.

Until then products vendor the release (the static release, or `scripts/vendor-packages.mjs`). The
temporary vendoring **cannot be eliminated without publishing**. It is checksummed, and the registry
identifies every copy.

## Recommended sequence

1. Merge the stack-ui PR.
2. The owner tags `v0.6.1`. The release workflow creates the GitHub release with its assets. This is
   publishing, so it needs the owner's go-ahead.
3. Each product re-vendors 0.6.1 in its own PR, or, after npm publishing, replaces `file:` dependencies
   with the published version.
4. Run `node scripts/check-registry.mjs --root <checkouts> --write` and commit the regenerated registry.
