# Shell 0.13.0 — migration, breaking changes and consumer checklist

Status (2026-12-14): **0.13.0 is prepared on a branch. It is not tagged and not published**, and no consuming
application has been changed. Publishing follows [docs/release.md](release.md) and needs the owner.
Decisions: D47 (portfolio coupling in the shell) and D48 (the 0.13.0 shell) in [decisions.md](decisions.md).

Nothing in this document claims that an application has adopted 0.13.0. Publishing the packages updates no
product: each product upgrades, is tested, and is deployed through its own process.

## 1. What changed in the shell

| Area | 0.12.0 | 0.13.0 |
|---|---|---|
| Header | Product name, family link, theme select, account slot | Product logo or mark and name, `actions` slot, **account button** (avatar, name, role) opening an account menu |
| Identity | `account` slot only (product-built) | `user: { name, role?, organization?, email?, avatar?, initials? }`. Nothing is invented: no role is shown unless the product passes one from its authenticated session |
| Account menu | none | Native `popover` (Escape, outside click and focus return come from the browser). Holds the identity, `accountMenu` items (links or actions, `danger`, `disabled`) and the **theme control** |
| Theme control | In the bar | **Inside the account menu** (still `data-stack-theme-control`, still stored by `theme.js`) |
| Branding | `product.mark` (text) | `product.logo { src, srcDark?, wordmark?, height? }`, `product.icon { src, srcDark? }`, `product.accent` (hex, or `{ light, dark }`). Defaults are neutral: no Boundry branding is forced |
| Sidebar at ≥768px | Collapse hides it | Collapse makes an **icon rail** (60px) with tooltips and flyouts for nested items; `sidebarCollapse: 'hide'` keeps the old behaviour |
| Navigation items | Flat, optional `group` | `icon`, nested `children` with disclosure (`expandedGroups`, `onGroupToggle`), current-page indicator |
| Below 768px | Strip (default) or menu | Strip stays the default (D37). `narrowNavigation: 'menu'` is now a **modal drawer**: scrim, close button, focus moves in and is trapped, header and main are `inert`, Escape closes and focus returns to the menu button |
| Family link | "A Boundry product" in the bar; "Other Boundry products" list in the sidebar by default | Family link at the **foot of the sidebar**; the other-products list appears only if the product passes `otherProducts` (D47) |
| State helpers | Product owns all state | Still true. Optional helpers: `useShellState()` (React) and `StackUI.dom.mountShell()` (framework-free) keep open/collapsed/group state, close the drawer when the viewport widens, and remember the collapsed preference through `theme.js` (`stack-ui.sidebar`) |
| Icons | none shared | `Icon({ name, label? })` and `ICON_NAMES` (32 stroke icons on a 20px grid) |
| Tokens | — | Radii 6/8/12px; `motion-duration-slow` (280ms), `motion-ease-emphasized`, `motion-ease-exit`; `color-bg-hover`, `color-bg-selected`; quieter borders and canvas; refined shadows. Every motion duration is zeroed under `prefers-reduced-motion` |

There is no footer in the app shell (unchanged; product pages are not marketing pages). `SiteHeader` and
`SiteFooter` for marketing sites are unchanged. There is no bottom navigation: no product has shown a need
for it, and the drawer covers narrow screens.

## 2. Breaking and visible changes

Component names, class names of existing elements, token names and state mappings are unchanged. These are
the changes an existing consumer can notice:

1. **Theme control moved into the account menu.** End-to-end tests that select the theme directly must first
   open the menu: click `#<mainId>-account-button` (default `#stack-main-account-button`), then use
   `[data-stack-theme-control]`. Products that pass `theme` keep the control; it is not removed.
2. **Navigation link text now has an icon span and a label span.** A link's accessible name is unchanged, but
   `textContent` checks against the `<a>` may include nothing extra only if no icon is set; selectors should
   use `.stack-shell__nav-label` or the accessible name (`getByRole('link', { name })`).
3. **`sidebarCollapsed: true` now shows the icon rail instead of hiding the sidebar.** Pass
   `sidebarCollapse: 'hide'` for the 0.12.0 behaviour. The toggle's accessible name is "Collapse sidebar" /
   "Expand sidebar" in rail mode ("Hide sidebar" / "Show sidebar" in hide mode).
4. **"Other Boundry products" is no longer added by default** (D47). A product that wants the list passes
   `otherProducts`. The single "A Boundry product" link moved from the bar to the sidebar foot.
5. **Menu mode is a modal drawer.** While it is open the header and `<main>` are `inert`. Tests that interact
   with the page while the menu is open must close it first.
6. **React 19 adds `<link rel="preload" as="image">`** for shell logos/avatars during server rendering. Markup
   comparisons that expect no `<link>` must ignore these hints.
7. **`product.accent` accepts hex colours only** and throws a `TypeError` otherwise (it is written into a
   `style` attribute; this prevents CSS injection).
8. **The `account` slot still works** but sits beside the new account button; move the content to `user` and
   `accountMenu` to get the shared menu, and do not render both.

