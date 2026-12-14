// The 0.13.0 Shell as a view tree: identity shows only what the product passes, branding
// accepts colours only, the account menu is a native popover, nested groups disclose, and
// portfolio coupling is opt-in (D47, D48).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shell, Icon, ICON_NAMES } from '../../packages/core/src/view.js';
import { toHtml } from '../../packages/core/src/html.js';

const find = (tree, pred, out = []) => {
  if (tree && typeof tree === 'object' && !Array.isArray(tree) && typeof tree.t === 'string') {
    if (pred(tree)) out.push(tree);
    for (const child of tree.c) find(child, pred, out);
  } else if (Array.isArray(tree)) for (const child of tree) find(child, pred, out);
  return out;
};
const cls = (name) => (n) => String(n.a.class || '').split(' ').includes(name);
const text = (tree) => (typeof tree === 'string' ? tree : Array.isArray(tree) ? tree.map(text).join('') : tree && tree.c ? text(tree.c) : '');
const product = { name: 'Workspace', homeHref: '/' };

test('identity: the bar shows the name and the role the product passes, and never invents a role', () => {
  const tree = Shell({ product, navigation: [], user: { name: 'Ada Park', role: 'Organization admin' } });
  assert.equal(text(find(tree, cls('stack-shell__who'))[0]), 'Ada ParkOrganization admin');
  assert.equal(text(find(tree, cls('stack-shell__avatar'))[0]), 'AP');
  const noRole = Shell({ product, navigation: [], user: { name: 'Lin' } });
  assert.equal(find(noRole, cls('stack-shell__who-role')).length, 0);
  assert.equal(find(noRole, cls('stack-shell__role')).length, 0);
  assert.equal(text(find(noRole, cls('stack-shell__avatar'))[0]), 'L');
  // No user and no theme and no items: no account menu at all.
  assert.equal(find(Shell({ product, navigation: [] }), cls('stack-shell__account-button')).length, 0);
});

test('the account menu is a native popover its button controls, holding identity, items and the theme', () => {
  const tree = Shell({ product, mainId: 'm', navigation: [], user: { name: 'Ada' }, theme: { preference: 'light' },
    accountMenu: [{ id: 'p', label: 'Profile', href: '/p' }, { id: 'o', label: 'Sign out', onSelect: () => {} }] });
  const button = find(tree, cls('stack-shell__account-button'))[0];
  const menu = find(tree, cls('stack-shell__account-menu'))[0];
  assert.equal(button.a.popovertarget, 'm-account');
  assert.equal(menu.a.id, 'm-account');
  assert.equal(menu.a.popover, 'auto');
  assert.equal(find(menu, (n) => n.t === 'select' && n.a['data-stack-theme-control'] === '').length, 1, 'the conformance theme control');
  assert.deepEqual(find(menu, cls('stack-shell__menu-item')).map((n) => n.t), ['a', 'button']);
});

