// mountShell (dom.js) in framework-free pages on the classic builds, as Compute, AppPort
// services, AppWorks and the AppBoundry portal render: it keeps the drawer, rail and group
// state, keeps focus on the control across its rebuilds, remembers the rail (full build only),
// and a wordmark logo follows the theme. A portfolio product's "A Boundry product" link sits
// at the sidebar foot and is still reachable, with its tooltip, in the rail.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { assets } from './harness.mjs';

const stateless = readFileSync(new URL('../../packages/core/classic/stack-ui-core-stateless.js', import.meta.url), 'utf8');
const logo = (fill) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 24"><rect width="96" height="24" rx="4" fill="${fill}"/></svg>`)}`;
const page = (script) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>mountShell</title>
<style>${assets.tokens}</style><style>${assets.core}</style><style>body{margin:0}</style>
<script>${script}</script></head><body><div id="app"></div><script>
'use strict';
const S = window.StackUI;
const content = document.createElement('div');
content.textContent = 'Page';
window.handle = S.mountShell(document.getElementById('app'), {
  product: { id: 'feltdb', name: 'FeltDB', homeHref: '#/', logo: { src: ${JSON.stringify(logo('#123456'))}, srcDark: ${JSON.stringify(logo('#abcdef'))} } },
  mainId: 'view',
  navigation: [
    { id: 'overview', label: 'Overview', href: '#/', icon: 'home', current: true },
    { id: 'data', label: 'Data', icon: 'database', children: [
      { id: 'tables', label: 'Tables', href: '#/tables' }, { id: 'history', label: 'History', href: '#/history' }] },
    { id: 'ops', label: 'Operations', href: '#/ops', icon: 'activity', group: 'Operate' },
  ],
  theme: { preference: 'system', onChange: () => {} },
  children: content,
});
</script></body></html>`;

let server;
let origin;
let browser;
before(async () => {
  server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(page(request.url.includes('stateless') ? stateless : assets.script));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open({ width = 1280, path = '/', colorScheme = 'light' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (error) => errors.push(error.message));
  await tab.goto(`${origin}${path}`);
  await tab.waitForSelector('.stack-shell');
  return { context, tab, errors };
}

test('mountShell keeps group state and focus across rebuilds, and remembers the rail', async () => {
  const { context, tab, errors } = await open();
  try {
    assert.equal(await tab.getAttribute('#view-group-data-toggle', 'aria-expanded'), 'false');
    await tab.focus('#view-group-data-toggle');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.getAttribute('#view-group-data-toggle', 'aria-expanded'), 'true');
    assert.equal(await tab.evaluate(() => document.activeElement.id), 'view-group-data-toggle', 'focus survives the rebuild');
    await tab.focus('#view-sidebar-button');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.evaluate(() => document.activeElement.id), 'view-sidebar-button');
    assert.equal(await tab.evaluate(() => localStorage.getItem('stack-ui.sidebar')), 'collapsed');
    await tab.reload();
    await tab.waitForSelector('.stack-shell--collapsed');
    // The product's own content node is the same node after every rebuild.
    await tab.evaluate(() => window.handle.update({ mainId: 'view', product: { name: 'FeltDB', homeHref: '#/' }, navigation: [], children: document.createTextNode('Updated') }));
    assert.equal(await tab.textContent('#view'), 'Updated');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('the "A Boundry product" link is at the sidebar foot, expanded and in the rail (with its tooltip)', async () => {
  const { context, tab } = await open();
  try {
    assert.equal(await tab.locator('.stack-shell__bar .stack-shell__family').count(), 0);
    assert.equal(await tab.locator('.stack-shell__nav-foot .stack-shell__family').isVisible(), true);
    await tab.click('#view-sidebar-button');
    await tab.waitForTimeout(400);
    // By keyboard, as a keyboard user arrives: Tab from the last destination.
    await tab.focus('a[href="#/ops"]');
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement.className), 'stack-shell__family');
    await tab.waitForTimeout(250);
    const tip = await tab.$eval('.stack-shell__family .stack-shell__nav-label', (el) => ({ opacity: Number(getComputedStyle(el).opacity), text: el.textContent }));
    assert.deepEqual(tip, { opacity: 1, text: 'A Boundry product' });
    assert.equal(await tab.getAttribute('.stack-shell__family', 'href'), 'https://boundry.company');
  } finally { await context.close(); }
});

test('a wordmark logo: its dark variant in the dark theme; the product name stays the accessible name', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const { context, tab } = await open({ colorScheme });
    try {
      const shown = await tab.$$eval('.stack-shell__logo img', (all) => all.filter((img) => getComputedStyle(img).display !== 'none').map((img) => img.className));
      assert.deepEqual(shown, [`stack-shell__logo-image stack-shell__logo-image--${colorScheme}`]);
      assert.equal(await tab.getByRole('link', { name: 'FeltDB' }).count(), 1);
      assert.equal(await tab.$eval('.stack-shell__logo img', (img) => img.alt), '', 'the image does not repeat the name');
    } finally { await context.close(); }
  }
});

test('no signed-in person: one Preferences menu holds the theme', async () => {
  const { context, tab } = await open();
  try {
    assert.equal(await tab.locator('.stack-shell__who').count(), 0);
    await tab.getByRole('button', { name: 'Preferences' }).click();
    assert.equal(await tab.locator('#view-theme').isVisible(), true);
  } finally { await context.close(); }
});

test('the stateless build: mountShell works for the page and stores nothing', async () => {
  const { context, tab, errors } = await open({ path: '/stateless' });
  try {
    await tab.click('#view-sidebar-button');
    await tab.waitForSelector('.stack-shell--collapsed');
    assert.equal(await tab.evaluate(() => localStorage.length), 0);
    await tab.setViewportSize({ width: 390, height: 800 });
    await tab.click('#view-menu-button');
    await tab.waitForTimeout(400);
    assert.equal(await tab.$eval('main', (el) => el.inert), true);
    // Widening closes the drawer, so the page is never left inert.
    await tab.setViewportSize({ width: 1280, height: 800 });
    await tab.waitForTimeout(100);
    assert.equal(await tab.$eval('main', (el) => el.inert), false);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});
