// Component structure (docs/design-system-contract.md §4–5) as plain trees:
//   { t: tag, a: attributes, c: children, on: { event: handler } }
// Children are trees, strings, numbers, null/false (skipped), arrays, or opaque
// slot content (a DOM Node or a React element) passed through untouched.
// dom.js and the React binding both render these trees, so the DOM a component
// produces is the same in every product.

import { GLYPHS, humanize, resolve, verification } from './states.js';
import { PORTFOLIO, portfolioProduct } from './brand.js';

// `k` is an optional identity among siblings (React's key); dom.js ignores it.
const node = (t, a, c, on, k) => ({ t, a: a || {}, c: c === undefined ? [] : [].concat(c), ...(on ? { on } : {}), ...(k === undefined || k === null ? {} : { k: String(k) }) });
export const isTree = (value) => Boolean(value && typeof value === 'object' && typeof value.t === 'string' && value.a && Array.isArray(value.c));

const cx = (...names) => names.filter(Boolean).join(' ');
const present = (value) => value !== null && value !== undefined && value !== '';

/// Extra attributes a product passes through (data-*, aria-*, id, title).
const passthrough = (attrs) => {
  const out = {};
  for (const [key, value] of Object.entries(attrs || {})) {
    if (/^(data-|aria-)/.test(key) || key === 'id' || key === 'title') out[key] = value;
  }
  return out;
};

/// Deterministic timestamp text, identical in every renderer and timezone.
export function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}
/// A <time> element, or the raw text when the value is not a valid time: a
/// malformed timestamp from a product must never break the page around it.
const timeNode = (value, cls) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? node('span', { class: cls }, String(value))
    : node('time', { class: cls, datetime: date.toISOString() }, formatTime(value));
};

export function StatusIndicator(props) {
  const { field, value, detail, className, attrs } = props;
  const resolved = field ? resolve(field, value, { label: props.label }) : null;
  const tone = resolved ? resolved.tone : (props.tone || 'unknown');
  const label = resolved ? resolved.label : (present(props.label) ? props.label : humanize(tone));
  const glyph = props.glyph || GLYPHS[tone] || GLYPHS.unknown;
  return node('span', {
    class: cx('stack-status', `stack-status--${tone}`, className),
    'data-tone': tone,
    ...(resolved ? { 'data-field': resolved.field, 'data-value': resolved.value } : {}),
    ...passthrough(attrs),
  }, [
    node('span', { class: 'stack-status__glyph', 'aria-hidden': 'true' }, glyph),
    node('span', { class: 'stack-status__label' }, label),
    present(detail) ? node('span', { class: 'stack-status__detail' }, detail) : null,
  ]);
}

const VERIFICATION_GLYPHS = { verified: '✓', verification_failed: '✕', not_verified: '!', not_evaluated: '–' };

export function VerificationBadge(props) {
  const { state, checks } = verification(props.state, props.checks);
  const failed = checks.filter((check) => check.status === 'failed');
  let label;
  if (state === 'verified') label = checks.length === 1 ? `Verified · ${checks[0].label}` : `Verified · ${checks.length} checks`;
  else if (state === 'verification_failed') {
    const named = failed.length ? failed : checks;
    label = named.length === 1 ? `Verification failed · ${named[0].label}`
      : named.length ? `Verification failed · ${named.length} checks` : 'Verification failed';
  } else label = state === 'not_verified' ? 'Not verified' : 'Not evaluated';
  return node('div', {
    class: cx('stack-verification', `stack-verification--${state}`, props.className),
    'data-verification': state,
    ...passthrough(props.attrs),
  }, [
    node('span', { class: 'stack-verification__glyph', 'aria-hidden': 'true' }, VERIFICATION_GLYPHS[state]),
    node('span', { class: 'stack-verification__label' }, label),
    present(props.at) ? [' · ', timeNode(props.at, 'stack-verification__at')] : null,
    present(props.evidenceHref) ? node('a', { class: 'stack-verification__evidence', href: props.evidenceHref }, 'Evidence') : null,
    checks.length > 1 ? node('ul', { class: 'stack-verification__checks' }, checks.map((check) => node('li', {
      class: 'stack-verification__check',
      ...(check.status ? { 'data-check-status': check.status } : {}),
    }, check.status ? `${check.label} — ${check.status}` : check.label))) : null,
  ]);
}

const FRESHNESS_LABELS = { live: 'Live', cached: 'Cached', stale: 'Stale', unknown: 'Freshness unknown' };
const FRESHNESS_GLYPHS = { live: '●', cached: '◷', stale: '▲', unknown: '?' };

export function FreshnessLabel(props) {
  const freshness = FRESHNESS_LABELS[props.freshness] ? props.freshness : 'unknown';
  const showAsOf = present(props.asOf) && freshness !== 'live';
  return node('span', {
    class: cx('stack-freshness', `stack-freshness--${freshness}`, props.className),
    'data-freshness': freshness,
    ...passthrough(props.attrs),
  }, [
    node('span', { class: 'stack-freshness__glyph', 'aria-hidden': 'true' }, FRESHNESS_GLYPHS[freshness]),
    node('span', { class: 'stack-freshness__label' }, [
      FRESHNESS_LABELS[freshness],
      showAsOf ? [' · as of ', timeNode(props.asOf, 'stack-freshness__as-of')] : null,
      present(props.source) ? ` · ${props.source}` : null,
    ]),
  ]);
}

export function Unavailable(props) {
  const status = props.status === 'partial' ? 'partial' : 'unsupported';
  const title = present(props.title) ? props.title : (status === 'partial' ? 'Partly available' : 'Not available');
  return node('div', {
    class: cx('stack-unavailable', `stack-unavailable--${status}`, props.className),
    role: 'note',
    'data-capability-status': status,
    ...(present(props.capability) ? { 'data-capability': props.capability } : {}),
    ...passthrough(props.attrs),
  }, [
    node(props.headingLevel ? heading(props.headingLevel) : 'p', { class: 'stack-unavailable__title' }, title),
    present(props.reason) ? node('p', { class: 'stack-unavailable__reason' }, props.reason) : null,
    props.children || null,
  ]);
}

export function Loading(props) {
  const what = present(props.what) ? props.what : '';
  const text = props.long ? `Still loading${what ? ` ${what}` : ''}…` : `Loading${what ? ` ${what}` : ''}…`;
  return node('div', {
    class: cx('stack-loading', props.long ? 'stack-loading--long' : null, props.className),
    role: 'status',
    'aria-live': 'polite',
    ...passthrough(props.attrs),
  }, [
    node('span', { class: 'stack-loading__indicator', 'aria-hidden': 'true' }),
    node('span', { class: 'stack-loading__label' }, text),
  ]);
}

const heading = (level) => `h${Math.min(6, Math.max(1, Number(level) || 2))}`;

export function EmptyState(props) {
  const variant = props.variant === 'no-match' ? 'no-match' : 'empty';
  const title = present(props.title) ? props.title : (variant === 'no-match' ? 'Nothing matches' : 'Nothing here yet');
  return node('div', {
    class: cx('stack-empty', `stack-empty--${variant}`, props.className),
    ...passthrough(props.attrs),
  }, [
    node(heading(props.headingLevel), { class: 'stack-empty__title' }, title),
    present(props.body) ? node('p', { class: 'stack-empty__body' }, props.body) : null,
    props.action ? node('div', { class: 'stack-empty__action' }, props.action) : null,
  ]);
}

export function ErrorPanel(props) {
  const meta = [
    present(props.code) ? ['Code ', node('code', {}, props.code)] : null,
    present(props.requestId) ? [present(props.code) ? ' · ' : '', 'Request ', node('code', {}, props.requestId)] : null,
  ].filter(Boolean);
  return node('div', {
    class: cx('stack-error', props.className),
    role: 'alert',
    ...passthrough(props.attrs),
  }, [
    node('p', { class: 'stack-error__title' }, present(props.title) ? props.title : 'Something went wrong'),
    present(props.message) ? node('p', { class: 'stack-error__message' }, props.message) : null,
    meta.length ? node('p', { class: 'stack-error__meta' }, meta) : null,
    props.onRetry || props.actions ? node('div', { class: 'stack-error__actions' }, [
      props.onRetry ? Button({ label: props.retryLabel || 'Retry', onClick: props.onRetry }) : null,
      props.actions || null,
    ]) : null,
  ]);
}

export function MetadataList(props) {
  return node('dl', { class: cx('stack-meta', props.className), ...passthrough(props.attrs) },
    (props.items || []).map((item) => {
      const missing = !present(item.value) && item.value !== 0 && item.value !== false;
      return node('div', { class: 'stack-meta__item', ...passthrough(item.attrs) }, [
        node('dt', { class: 'stack-meta__label' }, item.label),
        node('dd', {
          class: cx('stack-meta__value', item.mono ? 'stack-meta__value--mono' : null),
          ...(missing ? { 'data-missing': 'true' } : {}),
        }, missing ? '—' : (typeof item.value === 'boolean' ? String(item.value) : item.value)),
        present(item.hint) ? node('dd', { class: 'stack-meta__hint' }, item.hint) : null,
      ]);
    }));
}

export function ResourceIdentity(props) {
  const length = Number(props.length) || 12;
  const id = present(props.id) ? String(props.id) : null;
  const truncated = id && id.length > length ? `${id.slice(0, length)}…` : id;
  const name = present(props.name)
    ? node(props.href ? 'a' : 'span', { class: 'stack-identity__name', ...(props.href ? { href: props.href } : {}) }, props.name)
    : null;
  return node('span', { class: cx('stack-identity', props.className), ...passthrough(props.attrs) }, [
    present(props.kind) ? node('span', { class: 'stack-identity__kind' }, props.kind) : null,
    name,
    id ? node('code', { class: 'stack-identity__id', title: id }, truncated === id ? id : [
      node('span', { 'aria-hidden': 'true' }, truncated),
      node('span', { class: 'stack-visually-hidden' }, id),
    ]) : null,
  ]);
}

export function PageHeader(props) {
  return node('header', { class: cx('stack-page-header', props.className), ...passthrough(props.attrs) }, [
    present(props.eyebrow) ? node('p', { class: 'stack-page-header__eyebrow' }, props.eyebrow) : null,
    node('div', { class: 'stack-page-header__title-row' }, [
      node(heading(props.headingLevel || 1), { class: 'stack-page-header__title' }, props.title),
      props.status ? node('span', { class: 'stack-page-header__status' }, props.status) : null,
      props.actions ? node('div', { class: 'stack-page-header__actions' }, props.actions) : null,
    ]),
    present(props.description) ? node('p', { class: 'stack-page-header__description' }, props.description) : null,
    props.meta ? node('div', { class: 'stack-page-header__meta' }, props.meta) : null,
  ]);
}

const VARIANTS = ['primary', 'secondary', 'danger', 'ghost'];
const SIZES = ['sm', 'md', 'lg'];

export function Button(props) {
  const variant = VARIANTS.includes(props.variant) ? props.variant : 'secondary';
  const size = SIZES.includes(props.size) ? props.size : 'md';
  const inert = Boolean(props.disabled || props.busy);
  return node('button', {
    class: cx('stack-button', `stack-button--${variant}`, `stack-button--${size}`, props.className),
    type: props.type === 'submit' ? 'submit' : 'button',
    ...(inert ? { disabled: true } : {}),
    ...(props.busy ? { 'aria-busy': 'true' } : {}),
    ...passthrough(props.attrs),
  }, [
    props.busy ? node('span', { class: 'stack-button__busy', 'aria-hidden': 'true' }) : null,
    node('span', { class: 'stack-button__label' }, props.label),
  ], props.onClick && !inert ? { click: props.onClick } : undefined);
}

