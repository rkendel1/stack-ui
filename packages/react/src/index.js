'use client';
// React 18/19 binding for @stack-ui/core. Renders the same view trees as
// @stack-ui/core/dom, so a component's DOM is identical in React and
// framework-free pages. No build step: plain ES modules over React.createElement.
// 'use client' lets React Server Components frameworks (Next.js) import it
// from server components: the components still render on the server.
import { cloneElement, createElement, Fragment, isValidElement, useEffect, useRef, useState, version as reactVersion } from 'react';
import { COMPONENTS, isTree } from '@stack-ui/core/view';
import { CHARTS } from '@stack-ui/core/charts';
import { readSidebarPreference, storeSidebarPreference } from '@stack-ui/core/theme';

const REACT_19 = Number.parseInt(String(reactVersion), 10) >= 19;
const RENAMED = {
  class: 'className', for: 'htmlFor', datetime: 'dateTime', tabindex: 'tabIndex',
  readonly: 'readOnly', autocomplete: 'autoComplete', inputmode: 'inputMode', maxlength: 'maxLength',
  minlength: 'minLength', spellcheck: 'spellCheck',
  // React 19 knows `popoverTarget`; React 18 does not and warns about the camelCase name, but passes the
  // lowercase attribute through. HTML attribute names are case-insensitive, so the DOM is the same.
  ...(REACT_19 ? { popovertarget: 'popoverTarget' } : {}),
};
/// A view tree's inline style is CSS text (the Shell's brand colours, custom properties only);
/// React takes an object. Custom property names keep their spelling.
const styleObject = (text) => Object.fromEntries(String(text).split(';').map((rule) => rule.trim()).filter(Boolean)
  .map((rule) => { const at = rule.indexOf(':'); const name = rule.slice(0, at).trim(); return [name.startsWith('--') ? name : name.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), rule.slice(at + 1).trim()]; }));
/// React names SVG presentation attributes in camelCase (`stroke-width` → `strokeWidth`) and
/// warns about the hyphenated form; aria-* and data-* keep their hyphens. The rendered DOM is
/// the same either way: React writes `strokeWidth` back as `stroke-width`.
const reactName = (name) => RENAMED[name]
  || (name.includes('-') && !/^(aria|data)-/.test(name) ? name.replace(/-([a-z])/g, (_, c) => c.toUpperCase()) : name);
const EVENTS = { click: 'onClick', change: 'onChange', input: 'onInput', submit: 'onSubmit', keydown: 'onKeyDown', cancel: 'onCancel', close: 'onClose' };

/// Render a view tree (or string, array, React element) as React nodes.
export function toReact(value, key) {
  if (value === null || value === undefined || value === false || value === true) return null;
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (Array.isArray(value)) {
    return createElement(Fragment, key === undefined ? null : { key }, ...value.map((item, index) => toReact(item, index)));
  }
  if (isValidElement(value)) return key === undefined ? value : createElement(Fragment, { key }, value);
  if (isTree(value)) {
    const identity = value.k === undefined ? key : value.k;
    const props = identity === undefined ? {} : { key: identity };
    for (const [name, attr] of Object.entries(value.a)) {
      if (attr === null || attr === undefined || attr === false) continue;
      // React 18 does not know `inert` and drops a boolean; an empty string writes the attribute.
      props[reactName(name)] = name === 'style' ? styleObject(attr) : (name === 'inert' && !REACT_19 ? '' : attr);
    }
    const control = value.t === 'input' || value.t === 'select' || value.t === 'textarea';
    for (const [event, handler] of Object.entries(value.on || {})) {
      if (!EVENTS[event]) throw new Error(`toReact: unsupported event ${event}`);
      // React form controls report every edit through onChange.
      props[control && (event === 'input' || event === 'change') ? 'onChange' : EVENTS[event]] = handler;
    }
    let childTrees = value.c;
    if (value.t === 'textarea') {
      // React sets a textarea's text through value, never children.
      props.value = childTrees.filter((child) => typeof child === 'string' || typeof child === 'number').join('');
      childTrees = [];
    }
    if (value.t === 'select') {
      // React selects by the select's value, not an option's `selected`.
      const chosen = childTrees.find((child) => isTree(child) && child.t === 'option' && child.a.selected);
      childTrees = childTrees.map((child) => (isTree(child) && child.t === 'option' && child.a.selected
        ? { ...child, a: { ...child.a, selected: false } } : child));
      if (chosen) props.value = chosen.a.value;
    }
    if (control && 'checked' in props && !props.onChange) {
      // An uncontrolled checkbox: React must not freeze it either.
      props.defaultChecked = props.checked;
      delete props.checked;
    }
    if (control && 'value' in props && !props.onChange) {
      // Without a handler the control is uncontrolled; React must not freeze it.
      props.defaultValue = props.value;
      delete props.value;
    }
    const children = childTrees.map((child, index) => toReact(child, index));
    return createElement(value.t, props, ...children);
  }
  throw new TypeError('toReact: unsupported child');
}

