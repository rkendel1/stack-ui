// A conforming EVE control-plane page, written the way docs/eve-control-plane-api.md says.
// The conformance gate (tests/conformance) renders it on the server, checks the snapshot,
// this source and eve.css, then applies one mutation at a time and expects the named rule.
import {
  Shell, PageHeader, Breadcrumbs, Tabs, TabPanel, DataTable, FilterBar, Pagination, MetadataList,
  ResourceIdentity, StatusIndicator, VerificationBadge, FreshnessLabel, EvidenceSummary, ActivityTimeline,
  Form, TextField, Select, Checkbox, FieldGroup, Button, ConfirmAction, Alert, Loading, EmptyState,
  ErrorPanel, Unavailable, BarChart, Sparkline, AgentControls,
} from '@stack-ui/react';

const navigation = [
  { id: 'home', label: 'Home', href: '/', group: 'Organization' },
  { id: 'apps', label: 'Applications', href: '/applications', group: 'Organization', current: true },
  { id: 'approvals', label: 'Approvals', href: '/governance/approvals', group: 'Governance', meta: '2' },
  { id: 'calls', label: 'Calls', href: '/activity/calls', group: 'Activity' },
];

const calls = [
  { key: 'inv-1', cells: { capability: 'crm.contacts.update', status: <StatusIndicator field="orgeve.invocation.status" value="succeeded" /> } },
  { key: 'inv-2', cells: { capability: 'crm.contacts.update', status: <StatusIndicator field="orgeve.invocation.status" value="conflict" /> } },
  { key: 'inv-3', cells: { capability: 'billing.invoice.send', status: <StatusIndicator field="orgeve.invocation.status" value="unknown" /> } },
];

export function App({ withdrawing = false }) {
  return (
    <Shell
      product={{ id: 'eve', name: 'EVE', homeHref: '/' }}
      navigation={navigation}
      theme={{ preference: 'system', onChange() {} }}
      context={<span className="eve-organization">Acme</span>}
      account={<Button label="Sign out" variant="ghost" />}
    >
      <Breadcrumbs items={[{ label: 'Applications', href: '/applications' }, { label: 'CRM' }]} />
      <PageHeader
        title="CRM"
        status={<StatusIndicator field="orgeve.connection.status" value="active" />}
        actions={<><Button label="Rotate credential" variant="secondary" /><Button label="Revoke connection" variant="danger" /></>}
      />
      <Tabs tabs={[{ id: 'calls', label: 'Calls' }, { id: 'capabilities', label: 'Capabilities' }]} active="calls" idPrefix="crm" panelId="crm-panel" label="CRM" />
      <TabPanel id="crm-panel" idPrefix="crm" active="calls">
        <FilterBar live filters={[{ id: 'q', label: 'Capability' }, { id: 'status', label: 'Status', type: 'select', options: ['succeeded', 'conflict', 'unknown'] }]} />
        <DataTable label="Calls" columns={[{ id: 'capability', header: 'Capability' }, { id: 'status', header: 'Status' }]} rows={calls} />
        <Pagination hasNext summary="3 shown" />
      </TabPanel>
      <MetadataList items={[{ label: 'Connection', value: <ResourceIdentity kind="Connection" id="conn_8f2a91c4d7" /> }, { label: 'Approval', value: <StatusIndicator field="orgeve.approval.status" value="pending" /> }]} />
      <EvidenceSummary title="What the application reported" outcome={<StatusIndicator field="orgeve.invocation.status" value="succeeded" />} claims={[{ label: 'Application record', value: 'crm:contact/42@r7', mono: true }]} source="Reported by CRM" />
      <VerificationBadge state="not_evaluated" />
      <FreshnessLabel freshness="stale" asOf="2026-12-02T10:00:00Z" />
      <ActivityTimeline items={[{ at: '2026-12-02T10:00:00Z', actor: 'EVE', summary: 'Updated a contact', status: <StatusIndicator field="orgeve.run.status" value="completed" /> }]} hasMore />
      <Form label="Withdraw approval" submitLabel="Withdraw approval">
        <TextField label="Reason" name="reason" required />
        <Select label="Notify" options={['Requester', 'Nobody']} />
        <FieldGroup legend="Also"><Checkbox label="Tell the requester" /></FieldGroup>
      </Form>
      <ConfirmAction open={withdrawing} title="Withdraw this approval?" consequences={['The call it allowed can no longer run.']} confirmLabel="Withdraw approval" />
      <Alert tone="attention" title="A provider key is rate limited" />
      <Loading what="decisions" />
      <EmptyState title="No policies yet" />
      <ErrorPanel title="Could not load calls" code="UNAVAILABLE" requestId="req_1" />
      <Unavailable capability="Export" status="unsupported" reason="This application does not offer it." />
      <BarChart title="Daily cost" width={480} series={[{ id: 'cost', label: 'Cost', data: [{ x: 'Mon', y: 1.2 }, { x: 'Tue', y: 0.8 }] }]} />
      <Sparkline label="Calls this week" width={120} data={[{ x: 1, y: 3 }, { x: 2, y: 5 }]} />
      <AgentControls phase="running" />
      <div className="eve-lanes"><section className="eve-lane">Work sequence</section></div>
    </Shell>
  );
}
