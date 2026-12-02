// The conformance gate's mutation suite (docs/release.md, "Conformance every adopting
// product keeps"). A conforming EVE page (eve/src/App.jsx and eve.css) is rendered on the
// server, then the checker runs over the rendered snapshot, the CSS and the source, exactly
// as a product's CI does. Each mutation below adds one kind of drift; it must fail for the
// named rule (and no other), pass once the violation is registered as an exception, and the
// exception must fail again once the violation is gone.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { THEME_INIT_SCRIPT } from '../../packages/core/src/theme.js';

const root = new URL('../../', import.meta.url).pathname;
export const fixture = {
  app: readFileSync(new URL('./eve/src/App.jsx', import.meta.url), 'utf8'),
  css: readFileSync(new URL('./eve/src/eve.css', import.meta.url), 'utf8'),
};
export const cli = join(root, 'packages/core/bin/conformance.mjs');
export const tokens = join(root, 'packages/tokens/css/tokens.css');

const replaceOnce = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`mutation anchor not found: ${from.slice(0, 60)}`);
  return text.replace(from, to);
};
const inMain = (snippet) => (app) => replaceOnce(app, '<div className="eve-lanes">', `${snippet}\n      <div className="eve-lanes">`);
const addCss = (rule) => (css) => `${css}\n${rule}\n`;
const conflict = '<StatusIndicator field="orgeve.invocation.status" value="conflict" />';

/// One kind of drift each: [name, rules it must fail with, change to { app, css }].
export const MUTATIONS = [
  ['a local status badge', ['local-status-badge'], { app: (a) => replaceOnce(a, conflict, '<span className="badge warn">conflict</span>') }],
  ['a status-to-colour map', ['local-status-badge'], { app: (a) => `${a}\nexport const STATE = { succeeded: 'ok', failed: 'bad', unknown: 'warn' };\n` }],
  ['an explicit tone instead of a mapped field', ['direct-tone'], { app: (a) => replaceOnce(a, conflict, '<StatusIndicator tone="attention" label="Conflict" />') }],
  ['a redefined --stack-* token', ['token-redefinition'], { css: addCss(':root { --stack-color-action-primary-bg: var(--eve-lane-rule); }') }],
  ['a restyled shared status', ['restyled-semantics'], { css: addCss('.stack-status--critical .stack-status__glyph { color: var(--eve-lane-rule); }') }],
  ['a restyled shared component', ['restyled-component'], { css: addCss('.stack-table__table { border-spacing: 0; }') }],
  ['an unprefixed product token', ['local-token'], { css: addCss(':root { --accent: var(--stack-color-text-link); }') }],
  ['a hard-coded colour', ['literal-colour'], { css: addCss('.eve-lane { background: #fafafa; }') }],
  ['a palette token', ['palette-reference'], { css: addCss('.eve-lane { outline-color: var(--stack-palette-blue-600); }') }],
  ['a theme selector of its own', ['local-theme'], { css: addCss('[data-theme="dark"] .eve-lane { border-color: var(--eve-lane-rule); }') }],
  ['an OS theme rule that ignores the chosen theme', ['local-theme'], { css: addCss('@media (prefers-color-scheme: dark) { .eve-lane { border-color: var(--eve-lane-rule); } }') }],
  ['a theme switch of its own', ['local-theme'], { app: inMain('<button type="button" className="eve-theme-toggle">Dark</button>') }],
  ['theme storage of its own', ['local-theme'], { app: (a) => `${a}\nexport const setDark = () => localStorage.setItem('app:theme', 'dark');\n` }],
  ['a local table', ['local-table'], { app: inMain('<table className="caps"><tbody><tr><td>Capability</td></tr></tbody></table>') }],
  ['a local dialog', ['local-dialog'], { app: inMain('<div role="dialog" aria-label="Withdraw approval"><p>Withdraw?</p></div>') }],
  ['local tabs', ['local-tabs'], { app: inMain('<div className="eve-switch" role="tablist"><button type="button" role="tab" aria-selected="true">Calls</button></div>') }],
  ['top-tab navigation built by the product', ['local-navigation'], { app: (a) => replaceOnce(a, 'context={<span className="eve-organization">Acme</span>}', 'context={<nav aria-label="Sections"><a href="/">Home</a><a href="/applications">Applications</a></nav>}') }],
  ['shared Tabs used as product navigation', ['tab-navigation'], { app: (a) => replaceOnce(a, 'context={<span className="eve-organization">Acme</span>}', 'context={<Tabs label="Sections" idPrefix="top" tabs={[{ id: \'home\', label: \'Home\' }, { id: \'apps\', label: \'Applications\' }]} active="apps" />}') }],
  ['a sidebar of its own', ['local-navigation'], { app: inMain('<aside aria-label="More"><a href="/settings">Settings</a></aside>') }],
  ['window.confirm', ['browser-dialog'], { app: (a) => replaceOnce(a, '<Button label="Revoke connection" variant="danger" />', '<Button label="Revoke connection" variant="danger" onClick={() => window.confirm(\'Revoke?\')} />') }],
  ['prompt', ['browser-dialog'], { app: (a) => `${a}\nexport const askReason = () => prompt('Why withdraw?');\n` }],
  ['a hand-drawn chart bar', ['literal-colour'], { app: inMain('<div className="eve-cost" style={{ width: \'40%\', background: \'#2f855a\' }} />') }],
  ['a local loading spinner', ['local-component'], { app: inMain('<p className="eve-spinner">Loading</p>') }],
  ['no Boundry family link', ['family-link'], { app: (a) => replaceOnce(a, "product={{ id: 'eve', name: 'EVE', homeHref: '/' }}", "product={{ id: 'eve', name: 'EVE', homeHref: '/' }}\n      family={false}") }],
];