// ---- Navigation and lists (PR3) ---------------------------------------------

/// A resource path. The last item is the current page.
export function Breadcrumbs(props) {
  const items = (props.items || []).filter((item) => item && present(item.label));
  return node('nav', {
    class: cx('stack-breadcrumbs', props.className),
    'aria-label': props.label || 'Breadcrumb',
    ...passthrough(props.attrs),
  }, node('ol', { class: 'stack-breadcrumbs__list' }, items.map((item, index) => {
    const last = index === items.length - 1;
    return node('li', { class: 'stack-breadcrumbs__item' }, [
      index > 0 ? node('span', { class: 'stack-breadcrumbs__separator', 'aria-hidden': 'true' }, '/') : null,
      last || !present(item.href)
        ? node('span', { class: 'stack-breadcrumbs__current', ...(last ? { 'aria-current': 'page' } : {}) }, item.label)
        : node('a', { class: 'stack-breadcrumbs__link', href: item.href }, item.label),
    ]);
  })));
}

/// Moves focus between tabs with the arrow keys, Home and End (manual
/// activation: Enter or Space selects, as on any button). Works with a native
/// event and with React's synthetic event alike.
export function tabsKeydown(event) {
  const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  const list = event.currentTarget;
  const tabs = Array.from(list.querySelectorAll('[role="tab"]:not([disabled])'));
  if (!tabs.length) return;
  const current = tabs.indexOf(list.ownerDocument.activeElement);
  const vertical = list.getAttribute('aria-orientation') === 'vertical';
  const forward = vertical ? 'ArrowDown' : 'ArrowRight';
  const backward = vertical ? 'ArrowUp' : 'ArrowLeft';
  let next;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  else if (event.key === forward) next = current < 0 ? 0 : (current + 1) % tabs.length;
  else if (event.key === backward) next = current < 0 ? tabs.length - 1 : (current - 1 + tabs.length) % tabs.length;
  else return;
  event.preventDefault();
  // Focus moves; tabindex stays on the selected tab, so Tab into the list
  // returns to it, and a renderer that owns the attributes (React) never sees
  // them change underneath it.
  tabs[next].focus();
}

const idPart = (value) => String(value).replace(/[^A-Za-z0-9_-]/g, '-');

const skipToMain = (mainId) => (event) => {
  const main = event.currentTarget.ownerDocument.getElementById(mainId);
  if (!main) return;
  event.preventDefault();
  main.focus();
  if (typeof main.scrollIntoView === 'function') main.scrollIntoView();
};

/// Sections of one resource. Selecting a tab calls `onSelect(id)`; the product
/// decides what that means (show a panel, or change its route).
export function Tabs(props) {
  const prefix = idPart(props.idPrefix || 'stack-tabs');
  const tabs = props.tabs || [];
  const active = tabs.some((tab) => tab.id === props.active && !tab.disabled) ? props.active : null;
  return node('div', {
    class: cx('stack-tabs', props.className),
    role: 'tablist',
    ...(present(props.label) ? { 'aria-label': props.label } : {}),
    ...passthrough(props.attrs),
  }, tabs.map((tab, index) => {
    const selected = tab.id === active;
    const focusable = selected || (active === null && index === 0);
    return node('button', {
      class: cx('stack-tabs__tab', selected ? 'stack-tabs__tab--selected' : null, tab.className),
      type: 'button',
      role: 'tab',
      id: `${prefix}-tab-${idPart(tab.id)}`,
      'aria-selected': selected ? 'true' : 'false',
      ...(present(props.panelId) ? { 'aria-controls': props.panelId } : {}),
      tabindex: focusable ? '0' : '-1',
      ...(tab.disabled ? { disabled: true, ...(present(tab.reason) ? { title: tab.reason } : {}) } : {}),
      ...passthrough(tab.attrs),
    }, [
      tab.label,
      present(tab.badge) ? node('span', { class: 'stack-tabs__badge' }, tab.badge) : null,
    ], props.onSelect && !tab.disabled ? { click: () => props.onSelect(tab.id) } : undefined);
  }), { keydown: tabsKeydown });
}

/// The region a tablist controls.
export function TabPanel(props) {
  const prefix = idPart(props.idPrefix || 'stack-tabs');
  return node('div', {
    class: cx('stack-tabpanel', props.className),
    role: 'tabpanel',
    id: props.id,
    ...(present(props.active) ? { 'aria-labelledby': `${prefix}-tab-${idPart(props.active)}` } : {}),
    tabindex: '0',
    ...passthrough(props.attrs),
  }, props.children || null);
}

const SORT_GLYPHS = { ascending: '▲', descending: '▼' };

/// Enter or Space on a selectable row selects it, as a click does.
const rowKeydown = (onSelect) => (event) => {
  if (event.target !== event.currentTarget) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  onSelect();
};

/// A list of resources as a table. Rows are keyed by column id, so every row
/// has exactly one cell per header. Loading, failure, empty and no-match are
/// part of the table, not left to each screen.
export function DataTable(props) {
  const columns = props.columns || [];
  const rows = props.rows || [];
  const label = present(props.label) ? props.label : 'Table';
  if (props.error) {
    return ErrorPanel({
      title: props.error.title || `${label} could not be read`,
      message: props.error.message,
      code: props.error.code,
      requestId: props.error.requestId,
      onRetry: props.error.onRetry,
      className: cx('stack-table-state', props.className),
      attrs: props.attrs,
    });
  }
  if (props.loading && !rows.length) return Loading({ what: props.loadingWhat || label.toLowerCase(), className: cx('stack-table-state', props.className), attrs: props.attrs });
  if (!rows.length) {
    const noMatch = Boolean(props.noMatch);
    return EmptyState({
      variant: noMatch ? 'no-match' : 'empty',
      title: noMatch ? (props.noMatchTitle || 'Nothing matches') : (props.emptyTitle || 'Nothing here yet'),
      body: noMatch ? props.noMatchBody : props.emptyBody,
      action: noMatch ? null : props.emptyAction,
      headingLevel: props.emptyHeadingLevel || 3,
      className: cx('stack-table-state', props.className),
      attrs: props.attrs,
    });
  }
  const sort = props.sort || {};
  const head = node('thead', {}, node('tr', {}, columns.map((column) => {
    const sorted = sort.column === column.id && SORT_GLYPHS[sort.direction] ? sort.direction : null;
    const content = column.sortable && props.onSort
      ? node('button', {
        class: 'stack-table__sort',
        type: 'button',
      }, [
        column.header,
        node('span', { class: 'stack-table__sort-indicator', 'aria-hidden': 'true' }, sorted ? SORT_GLYPHS[sorted] : '↕'),
      ], { click: () => props.onSort(column.id) })
      : column.header;
    return node('th', {
      class: cx('stack-table__header', column.align === 'end' ? 'stack-table__cell--end' : null),
      scope: 'col',
      ...(column.sortable && props.onSort ? { 'aria-sort': sorted || 'none' } : {}),
    }, content);
  })));
  const body = node('tbody', {}, rows.map((row) => {
    const selectable = typeof row.onSelect === 'function';
    return node('tr', {
      class: cx('stack-table__row', selectable ? 'stack-table__row--selectable' : null, row.selected ? 'stack-table__row--selected' : null, row.className),
      ...(selectable ? { tabindex: '0' } : {}),
      // aria-selected needs a grid; in a table the open row is the current one.
      ...(row.selected ? { 'aria-current': 'true' } : {}),
      ...passthrough(row.attrs),
    }, columns.map((column) => {
      const value = row.cells ? row.cells[column.id] : undefined;
      const missing = value === undefined || value === null;
      return node('td', {
        class: cx('stack-table__cell', column.align === 'end' ? 'stack-table__cell--end' : null),
        ...(missing ? { 'data-missing': 'true' } : {}),
      }, missing ? '—' : value);
    }), selectable ? { click: row.onSelect, keydown: rowKeydown(row.onSelect) } : undefined, row.key);
  }));
  return node('div', {
    class: cx('stack-table', props.className),
    role: 'region',
    'aria-label': label,
    tabindex: '0',
    ...(props.loading ? { 'aria-busy': 'true' } : {}),
    ...passthrough(props.attrs),
  }, node('table', { class: 'stack-table__table' }, [
    node('caption', { class: props.captionVisible ? 'stack-table__caption' : 'stack-visually-hidden' }, label),
    head,
    body,
  ]));
}

/// One labelled filter control: a text input or a select.
function filterControl(filter, prefix, onChange) {
  const id = `${prefix}-${idPart(filter.id)}`;
  const value = present(filter.value) ? String(filter.value) : '';
  const handler = onChange ? (event) => onChange(filter.id, event.target.value) : null;
  const control = filter.type === 'select'
    ? node('select', { class: 'stack-filter__control', id, name: filter.id },
      (filter.options || []).map((option) => {
        const optionValue = String(typeof option === 'object' ? option.value : option);
        return node('option', { value: optionValue, ...(optionValue === value ? { selected: true } : {}) },
          typeof option === 'object' ? option.label : option);
      }), handler ? { change: handler } : undefined)
    : node('input', {
      class: 'stack-filter__control', id, name: filter.id, type: 'search', value,
      ...(present(filter.placeholder) ? { placeholder: filter.placeholder } : {}),
    }, [], handler ? { input: handler } : undefined);
  return node('div', { class: 'stack-filter__field' }, [
    node('label', { class: 'stack-filter__label', for: id }, filter.label),
    control,
  ]);
}

/// Labelled filters for a list. Applying calls `onSubmit()`; the product reads
/// its own filter state and fetches. The result line is announced politely.
export function FilterBar(props) {
  const prefix = idPart(props.idPrefix || 'stack-filter');
  const applied = Number(props.applied) || 0;
  return node('form', {
    class: cx('stack-filter', props.className),
    role: 'search',
    'aria-label': props.label || 'Filters',
    ...passthrough(props.attrs),
  }, [
    node('div', { class: 'stack-filter__controls' }, [
      (props.filters || []).map((filter) => filterControl(filter, prefix, props.onChange)),
      node('div', { class: 'stack-filter__actions' }, [
        // Live filters apply as they change, so there is nothing to submit.
        props.live ? null : Button({ label: props.applyLabel || 'Apply', type: 'submit', variant: 'secondary' }),
        applied && props.onClear ? Button({ label: props.clearLabel || 'Clear', variant: 'ghost', onClick: props.onClear }) : null,
      ]),
    ]),
    node('p', { class: 'stack-filter__result', role: 'status', 'aria-live': 'polite' }, present(props.result) ? props.result : ''),
  ], props.onSubmit || props.live ? {
    // Submitting a filter form never navigates (a single text field submits
    // on Enter even with no button).
    submit: (event) => { event.preventDefault(); if (props.onSubmit) props.onSubmit(); },
  } : undefined);
}

/// Cursor pagination: previous and next, and whatever summary the product can
/// state truthfully. It never invents a total or a page count.
export function Pagination(props) {
  return node('nav', {
    class: cx('stack-pagination', props.className),
    'aria-label': props.label || 'Pagination',
    ...passthrough(props.attrs),
  }, [
    present(props.summary) ? node('p', { class: 'stack-pagination__summary' }, props.summary) : null,
    node('div', { class: 'stack-pagination__actions' }, [
      Button({ label: props.previousLabel || '← Previous', variant: 'ghost', disabled: !props.hasPrevious, onClick: props.onPrevious, attrs: { 'data-page': 'previous' } }),
      Button({ label: props.nextLabel || 'Next →', variant: 'ghost', disabled: !props.hasNext, onClick: props.onNext, attrs: { 'data-page': 'next' } }),
    ]),
  ]);
}

