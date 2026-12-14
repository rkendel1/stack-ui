// A reference application on the 0.13.0 shell, built only from @stack-ui/react's
// public exports, as a product would. It is the page the browser tests drive
// (tests/browser/app.test.mjs) and the one to open when judging the experience.
//
// Everything a real product would get from its own services is simulated here and
// says so: the signed-in session (in a product it comes from authentication, e.g.
// AuthBoundry, never from constants in UI code) and the agent platform (in a
// product it is AppPort's appport.agent-control/1). The components never decide
// state: they report intent, and the page shows what the "platform" answers.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Shell, useShellState, focusMain, initThemePreference, setThemePreference,
  PageHeader, Button, MetadataList, DataTable, StatusIndicator, EmptyState, Breadcrumbs,
  AgentStatus, AgentUpdateComposer, AgentUpdateList, ConfirmAction, Alert,
} from '@stack-ui/react';

// ---- Simulated services (stand-ins for a product's own) ----------------------------
const SESSION = { name: 'Ada Park', email: 'ada@example.org', role: 'Organization admin', organization: 'Example Org' };

const icon = (fill) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><rect width="26" height="26" rx="7" fill="${fill}"/><path d="M8 8h10v3H11v1.5h6v3h-6V18h7v3H8z" fill="${fill === '#6d28d9' ? '#fff' : '#1b1030'}"/></svg>`)}`;
const BRAND = {
  name: 'Example Workspace', homeHref: '#/',
  icon: { src: icon('#6d28d9'), srcDark: icon('#c4a1ff') },
  accent: { light: '#6d28d9', dark: '#c4a1ff' },
};

const STEP_MS = 250;
const later = (fn) => setTimeout(fn, STEP_MS);

function useAgentPlatform() {
  const [task, setTask] = useState({ phase: 'running', reason: null, signaled: false, updates: [], busy: null, withdrawing: null, inFlight: { generations: 1, actions: 1 } });
  const patch = (fn) => setTask((t) => ({ ...t, ...fn(t) }));
  let next = 0;
  return {
    task,
    signal: () => { patch(() => ({ busy: 'signal' })); later(() => patch(() => ({ busy: null, signaled: true }))); },
    send: (text) => {
      const id = `u${Date.now()}${next += 1}`;
      patch((t) => ({ signaled: false, updates: [...t.updates, { instructionId: id, state: 'received', text, from: SESSION.name }] }));
      const move = (state, resolution) => patch((t) => ({ updates: t.updates.map((u) => (u.instructionId === id && u.state !== 'withdrawn' && u.state !== 'abandoned' ? { ...u, state, ...(resolution ? { resolution } : {}) } : u)) }));
      later(() => { move('delivered'); later(() => move('incorporated', 'Applied to the next step.')); });
    },
    pause: () => { patch(() => ({ busy: 'pause', phase: 'pausing' })); later(() => patch(() => ({ busy: null, phase: 'paused', inFlight: { generations: 0, actions: 0 } }))); },
    resume: () => { patch(() => ({ busy: 'resume' })); later(() => patch(() => ({ busy: null, phase: 'running', reason: null, inFlight: { generations: 1, actions: 0 } }))); },
    interrupt: () => { patch(() => ({ busy: 'interrupt' })); later(() => patch(() => ({ busy: null, phase: 'interrupted', reason: `Held by ${SESSION.name}`, inFlight: { generations: 0, actions: 1 } }))); },
    stop: () => new Promise((done) => { patch(() => ({ busy: 'stop' })); later(() => { patch((t) => ({ busy: null, phase: 'stopped', signaled: false, inFlight: { generations: 0, actions: 0 }, updates: t.updates.map((u) => (['signaled', 'received'].includes(u.state) ? { ...u, state: 'abandoned' } : u)) })); done(); }); }),
    withdraw: (item) => { patch(() => ({ withdrawing: item.instructionId })); later(() => patch((t) => ({ withdrawing: null, updates: t.updates.map((u) => (u.instructionId === item.instructionId ? { ...u, state: 'withdrawn' } : u)) }))); },
  };
}

// ---- Routes ----
// Ownership (docs/product-shell.md §2): the sidebar holds the product's destinations; organization
// settings and the profile belong to the account menu, so they are not repeated here.----------------------------------------------------------------
const NAVIGATION = [
  { id: 'home', label: 'Home', href: '#/', icon: 'home' },
  { id: 'tasks', label: 'Tasks', href: '#/tasks', icon: 'list' },
  { id: 'agents', label: 'Agents', icon: 'bolt', children: [
    { id: 'agent-task', label: 'Running task', href: '#/agents/task' },
    { id: 'agent-history', label: 'History', href: '#/agents/history' },
  ] },
  { id: 'databases', label: 'Data', icon: 'database', group: 'Data', children: [
    { id: 'db-list', label: 'Databases', href: '#/data/databases' },
    { id: 'db-backups', label: 'Backups', href: '#/data/backups' },
  ] },
  { id: 'files', label: 'Files', href: '#/files', icon: 'folder', group: 'Data' },
  { id: 'members', label: 'Members', href: '#/members', icon: 'users', group: 'Organization', meta: '12' },
  { id: 'keys', label: 'Access keys', href: '#/keys', icon: 'key', group: 'Organization' },
];
const withCurrent = (items, route) => items.map((item) => (item.children
  ? { ...item, children: withCurrent(item.children, route) }
  : { ...item, current: item.href === route }));
