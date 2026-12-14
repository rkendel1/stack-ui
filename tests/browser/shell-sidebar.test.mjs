// The Shell's sidebar in a real page that owns the collapsed state: rows with long labels, counts and
// actions never extend past the sidebar's edge; the toggle hides it on wide screens and the page takes the
// width; axe is clean in both states; no horizontal page scroll at 320px.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { assets } from './harness.mjs';

const PAGE = (mode) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Sidebar test</title>
<style>${assets.tokens}</style><style>${assets.core}</style><style>body{margin:0}</style>
<script>${assets.script}</script></head><body><div id="app"></div><script>
'use strict';
const S = window.StackUI;
window.state = { collapsed: false };
const track = () => S.dom.Button({ label: 'Track', size: 'sm', onClick: () => {} });
const wide = () => { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'A product control that is much wider than any sidebar could be'; b.style.whiteSpace = 'nowrap'; return b; };
function render() {
  const app = document.getElementById('app');
  const main = document.createElement('div'); main.textContent = 'Report';
  app.replaceChildren(S.dom.Shell({
    product: { name: 'Radar', homeHref: '#/' }, family: false, mainId: 'main',
    sidebarCollapse: '${mode}', sidebarCollapsed: window.state.collapsed, onSidebarToggle: (v) => { window.state.collapsed = v; render(); },
    navigation: [
      { id: 'sum', label: 'Summary', detail: 'All competitors, on demand', href: '#/', current: true },
      { id: 'solid', label: 'Solidjs', detail: 'solidjs.com', meta: '32', href: '#/solid', group: 'Competitors' },
      { id: 'appwrite', label: 'Appwrite', detail: 'appwrite.io', meta: '16,359', href: '#/appwrite', group: 'Competitors' },
      { id: 'rn', label: 'React Native', detail: 'named by Appwrite', href: '#/rn', group: 'Worth tracking', action: track() },
      { id: 'ext', label: 'Code Extensions That Replace Entire Dev Tools', detail: 'named by Appwrite', href: '#/ext', group: 'Worth tracking', action: track() },
      { id: 'long', label: 'Supercalifragilisticexpialidociousproductnamewithoutspaces', detail: 'an-extremely-long-domain-name-without-any-breaks.example.com', meta: '1,234,567', href: '#/long', group: 'Worth tracking', action: track() },
      { id: 'wide', label: 'Custom backend', href: '#/wide', group: 'Worth tracking', action: wide() },
    ],
    children: main,
  }));
}
render();
</script></body></html>`;

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => browser && browser.close());

async function open(width, mode = 'rail') {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.setContent(PAGE(mode));
  await page.waitForSelector('.stack-shell');
  return page;
}
const escapes = (page) => page.evaluate(() => {
  const nav = document.querySelector('.stack-shell__nav').getBoundingClientRect();
  return Array.from(document.querySelectorAll('.stack-shell__nav-entry, .stack-shell__nav-entry *'))
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.right > nav.right + 0.5; })
    .map((el) => `${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().right)} > ${Math.round(nav.right)}`);
});

test('wide screen: no row, label, count or action extends past the sidebar', async () => {
  const page = await open(1280);
  try {
    assert.deepEqual(await escapes(page), []);
    // Short rows keep their action on the row: the Track button sits beside its label, inside the sidebar.
    const { label, button } = await page.evaluate(() => {
      const row = document.querySelector('a[href="#/rn"]').closest('li');
      return { label: row.querySelector('.stack-shell__nav-label').getBoundingClientRect().top, button: row.querySelector('button').getBoundingClientRect().top };
    });
    assert.ok(Math.abs(label - button) < 20, 'action on the same line as a short row');
  } finally { await page.close(); }
});

test("sidebarCollapse: 'hide': the toggle hides the sidebar, the page takes the width, and it comes back", async () => {
  const page = await open(1280, 'hide');
  try {
    const before = await page.evaluate(() => document.querySelector('.stack-shell__main').getBoundingClientRect().width);
    await page.getByRole('button', { name: 'Hide sidebar' }).click();
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.stack-shell__nav')).display), 'none');
    const after = await page.evaluate(() => document.querySelector('.stack-shell__main').getBoundingClientRect().width);
    assert.ok(after > before + 150, `main ${before} → ${after}`);
    const show = page.getByRole('button', { name: 'Show sidebar' });
    assert.equal(await show.getAttribute('aria-expanded'), 'false');
    await show.focus();
    await page.keyboard.press('Enter');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.stack-shell__nav')).display), 'none');
    assert.deepEqual(await escapes(page), []);
  } finally { await page.close(); }
});

for (const [state, mode] of [['shown', 'rail'], ['hidden', 'hide'], ['a rail', 'rail']]) {
  test(`axe: no serious or critical violations (sidebar ${state})`, async () => {
    const page = await open(1280, mode);
    try {
      if (state === 'hidden') await page.getByRole('button', { name: 'Hide sidebar' }).click();
      if (state === 'a rail') {
        await page.getByRole('button', { name: 'Collapse sidebar' }).click();
        // With a tooltip and a row's action panel showing.
        await page.keyboard.press('Tab');
        await page.focus('a[href="#/rn"]');
        await page.keyboard.press('Tab');
      }
      await page.addScriptTag({ content: assets.axe });
      const violations = (await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations))
        .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`);
      assert.deepEqual(violations, []);
    } finally { await page.close(); }
  });
}