// ---- The product shell (docs/product-shell.md) ----------------------------

export const THEME_OPTIONS = Object.freeze([
  { value: 'system', label: 'System theme' },
  { value: 'light', label: 'Light theme' },
  { value: 'dark', label: 'Dark theme' },
]);

// Stroke icons on a 20-unit grid, drawn in currentColor so they follow text,
// state of the control and theme. Navigation and account items name one
// (`icon: 'home'`) or pass their own SVG.
const ICON_SHAPES = {
  home: [['path', { d: 'M3.5 9.25 10 3.75l6.5 5.5v7h-4.25V12.5h-4.5v4.25H3.5z' }]],
  dashboard: [['rect', { x: '3.25', y: '3.25', width: '5.5', height: '5.5', rx: '1.25' }], ['rect', { x: '11.25', y: '3.25', width: '5.5', height: '5.5', rx: '1.25' }], ['rect', { x: '3.25', y: '11.25', width: '5.5', height: '5.5', rx: '1.25' }], ['rect', { x: '11.25', y: '11.25', width: '5.5', height: '5.5', rx: '1.25' }]],
  list: [['path', { d: 'M7.5 5.5h9M7.5 10h9M7.5 14.5h9M3.75 5.5h.5M3.75 10h.5M3.75 14.5h.5' }]],
  folder: [['path', { d: 'M2.75 5.75a1 1 0 0 1 1-1h3.6l1.6 1.75h7.3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1z' }]],
  box: [['path', { d: 'M10 2.75 16.75 6.5v7L10 17.25 3.25 13.5v-7zM3.25 6.5 10 10.25l6.75-3.75M10 10.25v7' }]],
  database: [['ellipse', { cx: '10', cy: '5', rx: '6', ry: '2.25' }], ['path', { d: 'M4 5v10c0 1.24 2.69 2.25 6 2.25s6-1.01 6-2.25V5M4 10c0 1.24 2.69 2.25 6 2.25s6-1.01 6-2.25' }]],
  server: [['rect', { x: '3', y: '3.5', width: '14', height: '5.5', rx: '1.25' }], ['rect', { x: '3', y: '11', width: '14', height: '5.5', rx: '1.25' }], ['path', { d: 'M6 6.25h.5M6 13.75h.5' }]],
  globe: [['circle', { cx: '10', cy: '10', r: '7' }], ['path', { d: 'M3 10h14M10 3c1.9 2.1 2.85 4.45 2.85 7S11.9 14.9 10 17c-1.9-2.1-2.85-4.45-2.85-7S8.1 5.1 10 3' }]],
  chart: [['path', { d: 'M3.5 3.5v13h13M7 13.5v-3M10.5 13.5V7M14 13.5V9' }]],
  activity: [['path', { d: 'M2.75 10h3l2-5.25 4 10.5 2-5.25h3.5' }]],
  users: [['circle', { cx: '7.5', cy: '7', r: '2.75' }], ['path', { d: 'M2.75 16c.5-2.6 2.4-4 4.75-4s4.25 1.4 4.75 4M13 4.6a2.5 2.5 0 0 1 0 4.8M14 12.2c1.6.35 2.8 1.6 3.25 3.8' }]],
  user: [['circle', { cx: '10', cy: '7', r: '3.25' }], ['path', { d: 'M3.75 16.5c.7-3 3.2-4.75 6.25-4.75s5.55 1.75 6.25 4.75' }]],
  key: [['circle', { cx: '7', cy: '13', r: '3.25' }], ['path', { d: 'M9.3 10.7 16.25 3.75M13.5 6.5l2 2M11.75 8.25l1.5 1.5' }]],
  shield: [['path', { d: 'M10 2.75 16 5v4.5c0 3.7-2.5 6.5-6 7.75C6.5 16 4 13.2 4 9.5V5z' }]],
  settings: [['path', { d: 'M3.5 6h6M13.5 6h3M3.5 14h3M10.5 14h6' }], ['circle', { cx: '11.5', cy: '6', r: '2' }], ['circle', { cx: '8.5', cy: '14', r: '2' }]],
  bell: [['path', { d: 'M5.5 8.5a4.5 4.5 0 0 1 9 0c0 4 1.75 5.5 1.75 5.5H3.75S5.5 12.5 5.5 8.5M8.25 16.5a1.9 1.9 0 0 0 3.5 0' }]],
  search: [['circle', { cx: '9', cy: '9', r: '5' }], ['path', { d: 'm12.75 12.75 3.75 3.75' }]],
  help: [['circle', { cx: '10', cy: '10', r: '7' }], ['path', { d: 'M8 8a2 2 0 1 1 2.75 1.85c-.5.2-.75.6-.75 1.15v.5M10 13.75v.5' }]],
  file: [['path', { d: 'M5 2.75h6.5l3.75 3.75v10.75H5zM11.25 2.75v4h4' }]],
  layers: [['path', { d: 'M10 3 17 6.75 10 10.5 3 6.75zM3 10.25 10 14l7-3.75M3 13.75l7 3.75 7-3.75' }]],
  bolt: [['path', { d: 'M11 2.75 4.75 11h5l-1 6.25L15.25 9h-5z' }]],
  message: [['path', { d: 'M3.25 4.75h13.5v9H8l-3.75 2.75v-2.75h-1z' }]],
  calendar: [['rect', { x: '3', y: '4.25', width: '14', height: '12.5', rx: '1.5' }], ['path', { d: 'M3 8.25h14M7 2.75v3M13 2.75v3' }]],
  plug: [['path', { d: 'M7 2.75v3.5M13 2.75v3.5M5 6.25h10v3a5 5 0 0 1-10 0zM10 14.25v3' }]],
  code: [['path', { d: 'm7 6-4 4 4 4M13 6l4 4-4 4' }]],
  check: [['path', { d: 'm4 10.5 3.75 3.75L16 6' }]],
  'sign-out': [['path', { d: 'M8 3.75H4.5v12.5H8M12 6.5l3.5 3.5-3.5 3.5M15.5 10H8' }]],
  'chevron-right': [['path', { d: 'm7.5 5 5 5-5 5' }]],
  'chevron-down': [['path', { d: 'm5 7.5 5 5 5-5' }]],
  menu: [['path', { d: 'M3.5 5.5h13M3.5 10h13M3.5 14.5h13' }]],
  close: [['path', { d: 'm5 5 10 10M15 5 5 15' }]],
  sidebar: [['rect', { x: '2.75', y: '3.75', width: '14.5', height: '12.5', rx: '2' }], ['path', { d: 'M8 3.75v12.5' }]],
};
export const ICON_NAMES = Object.freeze(Object.keys(ICON_SHAPES));

/// A named stroke icon (ICON_NAMES). Decorative unless `label` is given, in
/// which case it is an image with that name.
export function Icon(props) {
  const shapes = ICON_SHAPES[props.name];
  if (!shapes) throw new TypeError(`Icon: unknown icon ${String(props.name)}; expected one of ${ICON_NAMES.join(', ')}`);
  const labelled = present(props.label);
  return node('svg', {
    class: cx('stack-icon', props.className), xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 20 20', focusable: 'false',
    fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    ...(labelled ? { role: 'img', 'aria-label': props.label } : { 'aria-hidden': 'true' }),
    ...passthrough(props.attrs),
  }, shapes.map(([tag, attrs]) => node(tag, attrs)));
}

// A navigation or menu item's icon: a name, the product's own SVG (a tree, a
// DOM node or a React element), or, with none, the label's first letter so a
// collapsed sidebar still shows something to aim at.
const shellIcon = (icon, label) => {
  if (typeof icon === 'string' && ICON_SHAPES[icon]) return node('span', { class: 'stack-shell__icon', 'aria-hidden': 'true' }, Icon({ name: icon }));
  if (icon && typeof icon === 'object') return node('span', { class: 'stack-shell__icon', 'aria-hidden': 'true' }, icon);
  const letter = typeof label === 'string' ? label.trim().charAt(0).toUpperCase() : '';
  return node('span', { class: 'stack-shell__icon stack-shell__icon--letter', 'aria-hidden': 'true' }, letter || '•');
};