const titleOf = (items, route) => {
  for (const item of items) {
    if (item.href === route) return item.label;
    const inner = item.children && titleOf(item.children, route);
    if (inner) return inner;
  }
  return route === '#/activity' ? 'Activity' : 'Not found';
};

function AgentTask() {
  const platform = useAgentPlatform();
  const { task } = platform;
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const ended = task.phase === 'stopped' || task.phase === 'completed';
  return (
    <>
      <Breadcrumbs items={[{ label: 'Agents', href: '#/agents/task' }, { label: 'Quarterly report' }]} />
      <PageHeader eyebrow="Agent task" title="Quarterly report" description="Drafts the quarterly report from this month's data." />
      <AgentStatus phase={task.phase} reason={task.reason} inFlight={task.inFlight} signaled={task.signaled ? 1 : 0}
        queued={task.updates.filter((u) => u.state === 'received').length} attrs={{ 'data-test': 'agent-status' }} />
      <AgentUpdateComposer
        id="update" value={text} onChange={setText} phase={task.phase} signaled={task.signaled}
        onSubmit={() => { platform.send(text.trim()); setText(''); }}
        controls={{
          phase: task.phase, busy: task.busy,
          onSignal: platform.signal, onPause: platform.pause, onResume: platform.resume,
          onInterrupt: platform.interrupt, onStop: () => setConfirm(true),
        }}
      />
      <AgentUpdateList items={task.updates} onWithdraw={platform.withdraw} busy={task.withdrawing} />
      <ConfirmAction
        open={confirm} title="Stop this task?" confirmLabel="Stop task" busy={task.busy === 'stop'}
        consequences={['The agent ends the task now.', 'Updates it has not used are closed.']}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => { await platform.stop(); setConfirm(false); }}
      />
      {ended ? <Alert tone="info" title="This task has ended">Start a new task to continue.</Alert> : null}
    </>
  );
}

function Home() {
  return (
    <>
      <PageHeader title="Home" description="What needs you today." />
      <MetadataList items={[{ label: 'Open tasks', value: '4' }, { label: 'Agents running', value: '1' }, { label: 'Last backup', value: 'Today, 06:00' }]} />
      <DataTable label="Recent tasks" columns={[{ id: 'name', header: 'Task' }, { id: 'state', header: 'State' }]}
        rows={[
          { key: 'r', cells: { name: 'Quarterly report', state: <StatusIndicator field="appport.agent.phase" value="running" /> } },
          { key: 'i', cells: { name: 'Invoice import', state: <StatusIndicator field="appport.agent.phase" value="completed" /> } },
        ]} />
    </>
  );
}

function App() {
  const shell = useShellState();
  const [route, setRoute] = useState(location.hash || '#/');
  const [theme, setTheme] = useState('system');
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => { setTheme(initThemePreference()); }, []);
  useEffect(() => {
    const onHash = () => setRoute(location.hash || '#/');
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const go = (href) => { if (href !== location.hash) location.hash = href; setRoute(href); setTimeout(() => focusMain('main'), 0); };
  const page = route === '#/' ? <Home />
    : route === '#/agents/task' ? <AgentTask />
      : <><PageHeader title={titleOf(NAVIGATION, route)} /><EmptyState title="Nothing here yet" body="This page is part of the example's navigation only." /></>;
  return (
    <Shell
      {...shell}
      mainId="main"
      product={BRAND}
      user={signedOut ? undefined : SESSION}
      accountMenu={signedOut ? [] : [
        { id: 'profile', label: 'Profile', href: '#/profile', icon: 'user' },
        { id: 'org', label: 'Organization settings', href: '#/settings', icon: 'settings' },
        { id: 'signout', label: 'Sign out', icon: 'sign-out', onSelect: () => setSignedOut(true) },
      ]}
      theme={{ preference: theme, onChange: (value) => setTheme(setThemePreference(value)) }}
      actions={<Button label="New task" size="sm" variant="primary" attrs={{ 'data-test': 'new-task' }} />}
      navigation={withCurrent(NAVIGATION, route)}
      activityHref="#/activity" activityCurrent={route === '#/activity'}
      onNavigate={go}
    >
      {signedOut ? <Alert tone="info" title="Signed out">The example signed you out.</Alert> : page}
    </Shell>
  );
}

createRoot(document.getElementById('root')).render(<App />);
