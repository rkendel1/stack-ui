// The conformance gate (0.11.0): a conforming EVE page passes; each kind of drift fails
// for its own rule; a registered exception lets it pass; an exception without a violation,
// a reason or a retirement condition fails. tests/conformance/gate.mjs holds the fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { conformanceReport } from '../../packages/core/bin/conformance.mjs';
import { MUTATIONS, fixture, materialize, options, args, register, cli } from './gate.mjs';

const rulesOf = (report) => [...new Set(report.violations.map((v) => v.rule))].sort();

test('the conforming EVE page, its CSS and its source pass with no exceptions', async () => {
  const dir = await materialize();
  const report = await conformanceReport(options(dir));
  assert.deepEqual(report.failures, []);
  assert.deepEqual(report.violations, []);
});

for (const [name, expected, change] of MUTATIONS) {
  test(`mutation: ${name} → ${expected.join(', ')}`, async () => {
    const dir = await materialize({ app: change.app ? change.app(fixture.app) : fixture.app, css: change.css ? change.css(fixture.css) : fixture.css });
    const report = await conformanceReport(options(dir));
    assert.deepEqual(rulesOf(report), [...expected].sort(), report.failures.join('\n'));
    assert.ok(report.failures.length > 0);
    // Registered, it passes; the CLI agrees.
    const exceptions = register(dir, report.violations);
    const covered = await conformanceReport(options(dir, exceptions));
    assert.deepEqual(covered.failures, []);
    assert.equal(covered.excepted.length, report.violations.length);
    assert.match(execFileSync('node', [cli, ...args('exceptions.json')], { cwd: dir }).toString(), /passed \(\d+ violations? covered by \d+ registered exceptions?\)/);
    assert.throws(() => execFileSync('node', [cli, ...args()], { cwd: dir, stdio: 'pipe' }), (error) => error.status === 1 && expected.every((rule) => error.stderr.toString().includes(`[${rule}]`)));
  });
}

test('an exception whose violation is gone fails, naming what retired it', async () => {
  const bad = await materialize({ app: MUTATIONS[0][2].app(fixture.app) });
  const violations = (await conformanceReport(options(bad))).violations;
  const clean = await materialize();
  const file = register(clean, violations);
  const report = await conformanceReport(options(clean, file));
  assert.equal(report.failures.length, new Set(violations.map((v) => `${v.rule} ${v.path}`)).size);
  assert.ok(report.failures.every((f) => /no longer occurs: remove it \(its retirement: the mutation is reverted\)/.test(f)), report.failures.join('\n'));
});

test('an exception needs an id, a known rule, a path, a reason and a retirement condition', async () => {
  const dir = await materialize({ app: MUTATIONS[0][2].app(fixture.app) });
  const violations = (await conformanceReport(options(dir))).violations;
  for (const [patch, expected] of [
    [{ reason: ' ' }, /needs reason/],
    [{ retiredBy: '' }, /needs retiredBy/],
    [{ rule: 'local-badge' }, /unknown rule "local-badge"/],
  ]) {
    const file = register(dir, violations, patch);
    const report = await conformanceReport(options(dir, file));
    assert.ok(report.failures.some((f) => expected.test(f)), `${expected}: ${report.failures.join('\n')}`);
    // An invalid entry covers nothing: the violation still fails.
    assert.ok(report.failures.some((f) => f.includes('[local-status-badge]')));
  }
  writeFileSync(join(dir, 'twice.json'), JSON.stringify({ exceptions: [
    { id: 'A', rule: 'local-status-badge', path: 'src/App.jsx', reason: 'r', retiredBy: 'x' },
    { id: 'A', rule: 'local-status-badge', path: 'out/index.html', reason: 'r', retiredBy: 'x' },
  ] }));
  assert.ok((await conformanceReport(options(dir, 'twice.json'))).failures.some((f) => /id A is used twice/.test(f)));
});

test('exception paths are globs relative to the product directory, and match only their rule', async () => {
  const dir = await materialize({ app: MUTATIONS[0][2].app(fixture.app) });
  writeFileSync(join(dir, 'glob.json'), JSON.stringify({ exceptions: [
    { id: 'G-1', rule: 'local-status-badge', path: '**/*', reason: 'interim', retiredBy: 'CP-02' },
  ] }));
  assert.deepEqual((await conformanceReport(options(dir, 'glob.json'))).failures, []);
  writeFileSync(join(dir, 'wrong.json'), JSON.stringify({ exceptions: [
    { id: 'W-1', rule: 'local-table', path: '**/*', reason: 'interim', retiredBy: 'CP-02' },
  ] }));
  const failures = (await conformanceReport(options(dir, 'wrong.json'))).failures;
  assert.ok(failures.some((f) => f.includes('[local-status-badge]')));
  assert.ok(failures.some((f) => /W-1 .* no longer occurs/.test(f)));
});

test('commented-out code and text that only mentions a pattern are not violations', async () => {
  const app = `${fixture.app}
// window.confirm('old') and <table> and localStorage.setItem('app:theme', 'x')
/* <StatusIndicator tone="positive" /> className="badge" */
export const help = 'Use the Confirm button (never a browser prompt) to continue.';
export const statuses = { succeeded: 'The application reported success', failed: 'It reported failure' };
export const tabsOf = (list) => list.querySelectorAll('[role="tab"]:not([disabled])');
export function makeDialog() { const confirm = () => true; return () => confirm(); }
export const logo = <img className="eve-logo-on-dark" alt="" src="/eve.svg" />;
export function confirmWithdraw(confirmAction) { return confirmAction({ title: 'Withdraw?', confirmLabel: 'Withdraw approval' }); }
`;
  const dir = await materialize({ app });
  assert.deepEqual((await conformanceReport(options(dir))).failures, []);
});

test('site mode keeps its 0.10.0 checks: foundation-use rules apply to --app and --source only', async () => {
  const dir = await materialize({ css: `${fixture.css}\n.eve-lane { background: #fafafa; }\n` });
  const site = await conformanceReport({ ...options(dir), app: false, source: [] });
  assert.ok(site.violations.every((v) => ['site-footer'].includes(v.rule)), site.failures.join('\n'));
});