// Up to two initials from a display name, for an avatar without a picture.
const initialsOf = (user) => {
  if (present(user.initials)) return String(user.initials).slice(0, 2);
  const words = String(user.name || '').trim().split(/\s+/).filter(Boolean);
  return words.length ? (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() : '?';
};
const avatarOf = (user, size) => node('span', { class: cx('stack-shell__avatar', size ? `stack-shell__avatar--${size}` : null), 'aria-hidden': 'true' },
  present(user.avatar) ? node('img', { class: 'stack-shell__avatar-image', src: user.avatar, alt: '' }) : initialsOf(user));

// Brand colours a product may give: hex only (#rgb or #rrggbb), so the value is
// always a colour and never other CSS. Text on it is whichever of white or ink
// contrasts more, so a product cannot pick an unreadable pair.
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const accentInk = (hex) => {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (1.05 / (lum + 0.05)) >= ((lum + 0.05) / (0.011 + 0.05)) ? '#ffffff' : '#0b1020';
};
const accentStyle = (accent) => {
  if (!accent) return null;
  const light = typeof accent === 'string' ? accent : accent.light;
  const dark = typeof accent === 'string' ? accent : (accent.dark || accent.light);
  if (!HEX.test(light || '') || !HEX.test(dark || '')) throw new TypeError('Shell: product.accent must be a hex colour, or { light, dark } hex colours');
  // Written as React serializes a style object, so every renderer produces the same attribute.
  return `--stack-shell-accent-light:${light};--stack-shell-accent-light-fg:${accentInk(light)};--stack-shell-accent-dark:${dark};--stack-shell-accent-dark-fg:${accentInk(dark)}`;
};

const plainClick = (event) => !(event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
const FOCUSABLE = 'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
// Focus after the product has re-rendered (a dom.js product rebuilds at once;
// React commits after the event), looking the element up again by id.
const focusLater = (doc, id) => {
  const view = doc && doc.defaultView;
  if (!view) return;
  view.setTimeout(() => {
    const target = doc.getElementById(id);
    if (target && typeof target.focus === 'function') target.focus();
  }, 0);
};

/// The application frame every Boundry product renders in its own build. The
/// bar holds identity: the product's brand, product-owned context, search and
/// global actions, and one account menu with the signed-in person, their role,
/// account links and the theme. The sidebar holds this product's navigation,
/// grouped and optionally nested; it collapses to an icon rail on wide screens
/// and becomes a drawer behind a menu button on narrow ones. Every piece of
/// state (open, collapsed, expanded groups) is the product's, passed in, as
/// with Tabs and Dialog; `mountShell` (dom.js) and `useShellState` (React)
/// keep it for products that do not want to. It renders exactly what it is
/// given: no data, no network, no authorization.
export function Shell(props) {
  const product = props.product || {};
  const mainId = idPart(props.mainId || 'stack-main');
  // A product with client-side routing takes ordinary clicks itself; a click
  // with a modifier (new tab, new window) stays a normal link.
  const navigate = (href) => (props.onNavigate ? {
    click: (event) => {
      if (!plainClick(event)) return;
      event.preventDefault();
      props.onNavigate(href);
    },
  } : undefined);
  const navId = `${mainId}-nav`;
  const menuButtonId = `${mainId}-menu-button`;
  const closeId = `${mainId}-nav-close`;
  // Narrow screens: the navigation is a scrolling strip (the default, D37), or,
  // when a product opts in with `narrowNavigation: 'menu'` and owns the open
  // state (`navigationOpen`, `onNavigationToggle`), a drawer behind a menu button.
  // Without the toggle nothing could open it, so it stays a strip.
  // `useShellState` and `mountShell` opt in.
  const menu = props.narrowNavigation === 'menu' && typeof props.onNavigationToggle === 'function';
  const open = menu && Boolean(props.navigationOpen);
  // Wide screens: with `onSidebarToggle` the sidebar collapses, to an icon rail
  // by default (every destination stays one click away) or, with
  // `sidebarCollapse: 'hide'`, out of view.
  const collapsible = typeof props.onSidebarToggle === 'function';
  const collapsed = collapsible && Boolean(props.sidebarCollapsed);
  const rail = collapsible && props.sidebarCollapse !== 'hide';
  const sidebarLabel = props.sidebarLabel || 'sidebar';
  const toggleGroups = typeof props.onGroupToggle === 'function';
  const doc = (event) => event.currentTarget.ownerDocument;
  const setOpen = (value, event, focusId) => {
    props.onNavigationToggle(value);
    if (focusId && event) focusLater(doc(event), focusId);
  };
  // In an open drawer, following a link also closes it, before routing, so
  // focusMain still lands on the new page.
  const follow = (href) => {
    const routed = navigate(href);
    if (!open) return routed;
    return {
      click: (event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) props.onNavigationToggle(false);
        if (routed) routed.click(event);
      },
    };
  };

  const groups = [];
  for (const item of props.navigation || []) {
    const name = item.group || '';
    let group = groups.find((entry) => entry.name === name);
    if (!group) groups.push(group = { name, items: [] });
    group.items.push(item);
  }
  for (const group of groups) group.items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // A destination. A plain row keeps its label as the link's text next to its
  // icon; `detail` (a second line), `meta` (a count) and `action` (a control
  // beside the link, never inside it) lay out on a grid whose text column
  // shrinks, so nothing a row carries can push past the sidebar's edge. In the
  // collapsed rail the label becomes the row's tooltip; it is always the link's
  // accessible name.
  const navLink = (item) => node('a', {
    class: cx('stack-shell__nav-item', item.className),
    href: item.href,
    ...(item.current ? { 'aria-current': 'page' } : {}),
    ...passthrough(item.attrs),
  }, [
    shellIcon(item.icon, item.label),
    node('span', { class: 'stack-shell__nav-text' }, [
      node('span', { class: 'stack-shell__nav-label' }, item.label),
      present(item.detail) ? node('span', { class: 'stack-shell__nav-detail' }, item.detail) : null,
    ]),
    present(item.meta) ? node('span', { class: 'stack-shell__nav-meta' }, item.meta) : null,
  ], follow(item.href));
  const hasCurrent = (item) => Boolean(item.current) || (item.children || []).some(hasCurrent);
  const expandedOf = (item) => {
    if (!toggleGroups) return true;
    const chosen = props.expandedGroups && Object.prototype.hasOwnProperty.call(props.expandedGroups, item.id) ? props.expandedGroups[item.id] : item.expanded;
    return chosen === undefined ? hasCurrent(item) : Boolean(chosen);
  };
  // A parent groups destinations; it is not one itself (put its overview page
  // first among its children). With `onGroupToggle` it is a disclosure button;
  // without, its children are always shown and it is a plain label. In the
  // collapsed rail its children open beside it, on hover and on keyboard focus,
  // so every destination stays reachable without expanding the sidebar.
  const navParent = (item) => {
    const subId = `${mainId}-group-${idPart(item.id || item.label)}`;
    const expanded = expandedOf(item);
    const inner = [
      shellIcon(item.icon, item.label),
      node('span', { class: 'stack-shell__nav-text' }, node('span', { class: 'stack-shell__nav-label' }, item.label)),
      toggleGroups ? node('span', { class: 'stack-shell__nav-chevron', 'aria-hidden': 'true' }, Icon({ name: 'chevron-down' })) : null,
    ];
    const head = toggleGroups
      ? node('button', {
        class: cx('stack-shell__nav-item', 'stack-shell__nav-parent', item.className), type: 'button', id: `${subId}-toggle`,
        'aria-expanded': expanded ? 'true' : 'false', 'aria-controls': subId, ...passthrough(item.attrs),
      }, inner, {
        click: () => {
          // In the rail the parent opens the sidebar on that group: the deliberate way to see it all.
          if (collapsed && rail) { props.onSidebarToggle(false); props.onGroupToggle(item.id, true); } else props.onGroupToggle(item.id, !expanded);
        },
      })
      : node('span', { class: cx('stack-shell__nav-item', 'stack-shell__nav-parent', item.className), ...passthrough(item.attrs) }, inner);
    return node('li', { class: cx('stack-shell__nav-entry', 'stack-shell__nav-entry--parent', expanded ? 'stack-shell__nav-entry--expanded' : null, hasCurrent(item) ? 'stack-shell__nav-entry--current' : null) }, [
      head,
      node('div', { class: 'stack-shell__nav-flyout', id: subId, ...(expanded || (collapsed && rail) ? {} : { hidden: true }) }, [
        node('span', { class: 'stack-shell__nav-flyout-title', 'aria-hidden': 'true' }, item.label),
        node('ul', { class: 'stack-shell__nav-sublist' }, item.children.map(navItem)),
      ]),
    ]);
  };
  const navItem = (item) => {
    if (Array.isArray(item.children) && item.children.length) return navParent(item);
    return node('li', { class: cx('stack-shell__nav-entry', item.action ? 'stack-shell__nav-entry--action' : null) },
      !item.action ? navLink(item) : [navLink(item), node('div', { class: 'stack-shell__nav-action' }, item.action)]);
  };

  // Brand: the product's logo (light and optional dark variant), an optional
  // compact icon for narrow screens and the rail, or the text mark; then the
  // name. A wordmark logo already says the name, so the name stays only as the
  // link's accessible name.
  const logo = product.logo && present(product.logo.src) ? product.logo : null;
  const compact = product.icon && present(product.icon.src) ? product.icon : null;
  const image = (src, cls) => node('img', { class: cls, src, alt: '', ...(logo && logo.height ? { height: String(logo.height) } : {}) });
  const brand = [
    logo ? node('span', { class: cx('stack-shell__logo', compact ? 'stack-shell__logo--has-icon' : null, present(logo.srcDark) ? 'stack-shell__logo--themed' : null) }, [
      image(logo.src, 'stack-shell__logo-image stack-shell__logo-image--light'),
      present(logo.srcDark) ? image(logo.srcDark, 'stack-shell__logo-image stack-shell__logo-image--dark') : null,
    ]) : null,
    compact ? node('span', { class: cx('stack-shell__logo-icon', logo ? null : 'stack-shell__logo-icon--always', present(compact.srcDark) ? 'stack-shell__logo--themed' : null) }, [
      node('img', { class: 'stack-shell__logo-image stack-shell__logo-image--light', src: compact.src, alt: '' }),
      present(compact.srcDark) ? node('img', { class: 'stack-shell__logo-image stack-shell__logo-image--dark', src: compact.srcDark, alt: '' }) : null,
    ]) : null,
    !logo && !compact && present(product.mark) ? node('span', { class: 'stack-shell__mark', 'aria-hidden': 'true' }, product.mark) : null,
    node('span', { class: cx('stack-shell__product-name', logo && logo.wordmark !== false ? 'stack-visually-hidden' : null) }, product.name || ''),
  ];

  // The account menu: one control at the end of the bar for everything about
  // the person and their preferences. It is a native popover: it opens from its
  // button, closes on Escape or a click outside, and the browser returns focus
  // to the button, with or without JavaScript.
  const user = props.user && present(props.user.name) ? props.user : null;
  const accountItems = Array.isArray(props.accountMenu) ? props.accountMenu : [];
  const theme = props.theme;
  const themeId = `${mainId}-theme`;
  const accountId = `${mainId}-account`;
  const accountMenu = user || accountItems.length || theme;
  const hidePopover = (event) => {
    const pop = event.currentTarget.closest('[popover]');
    if (pop && typeof pop.hidePopover === 'function') { try { pop.hidePopover(); } catch { /* already closed */ } }
  };
  const menuItem = (item) => {
    const inner = [present(item.icon) ? shellIcon(item.icon, item.label) : null, node('span', { class: 'stack-shell__menu-label' }, item.label)];
    const cls = cx('stack-shell__menu-item', item.danger ? 'stack-shell__menu-item--danger' : null, item.className);
    return node('li', { class: 'stack-shell__menu-entry' }, present(item.href)
      ? node('a', { class: cls, href: item.href, ...passthrough(item.attrs) }, inner, {
        click: (event) => {
          hidePopover(event);
          if (props.onNavigate && !item.external && plainClick(event)) { event.preventDefault(); props.onNavigate(item.href); }
        },
      })
      : node('button', { class: cls, type: 'button', ...(item.disabled ? { disabled: true } : {}), ...passthrough(item.attrs) }, inner, {
        click: (event) => { hidePopover(event); if (typeof item.onSelect === 'function') item.onSelect(event); },
      }));
  };
  const accountLabel = props.accountLabel || (user ? 'Account' : 'Preferences');
  const account = accountMenu ? [
    node('button', {
      class: cx('stack-shell__account-button', user ? null : 'stack-shell__account-button--icon'), type: 'button',
      id: `${accountId}-button`, popovertarget: accountId, 'aria-haspopup': 'dialog',
      ...(user ? {} : { title: accountLabel }),
    }, user ? [
      avatarOf(user),
      node('span', { class: 'stack-shell__who' }, [
        node('span', { class: 'stack-shell__who-name' }, user.name),
        present(user.role) ? node('span', { class: 'stack-shell__who-role' }, user.role) : null,
      ]),
      node('span', { class: 'stack-visually-hidden' }, `, ${accountLabel}`),
      node('span', { class: 'stack-shell__account-chevron', 'aria-hidden': 'true' }, Icon({ name: 'chevron-down' })),
    ] : [Icon({ name: 'settings' }), node('span', { class: 'stack-visually-hidden' }, accountLabel)]),
    node('div', { class: 'stack-shell__account-menu', id: accountId, popover: 'auto', role: 'dialog', 'aria-label': accountLabel }, [
      user ? node('div', { class: 'stack-shell__identity' }, [
        avatarOf(user, 'lg'),
        node('div', { class: 'stack-shell__identity-text' }, [
          node('p', { class: 'stack-shell__identity-name' }, user.name),
          present(user.email) ? node('p', { class: 'stack-shell__identity-detail' }, user.email) : null,
          present(user.role) || present(user.organization) ? node('p', { class: 'stack-shell__identity-role' }, [
            present(user.role) ? node('span', { class: 'stack-shell__role' }, user.role) : null,
            present(user.organization) ? node('span', { class: 'stack-shell__organization' }, user.organization) : null,
          ]) : null,
        ]),
      ]) : null,
      accountItems.length ? node('ul', { class: 'stack-shell__menu-list' }, accountItems.map(menuItem)) : null,
      theme ? node('div', { class: 'stack-shell__prefs' }, [
        node('label', { class: 'stack-shell__prefs-label', for: themeId }, 'Theme'),
        node('select', { class: 'stack-shell__theme', id: themeId, 'data-stack-theme-control': '' },
          THEME_OPTIONS.map((option) => node('option', {
            value: option.value, ...(option.value === (theme.preference || 'system') ? { selected: true } : {}),
          }, option.label)), theme.onChange ? { change: (event) => theme.onChange(event.target.value) } : undefined),
      ]) : null,
    ]),
  ] : null;

  // Other products: only when the product lists them (`otherProducts`). A
  // person works in capabilities, not in the portfolio's structure, so the
  // shell no longer lists every sibling by default (D47).
  const others = Array.isArray(props.otherProducts) ? props.otherProducts : [];
  const family = present(product.id) && portfolioProduct(product.id) && props.family !== false;
  const accent = accentStyle(product.accent);

  // The drawer traps Tab while open (the page behind it is inert) and Escape closes it.
  const drawerKeys = open ? {
    keydown: (event) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false, event, menuButtonId); return; }
      if (event.key !== 'Tab') return;
      const all = Array.from(event.currentTarget.querySelectorAll(FOCUSABLE)).filter((el) => el.getClientRects().length);
      if (!all.length) return;
      const first = all[0];
      const last = all[all.length - 1];
      const active = doc(event).activeElement;
      if (event.shiftKey && active === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
    },
  } : undefined;

  return node('div', {
    class: cx('stack-shell', menu ? 'stack-shell--menu' : null, open ? 'stack-shell--menu-open' : null,
      collapsible ? 'stack-shell--collapsible' : null, rail ? 'stack-shell--rail' : null, collapsed ? 'stack-shell--collapsed' : null,
      accent ? 'stack-shell--branded' : null, props.className),
    ...(present(product.id) ? { 'data-stack-product': product.id } : {}),
    ...(accent ? { style: accent } : {}),
    ...passthrough(props.attrs),
  }, [
    // Focuses the main landmark itself: in a hash-routed product, following
    // `#main` would change the route.
    node('a', { class: 'stack-shell__skip', href: `#${mainId}` }, props.skipLabel || 'Skip to content', { click: skipToMain(mainId) }),
    node('header', { class: 'stack-shell__bar', ...(open ? { inert: true } : {}) }, [
      menu ? node('button', {
        class: 'stack-shell__menu-button', type: 'button', id: menuButtonId,
        'aria-expanded': open ? 'true' : 'false', 'aria-controls': navId,
      }, [
        Icon({ name: 'menu' }),
        node('span', { class: 'stack-visually-hidden' }, props.menuLabel || 'Menu'),
      ], {
        click: (event) => setOpen(!open, event, open ? null : closeId),
        // Escape closes the open drawer from its button too, not only from inside it.
        ...(open ? { keydown: (event) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); } } } : {}),
      }) : null,
      collapsible ? node('button', {
        class: 'stack-shell__sidebar-button', type: 'button', id: `${mainId}-sidebar-button`,
        'aria-expanded': collapsed ? 'false' : 'true', 'aria-controls': navId,
        'aria-label': `${collapsed ? (rail ? 'Expand' : 'Show') : (rail ? 'Collapse' : 'Hide')} ${sidebarLabel}`,
        title: `${collapsed ? (rail ? 'Expand' : 'Show') : (rail ? 'Collapse' : 'Hide')} ${sidebarLabel}`,
      }, Icon({ name: 'sidebar', className: 'stack-shell__sidebar-icon' }), { click: () => props.onSidebarToggle(!collapsed) }) : null,
      node('a', { class: 'stack-shell__product', href: product.homeHref || '#' }, brand, navigate(product.homeHref || '#')),
      props.context ? node('div', { class: 'stack-shell__context' }, props.context) : null,
      props.search ? node('div', { class: 'stack-shell__search' }, props.search) : null,
      node('div', { class: 'stack-shell__end' }, [
        props.actions ? node('div', { class: 'stack-shell__actions' }, props.actions) : null,
        props.account ? node('div', { class: 'stack-shell__account' }, props.account) : null,
        account,
      ]),
    ]),
    menu ? node('div', { class: 'stack-shell__scrim', 'aria-hidden': 'true' }, null, open ? { click: (event) => setOpen(false, event, menuButtonId) } : undefined) : null,
    node('div', { class: 'stack-shell__body' }, [
      node('nav', {
        class: 'stack-shell__nav', 'aria-label': `${product.name || 'Product'} navigation`,
        ...(menu || collapsible ? { id: navId } : {}),
      }, [
        menu ? node('div', { class: 'stack-shell__drawer-head' }, [
          node('span', { class: 'stack-shell__drawer-title' }, product.name || ''),
          node('button', { class: 'stack-shell__drawer-close', type: 'button', id: closeId, 'aria-label': props.closeMenuLabel || 'Close menu' },
            Icon({ name: 'close' }), { click: (event) => setOpen(false, event, menuButtonId) }),
        ]) : null,
        node('div', { class: 'stack-shell__nav-groups' }, [
          groups.map((group) => node('div', { class: 'stack-shell__nav-group' }, [
            present(group.name) ? node('p', { class: 'stack-shell__nav-heading' }, group.name) : null,
            node('ul', { class: 'stack-shell__nav-list' }, group.items.map(navItem)),
          ])),
          present(props.activityHref) ? node('div', { class: 'stack-shell__nav-group stack-shell__activity' },
            node('ul', { class: 'stack-shell__nav-list' }, navItem({ label: props.activityLabel || 'Activity', icon: 'activity', href: props.activityHref, current: props.activityCurrent }))) : null,
          others.length ? node('div', { class: 'stack-shell__nav-group stack-shell__switcher' }, [
            node('p', { class: 'stack-shell__nav-heading' }, props.otherProductsLabel || 'Other products'),
            node('ul', { class: 'stack-shell__nav-list' }, others.map((other) => node('li', { class: 'stack-shell__nav-entry' },
              node('a', { class: 'stack-shell__nav-item', href: other.href }, [
                shellIcon(other.icon, other.name),
                node('span', { class: 'stack-shell__nav-text' }, node('span', { class: 'stack-shell__nav-label' }, other.name)),
              ])))),
          ]) : null,
        ]),
        // The portfolio relationship, once, quietly, at the foot of the sidebar.
        family ? node('div', { class: 'stack-shell__nav-foot' }, node('a', { class: 'stack-shell__family', href: PORTFOLIO.company.href }, [
          node('span', { class: 'stack-shell__icon', 'aria-hidden': 'true' }, BrandMark({ idPrefix: `${mainId}-family-mark` })),
          node('span', { class: 'stack-shell__nav-label' }, ['A ', PORTFOLIO.company.name, ' product']),
        ])) : null,
      ], drawerKeys),
      node('main', { class: 'stack-shell__main', id: mainId, tabindex: '-1', ...(open ? { inert: true } : {}), ...passthrough(props.mainAttrs) }, props.children || null),
    ]),
  ]);
}