const bind = (name) => {
  const component = COMPONENTS[name];
  const Bound = (props) => toReact(component(props || {}));
  Bound.displayName = `Stack${name}`;
  return Bound;
};

export const StatusIndicator = bind('StatusIndicator');
export const VerificationBadge = bind('VerificationBadge');
export const FreshnessLabel = bind('FreshnessLabel');
export const Unavailable = bind('Unavailable');
export const Loading = bind('Loading');
export const EmptyState = bind('EmptyState');
export const ErrorPanel = bind('ErrorPanel');
export const MetadataList = bind('MetadataList');
export const ResourceIdentity = bind('ResourceIdentity');
export const PageHeader = bind('PageHeader');
export const Button = bind('Button');
export const Breadcrumbs = bind('Breadcrumbs');
export const Tabs = bind('Tabs');
export const TabPanel = bind('TabPanel');
export const DataTable = bind('DataTable');
export const FilterBar = bind('FilterBar');
export const Pagination = bind('Pagination');
export const Shell = bind('Shell');
export const Icon = bind('Icon');
export const TextField = bind('TextField');
export const Select = bind('Select');
export const Form = bind('Form');
export const EvidenceSummary = bind('EvidenceSummary');
export const Alert = bind('Alert');
export const Checkbox = bind('Checkbox');
export const FieldGroup = bind('FieldGroup');
export const ActivityTimeline = bind('ActivityTimeline');
export const AgentStatus = bind('AgentStatus');
export const AgentControls = bind('AgentControls');
export const AgentUpdateComposer = bind('AgentUpdateComposer');
export const AgentUpdateList = bind('AgentUpdateList');
export const BrandMark = bind('BrandMark');
export const ThemeSwitch = bind('ThemeSwitch');
export const SiteHeader = bind('SiteHeader');
export const SiteFooter = bind('SiteFooter');

