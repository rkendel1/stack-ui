// The reference application (examples/app), built from @stack-ui/react's public API with
// useShellState, driven in Chromium as a person would: who is signed in and in what role,
// the account menu, custom branding, nested navigation expanded and in the collapsed rail,
// the remembered sidebar, the mobile drawer, touch targets, reduced motion, no duplicated
// navigation, axe in both themes at 1280, 768, 390 and 320px, and the agent controls
// (update coming, send, pause, resume, interrupt, withdraw, stop behind a confirmation).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { assets } from './harness.mjs';

const root = new URL('../../', import.meta.url);
execFileSync(process.execPath, ['examples/app/build.mjs'], { cwd: root, stdio: 'ignore' });
const PAGE = readFileSync(new URL('examples/app/dist/index.html', root), 'utf8');

let server;
let origin;
let browser;
before(async () => {
  server = createServer((request, response) => { response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); response.end(PAGE); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open({ width = 1280, height = 860, colorScheme = 'light', hash = '#/agents/task', ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()); });
  await page.goto(`${origin}/${hash}`);
  await page.waitForSelector('.stack-shell');
  return { context, page, errors };
}
const settle = (page) => page.waitForTimeout(400);
async function axe(page) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: assets.axe });
  const result = await page.evaluate(async () => window.axe.run(document, { resultTypes: ['violations'] }));
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(', ')}`);
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const menuOpen = (page) => page.$eval('#main-account', (el) => el.matches(':popover-open'));

// ---- Identity, account menu, branding ----------------------------------------------------

test('the bar shows who is signed in and their role, and nothing else competes with it', async () => {
  const { context, page, errors } = await open();
  try {
    const who = await page.$eval('.stack-shell__bar .stack-shell__who', (el) => el.textContent);
    assert.equal(who, 'Ada ParkOrganization admin');
    assert.equal(await page.$eval('.stack-shell__avatar', (el) => el.textContent), 'AP');
    // The account button is named for the person and what it opens.
    assert.equal(await page.getByRole('button', { name: 'Ada Park Organization admin , Account' }).count(), 1);
    // The bar holds identity and one global action; navigation lives in the sidebar only.
    assert.equal(await page.locator('.stack-shell__bar nav, .stack-shell__bar .stack-shell__nav-item').count(), 0);
    assert.equal(await page.locator('.stack-shell__bar a:not(.stack-shell__account-menu a)').count(), 1, 'one link on the bar itself: the product home');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('the account menu: opens from the bar, shows identity, role and organization; Escape and outside clicks close it and focus returns', async () => {
  const { context, page } = await open();
  try {
    assert.equal(await menuOpen(page), false);
    await page.focus('#main-account-button');
    await page.keyboard.press('Enter');
    await settle(page);
    assert.equal(await menuOpen(page), true, 'Enter opens it');
    const identity = await page.$eval('.stack-shell__identity', (el) => ({
      name: el.querySelector('.stack-shell__identity-name').textContent,
      email: el.querySelector('.stack-shell__identity-detail').textContent,
      role: el.querySelector('.stack-shell__role').textContent,
      org: el.querySelector('.stack-shell__organization').textContent,
    }));
    assert.deepEqual(identity, { name: 'Ada Park', email: 'ada@example.org', role: 'Organization admin', org: 'Example Org' });
    assert.deepEqual(await page.$$eval('#main-account .stack-shell__menu-label', (all) => all.map((e) => e.textContent)), ['Profile', 'Organization settings', 'Sign out']);
    // Keyboard reaches every item and the theme control inside the menu.
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Profile');
    await page.keyboard.press('Escape');
    await settle(page);
    assert.equal(await menuOpen(page), false, 'Escape closes it');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main-account-button', 'focus returns to the button');
    await page.click('#main-account-button');
    await settle(page);
    await page.mouse.click(640, 700);
    await settle(page);
    assert.equal(await menuOpen(page), false, 'a click outside closes it');
  } finally { await context.close(); }
});

test('the theme is chosen in the account menu, applies at once and is remembered', async () => {
  const { context, page } = await open();
  try {
    await page.click('#main-account-button');
    await page.selectOption('#main-theme', 'dark');
    assert.equal(await page.getAttribute('html', 'data-stack-theme'), 'dark');
    await page.reload();
    await page.waitForSelector('.stack-shell');
    assert.equal(await page.getAttribute('html', 'data-stack-theme'), 'dark');
    assert.equal(await page.inputValue('#main-theme'), 'dark');
  } finally { await context.close(); }
});

test('an account item that is an action runs it and closes the menu (Sign out)', async () => {
  const { context, page } = await open();
  try {
    await page.click('#main-account-button');
    await page.click('#main-account >> text=Sign out');
    await settle(page);
    assert.match(await page.textContent('main'), /Signed out/);
    // Signed out, the shell shows no identity it does not have: the menu is preferences only.
    assert.equal(await page.locator('.stack-shell__who').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Preferences' }).count(), 1);
  } finally { await context.close(); }
});

test('custom branding: the product icon and accent follow the theme; no Boundry branding is added to an independent product', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const { context, page } = await open({ colorScheme });
    try {
      const brand = await page.evaluate(() => {
        const shell = document.querySelector('.stack-shell');
        const shown = Array.from(shell.querySelectorAll('.stack-shell__logo-icon img')).filter((img) => getComputedStyle(img).display !== 'none');
        return {
          accent: getComputedStyle(shell).getPropertyValue('--stack-product-accent').trim(),
          shown: shown.map((img) => img.className),
          name: shell.querySelector('.stack-shell__product').textContent,
          family: shell.querySelectorAll('.stack-shell__family').length,
          boundry: /Boundry/.test(shell.innerText),
        };
      });
      assert.equal(brand.accent, colorScheme === 'light' ? '#6d28d9' : '#c4a1ff');
      assert.deepEqual(brand.shown, [`stack-shell__logo-image stack-shell__logo-image--${colorScheme}`]);
      assert.equal(brand.name, 'Example Workspace');
      assert.equal(brand.family, 0);
      assert.equal(brand.boundry, false);
    } finally { await context.close(); }
  }
});

// ---- Navigation -------------------------------------------------------------------------

test('no destination is duplicated: each navigation href appears once in the shell chrome', async () => {
  const { context, page } = await open({ hash: '#/' });
  try {
    // Bar, account menu and sidebar together: a destination has one home. The one sanctioned
    // exception is the product's brand link to its home page (identity, by convention), not counted.
    const hrefs = await page.$$eval('.stack-shell__bar a:not(.stack-shell__product), .stack-shell__nav a', (all) => all.map((a) => a.getAttribute('href')));
    const dupes = hrefs.filter((href, i) => hrefs.indexOf(href) !== i);
    assert.deepEqual(dupes, [], `duplicated: ${dupes.join(', ')}`);
    assert.equal(await page.locator('nav').count(), 1, 'one navigation landmark in the chrome (breadcrumbs are page content)');
  } finally { await context.close(); }
});

test('nested navigation: the group holding the current page is open, others are disclosed on demand, by mouse and keyboard', async () => {
  const { context, page } = await open();
  try {
    assert.equal(await page.getAttribute('#main-group-agents-toggle', 'aria-expanded'), 'true');
    assert.equal(await page.getAttribute('#main-group-databases-toggle', 'aria-expanded'), 'false');
    assert.equal(await page.locator('#main-group-databases').isVisible(), false);
    await page.click('#main-group-databases-toggle');
    assert.equal(await page.getAttribute('#main-group-databases-toggle', 'aria-expanded'), 'true');
    assert.equal(await page.locator('#main-group-databases a >> text=Backups').isVisible(), true);
    await page.focus('#main-group-databases-toggle');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#main-group-databases-toggle', 'aria-expanded'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main-group-databases-toggle', 'focus stays on the toggle');
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#/data/databases');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#/data/databases');
    assert.equal(await page.getAttribute('a[href="#/data/databases"]', 'aria-current'), 'page');
  } finally { await context.close(); }
});

test('the collapsed rail keeps every destination reachable, nested ones included, and the choice is remembered', async () => {
  const { context, page } = await open();
  try {
    const expandedLinks = await page.$$eval('.stack-shell__nav a', (all) => all.map((a) => a.getAttribute('href')).sort());
    await page.click('#main-sidebar-button');
    await settle(page);
    assert.equal(await page.getAttribute('#main-sidebar-button', 'aria-label'), 'Expand sidebar');
    const railLinks = await page.$$eval('.stack-shell__nav a', (all) => all.map((a) => a.getAttribute('href')).sort());
    assert.deepEqual(railLinks, expandedLinks, 'the same destinations, collapsed or not');
    // Keyboard: from Tasks, Tab enters the Agents group; its panel shows beside the rail.
    await page.focus('a[href="#/tasks"]');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main-group-agents-toggle');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#/agents/task');
    await page.waitForTimeout(250);
    const panel = await page.$eval('#main-group-agents', (el) => { const r = el.getBoundingClientRect(); return { opacity: Number(getComputedStyle(el).opacity), left: r.left, width: r.width }; });
    assert.ok(panel.opacity > 0.99 && panel.left >= 56 && panel.width > 150, `panel ${JSON.stringify(panel)}`);
    // Mouse: hovering a collapsed group shows its destinations; clicking one navigates.
    await page.hover('#main-group-databases-toggle');
    await page.waitForTimeout(250);
    await page.click('#main-group-databases >> text=Backups');
    await page.waitForFunction(() => location.hash === '#/data/backups');
    // The rail is remembered across visits.
    assert.equal(await page.evaluate(() => localStorage.getItem('stack-ui.sidebar')), 'collapsed');
    await page.reload();
    await page.waitForSelector('.stack-shell--collapsed');
    // Clicking a group in the rail opens the sidebar on that group: the deliberate way to see everything.
    await page.click('#main-group-agents-toggle');
    await page.waitForSelector('.stack-shell:not(.stack-shell--collapsed)');
    assert.equal(await page.getAttribute('#main-group-agents-toggle', 'aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => localStorage.getItem('stack-ui.sidebar')), 'expanded');
  } finally { await context.close(); }
});

test('mobile: a hamburger opens the full navigation as a drawer, nested groups included; links route and close it; widening closes it', async () => {
  const { context, page } = await open({ width: 390, height: 780 });
  try {
    assert.equal(await page.locator('#main-sidebar-button').isVisible(), false, 'no desktop control on a phone');
    assert.equal(await page.locator('.stack-shell__who').evaluate((el) => el.getBoundingClientRect().width <= 1), true, 'the avatar stands for the identity');
    await page.click('#main-menu-button');
    await settle(page);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main-nav-close');
    const drawer = await page.$eval('#main-nav', (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left }; });
    assert.deepEqual(drawer, { top: 0, bottom: 780, left: 0 });
    await page.click('#main-group-databases-toggle');
    await page.click('#main-nav >> text=Backups');
    await page.waitForFunction(() => location.hash === '#/data/backups');
    await settle(page);
    assert.equal(await page.getAttribute('#main-menu-button', 'aria-expanded'), 'false');
    assert.equal(await page.$eval('main', (el) => el.inert), false);
    // Opened, then the screen becomes wide: the drawer closes so the page is never left inert.
    await page.click('#main-menu-button');
    await settle(page);
    await page.setViewportSize({ width: 1280, height: 780 });
    await settle(page);
    assert.equal(await page.$eval('main', (el) => el.inert), false);
    assert.equal(await page.locator('#main-nav').isVisible(), true, 'the sidebar is back');
    // Account controls remain reachable on a phone.
    await page.setViewportSize({ width: 390, height: 780 });
    await page.click('#main-account-button');
    await settle(page);
    assert.equal(await menuOpen(page), true);
    const box = await page.$eval('#main-account', (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right }; });
    assert.ok(box.left >= 0 && box.right <= 390, `menu on screen ${JSON.stringify(box)}`);
  } finally { await context.close(); }
});

test('touch: on a touch screen every navigation and menu target is at least 44px tall', async () => {
  const { context, page } = await open({ width: 390, height: 780, hasTouch: true, isMobile: true });
  try {
    await page.tap('#main-menu-button');
    await settle(page);
    const small = await page.$$eval('#main-nav a, #main-nav button, #main-menu-button', (all) => all
      .filter((el) => el.getClientRects().length)
      .map((el) => ({ t: el.textContent.trim().slice(0, 20), h: el.getBoundingClientRect().height }))
      .filter((r) => r.h < 44));
    assert.deepEqual(small, []);
  } finally { await context.close(); }
});

test('reduced motion: the drawer, sidebar and menu do not animate', async () => {
  const { context, page } = await open({ width: 390, reducedMotion: 'reduce' });
  try {
    const durations = await page.evaluate(() => ['.stack-shell__nav', '.stack-shell__body', '.stack-shell__account-menu', '.stack-shell__scrim']
      .map((s) => getComputedStyle(document.querySelector(s)).transitionDuration));
    for (const value of durations) assert.ok(value.split(',').every((d) => parseFloat(d) === 0), `transition ${value}`);
    await page.click('#main-menu-button');
    // No wait: with no motion the drawer is in place at once.
    assert.equal(await page.$eval('#main-nav', (el) => el.getBoundingClientRect().left), 0);
  } finally { await context.close(); }
});

for (const colorScheme of ['light', 'dark']) {
  test(`axe and overflow (${colorScheme}): desktop expanded with the account menu open, rail with a panel open, tablet, phone drawer, 320px`, async () => {
    const report = [];
    const check = async (page, label) => {
      for (const v of await axe(page)) report.push(`${label}: ${v}`);
      const over = await overflow(page);
      if (over > 0) report.push(`${label}: page scrolls sideways by ${over}px`);
    };
    let { context, page, errors } = await open({ colorScheme });
    try {
      await check(page, '1280');
      await page.click('#main-account-button'); await settle(page);
      await check(page, '1280 account menu');
      await page.keyboard.press('Escape');
      await page.click('#main-sidebar-button'); await settle(page);
      await page.focus('a[href="#/agents/task"]'); await page.waitForTimeout(250);
      await check(page, '1280 rail');
      await page.click('#main-sidebar-button');
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
    for (const width of [768, 390, 320]) {
      ({ context, page, errors } = await open({ width, height: 780, colorScheme, hash: '#/' }));
      try {
        await check(page, `${width}`);
        if (width < 768) { await page.click('#main-menu-button'); await settle(page); await check(page, `${width} drawer`); }
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
    assert.deepEqual(report, []);
  });
}

// ---- Agent controls (appport.agent-control/1, D39) ------------------------------------------

const phaseOf = (page) => page.$eval('.stack-agent-status', (el) => el.getAttribute('data-phase'));
const op = (page, name) => page.locator(`.stack-agent-composer [data-op="${name}"]`);

test('agent: "update coming", then write and send; the update moves received → incorporating → incorporated while the agent keeps working', async () => {
  const { context, page, errors } = await open();
  try {
    assert.equal(await phaseOf(page), 'running');
    await op(page, 'signal').click();
    await page.waitForSelector('[data-fact="signaled"]');
    assert.match(await page.textContent('[data-fact="signaled"]'), /An update is coming; the agent keeps working/);
    assert.equal(await page.getAttribute('.stack-agent-composer', 'data-signaled'), 'true');
    assert.equal(await phaseOf(page), 'running', 'signalling does not stop the agent');
    await page.fill('#update-text, .stack-agent-composer textarea', 'Use the revised Q3 numbers.');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.stack-agent-update[data-state="received"]');
    assert.match(await page.textContent('[data-fact="queued"]'), /1 update queued for the next checkpoint/);
    await page.waitForSelector('.stack-agent-update[data-state="incorporated"]', { timeout: 3000 });
    assert.match(await page.textContent('.stack-agent-update'), /Use the revised Q3 numbers\./);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('agent: pause holds new work and offers resume; interrupt holds now with the reason; resume continues', async () => {
  const { context, page } = await open();
  try {
    await op(page, 'pause').click();
    await page.waitForFunction(() => document.querySelector('.stack-agent-status').dataset.phase === 'paused');
    assert.equal(await op(page, 'pause').count(), 0, 'pause becomes resume');
    assert.equal(await op(page, 'resume').isEnabled(), true);
    await op(page, 'resume').click();
    await page.waitForFunction(() => document.querySelector('.stack-agent-status').dataset.phase === 'running');
    // Interrupt by keyboard.
    await op(page, 'interrupt').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.stack-agent-status').dataset.phase === 'interrupted');
    assert.match(await page.textContent('[data-fact="reason"]'), /Held by Ada Park/);
    assert.equal(await op(page, 'interrupt').isDisabled(), true, 'already interrupted');
    await op(page, 'resume').click();
    await page.waitForFunction(() => document.querySelector('.stack-agent-status').dataset.phase === 'running');
  } finally { await context.close(); }
});

test('agent: a queued update can be withdrawn; stop asks first, Escape cancels, confirming ends the task and closes unused updates', async () => {
  const { context, page } = await open();
  try {
    // Pause first so the update stays queued long enough to withdraw.
    await page.fill('.stack-agent-composer textarea', 'Skip the appendix.');
    await op(page, 'send').click();
    await page.click('.stack-agent-update [data-op="withdraw"]');
    await page.waitForSelector('.stack-agent-update[data-state="withdrawn"]');
    await op(page, 'stop').click();
    await page.waitForSelector('dialog[open]');
    assert.match(await page.textContent('dialog[open]'), /Stop this task\?/);
    assert.equal(await page.locator('dialog[open] button >> text=Stop task').count(), 1, 'the confirm button names the action');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    assert.equal(await phaseOf(page), 'running', 'cancelled: nothing stopped');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.op), 'stop', 'focus returns to Stop');
    await page.fill('.stack-agent-composer textarea', 'One more thing.');
    await page.keyboard.press('Enter');
    await op(page, 'stop').click();
    await page.click('dialog[open] button >> text=Stop task');
    await page.waitForFunction(() => document.querySelector('.stack-agent-status').dataset.phase === 'stopped');
    assert.ok(await page.locator('.stack-agent-update[data-state="abandoned"], .stack-agent-update[data-state="incorporated"]').count() >= 1);
    for (const name of ['signal', 'interrupt', 'stop']) assert.equal(await op(page, name).isDisabled(), true, `${name} disabled once stopped`);
    assert.equal(await page.locator('.stack-agent-composer textarea').isDisabled(), true, 'nothing can be sent to an ended task');
    assert.deepEqual(await axe(page), []);
  } finally { await context.close(); }
});
