#!/usr/bin/env node
// Boundry design-foundation conformance (docs/release.md "Conformance").
// Run by every Boundry site and product build so a build that drifts from
// the design system fails. Zero dependencies.
//
//   node conformance.mjs --product <id>|--company|--independent <id>
//        --html <file|dir>...         built pages to check (dirs are searched for *.html)
//        [--css <file|dir>...]        the product's OWN stylesheets (not the vendored ones)
//        [--source <file|dir>...]     the product's OWN application source (0.11.0): js, jsx, ts,
//                                     tsx, mjs, cjs, vue, svelte, astro and html files
//        [--exceptions <file.json>]   registered exceptions (0.11.0, contract §10.1)
//        [--require-header-family]    product sites: the header carries "A Boundry product"
//        [--app]                      applications: require the app shell (Shell, or a frame
//                                     marked data-stack-shell) instead of SiteHeader/SiteFooter,
//                                     and check foundation use (0.11.0): no local status badges,
//                                     tables, dialogs, tabs, navigation, theme or colours
//        [--tokens <tokens.css>]      defaults to the vendored copy next to this file
//
// --independent <id> (with --app) checks an application built on the foundation that is not a
// Boundry portfolio product (docs/decisions.md D45). The same foundation-use rules apply, with
// --<id>-* as its token prefix; it carries no data-stack-product and must not carry the
// "A Boundry product" link, which would claim a membership it does not have.
//
// Element checks (theme control, footer, header, app shell) read the page's markup only:
// text inside <script>, <style>, <template> and comments is not markup, so an inlined
// stack-ui-core.js or theme script cannot satisfy them. A client-rendered app passes a
// snapshot of its rendered document (docs/design-system-contract.md §10).
//
// Every violation has a rule id. A violation fails unless an entry of --exceptions names
// its rule and path, with a reason and what retires it; an entry that matches nothing
// fails too, so an exception cannot outlive its violation.
//
// Exit 0 when every check passes; 1 with a list of failures otherwise; 2 on bad usage.

import { readFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/// Every rule a violation (and so an exception) can name.
export const RULES = Object.freeze({
  // Pages (both modes)
  'theme-script': 'the shared pre-paint theme script',
  'theme-control': 'the shared theme control',
  'product-id': 'data-stack-product on the page',
  // Sites
  'site-footer': 'the shared SiteFooter and the Boundry family links',
  'header-family': '"A Boundry product" in the site header',
  // Applications
  'app-shell': 'the app shell (Shell, or a frame marked data-stack-shell)',
  'main-landmark': 'a <main> landmark',
  'family-link': 'the "A Boundry product" link to boundry.company',
  'family-claim': 'an independent application claiming to be a Boundry product',
  // Product CSS (both modes)
  'token-redefinition': 'redefining a --stack-* token',
  'restyled-semantics': 'restyling shared state, evidence or action classes',
  // Foundation use (0.11.0: --app pages and CSS, and --source in any mode)
  'restyled-component': 'restyling another shared .stack-* component class',
  'local-token': 'a custom property that is not --<product>-*',
  'palette-reference': 'referencing the internal --stack-palette-* layer',
  'literal-colour': 'a hard-coded colour outside a --<product>-* token',
  'local-status-badge': 'a local status badge or status-to-colour map instead of StatusIndicator',
  'direct-tone': 'StatusIndicator given an explicit tone instead of a mapped field',
  'local-table': 'a local table instead of DataTable',
  'local-dialog': 'a local dialog or modal instead of Dialog or ConfirmAction',
  'local-tabs': 'local tabs instead of Tabs',
  'local-navigation': 'local navigation (sidebar, nav bar, breadcrumbs, pager) outside the Shell',
  'tab-navigation': 'tabs used as product navigation outside <main>',
  'local-theme': 'a local theme switch, theme attribute, theme storage or OS theme rule',
  'local-component': 'a local copy of another shared component (button, alert, loader, empty state, page header, timeline)',
  'browser-dialog': 'confirm() or prompt() instead of ConfirmAction or a form dialog',
});

function parseArgs(argv) {
  const args = { html: [], css: [], source: [], product: null, company: false, independent: false, headerFamily: false, app: false, tokens: null, exceptions: null };
  let list = null;
  for (const arg of argv) {
    if (arg === '--html') list = args.html;
    else if (arg === '--css') list = args.css;
    else if (arg === '--source') list = args.source;
    else if (arg === '--company') { args.company = true; list = null; }
    else if (arg === '--require-header-family') { args.headerFamily = true; list = null; }
    else if (arg === '--app') { args.app = true; list = null; }
    else if (arg === '--product' || arg === '--independent' || arg === '--tokens' || arg === '--exceptions') list = arg;
    else if (list === '--product') { args.product = arg; list = null; }
    else if (list === '--independent') { args.product = arg; args.independent = true; list = null; }
    else if (list === '--tokens') { args.tokens = arg; list = null; }
    else if (list === '--exceptions') { args.exceptions = arg; list = null; }
    else if (Array.isArray(list)) list.push(arg);
    else throw new Error(`unexpected argument ${arg}`);
  }
  return args;
}

const files = (paths, extensions) => paths.flatMap((path) => {
  if (!existsSync(path)) throw new Error(`not found: ${path}`);
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).flatMap((name) => (name === 'node_modules' || name === 'vendor' ? [] : files([join(path, name)], extensions)))
    .filter((file) => [].concat(extensions).some((extension) => file.endsWith(extension)));
});