test('branding: hex colours only, with readable text chosen for each; anything else is refused', () => {
  const tree = Shell({ product: { ...product, accent: { light: '#ffeb3b', dark: '#1e3a8a' } }, navigation: [] });
  assert.ok(tree.a.class.includes('stack-shell--branded'));
  assert.equal(tree.a.style, '--stack-shell-accent-light:#ffeb3b;--stack-shell-accent-light-fg:#0b1020;--stack-shell-accent-dark:#1e3a8a;--stack-shell-accent-dark-fg:#ffffff');
  for (const bad of ['red', '#12', 'url(x)', '#fff; background: url(x)', { light: '#fff', dark: 'blue' }]) {
    assert.throws(() => Shell({ product: { ...product, accent: bad }, navigation: [] }), /hex colour/);
  }
  assert.match(toHtml(Shell({ product: { ...product, accent: '#123456' }, navigation: [] })), /style="--stack-shell-accent-light:#123456;/);
});

test('logos: a wordmark keeps the name as the accessible name only; images never repeat it', () => {
  const tree = Shell({ product: { ...product, logo: { src: '/l.svg', srcDark: '/d.svg' } }, navigation: [] });
  const imgs = find(tree, (n) => n.t === 'img');
  assert.deepEqual(imgs.map((i) => [i.a.src, i.a.alt]), [['/l.svg', ''], ['/d.svg', '']]);
  assert.ok(find(tree, cls('stack-shell__product-name'))[0].a.class.includes('stack-visually-hidden'));
  const symbol = Shell({ product: { ...product, logo: { src: '/s.svg', wordmark: false } }, navigation: [] });
  assert.ok(!find(symbol, cls('stack-shell__product-name'))[0].a.class.includes('stack-visually-hidden'));
});

test('portfolio coupling is opt-in: the family link once at the sidebar foot; no sibling list unless given', () => {
  const tree = Shell({ product: { id: 'feltdb', name: 'FeltDB', homeHref: '/' }, navigation: [] });
  const family = find(tree, cls('stack-shell__family'));
  assert.equal(family.length, 1);
  assert.equal(text(family), 'A Boundry product');
  assert.equal(find(tree, cls('stack-shell__switcher')).length, 0);
  assert.equal(find(find(tree, (n) => n.t === 'header'), cls('stack-shell__family')).length, 0, 'not in the bar');
  const listed = Shell({ product, navigation: [], otherProducts: [{ name: 'Docs', href: 'https://docs.example' }] });
  assert.equal(find(listed, cls('stack-shell__switcher')).length, 1);
});

test('nested navigation: disclosure buttons only with onGroupToggle; the current page opens its group; the rail keeps every child', () => {
  const navigation = [{ id: 'data', label: 'Data', icon: 'database', children: [{ id: 't', label: 'Tables', href: '/t' }] },
    { id: 'ops', label: 'Ops', children: [{ id: 'r', label: 'Runs', href: '/r', current: true }] }];
  const fixed = Shell({ product, navigation });
  assert.equal(find(fixed, (n) => n.t === 'button' && cls('stack-shell__nav-parent')(n)).length, 0, 'without a handler a parent is a label, not a dead button');
  assert.equal(find(fixed, (n) => cls('stack-shell__nav-flyout')(n) && n.a.hidden).length, 0);
  const seen = [];
  const toggled = Shell({ product, mainId: 'm', navigation, onGroupToggle: (id, open) => seen.push([id, open]) });
  const [data, ops] = find(toggled, cls('stack-shell__nav-parent'));
  assert.deepEqual([data.a['aria-expanded'], ops.a['aria-expanded']], ['false', 'true']);
  assert.equal(data.a['aria-controls'], 'm-group-data');
  assert.equal(find(toggled, (n) => n.a.id === 'm-group-data')[0].a.hidden, true);
  data.on.click();
  assert.deepEqual(seen, [['data', true]]);
  // Collapsed to the rail, children stay in the document (shown beside their parent).
  const rail = Shell({ product, mainId: 'm', navigation, onGroupToggle: () => {}, sidebarCollapsed: true, onSidebarToggle: () => {} });
  assert.equal(find(rail, (n) => cls('stack-shell__nav-flyout')(n) && n.a.hidden).length, 0);
});

test('the drawer makes the page behind it inert only while open', () => {
  const props = { product, navigation: [], narrowNavigation: 'menu', onNavigationToggle: () => {} };
  const closed = Shell(props);
  const open = Shell({ ...props, navigationOpen: true });
  assert.equal(find(closed, (n) => n.t === 'main')[0].a.inert, undefined);
  assert.equal(find(open, (n) => n.t === 'main')[0].a.inert, true);
  assert.equal(find(open, (n) => n.t === 'header')[0].a.inert, true);
  assert.equal(find(open, cls('stack-shell__drawer-close')).length, 1);
  // Opting out of the drawer, or no toggle: the strip (D37 default).
  assert.equal(find(Shell({ product, navigation: [], onNavigationToggle: () => {} }), cls('stack-shell__menu-button')).length, 0);
});

test('Icon: every name renders a decorative SVG, a label makes it an image, an unknown name is an error', () => {
  for (const name of ICON_NAMES) {
    const icon = Icon({ name });
    assert.equal(icon.t, 'svg');
    assert.equal(icon.a['aria-hidden'], 'true');
    assert.ok(icon.c.length > 0);
  }
  const labelled = Icon({ name: 'bolt', label: 'Agent' });
  assert.deepEqual([labelled.a.role, labelled.a['aria-label'], labelled.a['aria-hidden']], ['img', 'Agent', undefined]);
  assert.throws(() => Icon({ name: 'rocket' }), /unknown icon/);
});