// ---- Forms and dialogs (PR4) ------------------------------------------------

// HTML constraint attributes a field passes to its control unchanged. They
// mirror the product's own rules for the browser; the product still validates.
const CONSTRAINTS = ['pattern', 'min', 'max', 'step', 'minlength', 'maxlength', 'autocomplete', 'inputmode', 'list', 'spellcheck'];

const fieldId = (props) => idPart(present(props.id) ? props.id : `stack-field-${props.name || 'field'}`);

/// The label, hint and error around one control, wired by id: the label is
/// always visible (never a placeholder), and hint and error are announced with
/// the control through aria-describedby.
function field(props, id, control, kind) {
  return node('div', {
    class: cx('stack-field', `stack-field--${kind}`, props.error ? 'stack-field--invalid' : null, props.className),
    ...passthrough(props.attrs),
  }, [
    node('label', { class: 'stack-field__label', for: id }, [
      props.label,
      props.required ? node('span', { class: 'stack-field__required', 'aria-hidden': 'true' }, ' *') : null,
    ]),
    control,
    present(props.hint) ? node('p', { class: 'stack-field__hint', id: `${id}-hint` }, props.hint) : null,
    present(props.error) ? node('p', { class: 'stack-field__error', id: `${id}-error` }, props.error) : null,
  ]);
}

const describedBy = (props, id) => {
  const ids = [present(props.hint) ? `${id}-hint` : null, present(props.error) ? `${id}-error` : null].filter(Boolean);
  return ids.length ? { 'aria-describedby': ids.join(' ') } : {};
};

const controlState = (props, id) => ({
  ...(props.required ? { required: true } : {}),
  ...(props.readOnly ? { readonly: true } : {}),
  ...(props.disabled ? { disabled: true } : {}),
  ...(present(props.error) ? { 'aria-invalid': 'true' } : {}),
  ...describedBy(props, id),
});

/// A labelled text input, or a textarea with `multiline`. `onChange(value)` is
/// called on every edit; without it the control is uncontrolled and a form
/// reads it on submit.
export function TextField(props) {
  const id = fieldId(props);
  // A value is rendered only when the product gives one ('' included), so a
  // field with onChange and no value stays free to type in, in every renderer.
  const given = props.value !== undefined && props.value !== null;
  const value = given ? String(props.value) : null;
  const handler = props.onChange ? { input: (event) => props.onChange(event.target.value) } : undefined;
  const constraints = {};
  for (const name of CONSTRAINTS) if (present(props[name])) constraints[name] = String(props[name]);
  const shared = {
    class: 'stack-field__control',
    id,
    ...(present(props.name) ? { name: props.name } : {}),
    ...(present(props.placeholder) ? { placeholder: props.placeholder } : {}),
    ...constraints,
    ...controlState(props, id),
  };
  const control = props.multiline
    ? node('textarea', { ...shared, rows: String(Number(props.rows) || 4) }, given ? value : [], handler)
    : node('input', { ...shared, type: props.type || 'text', ...(given ? { value } : {}) }, [], handler);
  return field(props, id, control, props.multiline ? 'multiline' : 'text');
}

/// A labelled select. Options are strings or `{value, label, disabled}`.
export function Select(props) {
  const id = fieldId(props);
  const value = present(props.value) ? String(props.value) : null;
  const handler = props.onChange ? { change: (event) => props.onChange(event.target.value) } : undefined;
  const control = node('select', {
    class: 'stack-field__control',
    id,
    ...(present(props.name) ? { name: props.name } : {}),
    ...controlState(props, id),
  }, (props.options || []).map((option) => {
    const optionValue = String(typeof option === 'object' ? option.value : option);
    return node('option', {
      value: optionValue,
      ...(optionValue === value ? { selected: true } : {}),
      ...(typeof option === 'object' && option.disabled ? { disabled: true } : {}),
    }, typeof option === 'object' ? option.label : option);
  }), handler);
  return field(props, id, control, 'select');
}

/// A form of labelled fields with one submit button. Submitting never
/// navigates: `onSubmit(event)` is called and the product sends the request.
/// `busy` marks the submit button while that request is in flight.
export function Form(props) {
  return node('form', {
    class: cx('stack-form', props.layout === 'inline' ? 'stack-form--inline' : null, props.className),
    ...(present(props.label) ? { 'aria-label': props.label } : {}),
    ...(present(props.id) ? { id: idPart(props.id) } : {}),
    ...(props.busy ? { 'aria-busy': 'true' } : {}),
    ...passthrough(props.attrs),
  }, [
    node('div', { class: 'stack-form__fields' }, props.children || null),
    node('div', { class: 'stack-form__actions' }, [
      Button({ label: props.submitLabel || 'Save', type: 'submit', variant: props.submitVariant || 'primary', busy: props.busy }),
      props.actions || null,
    ]),
  ], {
    submit: (event) => {
      event.preventDefault();
      if (props.onSubmit) props.onSubmit(event);
    },
  });
}