/// Writes the fixture (mutated) into a fresh directory and renders its page.
export async function materialize({ app = fixture.app, css = fixture.css } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'stack-ui-gate-'));
  mkdirSync(join(dir, 'src'));
  mkdirSync(join(dir, 'out'));
  writeFileSync(join(dir, 'src/App.jsx'), app);
  writeFileSync(join(dir, 'src/eve.css'), css);
  const bundle = join(dir, 'render.mjs');
  await build({
    stdin: { contents: `${app}\nexport { renderToString } from 'react-dom/server';\nexport { createElement } from 'react';\n`, loader: 'jsx', resolveDir: root, sourcefile: 'App.jsx' },
    bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: bundle, logLevel: 'silent',
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  });
  const { App, renderToString, createElement } = await import(pathToFileURL(bundle).href);
  const body = renderToString(createElement(App));
  writeFileSync(join(dir, 'out/index.html'), `<!doctype html><html lang="en" data-stack-product="eve"><head><meta charset="utf-8"><title>EVE</title><script>${THEME_INIT_SCRIPT}</script></head><body>${body}</body></html>`);
  rmSync(bundle);
  return dir;
}

/// The arguments a product's CI passes (relative to the product's directory).
export const args = (exceptions) => ['--product', 'eve', '--app', '--html', 'out', '--css', 'src/eve.css', '--source', 'src', '--tokens', tokens,
  ...(exceptions ? ['--exceptions', exceptions] : [])];
export const options = (dir, exceptions) => ({ product: 'eve', app: true, html: ['out'], css: ['src/eve.css'], source: ['src'], tokens, cwd: dir, exceptions });

/// Exceptions registering exactly the given violations (one per rule and path).
export function register(dir, violations, extra = {}) {
  const seen = new Map();
  for (const v of violations) seen.set(`${v.rule} ${v.path}`, { id: `X-${seen.size + 1}`, rule: v.rule, path: v.path, reason: 'mutation test: kept on purpose', retiredBy: 'the mutation is reverted', ...extra });
  const file = join(dir, 'exceptions.json');
  writeFileSync(file, JSON.stringify({ exceptions: [...seen.values()] }, null, 2));
  return file;
}
