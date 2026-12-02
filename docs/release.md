# Release and maintenance

## Versioning

- The three packages (`tokens`, `core`, `react`) release together under one version. `package-static.mjs`
  refuses to package mismatched versions.
- Versioning is semver as in contract §9. **Breaking:** removing or renaming a token, class, part, prop,
  state or portfolio id, changing DOM structure, or remapping a source value to another tone. **Minor:** new
  components, tokens, mappings, portfolio products, or product accents. **Patch:** value tuning within the
  contrast tests, and bug fixes.
- Changes to identity values (accent hex, mark artwork) are patch releases when every contrast test still
  passes.

## Release steps

1. `pnpm test` is green: build, boundary check, types, unit, and browser (parity, axe in four theme
   combinations, keyboard, responsive, brand).
2. Bump all three `package.json` versions and the React peer range. Record the change in `docs/decisions.md`.
3. Run `node scripts/package-static.mjs`, then `node scripts/release-manifest.mjs` to record the
   version's contents in `releases/<version>/` (D31). CI rejects any later change to those files under
   the same version. It writes `release/stack-ui-static-<version>/` and its `.tar.gz`,
   containing:
   - `LICENSE` (MIT);
   - `tokens.css` and `tokens-light.css`;
   - `core.css`;
   - the full and stateless classic builds;
   - `esm/` (`states`, `brand`, `view`, `charts`, `html`, `theme`) for Node-built static sites;
   - `brand/` (`brand.json` and the mark SVGs);
   - `VERSION` and `SHA256SUMS`.
4. The owner tags `v<version>`. `.github/workflows/release.yml` re-verifies everything and attaches the
   static release and the package tarballs to a GitHub release. npm publishing is opt-in
   (`docs/release-readiness.md`).

## How products consume it

| Product kind | Mechanism | Upgrade |
|---|---|---|
| No build (Compute, AppBoundry portal, AppPort services, AppWorks) | Vendor the static release with its `SHA256SUMS`. A test in the product checks the checksums | An ordinary product PR |
| Node-built static site (boundry.company) | Vendor the static release (`esm/`, CSS, `brand/`). The build imports `esm/html.js` | An ordinary product PR |
| React / Next (FeltDB, FeltKit and AuthBoundry websites, FeltDB Studio, the EVE control plane) | The exact published npm version (0.10.0 is published, checksum-identical to its manifest), with CI checking the installed files against `releases/<version>/packages.SHA256SUMS`; or `node scripts/vendor-packages.mjs <product>/vendor/stack-ui` with `file:` dependencies | An ordinary product PR |

No product depends on another product at runtime. Portfolio links are plain hyperlinks.

## Conformance every adopting product keeps

Every adopting build runs `conformance.mjs`, which ships in the static release and in `@stack-ui/core` as
`bin/conformance.mjs` (`docs/building-with-the-foundation.md`):

```sh
node conformance.mjs --product <id> --html <built pages> --css <own css> --require-header-family   # a product site
node conformance.mjs --company --html <built pages> --css <own css>                                # boundry.company
node conformance.mjs --product <id> --app --html <app pages> --css <own css>                       # an application (0.7.0)
node conformance.mjs --product <id> --app --html <app pages> --css <own css> --source <src> --exceptions <file>  # (0.11.0)
```
 It checks the built pages and the product's
own CSS for the items below and fails the build on any of them. These are tested in
`tests/unit/conformance.test.mjs`.

- The vendored files match the release checksums.
- `data-stack-product` is set to the product's portfolio id on the site or app root.
- Light and dark themes follow the OS by default, a theme control is present, and `THEME_INIT_SCRIPT`
  (or an equivalent) runs before first paint.
- The header shows "A Boundry product" and the footer shows the Boundry family (`SiteHeader` and
  `SiteFooter`). An application runs the check with `--app` (0.7.0) and needs the app shell instead: the
  shared `Shell` (or its own frame marked `data-stack-shell`), a `<main>` landmark, and the "A Boundry
  product" link to boundry.company. The exact markers are in contract §10.
- The theme control and the other element checks are read from the page's markup, never from the text of
  an inlined script, style or template (0.7.0). A client-rendered app checks a snapshot of its rendered
  document.
- No product CSS redefines `--stack-*` tokens or recolours `.stack-status*`, `.stack-verification*`,
  `.stack-alert*` or `.stack-button*`.
- Applications (0.11.0): no local status badges, tables, dialogs, tabs, navigation outside the Shell, theme
  mechanisms, unprefixed tokens, palette references, hard-coded colours or `confirm()`/`prompt()`, unless a
  registered exception says why and what retires it (contract §10.1). Tested in
  `tests/conformance/gate.test.mjs` (a mutation per rule) and, on a page rendered in Chromium,
  `tests/browser/conformance-gate.test.mjs`.
- Existing product tests stay green, and the product's own accessibility checks show no new serious or
  critical violations.

### The conformance gate in a product's CI (0.11.0)

1. **Install or vendor the exact release.** Once published, `npm install --save-exact @stack-ui/core@0.11.0
   @stack-ui/react@0.11.0 @stack-ui/tokens@0.11.0`, or vendor it (`scripts/vendor-packages.mjs`). In CI, run
   `sha256sum -c <stack-ui>/releases/0.11.0/packages.SHA256SUMS` inside `node_modules/@stack-ui` (its `core/`,
   `react/` and `tokens/` directories are the manifest's paths); this is how the published 0.10.0 tarballs
   were checked.
2. **Snapshot the rendered pages.** In the product's browser test, after each route renders, save
   `'<!doctype html>' + document.documentElement.outerHTML` to a directory such as `test-results/pages/`
   (one file per page, with dialogs open where a page has them). Server-rendered apps can render to files
   instead. stack-ui's own example: `tests/browser/conformance-gate.test.mjs`.
3. **Run the gate after the snapshots**, failing the build on a non-zero exit:

   ```sh
   npx stack-ui-conformance --product <id> --app \
     --html test-results/pages --css src/<product>.css --source src --exceptions stack-exceptions.json
   ```

   Pass every page, every product stylesheet (not the vendored ones) and the whole source directory in one
   run: an exception for a file the run did not read is reported as no longer occurring.
4. **Register what must stay, nothing else.** `stack-exceptions.json`:

   ```json
   { "exceptions": [
     { "id": "E-3", "rule": "local-table", "path": "src/RoleMatrix.tsx",
       "reason": "the role matrix is a two-axis grid DataTable does not model",
       "retiredBy": "a shared grid component, or the matrix redesigned as a list", "finding": "SC-07", "owner": "…" }
   ] }
   ```

   The failure output names each violation's rule (`[local-table]`) and path, so the entry can be written
   from it. Rule ids and what they catch: contract §10.1.

Upgrading an application to 0.11.0 can surface new failures in app mode (D42); fix them or register them in
the upgrade PR. Site mode without `--source` is unchanged.

## Maintenance

- **Adding a product:** add its accent to `brand.json` (the contrast tests gate it), its entry to `brand.js`,
  and its row to `docs/brand.md` §3.2 and `docs/product-identities.md`. This is a minor release. Every site
  that upgrades lists it automatically.
- **Changing a product's link** (a new domain goes live): verify that it serves HTTPS, edit `brand.js`, and
  ship a patch release.
- Adoption status per repository is tracked in `docs/adoption-report.md`.