const rect = (page, selector) => page.$eval(selector, (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; });
const shown = (page, selector) => page.$eval(selector, (el) => Number(getComputedStyle(el).opacity) > 0.99);

test('the rail (default): collapsed, every destination keeps an icon and stays one click away; labels are tooltips', async () => {
  const page = await open(1280);
  try {
    const before = (await rect(page, '.stack-shell__main')).width;
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await page.waitForTimeout(400);
    const nav = await rect(page, '.stack-shell__nav');
    assert.ok(nav.width >= 56 && nav.width <= 64, `rail width ${nav.width}`);
    assert.ok((await rect(page, '.stack-shell__main')).width > before + 150, 'the page takes the width');
    // Every link is on screen, inside the rail, with its icon, and is still named by its label.
    const links = await page.$$eval('.stack-shell__nav a.stack-shell__nav-item', (all) => all.map((a) => {
      const r = a.getBoundingClientRect(); const nav = a.closest('nav').getBoundingClientRect();
      return { name: a.querySelector('.stack-shell__nav-label').textContent, inside: r.width > 0 && r.left >= nav.left - 0.5 && r.right <= nav.right + 0.5, icon: Boolean(a.querySelector('.stack-shell__icon')) };
    }));
    assert.equal(links.length, 7);
    assert.ok(links.every((l) => l.inside && l.icon), JSON.stringify(links));
    assert.equal(await page.getByRole('link', { name: 'Appwrite' }).count(), 1, 'accessible name is the label');
    // Hover shows the label beside the row; the click still navigates.
    assert.equal(await shown(page, 'a[href="#/solid"] .stack-shell__nav-text'), false);
    await page.hover('a[href="#/solid"]');
    await page.waitForTimeout(250);
    assert.equal(await shown(page, 'a[href="#/solid"] .stack-shell__nav-text'), true, 'tooltip on hover');
    const tip = await rect(page, 'a[href="#/solid"] .stack-shell__nav-text');
    assert.ok(tip.left >= nav.right, 'the tooltip sits beside the rail');
    // A count stays visible as a badge on the icon.
    assert.equal(await page.$eval('a[href="#/solid"] .stack-shell__nav-meta', (el) => getComputedStyle(el).position), 'absolute');
    await page.click('a[href="#/solid"]');
    assert.equal(await page.evaluate(() => location.hash), '#/solid');
  } finally { await page.close(); }
});

test('the rail by keyboard: focus shows the tooltip, and a row action is reachable and shown when focused', async () => {
  const page = await open(1280);
  try {
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await page.focus('a[href="#/appwrite"]');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#/rn');
    await page.waitForTimeout(250);
    assert.equal(await shown(page, 'a[href="#/rn"] .stack-shell__nav-text'), true, 'tooltip on keyboard focus');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => ({ text: document.activeElement.textContent, inAction: Boolean(document.activeElement.closest('.stack-shell__nav-action')) }));
    assert.deepEqual(focused, { text: 'Track', inAction: true }, 'the row action is the next stop');
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => Number(getComputedStyle(document.activeElement.closest('.stack-shell__nav-action')).opacity) > 0.99), 'the action is shown while focused');
    const box = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.left }; });
    assert.ok(box.w > 0 && box.h > 0 && box.x > 56, `action on screen beside the rail ${JSON.stringify(box)}`);
    await page.keyboard.press('Enter');
    // Expanding again by keyboard.
    await page.focus('#main-sidebar-button');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#main-sidebar-button', 'aria-label'), 'Collapse sidebar');
    assert.deepEqual(await escapes(page), []);
  } finally { await page.close(); }
});

test('320px: no horizontal page scroll; the toggle is not offered (the narrow strip or menu applies)', async () => {
  const page = await open(320);
  try {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.stack-shell__sidebar-button')).display), 'none');
  } finally { await page.close(); }
});