/// Charts lay themselves out at the width they are given room for: the binding
/// measures the plot area (ResizeObserver) and redraws when it changes. Before
/// the first measurement (and on the server) a chart uses its `width` prop or
/// the core default. A `width` prop fixes the width.
function useChartWidth(fixed) {
  const ref = useRef(null);
  const [width, setWidth] = useState(undefined);
  useEffect(() => {
    const figure = ref.current;
    if (fixed || !figure || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const plot = figure.querySelector('.stack-chart__plot');
      const next = Math.round((plot && plot.clientWidth) || figure.clientWidth || 0);
      if (next > 0) setWidth((prev) => (prev === next ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(figure);
    return () => observer.disconnect();
  }, [fixed]);
  return [ref, fixed || width];
}

const bindChart = (name) => {
  const chart = CHARTS[name];
  const Chart = (props) => {
    const [ref, width] = useChartWidth(props.width);
    const element = toReact(chart(width ? { ...props, width } : props));
    return name === 'Sparkline' ? element : cloneElement(element, { ref });
  };
  Chart.displayName = `Stack${name}`;
  return Chart;
};

export const LineChart = bindChart('LineChart');
export const AreaChart = bindChart('AreaChart');
export const BarChart = bindChart('BarChart');
export const StackedBarChart = bindChart('StackedBarChart');
export const DonutChart = bindChart('DonutChart');
export const Sparkline = bindChart('Sparkline');

/// Opens the rendered <dialog> as a modal while `open` is true. If the browser
/// closes it by itself while it should be open (a repeated Esc), a busy
/// dialog is shown again and any other calls `onDismiss`, so the product's
/// `open` never disagrees with the screen. The browser returns focus to the
/// element that had it when the dialog closes.
function useModal(open, onDismiss, busy) {
  const ref = useRef(null);
  const latest = useRef({ open, onDismiss, busy });
  latest.current = { open, onDismiss, busy };
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    const closed = () => {
      const now = latest.current;
      if (!now.open) return;
      if (now.busy) dialog.showModal();
      else if (now.onDismiss) now.onDismiss();
    };
    dialog.addEventListener('close', closed);
    return () => dialog.removeEventListener('close', closed);
  }, []);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  return ref;
}

/// A modal dialog: the shared Dialog structure, shown while `open` is true.
/// Esc calls `onClose`; the product decides whether to set `open` to false.
export function Dialog(props) {
  const ref = useModal(Boolean(props.open), props.onClose, !props.onClose);
  return cloneElement(toReact(COMPONENTS.Dialog(props)), { ref });
}
Dialog.displayName = 'StackDialog';

/// ConfirmAction as a modal shown while `open` is true. It keeps the typed
/// confirmation text itself unless the product passes `typed`. While `busy`,
/// Esc does nothing and the dialog stays open.
export function ConfirmAction(props) {
  const ref = useModal(Boolean(props.open), props.onCancel, Boolean(props.busy));
  const [typed, setTyped] = useState('');
  useEffect(() => { if (!props.open) setTyped(''); }, [props.open]);
  const controlled = props.typed !== undefined;
  return cloneElement(toReact(COMPONENTS.ConfirmAction({
    ...props,
    typed: controlled ? props.typed : typed,
    onTypedChange: controlled ? props.onTypedChange : setTyped,
  })), { ref });
}
ConfirmAction.displayName = 'StackConfirmAction';
/// The state the Shell leaves to its product, kept for a product that does not
/// want to: the narrow drawer, the wide sidebar (remembered across visits unless
/// `remember: false`) and expanded navigation groups. Spread it into Shell:
///   const shell = useShellState();  <Shell {...shell} product={…} navigation={…} />
/// The stored preference is read after mount, so server and client render alike.
export function useShellState(options) {
  const remember = !(options && options.remember === false);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(Boolean(options && options.defaultSidebarCollapsed));
  const [groups, setGroups] = useState({});
  useEffect(() => {
    if (!remember) return;
    const stored = readSidebarPreference();
    if (stored !== null) setCollapsed(stored);
  }, [remember]);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const wide = window.matchMedia('(min-width: 768px)');
    const onWide = () => { if (wide.matches) setOpen(false); };
    wide.addEventListener('change', onWide);
    return () => wide.removeEventListener('change', onWide);
  }, []);
  return {
    narrowNavigation: 'menu',
    navigationOpen: open,
    onNavigationToggle: (value) => setOpen(Boolean(value)),
    sidebarCollapsed: collapsed,
    onSidebarToggle: (value) => { setCollapsed(Boolean(value)); if (remember) storeSidebarPreference(Boolean(value)); },
    expandedGroups: groups,
    onGroupToggle: (id, expanded) => setGroups((prev) => ({ ...prev, [id]: Boolean(expanded) })),
  };
}

export {
  readThemePreference, storeThemePreference, applyThemePreference, initThemePreference, setThemePreference,
  THEME_PREFERENCES, THEME_STORAGE_KEY, THEME_INIT_SCRIPT,
  readSidebarPreference, storeSidebarPreference, SIDEBAR_STORAGE_KEY,
} from '@stack-ui/core/theme';
export { PORTFOLIO, portfolioProduct } from '@stack-ui/core/brand';
export { ICON_NAMES } from '@stack-ui/core/view';

export { resolve, verification, verificationOf, freshnessOf, capability, humanize, TONES, GLYPHS } from '@stack-ui/core/states';
export { focusMain, openDialog, confirmAction, formDialog, mountChart, mountShell } from '@stack-ui/core/dom';
export { formatChartValue, niceTicks, CHART_PALETTE_SIZE } from '@stack-ui/core/charts';