const firstExisting = (candidates) => candidates.find((path) => existsSync(path)) || null;

// What a browser renders as elements: no comments, and no script, style or template
// contents (an inlined foundation build names every attribute it can render).
const markupOf = (html) => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');

// Start tags with their attributes, tokenized so an attribute name inside another
// attribute's value (title="data-stack-theme-control") is not mistaken for one.
const ATTRIBUTE = /([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const START_TAG = /<([a-zA-Z][\w:-]*)((?:\s+[^\s"'=<>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g;
function startTags(markup) {
  const tags = [];
  for (const match of markup.matchAll(START_TAG)) {
    const attrs = {};
    for (const attr of match[2].matchAll(ATTRIBUTE)) attrs[attr[1].toLowerCase()] = attr[2] ?? attr[3] ?? attr[4] ?? '';
    tags.push({ name: match[1].toLowerCase(), attrs, index: match.index, end: match.index + match[0].length });
  }
  return tags;
}
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const hasClass = (tag, name) => (tag.attrs.class || '').split(/\s+/).includes(name);
const classTokens = (value) => String(value || '').split(/\s+/).filter(Boolean);
const isShared = (tag) => classTokens(tag.attrs.class).some((token) => token.startsWith('stack-'));

// The theme control is a form control (ThemeSwitch's and Shell's <select>, or a
// product's own buttons, inputs or radio group) carrying data-stack-theme-control.
const CONTROL_TAGS = new Set(['select', 'input', 'button', 'fieldset']);
const isThemeControl = (tag) => has(tag.attrs, 'data-stack-theme-control')
  && (CONTROL_TAGS.has(tag.name) || tag.attrs.role === 'radiogroup');

// An app's family link: an <a> to the company whose visible text says "A Boundry product".
function familyLinks(markup, tags, company) {
  return tags.filter((tag) => tag.name === 'a' && (tag.attrs.href || '').replace(/\/$/, '') === company).filter((tag) => {
    const close = markup.indexOf('</a', tag.end);
    const text = markup.slice(tag.end, close < 0 ? undefined : close).replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\s+/g, ' ');
    return /\bA Boundry product\b/.test(text);
  });
}

// ---- Foundation-use vocabulary (0.11.0) ----------------------------------------------

// A product's own class names that recreate a shared component. Words are matched whole,
// between hyphens or underscores (`eve-status-pill` → status), and never on stack-* classes.
// The first matching rule names the violation.
const CLASS_RULES = [
  ['local-status-badge', ['badge', 'badges', 'pill', 'pills', 'lozenge', 'status']],
  ['local-table', ['table', 'datatable', 'tbl']],
  ['local-dialog', ['dialog', 'modal', 'popup', 'lightbox', 'overlay']],
  ['local-tabs', ['tab', 'tabs', 'tabbar', 'tablist']],
  ['local-navigation', ['sidebar', 'sidenav', 'navbar', 'topnav', 'nav', 'navigation', 'breadcrumb', 'breadcrumbs', 'pagination', 'pager']],
  ['local-theme', ['theme', 'darkmode', 'scheme']],
  ['local-component', ['btn', 'button', 'alert', 'toast', 'spinner', 'loader', 'skeleton', 'empty', 'timeline']],
];
function classRule(token) {
  if (token.startsWith('stack-') || token.includes('${') || token.includes('{')) return null;
  const words = token.toLowerCase().split(/[-_]+/).filter(Boolean);
  for (const [rule, names] of CLASS_RULES) if (words.some((word) => names.includes(word))) return rule;
  return null;
}

// Hard-coded colours in a value: hex, colour functions and common colour names. Custom
// property references and strings are removed first.
const NAMED_COLOURS = 'black|white|red|green|blue|yellow|orange|purple|pink|gr[ae]y|brown|cyan|magenta|navy|teal|maroon|olive|lime|silver|gold|indigo|violet|crimson|coral|salmon|tomato|tan|beige|khaki';
const COLOUR = new RegExp(`(#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|light-dark)\\(|\\b(?:${NAMED_COLOURS})\\b)`, 'i');
const colourIn = (value) => {
  const bare = String(value).replace(/var\([^)]*\)/g, '').replace(/url\([^)]*\)/g, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '');
  const match = bare.match(COLOUR);
  return match ? match[1] : null;
};

// Words products use for states, and words they colour them with: a map between the two
// is a local status vocabulary (an object literal with two or more such pairs).
const STATUS_WORDS = new Set(('succeeded success failed failure error pending active inactive revoked ok running completed complete '
  + 'healthy unhealthy degraded approved denied used withdrawn expired invalidated unknown conflict refused dispatched proposed '
  + 'accepted disputed archived superseded rejected retracted queued waiting cancelled canceled ready stopped allow deny '
  + 'authorized unavailable available disabled enabled draft live stale warning critical idle done open closed').split(' '));
const TONE_WORDS = new Set(['positive', 'progress', 'attention', 'critical', 'neutral', 'unknown']);
const COLOUR_WORDS = new Set(('ok good bad warn warning danger success error info muted green red amber yellow orange gray grey blue '
  + 'teal purple').split(' '));

// ---- Source text (comments blanked, positions kept) ---------------------------------

/// JavaScript-family source with comments replaced by spaces (newlines kept), so rules
/// never match commented-out code and line numbers stay right. Strings are kept: markup in
/// template strings is real markup for string-rendered pages.
function withoutComments(text) {
  let out = '';
  let i = 0;
  let quote = null;
  const depth = [];
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (quote) {
      out += c;
      if (c === '\\') { out += next ?? ''; i += 2; continue; }
      if (quote === '`' && c === '$' && next === '{') { out += '{'; depth.push(quote); quote = null; i += 2; continue; }
      if (c === quote) quote = null;
      i += 1;
      continue;
    }
    if (c === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') { out += ' '; i += 1; }
      continue;
    }
    if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (c === '<' && text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      const stop = end < 0 ? text.length : end + 3;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{' && depth.length) depth.push(null);
    else if (c === '}' && depth.length) { const back = depth.pop(); if (back) quote = back; }
    out += c;
    i += 1;
  }
  return out;
}
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

// CSS rules with their selectors, declarations and enclosing at-rules. Comments are blanked.
function cssRules(css) {
  const rules = [];
  const stack = [];
  let start = 0;
  for (let i = 0; i < css.length; i += 1) {
    const c = css[i];
    if (c === '{') {
      const prelude = css.slice(start, i).trim();
      stack.push({ prelude, at: prelude.startsWith('@'), open: i, line: lineAt(css, start + css.slice(start, i).search(/\S|$/)) });
      start = i + 1;
    } else if (c === '}') {
      const block = stack.pop();
      if (block && !block.at) {
        const body = css.slice(block.open + 1, i);
        // Declarations of this rule only (nested blocks removed).
        const own = body.replace(/\{[^{}]*\}/g, '');
        const declarations = [];
        let offset = block.open + 1;
        for (const part of own.split(';')) {
          const colon = part.indexOf(':');
          if (colon > 0) {
            const prop = part.slice(0, colon).trim();
            if (/^[-a-zA-Z]+$/.test(prop)) declarations.push({ prop, value: part.slice(colon + 1).trim(), line: lineAt(css, offset + part.search(/\S|$/)) });
          }
          offset += part.length + 1;
        }
        rules.push({ selector: block.prelude, declarations, line: block.line, within: stack.filter((s) => s.at).map((s) => s.prelude) });
      }
      start = i + 1;
    } else if (c === ';' && !stack.some((s) => !s.at)) {
      start = i + 1;
    }
  }
  return rules;
}
const selectorClasses = (selector) => [...selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
const SEMANTIC = /\.stack-(status|verification|freshness|evidence|alert|error|unavailable|button)\b/;

// ---- Exceptions ---------------------------------------------------------------------

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?|\*|\?/g, (m) => (m.startsWith('**') ? '(?:.*/)?' + (m === '**' ? '.*' : '') : m === '*' ? '[^/]*' : '[^/]'));
  return new RegExp(`^${escaped}$`);
}

function loadExceptions(file, problems) {
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { problems.push(`${file}: cannot read the exceptions file (${error.message})`); return []; }
  const list = Array.isArray(data) ? data : data && Array.isArray(data.exceptions) ? data.exceptions : null;
  if (!list) { problems.push(`${file}: expected { "exceptions": [ … ] }`); return []; }
  const seen = new Set();
  const valid = [];
  list.forEach((entry, index) => {
    const name = entry && typeof entry.id === 'string' && entry.id.trim() ? entry.id : `entry ${index + 1}`;
    const missing = ['id', 'rule', 'path', 'reason', 'retiredBy'].filter((key) => !entry || typeof entry[key] !== 'string' || !entry[key].trim());
    if (missing.length) { problems.push(`${file}: exception ${name} needs ${missing.join(', ')} (every exception says why, and what retires it)`); return; }
    if (seen.has(entry.id)) { problems.push(`${file}: exception id ${entry.id} is used twice`); return; }
    seen.add(entry.id);
    if (!has(RULES, entry.rule)) { problems.push(`${file}: exception ${entry.id} names an unknown rule "${entry.rule}" (rules: ${Object.keys(RULES).join(', ')})`); return; }
    valid.push({ ...entry, pattern: globToRegExp(entry.path.replace(/\\/g, '/').replace(/^\.\//, '')) });
  });
  return valid;
}

// ---- The check ----------------------------------------------------------------------

/// Checks built pages, product stylesheets and product source. Returns every violation
/// with its rule, which exceptions covered, and the failures that remain.
export async function conformanceReport(options) {
  const violations = [];
  const argumentFailures = [];
  const cwd = options.cwd || process.cwd();
  // Paths are relative to `cwd` (the product's directory) when it is given.
  const input = (paths) => (paths || []).map((path) => (options.cwd ? resolve(options.cwd, path) : path));
  const rel = (file) => relative(cwd, resolve(cwd, file)).split(sep).join('/');
  // `legacy` messages keep their 0.10.0 wording; foundation-use messages carry the rule and line.
  const fail = (rule, file, what, line) => violations.push({
    rule, file, path: rel(file), line: line ?? null,
    message: line === undefined ? `${file}: ${what}` : `${file}${line ? `:${line}` : ''}: [${rule}] ${what}`,
  });
  // The vendored modules sit beside this file in every distribution:
  // package layout (core/bin → core/src) or static release (root → esm/).
  const modules = firstExisting([join(here, '../src'), join(here, 'esm')]);
  if (!modules) throw new Error('conformance: cannot find the design-foundation modules next to this script');
  const { PORTFOLIO } = await import(pathToFileURL(join(modules, 'brand.js')).href);
  const { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } = await import(pathToFileURL(join(modules, 'theme.js')).href);
  const tokensPath = options.tokens || firstExisting([join(here, '../../tokens/css/tokens.css'), join(here, 'tokens.css')]);
  const done = (failures) => ({ failures, display: failures, violations, excepted: [], exceptions: [] });

  const inPortfolio = PORTFOLIO.products.some((p) => p.id === options.product);
  if (options.independent) {
    if (options.company) return done(['arguments: --independent names an application outside the portfolio; it cannot be the company site']);
    if (!options.app) return done(['arguments: --independent is for applications (--app); a website outside the portfolio has no Boundry footer to check']);
    if (inPortfolio) return done([`arguments: ${options.product} is a Boundry portfolio product: check it with --product ${options.product}`]);
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(options.product || '') || /^stack(-|$)/.test(options.product)) {
      return done([`arguments: --independent needs a lower-case id (letters, digits, single hyphens), not "stack": it is the token prefix --<id>-*`]);
    }
  } else if (!options.company && !inPortfolio) {
    return done([`arguments: --product must be a Boundry portfolio id (${PORTFOLIO.products.map((p) => p.id).join(', ')}), --independent <id> for an application outside the portfolio, or --company`]);
  }
  if (options.company && options.app) {
    return done(['arguments: --app is for a product application; the company site has no app mode']);
  }
  const pages = files(input(options.html), '.html');
  if (!pages.length) argumentFailures.push('arguments: no built HTML pages found');
  const company = PORTFOLIO.company.href.replace(/\/$/, '');
  const linksCompany = (tags) => tags.some((tag) => tag.name === 'a' && (tag.attrs.href || '').replace(/\/$/, '') === company);
  const foundationUse = Boolean(options.app);

  for (const page of pages) {
    // React's server renderer separates adjacent text nodes with <!-- --> markers
    // ("A <!-- -->Boundry<!-- --> product"); comments never carry content, so drop them.
    const html = readFileSync(page, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const markup = markupOf(html);
    const tags = startTags(markup);
    const where = page;
    // React escapes nothing in a script's __html, so the shared script text appears verbatim.
    if (!html.includes(THEME_INIT_SCRIPT)) fail('theme-script', where, 'missing the shared pre-paint theme script (THEME_INIT_SCRIPT)');
    if (!tags.some(isThemeControl)) {
      fail('theme-control', where, options.app
        ? 'missing the shared theme control: render Shell with theme: { preference, onChange } (or ThemeSwitch), so the markup has a control carrying data-stack-theme-control; an inlined script does not count'
        : 'missing the shared theme control (ThemeSwitch or Shell theme): sites must offer System, Light and Dark; the markup needs a control carrying data-stack-theme-control, and an inlined script does not count');
    }
    if (!options.company && !options.independent && !tags.some((tag) => tag.attrs['data-stack-product'] === options.product)) {
      fail('product-id', where, `the page does not declare data-stack-product="${options.product}"`);
    }

    if (options.app) {
      // An application renders in the shared Shell, or in its own frame that carries
      // the same parts and says so with data-stack-shell (contract §10).
      if (!tags.some((tag) => hasClass(tag, 'stack-shell') || has(tag.attrs, 'data-stack-shell'))) {
        fail('app-shell', where, 'missing the app shell: render Shell({ product: { id } }), or mark the product\'s own frame with data-stack-shell');
      }
      if (!tags.some((tag) => tag.name === 'main' || tag.attrs.role === 'main')) fail('main-landmark', where, 'the app shell has no <main> landmark');
      if (options.independent) {
        if (familyLinks(markup, tags, company).length) {
          fail('family-claim', where, `${options.product} is not a Boundry portfolio product, but the page carries "A Boundry product" linking to ${company}`);
        }
      } else if (!familyLinks(markup, tags, company).length) {
        fail('family-link', where, `the app shell does not carry "A Boundry product" linking to ${company} (Shell({ product: { id } }) adds it; family: false removes it)`);
      }
      checkRenderedUse(where, markup, tags, fail);
      continue;
    }

    const hasFooter = tags.some((tag) => hasClass(tag, 'stack-site-footer'));
    if (!hasFooter) {
      // One cause, one message: without the shared footer the family links below are missing too.
      fail('site-footer', where, 'missing the shared SiteFooter (the Boundry family footer): render SiteFooter({ product: { id } })');
    } else {
      if (!linksCompany(tags)) fail('site-footer', where, `no link to ${company}`);
      const missing = PORTFOLIO.products.filter((product) => !tags.some((tag) => tag.name === 'a' && tag.attrs.href === product.href));
      if (missing.length) fail('site-footer', where, `the Boundry family footer does not link to ${missing.map((p) => `${p.name} (${p.href})`).join(', ')}: the vendored foundation may be out of date`);
    }
    if (!options.company) {
      if (hasFooter && !markup.includes('is a <a href="https://boundry.company">Boundry product</a>')) fail('site-footer', where, 'the footer does not state that the product is a Boundry product (pass product: { id } to SiteFooter)');
      if (options.headerFamily && !/<header[\s\S]*?A Boundry product[\s\S]*?<\/header>/.test(markup)) fail('header-family', where, 'the header does not carry "A Boundry product"');
    }
  }

  // Product stylesheets may not redefine foundation tokens or restyle shared semantics.
  const canonical = tokensPath ? readFileSync(tokensPath, 'utf8') : null;
  if (!canonical) argumentFailures.push('arguments: cannot find the vendored tokens.css (pass --tokens)');
  for (const sheet of files(input(options.css), '.css')) {
    const raw = readFileSync(sheet, 'utf8');
    const css = raw.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
    for (const match of css.matchAll(/(--stack-[a-z0-9-]+)\s*:/g)) {
      fail('token-redefinition', sheet, `redefines ${match[1]}: foundation tokens belong to the design system (contract §3.6); use a --<product>-* token`);
    }
    for (const match of css.matchAll(/([^{}]+)\{/g)) {
      const selector = match[1].trim();
      if (SEMANTIC.test(selector)) {
        fail('restyled-semantics', sheet, `restyles shared semantics (${selector.slice(0, 80)}): states, evidence and actions look the same in every product`);
      }
    }
    if (foundationUse) checkStylesheet(sheet, css, options.product, fail);
  }

  for (const file of files(input(options.source), SOURCE_EXTENSIONS)) {
    if (file.endsWith('.d.ts')) continue;
    checkSource(file, withoutComments(readFileSync(file, 'utf8')), THEME_STORAGE_KEY, fail);
  }

  // Registered exceptions: each covers violations of its rule at its path, and must cover one.
  const problems = [];
  const exceptions = options.exceptions ? loadExceptions(input([options.exceptions])[0], problems) : [];
  const excepted = [];
  const open = [];
  for (const violation of violations) {
    const entry = exceptions.find((e) => e.rule === violation.rule && e.pattern.test(violation.path));
    if (entry) { excepted.push({ ...violation, exception: entry.id }); entry.used = true; } else open.push(violation);
  }
  for (const entry of exceptions) {
    if (!entry.used) problems.push(`${options.exceptions}: exception ${entry.id} (${entry.rule} at ${entry.path}) no longer occurs: remove it (its retirement: ${entry.retiredBy})`);
  }
  const unexcepted = open.map((v) => v.message);
  // The command line names every failure's rule, so it can be registered if it must stay.
  const display = [...argumentFailures, ...open.map((v) => (v.message.includes(`[${v.rule}]`) ? v.message : `${v.message} [${v.rule}]`)), ...problems];
  return { failures: [...argumentFailures, ...unexcepted, ...problems], display, violations, excepted, exceptions: exceptions.map(({ pattern, used, ...e }) => e) };
}

/// Checks built pages and product stylesheets; returns a list of failures.
export async function checkConformance(options) {
  return (await conformanceReport(options)).failures;
}

// Rendered application pages: what the user actually gets (app mode).
function checkRenderedUse(where, markup, tags, fail) {
  const mainStart = tags.find((tag) => tag.name === 'main' || tag.attrs.role === 'main');
  const mainEnd = mainStart ? markup.indexOf('</main', mainStart.end) : -1;
  const insideMain = (tag) => mainStart && tag.index >= mainStart.index && (mainEnd < 0 || tag.index < mainEnd);
  const seen = new Set();
  const once = (rule, what) => { if (!seen.has(rule + what)) { seen.add(rule + what); fail(rule, where, what, 0); } };
  const label = (tag) => `<${tag.name}${tag.attrs.class ? ` class="${tag.attrs.class.slice(0, 60)}"` : ''}${tag.attrs.role ? ` role="${tag.attrs.role}"` : ''}>`;
  for (const tag of tags) {
    const shared = isShared(tag);
    const role = tag.attrs.role || '';
    if (tag.name === 'table' && !shared) once('local-table', `${label(tag)}: render lists with DataTable`);
    if ((tag.name === 'dialog' || role === 'dialog' || role === 'alertdialog') && !shared) once('local-dialog', `${label(tag)}: use Dialog, or ConfirmAction for consequential actions`);
    if ((role === 'tablist' || role === 'tab') && !shared) once('local-tabs', `${label(tag)}: use Tabs for sections of one resource`);
    if ((tag.name === 'nav' || tag.name === 'aside' || role === 'navigation') && !shared) once('local-navigation', `${label(tag)}: product navigation belongs in Shell navigation (and context, search, account slots)`);
    if (role === 'tablist' && !insideMain(tag)) once('tab-navigation', `${label(tag)} outside <main>: the product's sections are Shell navigation, not tabs`);
    for (const attr of ['data-theme', 'data-color-scheme', 'data-bs-theme', 'data-mode']) {
      if (has(tag.attrs, attr)) once('local-theme', `${attr} on <${tag.name}>: the theme is data-stack-theme, set by THEME_INIT_SCRIPT and the Shell theme control`);
    }
    if ((CONTROL_TAGS.has(tag.name) || role === 'radiogroup' || role === 'switch') && !has(tag.attrs, 'data-stack-theme-control')
      && /theme|dark|colou?r.?scheme/i.test([tag.attrs.id, tag.attrs.name, tag.attrs['aria-label'], tag.attrs.title].filter(Boolean).join(' '))) {
      once('local-theme', `${label(tag)}: a theme control of the product's own; use the Shell theme select`);
    }
    for (const token of classTokens(tag.attrs.class)) {
      const rule = classRule(token);
      if (rule) once(rule, `class "${token}" on <${tag.name}>: ${RULES[rule]}`);
    }
    const colour = tag.attrs.style && colourIn(tag.attrs.style);
    if (colour) once('literal-colour', `inline style colour ${colour} on <${tag.name}>: use stack-ui components and --stack-*/--<product>-* tokens`);
  }
}

// Product CSS in app mode: tokens, colours, themes and local components.
function checkStylesheet(sheet, css, product, fail) {
  const prefix = `--${product}-`;
  for (const rule of cssRules(css)) {
    const selector = rule.selector;
    if (/^(from|to|\d+%)/.test(selector)) continue; // keyframes
    const stackClasses = selectorClasses(selector).filter((name) => name.startsWith('stack-'));
    if (stackClasses.length && !SEMANTIC.test(selector)) {
      fail('restyled-component', sheet, `${selector.slice(0, 80)} restyles ${stackClasses[0]}: shared components look the same in every product (compose them; style your own --${product}-*/${product}-* extension)`, rule.line);
    }
    for (const name of selectorClasses(selector)) {
      const found = classRule(name);
      if (found) fail(found, sheet, `.${name}: ${RULES[found]}`, rule.line);
    }
    if (/(^|[\s,>+~(])(table|dialog)(?=[\s,.:[>+~)]|$)/.test(selector)) {
      fail(/dialog/.test(selector) ? 'local-dialog' : 'local-table', sheet, `${selector.slice(0, 80)}: styles a local element (DataTable, Dialog and ConfirmAction are styled by core.css)`, rule.line);
    }
    if (/\[data-(theme|color-scheme|bs-theme|mode)\b|(^|[\s,])\.(dark|light)\b|:root\.dark\b/.test(selector)) {
      fail('local-theme', sheet, `${selector.slice(0, 80)}: a theme selector of the product's own; theme by :root[data-stack-theme]`, rule.line);
    }
    if (rule.within.some((at) => /prefers-color-scheme/.test(at)) && !/data-stack-theme/.test(selector)) {
      fail('local-theme', sheet, `${selector.slice(0, 80)} inside @media (prefers-color-scheme) without :root:not([data-stack-theme=…]): ignores the person's theme choice`, rule.line);
    }
    for (const { prop, value, line } of rule.declarations) {
      if (/--stack-palette-/.test(value)) fail('palette-reference', sheet, `${prop}: ${value.slice(0, 60)} references the internal palette layer; use a semantic --stack-* token (contract §3.1)`, line);
      if (prop.startsWith('--') && !prop.startsWith('--stack-') && !prop.startsWith(prefix)) {
        fail('local-token', sheet, `defines ${prop}: product tokens are ${prefix}* (contract §3.6)`, line);
        continue;
      }
      if (prop.startsWith(prefix) || prop.startsWith('--stack-')) continue;
      const colour = colourIn(value);
      if (colour) fail('literal-colour', sheet, `${prop}: ${colour} is a hard-coded colour; use a --stack-* token or define a ${prefix}* token`, line);
    }
  }
}

const SOURCE_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.astro', '.html'];

// Application source: what a snapshot cannot see (code paths not rendered in a test).
function checkSource(file, code, themeKey, fail) {
  const at = (index) => lineAt(code, index);
  // A function of the file's own named confirm or prompt is not the browser's.
  const own = new Set([...code.matchAll(/\b(?:function\s*\*?\s*|(?:const|let|var)\s+)(confirm|prompt)\b/g)].map((m) => m[1]));
  for (const match of code.matchAll(/(?<![\w$.])((?:window|globalThis|self)\s*\.\s*)?(confirm|prompt)\(/g)) {
    if (!match[1] && own.has(match[2])) continue;
    if (/function\s+$/.test(code.slice(Math.max(0, match.index - 12), match.index))) continue;
    fail('browser-dialog', file, `${match[0].replace(/\s+/g, '')}…): use ConfirmAction (or confirmAction) to confirm, and a Dialog with Form fields (or formDialog) to ask for input`, at(match.index));
  }
  // Class names in class / className attributes and :class bindings.
  for (const match of code.matchAll(/\b(?:class|className|:class)\s*=\s*(["'`{])/g)) {
    const start = match.index + match[0].length - 1;
    const text = attributeValue(code, start);
    const tokens = new Set(text.split(/[^\w-]+/).filter((t) => /^[a-zA-Z][\w-]*$/.test(t)));
    for (const token of tokens) {
      const rule = classRule(token);
      if (rule && looksLikeClass(text, token)) fail(rule, file, `class "${token}": ${RULES[rule]}`, at(match.index));
    }
  }
  // A role passed to the shared Dialog or ConfirmAction (Dialog's role="alertdialog") is the shared component's
  // own prop, not a local dialog: the role attributes inside those elements' opening tags are not reported.
  const sharedRole = new Set();
  for (const match of code.matchAll(/<(?:Dialog|ConfirmAction)\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*?\brole\s*=/g)) {
    sharedRole.add(match.index + match[0].search(/\brole\s*=$/));
  }
  for (const [pattern, rule, what] of [
    [/<table\b/g, 'local-table', '<table>: render lists with DataTable'],
    [/<dialog\b/g, 'local-dialog', '<dialog>: use Dialog, or ConfirmAction'],
    [/(?<!\[)\brole\s*=\s*\{?\s*["'](?:dialog|alertdialog)["']/g, 'local-dialog', 'role="dialog": use Dialog, or ConfirmAction'],
    [/(?<!\[)\brole\s*=\s*\{?\s*["']tab(?:list)?["']/g, 'local-tabs', 'role="tab(list)": use Tabs (sections of one resource) or Shell navigation'],
    [/<(?:nav|aside)\b/g, 'local-navigation', '<nav>/<aside>: product navigation belongs in Shell navigation'],
  ]) {
    for (const match of code.matchAll(pattern)) if (!sharedRole.has(match.index)) fail(rule, file, what, at(match.index));
  }
  // Theme of the product's own: storage keys, attributes, classes, OS queries.
  for (const match of code.matchAll(/\b(?:localStorage|sessionStorage)\s*\.\s*(?:getItem|setItem|removeItem)\s*\(\s*(["'`])([^"'`]*)\1/g)) {
    if (/theme|dark|scheme/i.test(match[2]) && match[2] !== themeKey) fail('local-theme', file, `stores the theme under "${match[2]}": the shared preference is ${themeKey} (readThemePreference / setThemePreference)`, at(match.index));
  }
  for (const [pattern, what] of [
    [/\bsetAttribute\s*\(\s*["']data-(?:theme|color-scheme|bs-theme)["']/g, 'sets a theme attribute of its own: the theme is data-stack-theme (setThemePreference)'],
    [/\bdataset\s*\.\s*(?:theme|colorScheme|bsTheme)\s*=/g, 'sets a theme attribute of its own: the theme is data-stack-theme (setThemePreference)'],
    [/\bdata-(?:theme|color-scheme|bs-theme)\s*=/g, 'renders a theme attribute of its own: the theme is data-stack-theme'],
    [/\bclassList\s*\.\s*(?:add|toggle|remove)\s*\(\s*["'](?:dark|light|theme-[\w-]+)["']/g, 'toggles a theme class: the theme is data-stack-theme (setThemePreference)'],
    [/\bmatchMedia\s*\(\s*["'`]\s*\(\s*prefers-color-scheme/g, 'reads the OS theme itself: THEME_INIT_SCRIPT and the Shell theme control own the theme'],
  ]) {
    for (const match of code.matchAll(pattern)) fail('local-theme', file, what, at(match.index));
  }
  // StatusIndicator with an explicit tone: the field mapping belongs in stack-ui (contract §6.3).
  for (const pattern of [
    /<StatusIndicator\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*?\btone\s*=/g,
    /\bStatusIndicator\s*\(\s*\{[^{}]*?\btone\s*:/g,
    /\b(?:createElement|h|jsxs?|jsxDEV)\s*\(\s*StatusIndicator\s*,\s*\{[^{}]*?\btone\s*:/g,
  ]) {
    for (const match of code.matchAll(pattern)) fail('direct-tone', file, 'StatusIndicator with an explicit tone: pass field and value, mapped in @stack-ui/core states (add the field to stack-ui)', at(match.index));
  }
  // A status vocabulary of its own: { succeeded: 'ok', failed: 'bad' } or { succeeded: ['positive', …] }.
  for (const match of code.matchAll(/\{([^{}]{0,1200})\}/g)) {
    let colours = 0;
    let tones = 0;
    for (const pair of match[1].matchAll(/(?:^|[,{\s])(["']?)([a-z_]+)\1\s*:\s*\[?\s*(["'`])([^"'`]{1,40})\3/gi)) {
      if (!STATUS_WORDS.has(pair[2].toLowerCase())) continue;
      const value = pair[4].trim().toLowerCase();
      if (TONE_WORDS.has(value)) tones += 1;
      else if (COLOUR_WORDS.has(value) || /^#[0-9a-f]{3,8}$/.test(value) || value.split(/\s+/).some((w) => COLOUR_WORDS.has(w) || classRule(w) === 'local-status-badge')) colours += 1;
    }
    if (colours >= 2) fail('local-status-badge', file, 'a status-to-colour map of its own: render states with StatusIndicator and a mapped field', at(match.index));
    else if (tones >= 2) fail('direct-tone', file, 'a status-to-tone map of its own: the field mapping belongs in @stack-ui/core states (add the field to stack-ui)', at(match.index));
  }
  // Inline colours: style="color: #c00" or style={{ background: 'red' }}.
  for (const match of code.matchAll(/\bstyle\s*=\s*(?:\{\{([^{}]*)\}\}|"([^"]*)"|'([^']*)')/g)) {
    const colour = colourIn((match[1] ?? match[2] ?? match[3] ?? '').replace(/["'`]/g, ' '));
    if (colour) fail('literal-colour', file, `inline style colour ${colour}: use stack-ui components and tokens`, at(match.index));
  }
}

// The text of an attribute value starting at a quote or brace (balanced, bounded).
function attributeValue(code, start) {
  const open = code[start];
  if (open !== '{') {
    const end = code.indexOf(open, start + 1);
    return code.slice(start + 1, end < 0 ? start + 200 : Math.min(end, start + 400));
  }
  let depth = 0;
  for (let i = start; i < Math.min(code.length, start + 600); i += 1) {
    if (code[i] === '{') depth += 1;
    else if (code[i] === '}') { depth -= 1; if (depth === 0) return code.slice(start + 1, i); }
  }
  return code.slice(start + 1, start + 600);
}
// Inside a {…} expression only string contents are class names (not identifiers such as `status`).
function looksLikeClass(text, token) {
  if (!/[{}()?:]|\$\{/.test(text) && !/[=;]/.test(text)) return true;
  return [...text.matchAll(/(["'`])((?:(?!\1).)*)\1/g)].some((m) => m[2].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/).includes(token));
}

// Run as a command — directly, or through the package's bin link (node_modules/.bin is a
// symlink, so compare real paths; comparing the link itself would silently skip every check).
const invokedDirectly = (() => {
  try { return Boolean(process.argv[1]) && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (invokedDirectly) {
  try {
    const report = await conformanceReport(parseArgs(process.argv.slice(2)));
    if (report.failures.length) {
      console.error(`Boundry design-foundation conformance failed (${report.failures.length}):\n  ${report.display.join('\n  ')}`);
      if (report.violations.length > report.excepted.length) {
        console.error('  A violation that must stay for now is registered in --exceptions <file>: { "id", "rule", "path", "reason", "retiredBy" } (docs/release.md).');
      }
      process.exit(1);
    }
    const applied = report.excepted.length ? ` (${report.excepted.length} violation${report.excepted.length === 1 ? '' : 's'} covered by ${new Set(report.excepted.map((v) => v.exception)).size} registered exception${report.exceptions.length === 1 ? '' : 's'})` : '';
    console.log(`Boundry design-foundation conformance: passed${applied}`);
  } catch (error) {
    console.error(`conformance: ${error.message}`);
    process.exit(2);
  }
}