**React 18.** React 18 knows neither `popoverTarget` nor `inert`. The binding passes `popovertarget` in
lowercase and `inert=""` under React 18 (camelCase and boolean under React 19). Checked by hand on this branch
with React 18.3.1 in Chromium: the account menu opens, Escape closes it and returns focus, the drawer makes
`<main>` inert and clears it on close, and React logs no warnings. The repository's automated suite runs React
19 only; a React 18 job is a follow-up.

## 3. How a consumer adopts 0.13.0

1. Upgrade all three packages together (`@stack-ui/tokens`, `@stack-ui/core`, `@stack-ui/react`) or vendor the
   0.13.0 static release (`scripts/vendor-packages.mjs`). Check the copy against `releases/0.13.0/`.
2. Pass the signed-in user from the product's **authenticated session**: `user={{ name, role, organization }}`.
   Do not hard-code a role.
3. Move account links (profile, organization settings, sign out) from the sidebar or the `account` slot into
   `accountMenu`. A destination appears in one place only: the sidebar is primary navigation, the account menu
   is user and organization settings, the header is identity, branding and global `actions`.
4. Give primary navigation items an `icon` (one of `ICON_NAMES`, or a product's own node) so the rail is
   legible. Items without an icon get a letter badge.
5. Use nested `children` instead of long flat groups where the product already has a hierarchy.
6. For the drawer, set `narrowNavigation: 'menu'` and either use `useShellState()` / `mountShell()` or keep
   owning `navigationOpen` yourself.
7. Set branding: `product.logo` or `product.icon` (with `srcDark` if needed) and `product.accent`.
8. Update tests per §2 (theme via account menu; nav labels).
9. Run the product's own suite, `stack-ui-conformance --app` on rendered pages, axe in both themes, and check
   320px, 390px, 768px and 1280px. Then deploy through the product's own process.

The reference application (`pnpm example:app`, `examples/app/app.jsx`) shows every step, including the agent
controls, and is covered by `tests/browser/app.test.mjs`.

## 4. Agent controls (D39) in this release

`AgentStatus`, `AgentControls` (signal "Update coming", pause, resume, interrupt with a reason, stop with
confirmation), `AgentUpdateComposer` and `AgentUpdateList` (withdraw a queued instruction) have been in the
foundation since 0.10.0, with the mappings `appport.agent.phase` and `appport.agent.instruction.state`. Until
now they had unit and parity tests only and no page showing them working. 0.13.0 adds the reference
application's task screen and real-browser tests of each flow (signal → send → incorporated; pause/resume;
interrupt with a reason; withdraw; stop confirmed and cancelled with Escape; controls disabled after stop; axe).

The components do no work themselves: the product sends each request to its agent runtime and passes the
resulting phase back. Whether a product's runtime implements `appport.agent-control/1` cannot be checked from
this repository.

## 5. Product-by-product checklist

Implementation and validation are tracked separately. **No consumer repository was reachable from this
session**, so every row is *not started / not validated*. Versions are the last recorded values in
`docs/registry.json`, not re-verified. "Shell" marks surfaces whose recorded integration uses the
application shell; others use only components or the marketing header/footer and can adopt without
modification (tokens and component polish only).

| Surface | Recorded version | Shell | Needs migration | Implementation | Validation |
|---|---|---|---|---|---|
| AuthBoundry portal | 0.7.0 | yes | §2.1, §2.2, §2.4; move account links to `accountMenu`; `user` from AuthBoundry session | not started | not validated |
| AppBoundry cloud portal | 0.7.0 | check | If Shell: as above | not started | not validated |
| AppBoundry artifact portal / host console | 0.7.0 | check | If Shell: as above | not started | not validated |
| AppPort developer studios | 0.7.0 | check | If Shell: as above | not started | not validated |
| FeltDB Studio and hosted Studio/admin | 0.7.0 | check | If Shell: as above; Drawer use (D26) may now be covered by menu mode | not started | not validated |
| FeltKit dashboard | 0.7.0 | check | If Shell: as above. **Agent controls**: confirm the Studio agent screen uses `AgentControls`/`AgentUpdateComposer` against its runtime | not started | not validated |
| Compute environment UI | 0.6.1 | yes (no portfolio id) | §2.1–§2.3; Work/Manage `context` slot unchanged | not started | not validated |
| AppWorks workspace / recipe studio | 0.6.1 / 0.6.2 | check | If Shell: as above | not started | not validated |
| AppPort services pages | 0.6.1 | check | If Shell: as above | not started | not validated |
| AuthBoundry hosted pages / Studio | 0.7.0 | check | If Shell: as above | not started | not validated |
| Organizational EVE control plane | not adopted | planned | Adopt Shell 0.13.0 directly; **agent controls** for run steering (eve-control-plane-api.md) | not started | not validated |
| Marketing sites (boundry.company, getfeltkit.com, authboundry.com, appboundry.com, feltdb.com) | 0.6.1–0.7.0 | no | None required; token polish only | not started | not validated |

"check" means the registry does not record whether the surface renders the shared `Shell`; confirm in the
product repository before planning the work. Many consumers are several minor versions behind (0.6.x–0.7.0);
0.8–0.12 release notes in [release-readiness.md](release-readiness.md) apply to them as well.