/// A modal dialog's structure (a native <dialog>). Opening it is the
/// renderer's job: `openDialog` in dom.js, or the React binding's `open` prop.
/// Esc never closes it by itself: it calls `onClose`, as the Cancel action
/// does, and a dialog without `onClose` (one that is busy) stays open.
export function Dialog(props) {
  const id = idPart(props.id || 'stack-dialog');
  const described = [present(props.description) ? `${id}-description` : null, ...(props.describedBy || [])].filter(Boolean);
  return node('dialog', {
    class: cx('stack-dialog', props.className),
    id,
    ...(props.role === 'alertdialog' ? { role: 'alertdialog' } : {}),
    'aria-labelledby': `${id}-title`,
    ...(described.length ? { 'aria-describedby': described.join(' ') } : {}),
    ...passthrough(props.attrs),
  }, node('div', { class: 'stack-dialog__surface' }, [
    node('h2', { class: 'stack-dialog__title', id: `${id}-title` }, props.title),
    present(props.description) ? node('p', { class: 'stack-dialog__description', id: `${id}-description` }, props.description) : null,
    props.children ? node('div', { class: 'stack-dialog__body' }, props.children) : null,
    props.actions ? node('div', { class: 'stack-dialog__actions' }, props.actions) : null,
  ]), {
    cancel: (event) => { event.preventDefault(); if (props.onClose) props.onClose(); },
  });
}

/// Confirms a destructive or irreversible action (contract §7.8). It lists the
/// consequences the product states, names the action on its button (never
/// "OK"), and, with `requireText`, stays disabled until that text is typed.
/// `busy` and `error` show the request the confirmation started; the product
/// reports the outcome.
export function ConfirmAction(props) {
  const id = idPart(props.id || 'stack-confirm');
  const consequences = (props.consequences || []).filter(present);
  const typedOk = !present(props.requireText) || props.typed === props.requireText;
  return Dialog({
    id,
    role: 'alertdialog',
    title: props.title,
    description: props.description,
    // The consequences are what the person must hear when the dialog opens.
    describedBy: consequences.length ? [`${id}-consequences`] : [],
    className: cx('stack-confirm', props.className),
    attrs: props.attrs,
    onClose: props.busy ? null : props.onCancel,
    children: [
      consequences.length ? node('ul', { class: 'stack-confirm__consequences', id: `${id}-consequences` }, consequences.map((text) => node('li', {}, text))) : null,
      present(props.requireText) ? TextField({
        id: `${id}-typed`,
        name: 'confirm',
        label: props.requireTextLabel || `Type ${props.requireText} to confirm`,
        value: props.typed === undefined || props.typed === null ? '' : props.typed,
        autocomplete: 'off',
        spellcheck: 'false',
        disabled: props.busy,
        onChange: props.onTypedChange,
      }) : null,
      props.error ? ErrorPanel({
        title: props.error.title || 'Not done',
        message: props.error.message,
        code: props.error.code,
        requestId: props.error.requestId,
      }) : null,
    ],
    actions: [
      Button({ label: props.cancelLabel || 'Cancel', variant: 'ghost', disabled: props.busy, onClick: props.onCancel, attrs: { 'data-dialog-cancel': 'true' } }),
      Button({ label: props.confirmLabel, variant: 'danger', busy: props.busy, disabled: !typedOk, onClick: props.onConfirm, attrs: { 'data-dialog-confirm': 'true' } }),
    ],
  });
}

// ---- Evidence (PR5) -------------------------------------------------------

/// What a record shows and on what basis (contract §5, §7.9). Each claim has
/// its own label and value. A claim the product checked carries its
/// verification, shown with VerificationBadge; a claim without one is a
/// recorded fact, and the summary says so instead of implying it was checked.
export function EvidenceSummary(props) {
  const id = idPart(props.id || 'stack-evidence');
  const claims = (props.claims || []).filter((claim) => claim && present(claim.label));
  // A claim counts as checked only when a check was made: verified, failed,
  // or not verified. "Not evaluated" (including "verified" with no check
  // listed) is a record, like a claim with no verification at all.
  const states = claims.map((claim) => (present(claim.verification) ? verification(claim.verification, claim.checks).state : 'not_evaluated'));
  const checked = states.filter((value) => value !== 'not_evaluated');
  const verified = checked.filter((value) => value === 'verified').length;
  const failed = checked.filter((value) => value === 'verification_failed').length;
  const recorded = states.length - checked.length;
  const state = checked.length === 0 ? 'recorded' : verified === checked.length && recorded === 0 ? 'verified' : 'partial';
  const recordedNote = recorded ? ` · ${recorded} recorded, not checked` : '';
  const summary = state === 'recorded'
    ? 'Recorded facts · not independently verified'
    : state === 'verified'
      ? (checked.length === 1 ? 'Verified' : `All ${checked.length} claims verified`)
      : `${verified} of ${checked.length} checked claims verified${failed ? ` · ${failed} failed` : ''}${recordedNote}`;
  return node('section', {
    class: cx('stack-evidence', `stack-evidence--${state}`, props.className),
    'aria-labelledby': `${id}-title`,
    'data-evidence': state,
    ...passthrough(props.attrs),
  }, [
    node('div', { class: 'stack-evidence__header' }, [
      node(heading(props.headingLevel || 2), { class: 'stack-evidence__title', id: `${id}-title` }, present(props.title) ? props.title : 'Evidence'),
      props.outcome ? node('div', { class: 'stack-evidence__outcome' }, props.outcome) : null,
    ]),
    node('p', { class: 'stack-evidence__summary' }, summary),
    claims.length ? node('dl', { class: 'stack-evidence__claims' }, claims.map((claim) => {
      const missing = !present(claim.value) && claim.value !== 0 && claim.value !== false;
      return node('div', {
        class: 'stack-evidence__claim',
        ...(present(claim.verification) ? { 'data-verification': verification(claim.verification, claim.checks).state } : {}),
        ...passthrough(claim.attrs),
      }, [
        node('dt', { class: 'stack-evidence__label' }, claim.label),
        node('dd', {
          class: cx('stack-evidence__value', claim.mono ? 'stack-evidence__value--mono' : null),
          ...(missing ? { 'data-missing': 'true' } : {}),
        }, missing ? '—' : (typeof claim.value === 'boolean' ? String(claim.value) : claim.value)),
        present(claim.verification) ? node('dd', { class: 'stack-evidence__check' }, VerificationBadge({
          state: claim.verification, checks: claim.checks, evidenceHref: claim.evidenceHref,
        })) : null,
      ]);
    })) : null,
    present(props.source) || present(props.recordedAt)
      ? node('p', { class: 'stack-evidence__source' }, [
        present(props.source) ? props.source : 'Recorded',
        present(props.recordedAt) ? [' · ', timeNode(props.recordedAt, 'stack-evidence__at')] : null,
      ])
      : null,
  ]);
}

// ---- Notices, choices and history (0.6.0) ------------------------------------

const ALERT_TONES = ['info', 'attention', 'critical'];
const ALERT_GLYPHS = { info: 'i', attention: '▲', critical: '✕' };

/// A persistent page-level notice (contract §5). Critical notices interrupt
/// (role=alert); info and attention are announced politely (role=status).
/// Information is not a state: an Alert never stands in for a StatusIndicator.
export function Alert(props) {
  const tone = ALERT_TONES.includes(props.tone) ? props.tone : 'info';
  return node('div', {
    class: cx('stack-alert', `stack-alert--${tone}`, props.className),
    role: tone === 'critical' ? 'alert' : 'status',
    'data-tone': tone,
    ...passthrough(props.attrs),
  }, [
    node('span', { class: 'stack-alert__glyph', 'aria-hidden': 'true' }, ALERT_GLYPHS[tone]),
    node('div', { class: 'stack-alert__content' }, [
      present(props.title) ? node('p', { class: 'stack-alert__title' }, props.title) : null,
      props.children ? node('div', { class: 'stack-alert__body' }, props.children) : null,
      props.actions ? node('div', { class: 'stack-alert__actions' }, props.actions) : null,
    ]),
  ]);
}

/// One labelled checkbox. The label is the control's name and is always
/// visible; hint and error are described by id, as for every field.
/// `onChange(checked)` is called on every change; without it the box is
/// uncontrolled and a form reads it on submit.
export function Checkbox(props) {
  const id = fieldId(props);
  const given = props.checked !== undefined && props.checked !== null;
  const control = node('input', {
    class: 'stack-checkbox__control',
    type: 'checkbox',
    id,
    ...(present(props.name) ? { name: props.name } : {}),
    ...(present(props.value) ? { value: String(props.value) } : {}),
    ...(given && props.checked ? { checked: true } : {}),
    ...controlState(props, id),
  }, [], props.onChange ? { change: (event) => props.onChange(Boolean(event.target.checked)) } : undefined);
  return node('div', {
    class: cx('stack-checkbox', props.error ? 'stack-checkbox--invalid' : null, props.className),
    ...passthrough(props.attrs),
  }, [
    node('div', { class: 'stack-checkbox__row' }, [
      control,
      node('label', { class: 'stack-checkbox__label', for: id }, [
        props.label,
        props.required ? node('span', { class: 'stack-field__required', 'aria-hidden': 'true' }, ' *') : null,
      ]),
    ]),
    present(props.hint) ? node('p', { class: 'stack-field__hint', id: `${id}-hint` }, props.hint) : null,
    present(props.error) ? node('p', { class: 'stack-field__error', id: `${id}-error` }, props.error) : null,
  ]);
}

/// Related controls under one visible legend (a set of checkboxes, a pair of
/// fields). The legend names the group for assistive technology; a group
/// error is described on the fieldset.
export function FieldGroup(props) {
  const id = idPart(props.id || 'stack-group');
  const described = [present(props.hint) ? `${id}-hint` : null, present(props.error) ? `${id}-error` : null].filter(Boolean);
  return node('fieldset', {
    class: cx('stack-fieldgroup', props.error ? 'stack-fieldgroup--invalid' : null, props.className),
    id,
    ...(described.length ? { 'aria-describedby': described.join(' ') } : {}),
    ...(props.disabled ? { disabled: true } : {}),
    ...passthrough(props.attrs),
  }, [
    node('legend', { class: 'stack-fieldgroup__legend' }, [
      props.legend,
      props.required ? node('span', { class: 'stack-field__required', 'aria-hidden': 'true' }, ' *') : null,
    ]),
    present(props.hint) ? node('p', { class: 'stack-field__hint', id: `${id}-hint` }, props.hint) : null,
    node('div', { class: 'stack-fieldgroup__controls' }, props.children || null),
    present(props.error) ? node('p', { class: 'stack-field__error', id: `${id}-error` }, props.error) : null,
  ]);
}

