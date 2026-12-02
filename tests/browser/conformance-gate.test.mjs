// The conformance gate on a page rendered in a real browser, the way a product's CI
// snapshots its client-rendered app (contract §10): the EVE fixture is rendered with
// react-dom/client in Chromium (a ConfirmAction open), its document is saved, and the
// checker runs on the snapshot, the CSS and the source. A mutated build fails.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { assets } from './harness.mjs';
import { THEME_INIT_SCRIPT } from '../../packages/core/src/theme.js';
import { conformanceReport } from '../../packages/core/bin/conformance.mjs';
import { fixture, options, MUTATIONS } from '../conformance/gate.mjs';

const root = new URL('../../', import.meta.url).pathname;
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function renderInBrowser(app) {
  const bundled = await build({
    stdin: {
      contents: `${app}
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
const root = createRoot(document.getElementById('root'));
flushSync(() => root.render(<App withdrawing />));
document.body.dataset.rendered = 'true';`,
      loader: 'jsx', resolveDir: root, sourcefile: 'App.jsx',
    },
    bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent',
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent(`<!doctype html><html lang="en" data-stack-product="eve"><head><meta charset="utf-8"><title>EVE</title>
<script>${THEME_INIT_SCRIPT}</script><style>${assets.tokens}</style><style>${assets.core}</style></head>
<body><div id="root"></div><script>${bundled.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`);
  await page.waitForSelector('body[data-rendered="true"]');
  const snapshot = await page.evaluate(() => `<!doctype html>${document.documentElement.outerHTML}`);
  const modal = await page.evaluate(() => Boolean(document.querySelector('dialog.stack-confirm[open]')));
  await page.close();
  assert.deepEqual(errors, []);
  const dir = mkdtempSync(join(tmpdir(), 'stack-ui-gate-browser-'));
  mkdirSync(join(dir, 'src'));
  mkdirSync(join(dir, 'out'));
  writeFileSync(join(dir, 'src/App.jsx'), app);
  writeFileSync(join(dir, 'src/eve.css'), fixture.css);
  writeFileSync(join(dir, 'out/index.html'), snapshot);
  return { dir, modal };
}

test('the EVE page rendered in Chromium (dialog open) passes the gate', async () => {
  const { dir, modal } = await renderInBrowser(fixture.app);
  assert.ok(modal, 'the ConfirmAction is open in the snapshot');
  const report = await conformanceReport(options(dir));
  assert.deepEqual(report.failures, []);
});

test('a local badge and a product tab bar in the browser-rendered page fail the gate', async () => {
  const badge = MUTATIONS.find(([name]) => name === 'a local status badge')[2].app;
  const tabs = MUTATIONS.find(([name]) => name === 'shared Tabs used as product navigation')[2].app;
  const { dir } = await renderInBrowser(tabs(badge(fixture.app)));
  const report = await conformanceReport(options(dir));
  const found = new Set(report.violations.map((v) => `${v.rule} ${v.path}`));
  assert.ok(found.has('local-status-badge out/index.html'), report.failures.join('\n'));
  assert.ok(found.has('local-status-badge src/App.jsx'));
  assert.ok(found.has('tab-navigation out/index.html'));
});