/// Events, audit records and history, newest first as the product orders
/// them (contract §5, §7.9). Each item has a time; `actor`, `status`,
/// `detail` and `href` are optional. `hasMore` says older activity exists
/// instead of implying the list is complete. Loading, error and empty are
/// part of the timeline, as they are of DataTable.
export function ActivityTimeline(props) {
  const items = (props.items || []).filter((item) => item && present(item.summary));
  const label = present(props.label) ? props.label : 'Activity';
  let body;
  // `error` is the product's message, or { title, message, code, requestId, onRetry }.
  if (props.error) body = ErrorPanel(typeof props.error === 'string' ? { message: props.error } : props.error);
  else if (props.loading && !items.length) body = Loading({ what: present(props.what) ? props.what : 'activity' });
  else if (!items.length) body = EmptyState({ title: present(props.emptyTitle) ? props.emptyTitle : 'No activity recorded', headingLevel: props.headingLevel || 3 });
  else {
    body = node('ol', { class: 'stack-timeline__list', 'aria-label': label }, items.map((item, index) => node('li', {
      class: 'stack-timeline__item',
      ...passthrough(item.attrs),
    }, [
      node('span', { class: 'stack-timeline__marker', 'aria-hidden': 'true' }),
      node('div', { class: 'stack-timeline__content' }, [
        node('p', { class: 'stack-timeline__summary' }, present(item.href)
          ? node('a', { class: 'stack-timeline__link', href: item.href }, item.summary)
          : item.summary),
        node('p', { class: 'stack-timeline__meta' }, [
          present(item.at) ? timeNode(item.at, 'stack-timeline__at') : node('span', { class: 'stack-timeline__at', 'data-missing': 'true' }, 'Time not recorded'),
          present(item.actor) ? [' · ', node('span', { class: 'stack-timeline__actor' }, item.actor)] : null,
          item.status ? [' ', node('span', { class: 'stack-timeline__status' }, item.status)] : null,
        ]),
        item.detail ? node('div', { class: 'stack-timeline__detail' }, item.detail) : null,
      ]),
    ], undefined, present(item.id) ? item.id : index)));
  }
  return node('section', {
    class: cx('stack-timeline', props.className),
    ...(props.loading ? { 'aria-busy': 'true' } : {}),
    ...passthrough(props.attrs),
  }, [
    body,
    props.hasMore && items.length ? node('p', { class: 'stack-timeline__more' }, [
      present(props.moreHref)
        ? node('a', { href: props.moreHref, class: 'stack-timeline__link' }, props.moreLabel || 'Older activity exists')
        : (props.onMore ? Button({ label: props.moreLabel || 'Load older activity', onClick: props.onMore, busy: Boolean(props.loading) }) : (props.moreLabel || 'Older activity exists')),
    ]) : null,
  ]);
}

// ---- Agent control (docs/decisions.md D39) -------------------------------------
// Steering a running agent: AppPort's `appport.agent-control/1`. Every state shown
// here is the platform's (`phase`, an update's `state`), passed as props; these
// components never infer state from their own clicks. Callbacks only report intent.

const AGENT_TERMINAL = ['completed', 'stopped'];
const AGENT_LIVE = ['running', 'pausing', 'paused', 'interrupted', 'blocked'];
// Icons on a 20-unit grid, filled with the button's text colour so they follow
// its variant and the theme. Decorative: the button carries the name.
const AGENT_CONTROL_SHAPES = {
  signal: [['path', { d: 'M3 14.6V17h2.4l8.2-8.2-2.4-2.4L3 14.6zm13.6-7.9a1 1 0 000-1.4l-1.9-1.9a1 1 0 00-1.4 0l-1.3 1.3 3.3 3.3 1.3-1.3z' }]],
  pause: [['rect', { x: '4.5', y: '3.5', width: '4', height: '13', rx: '1' }], ['rect', { x: '11.5', y: '3.5', width: '4', height: '13', rx: '1' }]],
  resume: [['path', { d: 'M6 3.8v12.4a.8.8 0 001.2.7l10-6.2a.8.8 0 000-1.4l-10-6.2A.8.8 0 006 3.8z' }]],
  interrupt: [['path', { d: 'M11.6 1.8L4 11.2h5.2l-1 7 7.8-9.6h-5.3l.9-6.8z' }]],
  stop: [['rect', { x: '4', y: '4', width: '12', height: '12', rx: '1.5' }]],
  send: [['path', { d: 'M10 2.5a1 1 0 01.7.3l5.5 5.5a1 1 0 01-1.4 1.4L11 5.9V16.5a1 1 0 01-2 0V5.9L5.2 9.7a1 1 0 01-1.4-1.4l5.5-5.5a1 1 0 01.7-.3z' }]],
};
const agentIcon = (op) => node('svg', { class: 'stack-agent-controls__svg', xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 20 20', focusable: 'false', 'aria-hidden': 'true' },
  AGENT_CONTROL_SHAPES[op].map(([t, a]) => node(t, { ...a, fill: 'currentColor' })));
const count = (value) => (Array.isArray(value) ? value.length : Number(value) || 0);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/// What the agent is doing now: its phase, work in flight, updates coming or
/// queued, and why it is held. `inFlight` is `{ generations, actions }` (counts
/// or id lists), `signaled` and `queued` are counts.
export function AgentStatus(props) {
  const phase = present(props.phase) ? props.phase : 'unknown';
  const generations = count(props.inFlight && props.inFlight.generations);
  const actions = count(props.inFlight && props.inFlight.actions);
  const signaled = count(props.signaled);
  const queued = count(props.queued);
  const facts = [
    generations || actions ? node('li', { class: 'stack-agent-status__fact', 'data-fact': 'in_flight' }, [
      [generations ? plural(generations, 'model call', 'model calls') : null, actions ? plural(actions, 'action', 'actions') : null].filter(Boolean).join(', '),
      ' in flight',
      phase === 'pausing' ? ' — it finishes before the pause takes effect' : '',
    ]) : null,
    signaled ? node('li', { class: 'stack-agent-status__fact', 'data-fact': 'signaled' }, `${signaled === 1 ? 'An update is' : `${signaled} updates are`} coming; the agent keeps working`) : null,
    queued ? node('li', { class: 'stack-agent-status__fact', 'data-fact': 'queued' }, `${plural(queued, 'update', 'updates')} queued for the next checkpoint`) : null,
    present(props.reason) && !AGENT_TERMINAL.includes(phase) && phase !== 'running' ? node('li', { class: 'stack-agent-status__fact', 'data-fact': 'reason' }, ['Reason: ', props.reason]) : null,
  ].filter(Boolean);
  return node('div', {
    class: cx('stack-agent-status', props.className),
    'data-phase': phase,
    role: 'status',
    ...passthrough(props.attrs),
  }, [
    StatusIndicator({ field: 'appport.agent.phase', value: phase }),
    facts.length ? node('ul', { class: 'stack-agent-status__facts' }, facts) : null,
  ]);
}

/// The agent-control buttons for a phase, keyed by operation. One builder for
/// AgentControls and the composer's toolbar, so the two can never disagree.
/// Icons by default (`labels: true` adds the words); each button keeps its name
/// as aria-label and tooltip, so an icon is never the only way to know it.
function agentButtons(props, size) {
  const phase = present(props.phase) ? props.phase : 'unknown';
  // Only a phase the platform defines enables anything: an unknown one is never steerable by guess.
  const live = AGENT_LIVE.includes(phase) && !props.disabled;
  const held = phase === 'paused' || phase === 'interrupted' || phase === 'pausing';
  const control = (op, label, enabled, handler, variant, hint) => Button({
    label: [
      node('span', { class: 'stack-agent-controls__icon', 'aria-hidden': 'true' }, agentIcon(op)),
      props.labels ? node('span', { class: 'stack-agent-controls__text' }, label) : null,
    ],
    variant: variant || 'secondary',
    size,
    className: props.labels ? null : 'stack-agent-controls__square',
    disabled: !enabled || !handler,
    busy: props.busy === op,
    onClick: handler,
    attrs: { 'data-op': op, 'aria-label': label, title: hint ? `${label}: ${hint}` : label },
  });
  return {
    phase,
    signal: control('signal', props.signalLabel || 'Update coming', live, props.onSignal, size === 'sm' ? 'ghost' : 'primary', 'Tell the agent an update is coming. It keeps working while you write it.'),
    hold: held
      ? control('resume', 'Resume', live, props.onResume, 'secondary', 'Continue from where the agent stopped.')
      : control('pause', 'Pause', live && (phase === 'running' || phase === 'blocked'), props.onPause, 'secondary', 'Start no new work. Work in flight finishes first.'),
    interrupt: control('interrupt', 'Interrupt', live && phase !== 'interrupted', props.onInterrupt, 'secondary', 'Stop the agent’s current thinking now and hold. A running action still finishes.'),
    stop: control('stop', 'Stop', live, props.onStop, 'danger', 'End the task. Updates not yet used are closed.'),
  };
}

/// The controls for a running task on their own, enabled from its phase. Pause,
/// interrupt and stop are different operations and stay separate buttons.
/// `busy` names the operation in progress. Stop ends the task: a product
/// confirms it (ConfirmAction) before calling the platform. Most products put
/// these in the composer instead (AgentUpdateComposer `controls`).
export function AgentControls(props) {
  const b = agentButtons(props, 'md');
  return node('div', {
    class: cx('stack-agent-controls', props.className),
    role: 'group',
    'aria-label': present(props.label) ? props.label : 'Agent controls',
    'data-phase': b.phase,
    ...passthrough(props.attrs),
  }, [b.signal, b.hold, b.interrupt, b.stop]);
}

/// A message box for updates to a running agent, laid out as a chat composer:
/// the text on top, a toolbar along the bottom of the same box. With `controls`
/// (AgentControls' props), the toolbar carries "update coming" on the left and
/// pause or resume, interrupt, stop and send on the right. Submitting reports
/// intent only: the update's state comes back from the platform (AgentUpdateList).
export function AgentUpdateComposer(props) {
  const phase = props.phase || (props.controls && props.controls.phase);
  const terminal = AGENT_TERMINAL.includes(phase);
  const id = idPart(present(props.id) ? props.id : 'agent-update');
  const hint = terminal
    ? 'The task has ended; it takes no more updates.'
    : props.signaled
      ? 'The agent knows an update is coming and keeps working. It takes your update at its next checkpoint.'
      : 'The agent keeps working. It takes your update at its next checkpoint.';
  const inert = terminal || Boolean(props.disabled);
  const given = props.value !== undefined && props.value !== null;
  const describedby = [`${id}-hint`, present(props.error) ? `${id}-error` : null].filter(Boolean).join(' ');
  const b = props.controls ? agentButtons({ ...props.controls, phase: props.controls.phase || phase }, 'sm') : null;
  const send = Button({
    label: node('span', { class: 'stack-agent-controls__icon', 'aria-hidden': 'true' }, agentIcon('send')),
    type: 'submit',
    variant: 'primary',
    size: 'sm',
    className: 'stack-agent-controls__square',
    disabled: inert,
    busy: Boolean(props.busy),
    attrs: { 'data-op': 'send', 'aria-label': props.submitLabel || 'Send update', title: props.submitLabel || 'Send update' },
  });
  return node('form', {
    class: cx('stack-agent-composer', props.className),
    'aria-label': present(props.label) ? props.label : 'Update for the agent',
    'data-signaled': props.signaled ? 'true' : 'false',
    ...(props.busy ? { 'aria-busy': 'true' } : {}),
    ...passthrough(props.attrs),
  }, [
    node('label', { class: 'stack-field__label', for: id }, present(props.fieldLabel) ? props.fieldLabel : 'Update'),
    node('div', { class: cx('stack-agent-composer__box', present(props.error) ? 'stack-agent-composer__box--invalid' : null, inert ? 'stack-agent-composer__box--disabled' : null) }, [
      node('textarea', {
        class: 'stack-agent-composer__input',
        id,
        rows: String(Number(props.rows) || 3),
        maxlength: String(props.maxLength || 8000),
        'aria-describedby': describedby,
        ...(present(props.placeholder) ? { placeholder: props.placeholder } : {}),
        ...(inert ? { disabled: true } : {}),
        ...(present(props.error) ? { 'aria-invalid': 'true' } : {}),
      }, given ? String(props.value) : [], props.onChange ? { input: (event) => props.onChange(event.target.value) } : undefined),
      node('div', { class: 'stack-agent-composer__bar', ...(b ? { role: 'group', 'aria-label': 'Agent controls', 'data-phase': b.phase } : {}) }, [
        node('div', { class: 'stack-agent-composer__start' }, [b ? b.signal : null, props.actions || null]),
        node('div', { class: 'stack-agent-composer__end' }, [b ? b.hold : null, b ? b.interrupt : null, b ? b.stop : null, send]),
      ]),
    ]),
    node('p', { class: 'stack-field__hint', id: `${id}-hint` }, hint),
    present(props.error) ? node('p', { class: 'stack-field__error', id: `${id}-error` }, props.error) : null,
  ], {
    submit: (event) => {
      event.preventDefault();
      // Blank text is not an update. Read from the field itself: the product need not re-render per keystroke.
      const field = event.target && event.target.querySelector ? event.target.querySelector('textarea') : null;
      const text = field ? field.value : (given ? String(props.value) : '');
      if (!inert && props.onSubmit && String(text).trim()) props.onSubmit(event);
    },
    keydown: (event) => {
      // Enter sends, Shift+Enter is a new line: the chat convention.
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.target && event.target.tagName === 'TEXTAREA') {
        event.preventDefault();
        if (!inert && props.onSubmit && String(event.target.value).trim()) props.onSubmit(event);
      }
    },
  });
}

const UPDATE_STEPS = ['signaled', 'received', 'delivered', 'incorporated'];
const UPDATE_STEP_LABELS = { signaled: 'Coming', received: 'Received', delivered: 'Incorporating', incorporated: 'Incorporated' };

/// Every update to a task, oldest first, each with its platform state and,
/// for the four steps of the normal path, where it is on that path. The
/// agent's resolution note says what an update changed or why it conflicts.
export function AgentUpdateList(props) {
  const items = (props.items || []).filter((item) => item && present(item.state));
  const label = present(props.label) ? props.label : 'Updates';
  const body = !items.length
    ? EmptyState({ title: present(props.emptyTitle) ? props.emptyTitle : 'No updates sent', headingLevel: props.headingLevel || 3 })
    : node('ol', { class: 'stack-agent-updates__list', 'aria-label': label }, items.map((item, index) => {
      const reached = UPDATE_STEPS.indexOf(item.state);
      const at = item.resolvedAt || item.deliveredAt || item.receivedAt || item.signaledAt;
      return node('li', { class: 'stack-agent-update', 'data-state': item.state }, [
        node('div', { class: 'stack-agent-update__head' }, [
          StatusIndicator({ field: 'appport.agent.instruction.state', value: item.state }),
          present(at) ? timeNode(at, 'stack-agent-update__at') : null,
        ]),
        reached >= 0 ? node('ol', { class: 'stack-agent-update__track', 'aria-label': 'Progress' }, UPDATE_STEPS.map((step, i) => node('li', {
          class: 'stack-agent-update__step',
          'data-reached': i <= reached ? 'true' : 'false',
          ...(i === reached ? { 'aria-current': 'step' } : {}),
        }, UPDATE_STEP_LABELS[step]))) : null,
        present(item.text)
          ? node('p', { class: 'stack-agent-update__text' }, item.text)
          : node('p', { class: 'stack-agent-update__text', 'data-missing': 'true' }, item.note ? `Being written (${item.note})` : 'Being written'),
        present(item.from) ? node('p', { class: 'stack-agent-update__from' }, ['From ', item.from]) : null,
        item.resolution && present(item.resolution.note)
          ? node('p', { class: 'stack-agent-update__resolution' }, [node('span', { class: 'stack-agent-update__resolution-by' }, item.state === 'incorporated' || item.state === 'conflict' ? 'Agent: ' : 'Note: '), item.resolution.note])
          : null,
        props.onWithdraw && (item.state === 'signaled' || item.state === 'received')
          ? Button({ label: 'Withdraw', size: 'sm', variant: 'ghost', onClick: () => props.onWithdraw(item), busy: props.busy === item.instructionId, attrs: { 'data-op': 'withdraw' } })
          : null,
      ], undefined, present(item.instructionId) ? item.instructionId : index);
    }));
  return node('section', { class: cx('stack-agent-updates', props.className), ...passthrough(props.attrs) }, body);
}

// ---- Brand and marketing foundation (0.6.0, docs/brand.md) --------------------

/// The Boundry mark: two bands forming a B, drawn from the company mark
/// tokens so it follows the theme. Decorative unless given a `title`.
export function BrandMark(props) {
  const id = idPart(props.idPrefix || 'stack-brand-mark');
  const titled = present(props.title);
  return node('svg', {
    class: cx('stack-brand-mark', props.className),
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 340 315',
    focusable: 'false',
    ...(titled ? { role: 'img', 'aria-labelledby': `${id}-title` } : { 'aria-hidden': 'true' }),
    ...passthrough(props.attrs),
  }, [
    titled ? node('title', { id: `${id}-title` }, props.title) : null,
    node('defs', {}, node('linearGradient', { id: `${id}-fill`, x1: '0', y1: '0', x2: '340', y2: '0', gradientUnits: 'userSpaceOnUse' }, [
      node('stop', { class: 'stack-brand-mark__start', offset: '0.2' }),
      node('stop', { class: 'stack-brand-mark__end', offset: '0.85' }),
    ])),
    node('path', { fill: `url(#${id}-fill)`, d: 'M0 0H250C298 0 330 38 329 84C328 114 309 135 281 143L0 269V182L225 80H0Z' }),
    node('path', { fill: `url(#${id}-fill)`, d: 'M0 315L290 182C318 172 341 202 340 246C339 288 306 315 268 315Z' }),
  ]);
}

/// The theme control every site and product uses: System (the default,
/// following the operating system), Light or Dark. `onChange(preference)`
/// normally calls setThemePreference from theme.js.
export function ThemeSwitch(props) {
  const id = idPart(props.id || 'stack-theme');
  return node('div', { class: cx('stack-theme-switch', props.className), ...passthrough(props.attrs) }, [
    node('label', { class: 'stack-visually-hidden', for: id }, props.label || 'Theme'),
    node('select', { class: 'stack-theme-switch__control', id, 'data-stack-theme-control': '' },
      THEME_OPTIONS.map((option) => node('option', {
        value: option.value, ...(option.value === (props.preference || 'system') ? { selected: true } : {}),
      }, option.label)), props.onChange ? { change: (event) => props.onChange(event.target.value) } : undefined),
  ]);
}

const productOf = (props) => (props.product ? { ...(portfolioProduct(props.product.id) || {}), ...props.product } : null);

/// Header for a company or product website. The product's identity leads; a
/// product site also carries "A Boundry product" linking to boundry.company.
/// Navigation is ordinary links (it works without JavaScript) and wraps into
/// a scrollable row on narrow screens instead of hiding behind a menu.
export function SiteHeader(props) {
  const company = PORTFOLIO.company;
  const product = productOf(props);
  const name = product ? product.name : company.name;
  const homeHref = present(props.homeHref) ? props.homeHref : '/';
  return node('header', {
    class: cx('stack-site-header', props.className),
    ...(product && present(product.id) ? { 'data-stack-product': product.id } : {}),
    ...passthrough(props.attrs),
  }, [
    node('a', { class: 'stack-site-header__skip', href: `#${idPart(props.mainId || 'main')}` }, props.skipLabel || 'Skip to content'),
    node('div', { class: 'stack-site-header__inner' }, [
      node('div', { class: 'stack-site-header__identity' }, [
        node('a', { class: 'stack-site-header__home', href: homeHref, 'aria-label': `${name} home` }, [
          props.logo ? node('span', { class: 'stack-site-header__logo' }, props.logo)
            : product ? node('span', { class: 'stack-site-header__product-mark', 'aria-hidden': 'true' }, product.mark || name.slice(0, 2))
              : BrandMark({ className: 'stack-site-header__logo', idPrefix: `${idPart(props.mainId || 'main')}-mark` }),
          node('span', { class: 'stack-site-header__name' }, name),
        ]),
        product ? node('a', { class: 'stack-site-header__family', href: company.href }, ['A ', company.name, ' product']) : null,
      ]),
      (props.navigation || []).length ? node('nav', { class: 'stack-site-header__nav', 'aria-label': props.navigationLabel || 'Main' },
        node('ul', { class: 'stack-site-header__nav-list' }, props.navigation.map((item) => node('li', {}, node('a', {
          class: 'stack-site-header__nav-item',
          href: item.href,
          ...(item.current ? { 'aria-current': 'page' } : {}),
          ...passthrough(item.attrs),
        }, item.label))))) : null,
      node('div', { class: 'stack-site-header__end' }, [
        props.theme ? ThemeSwitch({ id: `${idPart(props.mainId || 'main')}-theme`, preference: props.theme.preference, onChange: props.theme.onChange }) : null,
        props.actions || null,
      ]),
    ]),
  ]);
}

/// Footer for a company or product website: the product's own link columns,
/// then the Boundry family — every product, the current one marked, and a
/// link to boundry.company — and the legal line.
export function SiteFooter(props) {
  const company = PORTFOLIO.company;
  const product = productOf(props);
  const columns = props.columns || [];
  const year = present(props.year) ? props.year : null;
  const owner = present(props.owner) ? props.owner : company.name;
  return node('footer', {
    class: cx('stack-site-footer', props.className),
    ...(product && present(product.id) ? { 'data-stack-product': product.id } : {}),
    ...passthrough(props.attrs),
  }, node('div', { class: 'stack-site-footer__inner' }, [
    node('div', { class: 'stack-site-footer__top' }, [
      node('div', { class: 'stack-site-footer__about' }, [
        node('p', { class: 'stack-site-footer__name' }, product ? product.name : company.name),
        present(props.tagline) ? node('p', { class: 'stack-site-footer__tagline' }, props.tagline) : null,
      ]),
      columns.map((column) => node('nav', { class: 'stack-site-footer__column', 'aria-label': column.title }, [
        node('p', { class: 'stack-site-footer__heading' }, column.title),
        node('ul', { class: 'stack-site-footer__list' }, (column.links || []).map((link) => node('li', {}, node('a', {
          class: 'stack-site-footer__link', href: link.href, ...passthrough(link.attrs),
        }, link.label)))),
      ])),
    ]),
    node('nav', { class: 'stack-site-footer__family', 'aria-label': `${company.name} products` }, [
      node('a', { class: 'stack-site-footer__company', href: company.href }, [
        BrandMark({ className: 'stack-site-footer__mark', idPrefix: `${idPart(props.id || 'stack-footer')}-mark` }),
        node('span', {}, product ? company.family : `${company.name} — ${company.tagline}`),
      ]),
      node('ul', { class: 'stack-site-footer__products' }, PORTFOLIO.products.map((entry) => node('li', {
        'data-stack-product': entry.id,
      }, node('a', {
        class: 'stack-site-footer__product',
        href: entry.href,
        ...(product && product.id === entry.id ? { 'aria-current': 'true' } : {}),
      }, [
        node('span', { class: 'stack-site-footer__product-name' }, entry.name),
        node('span', { class: 'stack-site-footer__product-category' }, entry.category),
      ])))),
    ]),
    node('p', { class: 'stack-site-footer__legal' }, [
      `© ${year ? `${year} ` : ''}${owner}`,
      product ? [' · ', product.name, ' is a ', node('a', { href: company.href }, `${company.name} product`)] : null,
      props.legal ? [' · ', props.legal] : null,
    ]),
  ]));
}

export const COMPONENTS = Object.freeze({
  Breadcrumbs, Tabs, TabPanel, DataTable, FilterBar, Pagination, Shell, Icon,
  StatusIndicator, VerificationBadge, FreshnessLabel, Unavailable, Loading, EmptyState,
  ErrorPanel, MetadataList, ResourceIdentity, PageHeader, Button,
  TextField, Select, Form, Dialog, ConfirmAction, EvidenceSummary,
  Alert, Checkbox, FieldGroup, ActivityTimeline,
  BrandMark, ThemeSwitch, SiteHeader, SiteFooter,
  AgentStatus, AgentControls, AgentUpdateComposer, AgentUpdateList,
});
