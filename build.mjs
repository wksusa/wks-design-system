// Builds the WKS design system site and its agent-readable files from two sources:
//   wks-tokens.css (tokens, light and dark) and wks-icons.json (icon role map).
// Usage: node build.mjs <source dir> <out dir>
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const SRC = process.argv[2] || path.join(here, 'tokens');
const OUT = process.argv[3] || path.join(here, 'dist');
const cssSrc = (fs.readFileSync(path.join(SRC, 'wks-tokens.css'), 'utf8'))
  /* The source file's notes about the design tool are for the team, not for the public copy. */
  .replace(' from the Paper file "WKS Design"', '').replace(' Paper cannot store durations or curves, so these live here and on the brand sheet.', '').replace(' Paper cannot store layered shadows, so these live here.', '');
const iconMap = JSON.parse(fs.readFileSync(path.join(SRC, 'wks-icons.json'), 'utf8'));
const generated = (cssSrc.match(/on (\d{4}-\d{2}-\d{2})/) || [])[1] || '';

/* ───────── Parse tokens.css ───────── */
function block(startMarker) {
  const i = cssSrc.indexOf(startMarker);
  const open = cssSrc.indexOf('{', i);
  return cssSrc.slice(open + 1, cssSrc.indexOf('\n}', open));
}
function decls(text) {
  const out = new Map();
  for (const line of text.split('\n')) {
    const found = [...line.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)];
    const note = found.length === 1 ? (line.match(/;\s*\/\*\s*(.*?)\s*\*\//) || [])[1] : undefined;
    for (const m of found) out.set(m[1], { value: m[2].trim(), note });
  }
  return out;
}
const light = decls(block(':root {'));
const dark = decls(block('[data-theme="dark"] {'));
const VERSION = 'v1';

const GROUPS = ['font-weight', 'shadow', 'z', 'color', 'font', 'text', 'leading', 'tracking', 'spacing', 'radius', 'breakpoint', 'container', 'duration', 'ease', 'scale', 'distance', 'icon'];
const groupOf = (name) => GROUPS.find((g) => name === g || name.startsWith(g + '-'));
const keyOf = (name) => name.slice(groupOf(name).length + 1);
const ref = (name) => `{${groupOf(name)}.${keyOf(name)}}`;
const aliasOf = (v) => (v.match(/^var\(--([a-z0-9-]+)\)$/) || [])[1];
function resolve(name, theme) {
  let v = ((theme === 'dark' && dark.get(name)) || light.get(name) || {}).value;
  for (let a = aliasOf(v || ''); a; a = aliasOf(v)) v = ((theme === 'dark' && dark.get(a)) || light.get(a)).value;
  return v;
}
const byGroup = (g) => [...light.keys()].filter((n) => groupOf(n) === g);
const px = (v) => (v.endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v));

/* ───────── Things the CSS export does not carry yet ───────── */
// Text styles come from the .type-* classes in the stylesheet. Only display labels and sample text live here.
const TYPE_LABELS = { display: ['Display'], h1: ['Heading 1'], h2: ['Heading 2'], h3: ['Heading 3'], body: ['Body', 'Body. The default for paragraphs and UI copy.'], 'body-sm': ['Small', 'Small. Dense tables, helper text, metadata.'], caption: ['Caption', 'Caption. Timestamps and fine print.'], overline: ['Overline', 'Overline · section labels'], specialty: ['Specialty', 'Specialty highlight'] };
const TYPE_STYLES = [...cssSrc.matchAll(/\.type-([a-z0-9-]+)\s*\{\s*font:\s*var\(--font-weight-(\w+)\)\s+var\(--text-([a-z0-9-]+)\)\/var\(--leading-[a-z0-9-]+\)\s+var\(--font-(\w+)\);\s*letter-spacing:\s*var\(--tracking-(\w+)\);\s*(text-transform:\s*uppercase;)?\s*\}\s*\/\*\s*(.*?)\s*\*\//g)]
  .map(([, name, weight, size, font, tracking, upper, use]) => ({ name, weight, size, font, tracking, upper: !!upper, use, label: (TYPE_LABELS[name] || [name])[0], sample: (TYPE_LABELS[name] || [])[1] }));
if (!TYPE_STYLES.length) throw new Error('No .type-* classes found in the stylesheet');
const COLOR_ROLES = [
  { token: 'color-brand', name: 'Brand red', rule: 'Logo, brand bands and marketing surfaces. Never on a button, link, checkbox or selected state.' },
  { token: 'color-primary', name: 'Ink', rule: 'Primary actions, checked controls, active tabs and selection.' },
  { token: 'color-danger-solid', name: 'Danger red', rule: 'Red 600 and its tints. Errors, past due and destructive actions only, always with an icon or a word.' },
  { token: 'color-wks-gold-1', name: 'Gold', rule: 'Warning status and non-interactive brand surfaces. Not for actions or avatars.' },
];
const SEMANTIC = [
  ['Surfaces', /^(bg|canvas|surface|secondary|secondary-hover|secondary-active|item-hover|selected-bg|selected-bg-hover|range-bg|avatar-bg|skeleton|inverse|overlay)$/],
  ['Text', /^(foreground|text-.*|brand-text|range-text|inverse-foreground)$/],
  ['Borders and focus', /^(border.*|focus-ring)$/],
  ['Actions', /^(primary.*|progress|switch-.*|spinner-track)$/],
  ['Brand', /^brand(-foreground)?$/],
  ['Danger', /^danger/],
  ['Status', /^(success|warning|neutral-dot)/],
  ['Toast', /^toast/],
];
const COMPONENTS = [
  { id: 'buttons', name: 'Buttons', note: '5 variants · 3 sizes', rules: ['One filled ink action per view.', 'Red on a control always means danger. The filled danger button is for delete dialogs only.', 'Heights are 32, 36 (default) and 44. Radius 4.', 'Pressed scales to 0.96 over 150ms, never when disabled.'],
    tokens: ['color-primary', 'color-primary-hover', 'color-primary-active', 'color-primary-foreground', 'color-secondary', 'color-secondary-hover', 'color-secondary-active', 'color-border-control', 'color-danger', 'color-danger-outline', 'color-danger-solid', 'color-text-disabled', 'spacing-control-sm', 'spacing-control', 'spacing-control-lg', 'radius-sm', 'scale-press', 'duration-fast', 'ease-out'] },
  { id: 'inputs', name: 'Inputs', note: '36px · 16px text', rules: ['Text is 16px so phones do not zoom on focus.', 'Every input has a visible label above it. Placeholder text is an example, never the label.', 'An error replaces the helper text, says how to fix it, and carries an icon.', 'Focus is a 2px ink ring with a 2px gap.'],
    tokens: ['color-border-input', 'color-text-placeholder', 'color-focus-ring', 'color-danger-outline', 'color-danger', 'color-text-muted', 'spacing-control', 'radius-sm', 'text-body', 'text-body-sm', 'text-caption'] },
  { id: 'select', sdk: 'select', name: 'Select', note: 'UI SDK · searchable when the list is long', rules: ['The trigger is a 36px control with the same border and focus ring as an input.', 'The open list is a lifted surface: elevated shadow, radius 6, 32px rows with 2px corners, and a check on the chosen row.', 'Add a search field when the list is long. Matches show in bold, and a search with no results says so.', 'Group a long list under labels, such as stores under their brand.'],
    tokens: ['shadow-elevated', 'color-bg', 'color-item-hover', 'color-border-input', 'color-text-placeholder', 'radius-md', 'radius-xs', 'radius-sm', 'spacing-control', 'spacing-control-sm', 'scale-enter-sm', 'distance-md', 'duration-base', 'duration-fast'] },
  { id: 'datepicker', sdk: 'date-picker', name: 'Date picker', note: 'UI SDK · one date or a range', rules: ['People can type a date or pick one. Both always work.', 'The chosen day is ink. Days inside a range use the range fill. Nothing is red.', 'Today has a ring, not a fill, so it never looks chosen.', 'A range keeps the calendar open until both ends are picked.'],
    tokens: ['shadow-elevated', 'color-primary', 'color-primary-foreground', 'color-range-bg', 'color-range-text', 'color-border-control', 'color-text-disabled', 'radius-md', 'radius-xs', 'spacing-control', 'duration-base', 'duration-fast'] },
  { id: 'selection', name: 'Selection', note: '36px rows', rules: ['Checked controls are ink, not red.', 'The whole 36px row is the target, not just the box.', 'The switch thumb moves with ease-in-out over 150ms.'],
    tokens: ['color-primary', 'color-primary-foreground', 'color-border-control', 'color-switch-off', 'color-switch-thumb', 'radius-sm', 'radius-full', 'ease-in-out', 'duration-fast'] },
  { id: 'tags', name: 'Tags and alerts', note: 'Status always has a word', rules: ['Colour never carries status alone. Every tag has a word, and status tags have a dot.', 'Alerts have a title, one sentence on what happened, and at most one action.', 'Gold is warning. Red is error.'],
    tokens: ['color-success', 'color-success-bg', 'color-success-dot', 'color-warning', 'color-warning-bg', 'color-warning-border', 'color-warning-dot', 'color-danger', 'color-danger-bg', 'color-danger-border', 'color-danger-dot', 'color-inverse', 'color-inverse-foreground', 'radius-xs'] },
  { id: 'tabs', name: 'Tabs', note: 'Underline · segmented', rules: ['Underline tabs switch views of the same data. The segmented control switches a setting.', 'The active tab is ink with a 2px underline. Tab content changes instantly.'],
    tokens: ['color-primary', 'color-text-muted', 'color-border', 'color-secondary', 'radius-md', 'radius-sm', 'spacing-control', 'spacing-control-sm'] },
  { id: 'cards', name: 'Cards', note: 'Radius 6 · padding 16', rules: ['A card has a hairline ring and layered shadow, not a border. A card you can press lifts to the elevated shadow on hover.', 'Selected is a 2px ink ring, never a red border.', 'Money uses tabular numbers. A past due amount is danger red and has the words "Past due" next to it.'],
    tokens: ['shadow-card', 'color-primary', 'color-danger', 'color-text-muted', 'shadow-elevated', 'radius-md', 'spacing-4'] },
  { id: 'table', name: 'Table', note: 'Rows min 40 · long names truncate', rules: ['Rows are at least 40px tall. Numbers align right with tabular figures.', 'To filter a table, put the Table filters bar from patterns.md directly above it. Do not use a row of select fields.', 'Selected rows get the selected background and a checked box. Never mark selection with a coloured bar on the left edge.', 'On a phone the table scrolls sideways inside its own frame. The page never does.'],
    tokens: ['color-surface', 'color-border', 'color-border-subtle', 'color-item-hover', 'color-selected-bg', 'color-selected-bg-hover', 'color-primary', 'text-body-sm', 'text-caption', 'radius-md'] },
  { id: 'dialog', sdk: 'dialog', name: 'Dialog', note: 'UI SDK · max 440 wide · radius 8 · padding 20', rules: ['The title is the question. The confirm button repeats the verb and the object.', 'Cancel takes focus first in a destructive dialog.', 'Enters from 0.98 scale over 350ms. Exits in 150ms.', 'Escape and a press outside close it, and focus returns to the button that opened it.'],
    tokens: ['shadow-elevated', 'z-dialog', 'color-overlay', 'color-bg', 'color-danger-solid', 'color-danger-foreground', 'radius-lg', 'spacing-5', 'scale-enter-lg', 'duration-slow', 'duration-fast', 'ease-out'] },
  { id: 'toast', sdk: 'toast', name: 'Toast', note: 'UI SDK · min 48 tall · dark · bottom right', rules: ['A toast with an action stays until dismissed.', 'A plain confirmation leaves after 5 seconds and pauses on hover or focus.'],
    tokens: ['shadow-elevated', 'z-toast', 'color-toast-bg', 'color-toast-foreground', 'color-toast-muted', 'radius-md', 'distance-md', 'duration-base'] },
  { id: 'menu', sdk: 'menu', name: 'Dropdown menu', note: 'UI SDK · radius 6 · inset 4 · items 2', rules: ['Items are 32px, with a 4px inset so item corners (2) nest inside the menu (6).', 'An ellipsis means the item opens a dialog before anything happens.', 'Destructive items go last, below a divider, in danger red with an icon.', 'Arrow keys move, Enter picks, Escape closes and returns focus to the trigger.'],
    tokens: ['shadow-elevated', 'z-menu', 'color-bg', 'color-item-hover', 'color-danger', 'color-text-disabled', 'radius-md', 'radius-xs', 'spacing-1', 'spacing-control-sm', 'scale-enter-sm', 'distance-md', 'duration-base'] },
  { id: 'popover', sdk: 'popover', name: 'Popover and tooltip', note: 'UI SDK', rules: ['A tooltip names an icon-only control or adds a short hint. It is plain text, because nothing inside it can be reached.', 'Anything with a link or a button goes in a popover instead.', 'A popover is a lifted surface: elevated shadow, radius 6, padding 16.', 'A tooltip uses the inverse colors and caption text.'],
    tokens: ['shadow-elevated', 'color-bg', 'color-text-secondary', 'color-inverse', 'color-inverse-foreground', 'radius-md', 'radius-sm', 'spacing-4', 'text-caption', 'duration-base', 'duration-fast'] },
];
const PATTERNS = [
  { id: 'filters', name: 'Table filters', note: 'Property · operator · value', rules: ['Use this bar directly above any table or list that can be filtered. Do not put a row of labelled select fields above a table: selects are for forms.', 'With no filter set, the bar shows only the Filter button. Each active filter adds one chip, and Clear filters shows once there is at least one.', 'Each part of a chip is its own control: change the property, the operator or the values, or remove it.', 'The property and the operator each open a UI SDK menu. The value uses the component that fits its type: a multi-select with counts for a short fixed list (status, type), a searchable multi-select for a long list (stores, vendors), and the date picker for a date. A menu cannot multi-select, search or pick a date, so never use one for values.', 'A date value stays a field you can type in, with the calendar button beside it, so the date picker rule that typing always works holds inside a chip too.', 'Counts show matches before you pick, so a value with 0 is not a dead end.', 'Put the select, menu or date picker directly inside the chip. components.css styles those wrappers, so their triggers look like chip parts, not 36px fields.'], tokens: ['color-surface', 'color-border-control', 'color-border', 'text-control-sm', 'radius-sm'] },
  { id: 'breadcrumbs', name: 'Breadcrumbs', note: '14px · 28 tall hit area', rules: ['Middle levels fold into a menu on narrow screens.', 'The last crumb is the page, not a link.'], tokens: ['color-text-muted', 'color-foreground', 'text-body-sm', 'icon-size-sm'] },
  { id: 'empty', name: 'Empty state and loading', note: 'Inside the table frame', rules: ['The real header stays put while rows load, so nothing jumps.', 'Show the skeleton only after 300ms, and keep it at least 500ms once shown.', 'An empty state says why it is empty and offers the way out.'], tokens: ['color-skeleton', 'color-secondary', 'color-text-muted', 'radius-md'] },
  { id: 'upload', name: 'File upload', note: 'Uploading · done · error', rules: ['Each file is its own row with its own state.', 'An error row says what was wrong with that file and what to upload instead.'], tokens: ['color-progress', 'color-secondary', 'color-danger-bg', 'color-danger-border', 'color-danger', 'radius-sm'] },
];
const NOT_BUILT = ['Sidebar nav (this site uses it, but it has no demo of its own)'];
/* ───────── Helpers ───────── */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ICON_DIR = path.join(here, 'node_modules/lucide-static/icons');
function lucide(name, size = 16, cls = 'ico') {
  const raw = fs.readFileSync(path.join(ICON_DIR, name + '.svg'), 'utf8');
  const inner = raw.slice(raw.indexOf('>', raw.indexOf('<svg')) + 1, raw.lastIndexOf('</svg>')).replace(/\s+/g, ' ').trim();
  const sw = +(parseFloat(iconMap.rules.rendered_stroke_px) * 24 / size).toFixed(3);
  return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
const icon = (role, size) => { if (!iconMap.icons[role]) throw new Error('No icon role: ' + role); return lucide(iconMap.icons[role], size).replace('<svg ', `<svg data-icon="${role}" `); };
const tok = (name, bare) => `<button type="button" class="tok${bare ? ' tok--bare' : ''}" data-copy="--${name}" aria-label="Copy --${name}">--${name}</button>`;
const hexShort = (v) => v;
function colorVal(name, theme) {
  const hex = resolve(name, theme);
  const raw = ((theme === 'dark' && dark.get(name)) || light.get(name)).value;
  const a = aliasOf(raw);
  return { hex, alias: a ? a.replace(/^color-/, '') : null };
}
const textOn = (hex) => { const n = parseInt(hex.slice(1, 7), 16); const l = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; return l > 0.5 ? '#161616' : '#FFFFFF'; };

/* ───────── tokens.json (DTCG 2025.10) ───────── */
function dtcgColor(v) {
  const h = v.replace('#', '');
  const c = [0, 2, 4].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4));
  const out = { colorSpace: 'srgb', components: c, hex: '#' + h.slice(0, 6).toUpperCase() };
  if (h.length === 8) out.alpha = +(parseInt(h.slice(6), 16) / 255).toFixed(2);
  return out;
}
const toHex = (c) => { if (c[0] === '#') return c; const [r, g, bl, al = 1] = c.match(/[\d.]+/g).map(Number); return '#' + [r, g, bl, Math.round(al * 255)].map((n) => n.toString(16).padStart(2, '0')).join(''); };
const dim = (v) => ({ value: parseFloat(v), unit: v.replace(/^[\d.-]+/, '') });
function dtcgValue(name, v) {
  const a = aliasOf(v);
  if (a) return ref(a);
  switch (groupOf(name)) {
    case 'color': return dtcgColor(v);
    case 'font': return v.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
    case 'font-weight': case 'leading': case 'scale': return parseFloat(v);
    case 'tracking': return parseFloat(v);
    case 'duration': return dim(v);
    case 'z': return parseFloat(v);
    case 'shadow': return v.split(/,(?![^(]*\))/).map((layer) => { const m = layer.trim().match(/^(\S+) (\S+) (\S+)(?: (\S+))? ((?:rgba?\(.*\))|#\w+)$/); const d = (x) => ({ value: parseFloat(x), unit: 'px' }); return { color: dtcgColor(toHex(m[5])), offsetX: d(m[1]), offsetY: d(m[2]), blur: d(m[3]), spread: d(m[4] || '0') }; });
    case 'ease': return v === 'linear' ? [0, 0, 1, 1] : v.match(/[\d.]+/g).map(Number);
    default: return dim(v);
  }
}
const DTCG_TYPE = { color: 'color', font: 'fontFamily', 'font-weight': 'fontWeight', text: 'dimension', leading: 'number', tracking: 'number', spacing: 'dimension', radius: 'dimension', breakpoint: 'dimension', container: 'dimension', duration: 'duration', ease: 'cubicBezier', shadow: 'shadow', z: 'number', scale: 'number', distance: 'dimension', icon: 'dimension' };
const GROUP_DESC = { tracking: 'Letter spacing in em.', leading: 'Unitless line height.', text: 'Font sizes.', spacing: 'Space and control heights.', scale: 'Transform scale for press and enter.', distance: 'Travel distance for motion.', icon: 'Icon sizes and stroke.', shadow: 'Layered elevation. Only these two presets. A surface with a shadow has no border.', z: 'Layer order (z-index).' };
function dtcg(map, includeTypography) {
  const out = { $description: `WKS design tokens. Generated from the design system source (${generated}). A token at group.name is the CSS custom property --group-name. Values may change.` };
  for (const [name, d] of map) {
    const g = groupOf(name);
    out[g] ??= { $type: DTCG_TYPE[g], ...(GROUP_DESC[g] ? { $description: GROUP_DESC[g] } : {}) };
    out[g][keyOf(name)] = { $value: dtcgValue(name, d.value), ...(d.note ? { $description: d.note } : {}) };
  }
  if (includeTypography) {
    out.typography = { $type: 'typography', $description: 'Composite text styles. In CSS these are the .type-* classes in tokens.css.' };
    for (const s of TYPE_STYLES) out.typography[s.name] = { $value: { fontFamily: `{font.${s.font}}`, fontWeight: `{font-weight.${s.weight}}`, fontSize: `{text.${s.size}}`, lineHeight: `{leading.${s.size}}`, letterSpacing: { value: parseFloat(light.get('tracking-' + s.tracking).value), unit: 'em' } }, $description: s.use + (s.upper ? ' Uppercase.' : '') };
  }
  return out;
}
const tokensJson = JSON.stringify(dtcg(light, true), null, 2);
const darkJson = JSON.stringify({ ...dtcg(dark, false), $description: 'Dark theme. Only the tokens that change; apply over tokens.json.' }, null, 2);
const resolverJson = JSON.stringify({ version: '2025.10', description: 'Light is the base set. The theme modifier layers the dark overrides on top.', sets: { base: { sources: [{ $ref: 'tokens.json' }] } }, modifiers: { theme: { contexts: { light: [], dark: [{ $ref: 'tokens.dark.json' }] }, default: 'light' } }, resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/theme' }] }, null, 2);

/* ───────── Markdown pages ───────── */
const mdTable = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const colorNames = byGroup('color').map(keyOf);
const primitives = colorNames.filter((n) => /^(wks-|neutral-\d|red-\d)/.test(n));
const semantic = colorNames.filter((n) => !primitives.includes(n));
const semGroups = SEMANTIC.map(([title, re]) => [title, semantic.filter((n) => re.test(n) && !SEMANTIC.slice(0, SEMANTIC.findIndex((s) => s[0] === title)).some((s) => s[1].test(n)))]);
const leftover = semantic.filter((n) => !semGroups.some(([, list]) => list.includes(n)));
if (leftover.length) semGroups.push(['Other', leftover]);
const cv = (n, theme) => { const c = colorVal('color-' + n, theme); return c.alias ? `${c.hex} (${c.alias})` : c.hex; };

const md = {};
md['color.md'] = `# Color

Light values are the base. Dark overrides the same names, so a component never mentions a theme.

## Rules
${COLOR_ROLES.map((r) => `- **${r.name}** (\`--${r.token}\`, ${resolve(r.token)}). ${r.rule}`).join('\n')}
- Use semantic tokens in components. Primitives are for defining semantic tokens.

## Primitives
${mdTable(['Token', 'Value'], primitives.map((n) => [`\`--color-${n}\``, cv(n)]))}

${semGroups.map(([title, list]) => `## ${title}\n${mdTable(['Token', 'Light', 'Dark'], list.map((n) => [`\`--color-${n}\``, cv(n), cv(n, 'dark')]))}`).join('\n\n')}
`;
const styleLine = (s) => `${px(light.get('text-' + s.size).value)} / ${Math.round(px(light.get('text-' + s.size).value) * parseFloat(light.get('leading-' + s.size).value))}`;
const fontName = (k) => light.get('font-' + k).value.split(',')[0].replace(/"/g, '');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const FONT_BASE = (process.env.SITE_URL || 'https://design.wksusa.app').replace(/\/$/, '') + '/fonts';
const fontsCss = [['Inter', 'inter-latin-wght-normal', '100 900'], ['Montserrat', 'montserrat-latin-wght-normal', '100 900'], ['JetBrains Mono', 'jetbrains-mono-latin-wght-normal', '100 800'], ['Playball', 'playball-latin-400-normal', '400']]
  .map(([fam, file, w]) => `@font-face { font-family: "${fam}"; font-style: normal; font-weight: ${w}; font-display: swap; src: url("${FONT_BASE}/${file}.woff2") format("woff2"); }`).join('\n') + '\n';
const GFONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@300;400;600&family=Playball&family=JetBrains+Mono:wght@400;500&display=swap';
const GFONTS_TAGS = `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="${GFONTS}" rel="stylesheet">`;
const FONT_FILES = ['inter-latin-wght-normal', 'montserrat-latin-wght-normal', 'jetbrains-mono-latin-wght-normal', 'playball-latin-400-normal'];
const FONTS_MD = `## Loading the fonts

The tokens name four families and do not load them. Without this step the page falls back to system fonts.

| Family | Token | Weights used |
| --- | --- | --- |
| ${fontName('primary')} | \`--font-primary\` | 300, 400, 600 |
| ${fontName('ui')} | \`--font-ui\` | 400, 500, 600 |
| ${fontName('specialty')} | \`--font-specialty\` | 400 |
| ${fontName('mono')} | \`--font-mono\` | 400, 500 |

Pick one way:

- **Google Fonts.** The quickest, and the one to use in a Claude artifact: the artifact sandbox allows fonts.googleapis.com and fonts.gstatic.com and blocks font files from every other site, this one included. Put these tags in the head, before the stylesheets:

\`\`\`html
${GFONTS_TAGS}
\`\`\`

- **From this site.** For apps and pages outside the artifact sandbox. Link [fonts.css](/fonts.css) first, or paste its contents into your own CSS. It names the font files by absolute URL and this server allows cross-origin requests, so it works from any site. It does not work inside a Claude artifact.
- **Self-hosted.** No request to another site. Copy fonts.css and the four files it names to your own server and change the URLs in it. The files are ${FONT_FILES.map((f) => `[${f}.woff2](/fonts/${f}.woff2)`).join(', ')}. They are variable fonts, so one file covers every weight.

All four are under the SIL Open Font License, so they can ship with a product. Load only what a screen uses: most product screens need ${fontName('ui')} alone, plus ${fontName('primary')} where there is a page title. ${fontName('specialty')} is for brand surfaces only.
`;
md['typography.md'] = `# Typography

${fontName('primary')} for display and headings, ${fontName('ui')} for UI and body, ${fontName('specialty')} for titles on brand surfaces only. Sizes are rem and line heights are unitless, so text follows the reader's font size setting.

${FONTS_MD}
## Text styles
${mdTable(['Style', 'Class', 'Size / line (px)', 'Font', 'Weight', 'Tracking', 'Use'], TYPE_STYLES.map((s) => [s.label, `\`.type-${s.name}\``, styleLine(s), `\`--font-${s.font}\``, `\`--font-weight-${s.weight}\``, `\`--tracking-${s.tracking}\``, s.use]))}

Apply a style with its class: ${TYPE_STYLES.map((s) => `\`.type-${s.name}\``).join(', ')}. Each class sets family, weight, size, line height and tracking together.

## Tokens
${mdTable(['Token', 'Value'], ['font', 'font-weight', 'text', 'leading', 'tracking'].flatMap((g) => byGroup(g)).map((n) => [`\`--${n}\``, light.get(n).value.replace(/\|/g, '/') + (light.get(n).note ? ` (${light.get(n).note})` : '')]))}

## Rules
- Numbers in tables, totals and counters use tabular figures.
- Inputs are 16px so phones do not zoom on focus.
`;
md['spacing.md'] = `# Spacing, size, radius, shadow and layers

Base 4. Controls are 36px by default, 32 small and 44 large. Radius 4 on controls, 6 on cards, 8 on panels.

${['spacing', 'radius', 'shadow', 'z', 'breakpoint', 'container'].map((g) => `## ${cap(g)}\n${mdTable(['Token', 'Value'], byGroup(g).map((n) => [`\`--${n}\``, light.get(n).value + (dark.has(n) ? ` (dark: ${dark.get(n).value})` : '')]))}`).join('\n\n')}
`;
md['motion.md'] = `# Motion

Move very little. Row hovers, typing and tab content change instantly. Motion is never the only signal.

${mdTable(['Token', 'Value', 'Use'], ['duration', 'ease', 'scale', 'distance'].flatMap((g) => byGroup(g)).map((n) => [`\`--${n}\``, light.get(n).value, light.get(n).note || '']))}

## Rules
- Never use the browser's \`ease\` or \`ease-in-out\`.
- Exits always use \`--duration-fast\`.
- No overshoot or bounce.
- Under reduced motion, movement and scale become a plain fade. The press scale may stay.
- Transitions are off during a theme switch.
- These are starting values. Tune by eye once components are built.
`;
md['icons.md'] = `# Icons

One library, named by role. Code and design layers use the role name (\`icon/delete\`), never the library's name, so the set can be swapped. The current library is ${cap(iconMap.library)}.

## Rules
- Sizes: ${iconMap.rules.sizes_px.join(', ')}px (${byGroup('icon').filter((n) => n.includes('size')).map((n) => `\`--${n}\``).join(', ')}).
- Stroke renders at ${iconMap.rules.rendered_stroke_px}px at every size. On a 24 viewBox, stroke-width = ${iconMap.rules.stroke_width_formula}.
- Colour is \`${iconMap.rules.color}\`, taken from the text beside it.
- An icon that carries meaning has a label or an accessible name.

## Roles
${mdTable(['Role', cap(iconMap.library) + ' icon'], Object.entries(iconMap.icons).map(([r, l]) => [`\`${r}\``, `\`${l}\``]))}
`;
const chk = (attrs = '') => `<span class="w-check"><input type="checkbox" ${attrs}>${icon('check', 14)}</span>`;
const DLG_DELETE = `<ui-dialog id="dlg-delete"><ui-dialog-backdrop hidden></ui-dialog-backdrop><ui-dialog-content hidden initial-focus="#dlg-delete-cancel"><ui-dialog-title>Delete bill 4821?</ui-dialog-title><ui-dialog-description>This removes the bill and its 2 attachments for everyone. You can’t undo this.</ui-dialog-description><div class="w-dialog__foot"><ui-dialog-close><button type="button" class="w-btn w-btn--outline" id="dlg-delete-cancel">Cancel</button></ui-dialog-close><ui-dialog-close><button type="button" class="w-btn w-btn--danger-solid">Delete bill</button></ui-dialog-close></div></ui-dialog-content></ui-dialog>`;
const DEMOS = {
  buttons: `<div class="stack">
    <div class="row"><button type="button" class="w-btn w-btn--primary">Save order</button><button type="button" class="w-btn w-btn--secondary">Preview</button><button type="button" class="w-btn w-btn--outline">Export</button><button type="button" class="w-btn w-btn--ghost">Cancel</button><button type="button" class="w-btn w-btn--danger">${icon('delete', 16)}Delete</button></div>
    <div class="row"><button type="button" class="w-btn w-btn--primary w-btn--sm">Small · 32</button><button type="button" class="w-btn w-btn--primary">Default · 36</button><button type="button" class="w-btn w-btn--primary w-btn--lg">Large · 44</button><button type="button" class="w-btn w-btn--outline w-btn--icon" aria-label="Add">${icon('add', 16)}</button></div>
    <div class="row"><button type="button" class="w-btn w-btn--primary" disabled>Disabled</button><button type="button" class="w-btn w-btn--primary is-active" aria-busy="true"><span class="w-spin"></span>Saving…</button><button type="button" class="w-btn w-btn--danger-solid">Delete bill</button></div>
    <p class="demo-label">Hover, press and tab to these to see each state.</p></div>`,
  inputs: `<div class="cols">
    <div class="w-field"><label class="w-label" for="f-name">Store name</label><input class="w-input" id="f-name" placeholder="e.g. Store 1042" aria-describedby="f-name-h"><span class="w-help" id="f-name-h">Shown on receipts and the store list.</span></div>
    <div class="w-field"><label class="w-label" for="f-num">Store number</label><input class="w-input" id="f-num" value="12A" aria-invalid="true" aria-describedby="f-num-e" inputmode="numeric"><span class="w-error" id="f-num-e">${icon('error', 14)}Use numbers only, like 1042.</span></div>
    <div class="w-field"><label class="w-label" for="f-region">Region</label><input class="w-input" id="f-region" value="Central Valley" disabled aria-describedby="f-region-h"><span class="w-help" id="f-region-h">Set by your district leader.</span></div>
    <div class="w-field" style="grid-column:1/-1"><label class="w-label" for="f-notes">Notes</label><textarea class="w-input" id="f-notes" placeholder="Anything the district team should know"></textarea></div></div>`,
  select: `<div class="cols">
    <ui-field><ui-field-label>Brand</ui-field-label><ui-select default-value="all" name="brand"><ui-select-trigger><button type="button"><ui-select-value></ui-select-value></button></ui-select-trigger><ui-select-content hidden><ui-select-item value="all">All brands<ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="dennys">Denny’s<ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="epl">El Pollo Loco<ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="kk">Krispy Kreme<ui-select-item-indicator></ui-select-item-indicator></ui-select-item></ui-select-content></ui-select></ui-field>
    <ui-field><ui-field-label>Store</ui-field-label><ui-select placeholder="Choose a store" name="store"><ui-select-trigger><button type="button"><ui-select-value></ui-select-value></button></ui-select-trigger><ui-select-content hidden><ui-select-input><input aria-label="Search stores" placeholder="Search stores"></ui-select-input><ui-select-empty>No stores match.</ui-select-empty><ui-select-list><ui-select-group><ui-select-group-label>Denny’s</ui-select-group-label><ui-select-item value="d-1042" label="1042 Fresno"><ui-select-item-text>1042 Fresno</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="d-1077" label="1077 Bakersfield"><ui-select-item-text>1077 Bakersfield</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="d-1103" label="1103 Visalia"><ui-select-item-text>1103 Visalia</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item></ui-select-group><ui-select-group><ui-select-group-label>El Pollo Loco</ui-select-group-label><ui-select-item value="e-3310" label="3310 Modesto"><ui-select-item-text>3310 Modesto</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="e-3344" label="3344 Stockton"><ui-select-item-text>3344 Stockton</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item></ui-select-group><ui-select-group><ui-select-group-label>Krispy Kreme</ui-select-group-label><ui-select-item value="k-208" label="208 Sacramento"><ui-select-item-text>208 Sacramento</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="k-221" label="221 Fresno"><ui-select-item-text>221 Fresno</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item></ui-select-group></ui-select-list></ui-select-content></ui-select></ui-field></div>
    <p class="demo-label">Open Store and type “fres” to search.</p>`,
  datepicker: `<div class="stack" style="max-width:380px">
    <ui-field><ui-field-label>Due date</ui-field-label><ui-date-picker default-value="2026-12-18" name="due"><ui-date-picker-input><input aria-label="Due date"></ui-date-picker-input><ui-date-picker-trigger><button type="button" aria-label="Open calendar"></button></ui-date-picker-trigger><ui-date-picker-content hidden><div><ui-calendar-previous><button type="button" aria-label="Previous month"></button></ui-calendar-previous><ui-calendar-heading></ui-calendar-heading><ui-calendar-next><button type="button" aria-label="Next month"></button></ui-calendar-next></div><ui-calendar-grid></ui-calendar-grid></ui-date-picker-content></ui-date-picker></ui-field>
    <ui-field><ui-field-label>Payment run</ui-field-label><ui-date-picker mode="range" default-value="2026-12-07,2026-12-11" start-name="from" end-name="to"><div class="w-range" id="dp-range-row"><ui-date-picker-input><input aria-label="From" placeholder="From"></ui-date-picker-input><span aria-hidden="true">to</span><ui-date-picker-input end><input aria-label="To" placeholder="To"></ui-date-picker-input><ui-date-picker-trigger><button type="button" aria-label="Open calendar"></button></ui-date-picker-trigger></div><ui-date-picker-content hidden anchor="#dp-range-row"><div><ui-calendar-previous><button type="button" aria-label="Previous month"></button></ui-calendar-previous><ui-calendar-heading></ui-calendar-heading><ui-calendar-next><button type="button" aria-label="Next month"></button></ui-calendar-next></div><ui-calendar-grid></ui-calendar-grid></ui-date-picker-content></ui-date-picker></ui-field></div>`,
  selection: `<div class="cols cols--3">
    <div><div class="demo-label">Checkbox</div><label class="w-choice">${chk('id="c1"')}Email receipts</label><label class="w-choice">${chk('id="c2" checked')}Text alerts</label><label class="w-choice muted">${chk('id="c3" disabled')}Weekly digest</label></div>
    <div role="radiogroup" aria-label="Stores"><div class="demo-label">Radio</div><label class="w-choice"><input class="w-radio" type="radio" name="r" id="r1" checked>All stores</label><label class="w-choice"><input class="w-radio" type="radio" name="r" id="r2">My district</label><label class="w-choice"><input class="w-radio" type="radio" name="r" id="r3">One store</label></div>
    <div><div class="demo-label">Switch</div><label class="w-choice"><button type="button" class="w-switch" role="switch" aria-checked="true" id="s1"></button>Auto-approve</label><label class="w-choice"><button type="button" class="w-switch" role="switch" aria-checked="false" id="s2"></button>Sync nightly</label></div></div>`,
  tags: `<div class="stack"><div class="row"><span class="w-tag w-tag--plain">Draft</span><span class="w-tag w-tag--success">Approved</span><span class="w-tag w-tag--warning">Pending</span><span class="w-tag w-tag--danger">Past due</span><span class="w-tag w-tag--inverse">New</span></div>
    <div class="w-alert">${icon('warning', 18)}<div><b>Sage sync is behind</b><p>Bills from the last 2 hours may not show yet. They’ll appear after the next sync.</p></div><a href="#components">View sync details</a></div>
    <div class="w-alert w-alert--danger">${icon('error', 18)}<div><b>3 bills couldn’t be approved</b><p>No approver is set for these stores. Add one, then try again.</p></div><a href="#components">Add approvers</a></div>
    <div class="w-alert">${icon('warning', 18)}<div><b>Payments run at 5 PM</b><p>Bills approved after that go in tomorrow’s run.</p></div></div></div>`,
  tabs: `<div class="stack"><div class="w-tabs" role="tablist" data-group="aria-selected"><button type="button" role="tab" class="w-tab" aria-selected="true">All bills <span class="w-count">128</span></button><button type="button" role="tab" class="w-tab" aria-selected="false">Needs approval</button><button type="button" role="tab" class="w-tab" aria-selected="false">Past due</button><button type="button" role="tab" class="w-tab" aria-selected="false">Paid</button></div>
    <div><div class="w-seg" role="group" aria-label="Range" data-group="aria-pressed"><button type="button" aria-pressed="true">Day</button><button type="button" aria-pressed="false">Week</button><button type="button" aria-pressed="false">Month</button></div></div></div>`,
  cards: `<div class="cols">
    <div class="w-card w-card--lift"><div class="w-card__head"><div><div class="w-card__title">Store 1042</div><div class="w-card__sub">Central district · 14 open bills</div></div><span class="w-tag w-tag--success">On track</span></div><div class="row" style="gap:var(--spacing-6)"><div class="w-stat"><span>Due this week</span><b>$8,420</b></div><div class="w-stat"><span>Past due</span><b>$0</b></div></div><div class="row"><button type="button" class="w-btn w-btn--secondary w-btn--sm">View bills</button><button type="button" class="w-btn w-btn--ghost w-btn--sm">Edit</button></div></div>
    <div class="w-card" aria-selected="true"><div class="w-card__head"><div><div class="w-card__title">Store 2210</div><div class="w-card__sub">North district · 6 open bills</div></div><span class="w-tag w-tag--danger">Past due</span></div><div class="row" style="gap:var(--spacing-6)"><div class="w-stat"><span>Due this week</span><b>$2,115</b></div><div class="w-stat"><span>Past due</span><b class="w-danger-text">$640</b></div></div><div class="demo-label">Selected · 2px ink ring</div></div></div>`,
  table: `<div class="w-tablewrap" tabindex="0" role="region" aria-label="Bills table"><table class="w-table"><thead><tr><th><span class="sr">Select</span></th><th>Vendor</th><th>Store</th><th>Due</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>
    ${[['Valley Produce Co.', '1042', 'Dec 8', '$1,284.50', 'warning', 'Pending', 0, 0], ['Coastal Paper Supply', '2210', 'Nov 28', '$640.00', 'danger', 'Past due', 0, 1], ['Summit Equipment', '1042', 'Dec 12', '$3,910.00', 'success', 'Approved', 1, 0], ['Ecolab Water Systems', '2210', 'Dec 15', '$412.75', 'success', 'Approved', 1, 0]].map(([v, s, d, a, t, tl, sel, late], i) => `<tr${sel ? ' aria-selected="true"' : ''}><td>${chk(`id="t${i}" aria-label="Select ${v}"${sel ? ' checked' : ''}`)}</td><td class="name">${v}</td><td class="nums">${s}</td><td${late ? ' class="w-danger-text"' : ''}>${d}</td><td class="num">${a}</td><td><span class="w-tag w-tag--${t}">${tl}</span></td></tr>`).join('')}
    </tbody></table><div class="w-table__foot"><span>2 selected · 4 of 128 bills</span><span class="row"><button type="button" class="w-btn w-btn--outline w-btn--sm">Previous</button><button type="button" class="w-btn w-btn--outline w-btn--sm">Next</button></span></div></div>`,
  dialog: `<div class="row">
    <ui-dialog><ui-dialog-trigger><button type="button" class="w-btn w-btn--primary">Approve 3 bills…</button></ui-dialog-trigger><ui-dialog-backdrop hidden></ui-dialog-backdrop><ui-dialog-content hidden><ui-dialog-title>Approve 3 bills?</ui-dialog-title><ui-dialog-description>$5,834.50 from 3 vendors goes out on the next payment run. Approved bills can’t be edited.</ui-dialog-description><ul class="w-dialog__list nums"><li><span>Valley Produce Co.</span><span>$1,284.50</span></li><li><span>Coastal Paper Supply</span><span>$640.00</span></li><li><span>Summit Equipment</span><span>$3,910.00</span></li></ul><div class="w-dialog__foot"><ui-dialog-close><button type="button" class="w-btn w-btn--outline">Cancel</button></ui-dialog-close><ui-dialog-close><button type="button" class="w-btn w-btn--primary">Approve 3 bills</button></ui-dialog-close></div></ui-dialog-content></ui-dialog>
    <ui-dialog-trigger for="dlg-delete"><button type="button" class="w-btn w-btn--danger">${icon('delete', 16)}Delete bill…</button></ui-dialog-trigger></div>
    <p class="demo-label">Both open the real dialog. Press Escape, or tab through it.</p>`,
  toast: `<div class="row"><button type="button" class="w-btn w-btn--outline" data-toast="Bill archived" data-toast-action="Undo">${icon('archive', 16)}Archive bill</button><button type="button" class="w-btn w-btn--outline" data-toast="Changes saved">Save changes</button></div>
    <p class="demo-label">The first has an action, so it stays until dismissed. The second leaves after 5 seconds.</p>`,
  menu: `<div class="row"><ui-menu><ui-menu-trigger><button type="button" class="w-btn w-btn--outline">Bill 4821${icon('chevron-down', 16)}</button></ui-menu-trigger><ui-menu-content hidden><ui-menu-group><ui-menu-group-label>Bill 4821</ui-menu-group-label><ui-menu-item value="edit">${icon('edit', 16)}Edit bill<ui-menu-shortcut>E</ui-menu-shortcut></ui-menu-item><ui-menu-item value="duplicate">${icon('copy', 16)}Duplicate<ui-menu-shortcut>D</ui-menu-shortcut></ui-menu-item><ui-menu-item value="download">${icon('download', 16)}Download PDF</ui-menu-item><ui-menu-item value="move" disabled>${icon('arrow-right', 16)}Move to store…</ui-menu-item></ui-menu-group><ui-menu-separator></ui-menu-separator><ui-menu-item value="delete" data-variant="destructive">${icon('delete', 16)}Delete bill…</ui-menu-item></ui-menu-content></ui-menu></div>
    <p class="demo-label">Open it, then use the arrow keys, Enter and Escape.</p>`,
  popover: `<div class="row"><ui-popover><ui-popover-trigger><button type="button" class="w-btn w-btn--outline">${icon('status', 16)}When is this paid?</button></ui-popover-trigger><ui-popover-content hidden align="start"><ui-popover-title>Payment runs</ui-popover-title><ui-popover-description>Bills approved by Thursday go out on Friday’s run.</ui-popover-description><ui-popover-close><button type="button" class="w-btn w-btn--secondary w-btn--sm">Got it</button></ui-popover-close></ui-popover-content></ui-popover>
    <ui-tooltip><ui-tooltip-trigger><button type="button" class="w-btn w-btn--outline w-btn--icon" aria-label="Archive bill">${icon('archive', 16)}</button></ui-tooltip-trigger><ui-tooltip-content hidden>Archive bill</ui-tooltip-content></ui-tooltip></div>
    <p class="demo-label">Press the first for a popover. Hover or tab to the second for a tooltip.</p>`,
  filters: `<div class="w-filterbar"><ui-menu><ui-menu-trigger><button type="button" class="w-btn w-btn--ghost w-btn--sm">${icon('filter', 14)}Filter</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-group><ui-menu-group-label>Add a filter</ui-menu-group-label><ui-menu-item value="status">${icon('status', 16)}Status</ui-menu-item><ui-menu-item value="store">${icon('store', 16)}Store</ui-menu-item><ui-menu-item value="due">${icon('calendar', 16)}Due date</ui-menu-item><ui-menu-item value="amount">${icon('amount', 16)}Amount</ui-menu-item></ui-menu-group></ui-menu-content></ui-menu><span class="w-chip"><ui-menu><ui-menu-trigger><button type="button">${icon('status', 14)}Status</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-item value="status">${icon('status', 16)}Status</ui-menu-item><ui-menu-item value="store">${icon('store', 16)}Store</ui-menu-item><ui-menu-item value="due">${icon('calendar', 16)}Due date</ui-menu-item></ui-menu-content></ui-menu><ui-menu><ui-menu-trigger><button type="button" class="op">is any of</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-item value="is-any-of">is any of</ui-menu-item><ui-menu-item value="is-none-of">is none of</ui-menu-item></ui-menu-content></ui-menu><ui-select multiple default-value="pending, past-due" placeholder="Choose" aria-label="Status values"><ui-select-trigger><button type="button"><ui-select-value></ui-select-value></button></ui-select-trigger><ui-select-content hidden align="start"><ui-select-item value="draft" label="Draft"><ui-select-item-text>Draft</ui-select-item-text><span class="w-count nums">9</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="pending" label="Pending"><ui-select-item-text>Pending</ui-select-item-text><span class="w-count nums">14</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="past-due" label="Past due"><ui-select-item-text>Past due</ui-select-item-text><span class="w-count nums">3</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="approved" label="Approved"><ui-select-item-text>Approved</ui-select-item-text><span class="w-count nums">102</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="void" label="Void"><ui-select-item-text>Void</ui-select-item-text><span class="w-count nums">0</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item></ui-select-content></ui-select><button type="button" aria-label="Remove status filter">${icon('close', 14)}</button></span><span class="w-chip"><ui-menu><ui-menu-trigger><button type="button">${icon('store', 14)}Store</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-item value="status">${icon('status', 16)}Status</ui-menu-item><ui-menu-item value="store">${icon('store', 16)}Store</ui-menu-item><ui-menu-item value="due">${icon('calendar', 16)}Due date</ui-menu-item></ui-menu-content></ui-menu><ui-menu><ui-menu-trigger><button type="button" class="op">is any of</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-item value="is-any-of">is any of</ui-menu-item><ui-menu-item value="is-none-of">is none of</ui-menu-item></ui-menu-content></ui-menu><ui-select multiple default-value="1042, 2210" placeholder="Choose" aria-label="Stores"><ui-select-trigger><button type="button"><ui-select-value></ui-select-value></button></ui-select-trigger><ui-select-content hidden align="start"><ui-select-input><input aria-label="Search stores" placeholder="Search stores"></ui-select-input><ui-select-empty>No stores match.</ui-select-empty><ui-select-list><ui-select-item value="1042" label="1042 Fresno"><ui-select-item-text>1042 Fresno</ui-select-item-text><span class="w-count nums">14</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="1077" label="1077 Bakersfield"><ui-select-item-text>1077 Bakersfield</ui-select-item-text><span class="w-count nums">6</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="2210" label="2210 Visalia"><ui-select-item-text>2210 Visalia</ui-select-item-text><span class="w-count nums">4</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="2231" label="2231 Clovis"><ui-select-item-text>2231 Clovis</ui-select-item-text><span class="w-count nums">2</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item><ui-select-item value="3105" label="3105 Modesto"><ui-select-item-text>3105 Modesto</ui-select-item-text><span class="w-count nums">0</span><ui-select-item-indicator></ui-select-item-indicator></ui-select-item></ui-select-list></ui-select-content></ui-select><button type="button" aria-label="Remove store filter">${icon('close', 14)}</button></span><span class="w-chip"><ui-menu><ui-menu-trigger><button type="button">${icon('calendar', 14)}Due date</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-item value="status">${icon('status', 16)}Status</ui-menu-item><ui-menu-item value="store">${icon('store', 16)}Store</ui-menu-item><ui-menu-item value="due">${icon('calendar', 16)}Due date</ui-menu-item></ui-menu-content></ui-menu><ui-menu><ui-menu-trigger><button type="button" class="op">is before</button></ui-menu-trigger><ui-menu-content hidden align="start"><ui-menu-item value="is-before">is before</ui-menu-item><ui-menu-item value="is-after">is after</ui-menu-item><ui-menu-item value="is-on">is on</ui-menu-item></ui-menu-content></ui-menu><ui-date-picker default-value="2026-12-18"><ui-date-picker-input><input aria-label="Due date"></ui-date-picker-input><ui-date-picker-trigger><button type="button" aria-label="Open calendar"></button></ui-date-picker-trigger><ui-date-picker-content hidden><div><ui-calendar-previous><button type="button" aria-label="Previous month"></button></ui-calendar-previous><ui-calendar-heading></ui-calendar-heading><ui-calendar-next><button type="button" aria-label="Next month"></button></ui-calendar-next></div><ui-calendar-grid></ui-calendar-grid></ui-date-picker-content></ui-date-picker><button type="button" aria-label="Remove due date filter">${icon('close', 14)}</button></span><button type="button" class="w-btn w-btn--ghost w-btn--sm muted">Clear filters</button></div>`,
  breadcrumbs: `<nav class="w-crumbs" aria-label="Breadcrumb example"><a href="#patterns">Bills</a>${icon('chevron-right', 14)}<a href="#patterns">Store 1042</a>${icon('chevron-right', 14)}<a href="#patterns">Vendors</a>${icon('chevron-right', 14)}<span aria-current="page">Bill 4821</span></nav>
    <nav class="w-crumbs" aria-label="Collapsed breadcrumb example"><a href="#patterns">Bills</a>${icon('chevron-right', 14)}<button type="button" class="w-btn w-btn--outline w-btn--sm w-btn--icon" style="width:28px;height:28px" aria-label="Show 2 more levels">${icon('more', 14)}</button>${icon('chevron-right', 14)}<span aria-current="page">Bill 4821</span></nav>`,
  empty: `<div class="cols"><div class="w-empty"><div class="w-empty__icon">${icon('filter-empty', 18)}</div><b>No bills match these filters</b><p>Try fewer stores, or a wider date range.</p><button type="button" class="w-btn w-btn--outline">Clear filters</button></div>
    <div class="w-skel" aria-label="Loading example"><div class="w-skel__head"><span>Vendor</span><span>Amount</span></div>${[[55, 22], [48, 18], [60, 20], [42, 24], [52, 18]].map(([a, b]) => `<div class="w-skel__row"><i style="width:${a}%"></i><i style="width:${b}%"></i></div>`).join('')}</div></div>`,
  upload: `<div class="stack" style="gap:var(--spacing-2)"><div class="w-file">${icon('file', 16)}<b>sysco-inv-88213.pdf</b><small>64%</small><button type="button" class="iconbtn" aria-label="Cancel upload">${icon('close', 16)}</button><progress value="64" max="100" aria-label="Uploading sysco-inv-88213.pdf"></progress></div>
    <div class="w-file">${icon('file', 16)}<b>ecolab-oct.pdf</b><small>1.2 MB</small><button type="button" class="iconbtn" aria-label="Remove ecolab-oct.pdf">${icon('close', 16)}</button></div>
    <div class="w-file w-file--error">${icon('error', 16)}<b>store-1042-receipts.zip</b><small></small><button type="button" class="iconbtn" aria-label="Remove store-1042-receipts.zip">${icon('close', 16)}</button><p>Zip files aren’t supported. Upload the PDFs inside it.</p></div></div>`,
};

/* Markup for the Markdown docs: the same HTML the site shows, with icons as placeholders and demo captions removed. */
const VOID = new Set(['input', 'hr', 'br', 'img']);
function pretty(html) {
  const src = html.replace(/<svg data-icon="([^"]+)"[^>]*?width="(\d+)"[\s\S]*?<\/svg>/g, '<svg class="ico" data-icon="$1" width="$2" height="$2"></svg>')
    .replace(/<(p|span|div) class="demo-label">[\s\S]*?<\/\1>/g, '').replace(/\s*\n\s*/g, '');
  const parts = src.split(/(<[^>]+>)/).filter((x) => x !== '');
  const out = []; let depth = 0;
  for (let i = 0; i < parts.length; i++) {
    const t = parts[i];
    if (t.startsWith('</')) { depth--; out.push('  '.repeat(depth) + t); continue; }
    if (t.startsWith('<')) {
      const tag = t.slice(1).split(/[\s>]/)[0];
      if (VOID.has(tag)) { out.push('  '.repeat(depth) + t); continue; }
      // leaf: <tag>text</tag> or <tag></tag> stays on one line
      if (parts[i + 1] && parts[i + 1].startsWith('</')) { out.push('  '.repeat(depth) + t + parts[i + 1]); i += 1; continue; }
      if (parts[i + 2] && !parts[i + 1].startsWith('<') && parts[i + 2].startsWith('</')) { out.push('  '.repeat(depth) + t + parts[i + 1] + parts[i + 2]); i += 2; continue; }
      out.push('  '.repeat(depth) + t); depth++; continue;
    }
    if (t.trim()) out.push('  '.repeat(depth) + t.trim());
  }
  return out.join('\n');
}
const EXTRA_MARKUP = { dialog: () => '<!-- A dialog opened by a trigger elsewhere on the page -->\n' + pretty(DLG_DELETE), toast: () => '<!-- Once per page -->\n' + pretty(TOAST_REGION) + `\n\n<script type="module">\n  import { toast } from "https://cdn.jsdelivr.net/npm/@ui-sdk/web@${UI_SDK}/browser/web/toast.js";\n  toast("Changes saved");\n  toast("Bill archived", { duration: Infinity, action: { label: "Undo", onAction() {} } });\n</script>` };
const TOAST_REGION = `<ui-toast-region><template><ui-toast><ui-toast-title></ui-toast-title><ui-toast-action><button type="button"></button></ui-toast-action><ui-toast-close><button type="button" aria-label="Dismiss">${icon('close', 16)}</button></ui-toast-close></ui-toast></template></ui-toast-region>`;
const BEHAVIOR = {
  selection: 'The switch is a `<button role="switch">`. Toggle `aria-checked` on click. Checkbox and radio are native inputs.',
  tabs: 'Set `aria-selected="true"` on the active tab and `"false"` on the rest. The segmented control does the same with `aria-pressed`.',
  select: 'Give it a `name` to submit its value, and listen for `valuechange` on the `ui-select` itself. `ui-select-input` inside the content turns search on.',
  datepicker: 'Values are ISO dates. A range is two dates separated by a comma, submitted under `start-name` and `end-name`. Write the calendar parts out as shown, or the header comes out unstyled in this beta.',
  dialog: 'Put `initial-focus` on the content to send focus to Cancel in a destructive dialog. A button elsewhere on the page opens it with `<ui-dialog-trigger for="dialog-id">`. Buttons inside triggers and close parts are your own, so they take the `w-btn` classes.',
  toast: 'Place one region near the end of the body and call `toast()` from anywhere. A toast with an action takes `duration: Infinity` so it stays until dismissed.',
  menu: 'Listen for `action` on the `ui-menu`; `event.detail.value` is the item chosen. Mark a destructive item with `data-variant="destructive"` and keep it last, below a separator.',
  popover: 'The tooltip names an icon-only button, so that button still needs its own `aria-label`.',
  table: 'Wrap the table in `.w-tablewrap` so it scrolls sideways inside its own frame on a phone.',
  filters: 'Listen for `action` on each menu and `valuechange` on each select and date picker, then filter the table and update the counts. Removing the last chip leaves only the Filter button. The Filter menu adds a chip for the property chosen.',
  upload: 'Update the `<progress>` value as the file uploads, then swap the percent for the file size.',
};
const SITE = (process.env.SITE_URL || 'https://design.wksusa.app').replace(/\/$/, '');
const BASE = SITE || 'https://<wks-design-system-site>';
const UI_SDK = '0.1.0-beta.25';
const uiTheme = fs.readFileSync(path.join(here, 'ui-sdk-theme.css'), 'utf8');
const UI_SDK_PARTS = 'select, searchable select, combobox, date picker, dialog, menu, popover, tooltip and toast';
const CDN = `https://cdn.jsdelivr.net/npm/@ui-sdk/web@${UI_SDK}`;
/* ASSETS=cdn loads UI SDK from jsDelivr and fonts from Google Fonts (for previews). The default ships both with the site. */
const HOSTED_ASSETS = process.env.ASSETS === 'cdn';
const UI_BASE = HOSTED_ASSETS ? `${CDN}/browser` : './ui';
const SCOPE_MD = `## Which path to take

Decide this first. It depends on what the project already has.

- **The project already has a UI stack** (Effect UI, Solid, a React component library, or anything else with its own components): use WKS as a theme only. Map the tokens from [tokens.css](/tokens.css) or [tokens.json](/tokens.json) onto that stack's theme, and follow [guidelines.md](/guidelines.md) and the rules on this page. Do not add the \`w-*\` classes, components.css or UI SDK to it.
- **The project has no component setup** (a Claude artifact, a plain HTML page, a prototype): build with the WKS components. Buttons, inputs, selection controls, tags, alerts, tabs, cards and tables are plain HTML with [components.css](/components.css). ${UI_SDK_PARTS[0].toUpperCase() + UI_SDK_PARTS.slice(1)} are UI SDK web components (\`@ui-sdk/web\`, pinned to ${UI_SDK}) with the WKS theme, [ui-sdk-theme.css](/ui-sdk-theme.css).
`;
const UI_SDK_MD = `## UI SDK with the WKS theme

Only for projects with no component setup of their own. The sections below marked "Built with UI SDK" use it.

- Pin \`@ui-sdk/web\` to exactly ${UI_SDK}. The markup in this file is complete for these components, so copy it. UI SDK's own pages are large (docs/components.md is about 77 KB and each component page 50 to 90 KB): open ${CDN}/docs/components/<name>.md only when you need an attribute or event this file does not show, and do not read docs/components.md up front.
- Load two stylesheets: [wks.css](/wks.css) (tokens.css, components.css and ui-sdk-theme.css in one file) and UI SDK's \`browser/web.css\`. To load the parts separately, the order is tokens.css, components.css, web.css, then ui-sdk-theme.css. Load one module script, \`${CDN}/browser/web.js\`. It defines each component the first time its tag appears.
- In an artifact, publish wks.css and web.css as the page's own files, because the artifact sandbox blocks stylesheets from this site. Fetch web.css from \`${CDN}/browser/web.css\`.
- If jsDelivr cannot be reached where you build, \`npm pack @ui-sdk/web@${UI_SDK}\` is an equal source: the tarball holds \`package/browser/web.css\`, \`package/browser/web.js\` and \`package/docs/\`. If this site cannot be reached, do not rebuild the files from memory. Say so and ask for wks.css, which one person can download from ${BASE}/${VERSION}/wks.css and attach.
- If web.js does not load, the tags stay undefined: a select or date picker shows an empty button and nothing opens. After building, check that \`customElements.get('ui-select')\` is defined in the running page. A page that must work without the script uses the native controls in the last bullet instead.
- Declare the layer order first, before any stylesheet: \`<style>@layer base, ui-sdk, wks-ui;</style>\`. Put your own element resets (such as \`button { color: inherit }\`) in the \`base\` layer, or they override the theme.
- A button inside a trigger or a close part is your own native button. Give it the \`w-btn\` classes like any other button.
- Write \`hidden\` on dialog, select, menu, popover, tooltip and date picker content so nothing flashes before the script loads.
- Events are lowercase and do not bubble (\`valuechange\`, \`openchange\`, \`action\`). Listen on the component itself.
- Never color a UI SDK part with \`--color-brand\`.
- UI SDK is in beta. A release that renames a part can leave it unstyled, so do not float the version.
- The official copy of UI SDK is the npm package, served by jsDelivr at ${CDN}/browser/. ${BASE}/ui/ is a mirror of the same version that this site runs on. Use the mirror only when jsDelivr is unreachable, and never from a Claude artifact, whose sandbox blocks scripts from this site.
- These components need JavaScript. Where a page cannot run a script, use a native \`<select>\`, \`<input type="date">\` and \`<dialog>\` styled with the tokens, and say that you did.
`;
const compMd = (list) => list.map((c) => `## ${c.name}\n${c.note}\n\n${c.sdk ? `Built with UI SDK. The markup below is complete. Only for an attribute or event it does not show: https://cdn.jsdelivr.net/npm/@ui-sdk/web@${UI_SDK}/docs/components/${c.sdk}.md\n\n` : ''}${c.rules.map((r) => `- ${r}`).join('\n')}\n\n### Markup\n\n\`\`\`html\n${pretty(DEMOS[c.id])}${EXTRA_MARKUP[c.id] ? '\n\n' + EXTRA_MARKUP[c.id]() : ''}\n\`\`\`\n${BEHAVIOR[c.id] ? `\nBehavior: ${BEHAVIOR[c.id]}\n` : ''}\nTokens: ${c.tokens.map((t) => `\`--${t}\``).join(', ')}`).join('\n\n');
const MARKUP_NOTE = `## How to use this file

- Load [tokens.css](/tokens.css) and [components.css](/components.css). Every class below is in components.css and reads only tokens, so light and dark work without extra code.
- Copy the markup as written. Variants are modifier classes (\`w-btn--primary\`). States are native or ARIA attributes (\`disabled\`, \`aria-invalid\`, \`aria-selected\`, \`aria-checked\`), not extra classes.
- \`<svg class="ico" data-icon="delete" width="16">\` is a placeholder for an icon. Look the role up in [icons.json](/icons.json) and inline that icon at that size, following [icons.md](/icons.md).
- \`stack\`, \`row\` and \`cols\` are layout wrappers from the docs page, not part of the system. Lay things out yourself with the spacing tokens and [guidelines.md](/guidelines.md).
- Sections marked "Built with UI SDK" are web components and need its script. The rest are plain HTML and CSS. Where one needs behavior, a "Behavior" line says what to add.
- If you need a component that is not here, build it from the tokens and guidelines.md, and say that you did.
`;
md['components.md'] = `# Components

Controls are 36px by default (32 small, 44 large). Radius 4 on controls, 6 on cards, 8 on panels. One filled ink action per view. Red on a control always means danger. Focus is a 2px ring in \`--color-focus-ring\` with a 2px gap, on every interactive element.

${SCOPE_MD}
${MARKUP_NOTE}
${UI_SDK_MD}
${compMd(COMPONENTS)}
`;
md['patterns.md'] = `# Patterns

Markup works the same way as in [components.md](/components.md): load tokens.css and components.css, and replace icon placeholders by role.

${compMd(PATTERNS)}

## Designed, not on the site yet
${NOT_BUILT.map((n) => `- ${n}`).join('\n')}
`;


/* components.css: the component rules from the site's own stylesheet, so the docs and the file agents load can't drift. */
const siteCssSrc = fs.readFileSync(path.join(here, 'site.css'), 'utf8');
const componentsCss = `/* WKS Design System components. Generated. Load tokens.css first; every value here is a token.
   With UI SDK, load order is tokens.css, this file, UI SDK's web.css, ui-sdk-theme.css. */
@layer base, ui-sdk, wks-ui;
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; background: var(--color-canvas); color: var(--color-foreground); font-family: var(--font-ui); font-size: var(--text-body); line-height: var(--leading-body); -webkit-font-smoothing: antialiased; }
@layer base { button, input, select, textarea { font: inherit; color: inherit; } }
.ico { flex-shrink: 0; display: block; }
.muted { color: var(--color-text-muted); }
.nums { font-variant-numeric: tabular-nums; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.iconbtn { display: inline-grid; place-items: center; width: var(--spacing-control-lg); height: var(--spacing-control-lg); border: 0; border-radius: var(--radius-sm); background: transparent; cursor: pointer; transition: background-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out); }
.iconbtn:active { transform: scale(var(--scale-press)); }
` + siteCssSrc.slice(siteCssSrc.indexOf('/* ───────── WKS components')).replace(/^.*─ WKS components ─.*\n/, '')
  .replace(/, \.icons button:hover, \.files button:hover, \.nav a:hover:not\(\[aria-current\]\)/, '')
  .replace(/^\s*\.tok(--bare)?:hover \{[^}]*\}\n/gm, '').replace(/@media \(prefers-reduced-motion: reduce\) \{\s*\.drawer[\s\S]*$/, '');
if (/\.(tok|nav|drawer|files|icons)\b/.test(componentsCss)) throw new Error('Site-only selector leaked into components.css');

const agentInstructions = `Whenever I need UI for a WKS product (artifacts, HTML pages, prototypes or app code), use the WKS design system. Don't use another component library or make up tokens unless I ask.

First check what the project already has:
- If it already has a UI stack (Effect UI, Solid, a React component library or anything else with its own components), use WKS as a theme only. Map the tokens from ${BASE}/tokens.css or ${BASE}/tokens.json onto that stack's theme and follow ${BASE}/guidelines.md. Don't add WKS classes, components.css or UI SDK to it.
- If it has no component setup (an artifact, a plain HTML page, a prototype), build with the WKS components as described below.

When building WKS UI with no component setup:
- Read ${BASE}/llms.txt first. It has the rules that matter most and links to every file.
- Before building, read ${BASE}/components.md. It has every component's markup, states, rules and tokens in one file. Read patterns.md the same way when you need filters, breadcrumbs, empty states or file upload, and guidelines.md before you choose a radius, gap, control height or text style.
- Fetch ${BASE}/wks.css (tokens, components and the UI SDK theme in one file) and publish it as one of the page's own files. If the page can only be a single HTML file, put its contents in a <style> tag instead. Don't link them from the site; the artifact sandbox blocks stylesheets from it.
- For ${UI_SDK_PARTS}, use UI SDK web components (@ui-sdk/web, pinned to exactly ${UI_SDK}) with the theme that is already in wks.css. Load ${CDN}/browser/web.js as a module script, publish ${CDN}/browser/web.css as one of the page's own files, and follow the "UI SDK with the WKS theme" section of components.md. Don't use UI SDK for anything else.
- Style only with the tokens and the w-* classes. Use semantic tokens (--color-bg, --color-border), never raw hex values or primitives.
- Ink (--color-primary) is for actions and selection. Brand red (--color-brand) is only for brand surfaces. Red on a control means danger.
- Load the fonts, because the tokens only name them. In an artifact, add the Google Fonts tags from ${BASE}/typography.md to the head; the artifact sandbox blocks font files from other sites, so fonts.css does not work there. Anywhere else, link ${BASE}/fonts.css.
- In anything that keeps linking a file from the site after it is built (an app, a long-lived prototype), use the /${VERSION}/ path, such as ${BASE}/${VERSION}/tokens.css. Root paths are the latest version and can change with any deploy.
- To filter a table or list, use the Table filters pattern from patterns.md, not a row of select fields above the table.
- Name icons by role from ${BASE}/icons.json and inline them as SVG at a 1.5px rendered stroke.
- Dark mode is data-color-scheme="dark" on the html element, and data-color-scheme="light" forces light. With no attribute the page follows the system setting. UI SDK components follow along. The older data-theme attribute still works.
- Never redraw or recolor the WKS logo.
- If something you need is not in components.md, build it from the tokens and guidelines.md and tell me you did.
`;
md['agent-instructions.md'] = `# Agent instructions

Paste the block below where your agent keeps standing instructions (Claude: Settings, then Instructions; Claude Code: CLAUDE.md).

\`\`\`
${agentInstructions}\`\`\`
`;
const DOCS = [
  ['color.md', 'Color', 'Color roles, primitives and every semantic color with light and dark values'],
  ['typography.md', 'Typography', 'Fonts, nine text styles, sizes, line heights, tracking'],
  ['spacing.md', 'Spacing and elevation', 'Spacing scale, control heights, radius, shadows, layer order, breakpoints'],
  ['motion.md', 'Motion', 'Durations, easing curves, scale and distance, with rules'],
  ['icons.md', 'Icons', 'Icon role names, the library they map to, size and stroke rules'],
  ['components.md', 'Components', `Markup, states, rules and tokens for ${COMPONENTS.length} components`],
  ['patterns.md', 'Patterns', `Markup, rules and tokens for ${PATTERNS.length} patterns`],
];
// Drawn from how the components in the Paper file are built. Proposed, like the token values.
const GUIDES = [
  { id: 'radius', title: 'Corner radius', note: 'Pick by what the thing holds', intro: 'The bigger the container, the bigger the radius, one step at a time.',
    rows: [
      { t: ['radius-xs'], when: 'Small things inside a control or menu', use: 'Tags, menu items, the count in a tab.', ex: (t) => `<i class="ex-box" style="border-radius:var(--${t})"></i>` },
      { t: ['radius-sm'], when: 'Controls', use: 'Buttons, inputs, checkboxes, filter chips.' },
      { t: ['radius-md'], when: 'Things that hold controls', use: 'Cards, menus, toasts, table frames.' },
      { t: ['radius-lg'], when: 'Things that hold cards', use: 'Dialogs, panels, page sections.' },
      { t: ['radius-full'], when: 'Shapes that are meant to be round', use: 'Switches, status dots, radio buttons.' },
    ],
    rules: ['When one rounded thing sits inside another, the inner radius is the outer radius minus the gap between them. A menu is 6 with a 4 inset, so its items are 2.', 'Never mix two radii on the same kind of element in one view.'] },
  { id: 'spacing', title: 'Spacing', note: 'Pick by how related two things are', intro: 'Closer means more related. When two gaps sit next to each other, the inner one is always the smaller.',
    rows: [
      { t: ['spacing-1', 'spacing-1-5'], when: 'Parts of one thing', use: 'A label and its input, a dot and its tag text, a field and its helper text.', ex: (t) => `<span class="ex-gap" style="gap:var(--${t})"><i></i><i></i></span>` },
      { t: ['spacing-2'], when: 'Neighbours in a row', use: 'Buttons side by side, an icon and its label, filter chips.' },
      { t: ['spacing-3'], when: 'Rows in one group', use: 'Fields in a form, lines in a card.' },
      { t: ['spacing-4'], when: 'Inside a card, and between cards', use: 'Card padding, the gap between cards, the page gutter on a phone.' },
      { t: ['spacing-5'], when: 'Inside a dialog', use: 'Dialog padding. A little more air than a card because it stands alone.' },
      { t: ['spacing-6'], when: 'Between groups', use: 'Two sets of fields in one form, a heading and the block before it.' },
      { t: ['spacing-8'], when: 'Between sections', use: 'Sections of a page, the page gutter on desktop.' },
      { t: ['spacing-12', 'spacing-16'], when: 'Page-level breaks', use: 'The space under the last section, and around brand surfaces.' },
    ],
    rules: ['Use the scale. If a value isn’t on it, the layout is wrong, not the scale.', 'The half steps (2, 6, 10, 14) are for fitting things inside controls. Don’t use them for layout.'] },
  { id: 'height', title: 'Control height', note: 'Pick by where it is used', intro: 'Controls in one row are always the same height.',
    rows: [
      { t: ['spacing-control-sm'], when: 'Dense places', use: 'Table footers, filter bars, toolbars, actions inside a card.', ex: (t) => `<i class="ex-h" style="height:var(--${t})"></i>` },
      { t: ['spacing-control'], when: 'The default', use: 'Forms, page actions, dialogs.' },
      { t: ['spacing-control-lg'], when: 'Touch first', use: 'The main action on a phone screen, and anything tapped with a thumb.' },
    ],
    rules: ['On a phone, a tap target is at least 44 tall even when the control looks smaller.'] },
  { id: 'iconsize', title: 'Icon size', note: 'Pick by the text beside it', intro: 'An icon matches the text it sits with. The stroke stays 1.5px at every size.',
    rows: [
      { t: ['icon-size-xs'], when: 'Inside a tag', use: 'With 11 or 12px text.', ex: (t, i) => icon('store', [12, 14, 16, 18, 20][i]) },
      { t: ['icon-size-sm'], when: 'Small controls', use: 'Small buttons, filter chips, breadcrumbs, error text.' },
      { t: ['icon-size-md'], when: 'The default', use: 'Buttons, menu items, inputs.' },
      { t: ['icon-size-lg'], when: 'Next to a title', use: 'Alerts and empty states.' },
      { t: ['icon-size-xl'], when: 'On its own', use: 'Icon-only buttons in a top bar, navigation.' },
    ], rules: [] },
  { id: 'elevation', title: 'Elevation', note: 'Pick by where the thing sits', intro: 'One shadow is a sticker. Depth is several faint layers: a hairline ring where the surface meets the page, a tight contact shadow, and a soft ambient one.',
    rows: [
      { t: ['color-border'], when: 'Inside a surface', use: 'Table frames, alerts, inputs, dividers. A 1px border and no shadow.', ex: (t) => `<i class="ex-el" style="${t.startsWith('color') ? `border:1px solid var(--${t})` : `box-shadow:var(--${t})`}"></i>` },
      { t: ['shadow-card'], when: 'Sits on the page', use: 'Cards and panels. The hairline ring is the edge, so there is no border.' },
      { t: ['shadow-elevated'], when: 'Floats above the page', use: 'Menus, dialogs, toasts, and a card while it is hovered or dragged.' },
    ],
    rules: ['Never a single drop shadow, and never a shadow and a border on the same surface.', 'There are only two presets. If something needs to feel higher, it is elevated.', 'Opacities stay tiny in light mode, 2% to 8%. Dark mode leans on a light hairline ring because black shadows barely show.', 'When a card lifts on hover, animate the whole stack over --duration-fast with --ease-out.'] },
  { id: 'layers', title: 'Layer order', note: 'Pick by what it does', intro: 'Toast over dialog over menu over page. Never write a raw z-index.',
    rows: [
      { t: ['z-sticky'], when: 'Sticks while the page scrolls', use: 'Top bars and sticky table headers.', ex: (t) => `<span class="ex-z">${light.get(t).value}</span>` },
      { t: ['z-menu'], when: 'Opens from a control', use: 'Dropdowns, popovers, date pickers.' },
      { t: ['z-dialog'], when: 'Takes over the page', use: 'The overlay and the dialog on it.' },
      { t: ['z-toast'], when: 'Reports what just happened', use: 'Above dialogs, so a confirmation is never hidden.' },
      { t: ['z-tooltip'], when: 'Explains what is under the pointer', use: 'Always on top.' },
    ], rules: [] },
];
const COLOR_JOBS = [
  ['The page behind everything', 'color-canvas'], ['Cards, dialogs, inputs', 'color-bg'], ['A quiet panel or table header', 'color-surface'],
  ['Text you read', 'color-foreground'], ['Supporting text', 'color-text-secondary'], ['Hints, labels, timestamps', 'color-text-muted'],
  ['Lines between things', 'color-border'], ['The edge of an input or checkbox', 'color-border-control'],
  ['The main action, and anything selected', 'color-primary'], ['Hover on a row or menu item', 'color-item-hover'], ['A selected row', 'color-selected-bg'],
  ['Errors and destructive actions', 'color-danger'], ['Keyboard focus', 'color-focus-ring'],
];
const TYPE_RULES = ['One Display or Heading 1 per page.', `${fontName('primary')} is only for Display, Heading 1 and Heading 2. Everything you read or press is ${fontName('ui')}.`, `${fontName('specialty')} is one short phrase on a brand surface. Never in a product screen.`, 'Emphasis is weight (medium or semibold), not colour or size.'];
const guideRows = (g) => `<div class="guide">${g.rows.map((r, i) => `<div class="guide__row"><div class="guide__ex">${(r.ex || g.rows[0].ex)(r.t[0], i)}</div><div class="guide__text"><b>${r.when}</b><span>${r.use}</span></div><div class="guide__tok">${r.t.map((t) => `${tok(t)}`).join('')}<span class="val nums">${r.t.map((t) => { const v = light.get(t).value; return t.startsWith('shadow') ? v.split(/,(?![^(]*\))/).length + ' layers' : t.startsWith('color') || t.startsWith('z-') ? '' : /rem$/.test(v) ? px(v) + 'px' : v; }).join(' · ')}</span></div></div>`).join('')}</div>`;

md['guidelines.md'] = `# How to choose

Which token to use when. These rules are drawn from how the components are built. They are proposed, like the token values.

${GUIDES.map((g) => `## ${g.title}\n${g.intro}\n\n${mdTable(['When', 'Use', 'Token'], g.rows.map((r) => [r.when, r.use, r.t.map((t) => `\`--${t}\`${t.startsWith('shadow') ? '' : ` (${light.get(t).value})`}`).join(', ')]))}${g.rules.length ? '\n\n' + g.rules.map((r) => `- ${r}`).join('\n') : ''}`).join('\n\n')}

## Text style
${mdTable(['Style', 'Use'], TYPE_STYLES.map((s) => [s.label, s.use]))}

${TYPE_RULES.map((r) => `- ${r}`).join('\n')}

## Color by job
${COLOR_ROLES.map((r) => `- **${r.name}.** ${r.rule}`).join('\n')}

${mdTable(['Job', 'Token'], COLOR_JOBS.map(([j, t]) => [j, `\`--${t}\``]))}
`;
DOCS.unshift(['guidelines.md', 'How to choose', 'Which radius, spacing, shadow, layer, control height, icon size, text style and color to use when']);

const DATA = [
  ['tokens.json', 'All tokens in the Design Tokens (DTCG 2025.10) format, light values'],
  ['tokens.dark.json', 'Dark theme overrides, same format'],
  ['tokens.resolver.json', 'How light and dark combine (DTCG resolver)'],
  ['tokens.css', 'CSS custom properties for light and dark, ready to import'],
  ['wks.css', 'tokens.css, components.css and ui-sdk-theme.css in one file. The one stylesheet to copy into an artifact or a plain page'],
  ['components.css', 'Styles for every component and pattern, token-only. Load after tokens.css'],
  ['ui-sdk-theme.css', `WKS theme for UI SDK web components ${UI_SDK}. Load after UI SDK's web.css. Only for projects with no component setup`],
  ['fonts.css', 'Font faces for the four families, with absolute URLs to the files in /fonts. Not for Claude artifacts, which must use Google Fonts (see typography.md)'],
  ['icons.json', 'Icon role names mapped to the current library'],
];
const llms = `# WKS Design System

> The design system for WKS Restaurant Group products: tokens, icons, components and patterns, in light and dark. Values may change, so read them from the token files rather than copying them from memory. Every file here comes from one build of the design system source, so the docs and the token files always agree.

Which path to take:

- A project that already has a UI stack (Effect UI, Solid or any other component library) uses WKS as a theme only: map the tokens onto that stack and follow guidelines.md. Do not add WKS components or UI SDK to it.
- A project with no component setup (a Claude artifact, a plain HTML page) uses the WKS components in components.md. There, ${UI_SDK_PARTS} are UI SDK web components (@ui-sdk/web ${UI_SDK}) with ui-sdk-theme.css.

The rules that matter most:

- Ink (\`--color-primary\`, ${resolve('color-primary')}) is for actions and selection.
- Brand red (\`--color-brand\`, ${resolve('color-brand')}) is only for brand surfaces. Never put it on a control.
- Red on a control means danger (\`--color-danger\`, ${resolve('color-danger')}).
- Read guidelines.md before choosing a radius, gap, control height or text style.
- Use semantic tokens (\`--color-bg\`, \`--color-border\`), not primitives (\`--color-neutral-200\`). Dark mode then works without extra code.
- Dark mode is \`data-color-scheme="dark"\` on the html element, and \`"light"\` forces light. With no attribute the page follows the system setting. The older \`data-theme\` attribute still works.
- Icons are named by role (\`delete\`, not \`trash-2\`). Look the role up in icons.json.
- Surfaces on the page use \`--shadow-card\` and floating ones \`--shadow-elevated\`, with no border. Never a single drop shadow.
- Load the fonts yourself, as typography.md shows. The tokens only name them. Text uses the \`.type-*\` classes. Layering uses the \`--z-*\` tokens.
- Motion uses \`--ease-out\` or \`--ease-in-out\` with \`--duration-fast\`, \`-base\` or \`-slow\`. No overshoot.
- A table or list that can be filtered uses the Table filters pattern in patterns.md (chips of property, operator, value), not a row of select fields.
- Copy markup from components.md. Load wks.css (tokens, components and the UI SDK theme in one file) and UI SDK's web.css.
- A token at \`group.name\` in tokens.json is the CSS custom property \`--group-name\`.

## Versions

- Paths under /${VERSION}/, such as [/${VERSION}/tokens.css](/${VERSION}/tokens.css), only get compatible changes: values can be tuned and tokens, classes and components added, but nothing is renamed or removed. A breaking change ships as a new version folder and /${VERSION}/ stays up. Every file listed below also exists under /${VERSION}/. Use these paths in anything that keeps linking a file after it is built, such as an app or a long-lived prototype.
- The same files at the root are the latest version and can change with any deploy. They are fine for reading the docs and for artifacts, which copy the CSS in when they are built. Today the root and /${VERSION}/ are identical.

## Tokens

${DATA.map(([f, d]) => `- [${f}](/${f}): ${d}`).join('\n')}

## Docs

${DOCS.map(([f, t, d]) => `- [${t}](/${f}): ${d}`).join('\n')}

## Optional

- [agent-instructions.md](/agent-instructions.md): A block to paste into an agent's standing instructions so it always builds with this system
- [llms-full.txt](/llms-full.txt): Every docs page above in one file
`;
const llmsFull = `# WKS Design System: full text\n\n> Every docs page in one file. Token values are in /tokens.json and /tokens.css.\n\n` + DOCS.map(([f]) => md[f].replace(/^# /, '# ').replace(/^(#+) /gm, '#$1 ')).join('\n---\n\n');

const FILES = { 'llms.txt': llms, 'llms-full.txt': llmsFull, 'tokens.json': tokensJson, 'tokens.dark.json': darkJson, 'tokens.resolver.json': resolverJson, 'tokens.css': cssSrc, 'wks.css': `/* WKS Design System: tokens.css, components.css and ui-sdk-theme.css in one file. Generated.\n   With UI SDK, also load its web.css (@ui-sdk/web ${UI_SDK}), before or after this file. */\n@layer base, ui-sdk, wks-ui;\n\n/* ── tokens.css ── */\n${cssSrc}\n/* ── components.css ── */\n${componentsCss}\n/* ── ui-sdk-theme.css ── */\n${uiTheme}`, 'components.css': componentsCss, 'fonts.css': fontsCss, 'ui-sdk-theme.css': uiTheme, 'icons.json': JSON.stringify(iconMap, null, 2) + '\n', ...md };
if (SITE) for (const k of Object.keys(FILES)) if (/\.(md|txt)$/.test(k)) FILES[k] = FILES[k].replaceAll('](/', `](${SITE}/`);
const size = (s) => { const b = Buffer.byteLength(s); return b < 1024 ? b + ' B' : (b / 1024).toFixed(1) + ' KB'; };


const NAV = [
  ['', [['overview', 'Overview']]],
  ['Guides', [['components', 'Components'], ['patterns', 'Patterns'], ['motion', 'Motion'], ['choosing', 'How to choose']]],
  ['Reference', [['brand', 'Brand'], ['icons', 'Icons']]],
  ['Agents', [['agents', 'For agents']]],
];
const nav = () => `<nav class="nav" aria-label="Sections">${NAV.map(([g, items]) => (g ? `<div class="nav__group">${g}</div>` : '') + items.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')).join('')}</nav>`;
const head = (over, title, lead, mdFile) => `<header class="pagehead"><div class="pagehead__row"><div class="stack" style="gap:var(--spacing-2)"><div class="overline">${over}</div><h1>${title}</h1></div>${mdFile ? `<a class="w-btn w-btn--outline w-btn--sm" href="#agents" data-file="${mdFile}">${icon('document', 14)}View as Markdown</a>` : ''}</div><p>${lead}</p></header>`;
const card = (over, note, body, extra = '') => `<section class="card"${extra}><div class="card__head"><div class="overline" role="heading" aria-level="2">${over}</div>${note ? `<div class="overline" aria-hidden="true">${note}</div>` : ''}</div>${body}</section>`;
const tokRow = (list) => `<div class="tokens">${list.map((t) => { if (!light.has(t)) throw new Error('Unknown token ' + t); return tok(t); }).join('')}</div>`;
const rules = (list) => `<ul class="rules">${list.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
const val = (c) => `<span class="val"><i style="background:${c.hex}"></i>${c.hex}</span>`;

/* ───────── Guidance: which one do I use ───────── */
const logo = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(here, 'logo', f + '.png')).toString('base64');
const tokenCount = light.size;
const bez = (n) => { const v = light.get(n).value; return v === 'linear' ? [0, 0, 1, 1] : v.match(/[\d.]+/g).map(Number); };
const curveSvg = (n) => { const [a, b, c, d] = bez(n); return `<svg class="curve" viewBox="-8 -8 116 116" role="img" aria-label="Curve for --${n}"><line x1="0" y1="100" x2="100" y2="0"/><path d="M0,100 C${a * 100},${100 - b * 100} ${c * 100},${100 - d * 100} 100,0"/></svg>`; };
const tile = (href, preview, title, text) => `<a class="tile" href="#${href}"><div class="tile__preview" inert aria-hidden="true">${preview}</div><div class="tile__body"><b>${title}${icon('arrow-right', 16)}</b><span>${text}</span></div></a>`;

const pageOverview = `
<div class="splash">
  <img class="splash__logo" src="${logo('white')}" alt="WKS Restaurant Group, established 1987" width="640" height="394">
  <div class="splash__text">
    <h1>Design System</h1>
    <p>How WKS products look, move and behave. One set of components for every team, in light and dark.</p>
    <div class="row" style="gap:var(--spacing-4)"><a class="w-btn w-btn--outline w-btn--lg" href="#components">Browse components</a><a class="splash__link" href="#choosing">How to choose</a></div>
  </div>
</div>
<div class="tiles">
  ${tile('components', `<div class="row"><span class="w-btn w-btn--primary">Save order</span><span class="w-btn w-btn--outline">Export</span></div><div class="row"><span class="w-tag w-tag--success">Approved</span><span class="w-tag w-tag--warning">Pending</span><span class="w-switch" aria-checked="true"></span></div>`, 'Components', `${COMPONENTS.length} building blocks, live. Hover, press and tab through each one.`)}
  ${tile('patterns', `<span class="w-chip"><span>${icon('status', 14)}Status</span><span class="op">is any of</span><span>Pending</span></span><div class="w-crumbs"><span>Bills</span>${icon('chevron-right', 14)}<span>Store 1042</span>${icon('chevron-right', 14)}<span aria-current="page">Bill 4821</span></div>`, 'Patterns', 'Filters, breadcrumbs, empty states and uploads, put together the same way everywhere.')}
  ${tile('motion', `<div class="row" style="gap:var(--spacing-4);flex-wrap:nowrap">${curveSvg('ease-out').replace('class="curve"', 'class="curve" style="width:84px"')}<div class="stack" style="gap:var(--spacing-1)"><span class="mono">${['fast', 'base', 'slow'].map((d) => parseInt(light.get('duration-' + d).value)).join(' · ')} ms</span><span class="demo-label">Two curves. No bounce.</span></div></div>`, 'Motion', 'Very little of it, and always the same. Try each move yourself.')}
</div>
<div class="cols">
  <a class="tile" href="#choosing"><div class="tile__preview" inert aria-hidden="true"><div class="row" style="align-items:flex-end;gap:var(--spacing-3)">${byGroup('radius').map((n, i) => `<i class="ex-box" style="border-radius:var(--${n});width:${28 + i * 6}px;height:${28 + i * 6}px"></i>`).join('')}</div></div><div class="tile__body"><b>How to choose${icon('arrow-right', 16)}</b><span>Which corner radius, which gap, which text style. The short rules that keep screens consistent.</span></div></a>
  <a class="tile" href="#agents"><div class="tile__preview tile__preview--code" inert aria-hidden="true"><pre class="mono"># WKS Design System\n- [tokens.json](/tokens.json)\n- [Components](/components.md)</pre></div><div class="tile__body"><b>For agents${icon('arrow-right', 16)}</b><span>Every token and rule as plain files, starting from llms.txt. The full token lists live there.</span></div></a>
</div>
<p class="demo-label">Built from the token export of ${generated}.</p>
`;

const pageBrand = `
${head('Reference', 'Brand', 'The logo, the five brand colors, and the one rule about red. The logo is never redrawn, recolored or stretched.')}
${card('Logo', '3 approved surfaces', `<div class="logos">${[['red', 'wks-white', 'Primary on white'], ['white', 'wks-red', 'White on red'], ['black', 'wks-gold-1', 'Black on gold']].map(([f, bg, label]) => `<figure><div class="logos__tile" style="background:var(--color-${bg})"><img src="${logo(f)}" alt="WKS logo, ${label.toLowerCase()}" width="640" height="394" loading="lazy"></div><figcaption>${label}</figcaption></figure>`).join('')}</div>`)}
${card('Brand colors', 'From the brand guidelines', `<div class="core">${primitives.filter((n) => n.startsWith('wks-')).map((n) => { const hex = resolve('color-' + n); return `<div><div class="core__chip" style="background:${hex}"></div><b>${cap(n.replace('wks-', '').replace('-', ' '))}</b><div class="val">${hex}</div></div>`; }).join('')}</div>`)}
${card('Fonts', 'Four families · load them yourself', `<div>${[['primary', 'Display and headings', 'type-h2'], ['ui', 'Everything you read or press', 'type-body'], ['specialty', 'One short phrase on a brand surface', 'type-specialty'], ['mono', 'Code and token names', 'mono']].map(([k, use, cls]) => `<div class="spec"><div class="spec__sample ${cls}">${fontName(k)}</div><div class="spec__meta"><strong style="color:var(--color-foreground)">${use}</strong> · ${tok('font-' + k, true)}</div></div>`).join('')}</div>
<p class="prose"><strong>The tokens name these fonts but don’t load them.</strong> Add these tags to the head of a page, or self-host with fonts.css from the For agents page. All four are free to ship under the SIL Open Font License.</p>
<pre class="code code--wrap" id="font-tags" tabindex="0">${esc(GFONTS_TAGS)}</pre><div class="row"><button type="button" class="w-btn w-btn--outline" data-copy-from="#font-tags" data-copy-label="the font tags">${icon('copy', 16)}Copy tags</button><a class="w-btn w-btn--ghost" href="#agents" data-file="typography.md">Self-hosting steps</a></div>`)}
${card('Where red goes', 'The rule that matters most', `<div class="stack">${COLOR_ROLES.map((r) => `<div class="role"><i style="background:var(--${r.token})"></i><div><strong>${r.name}.</strong> <span class="muted">${r.rule}</span></div></div>`).join('')}</div>
<div class="cols"><div class="dodont"><div class="dodont__stage"><span class="w-btn w-btn--primary">Save order</span><span class="w-btn w-btn--danger">${icon('delete', 16)}Delete</span></div><b>${icon('check', 16)}Do</b><span>Ink for the action. Red only when it destroys something.</span></div>
<div class="dodont"><div class="dodont__stage"><span class="w-btn" style="background:var(--color-brand);color:var(--color-brand-foreground)">Save order</span></div><b>${icon('close', 16)}Don’t</b><span>Brand red on a button reads as danger, and makes real danger harder to see.</span></div></div>`)}
`;

const styleCssOld = (s) => `font-family:var(--font-${s.font});font-weight:var(--font-weight-${s.weight});font-size:var(--text-${s.size});line-height:var(--leading-${s.size});letter-spacing:var(--tracking-${s.tracking});${s.upper ? 'text-transform:uppercase;' : ''}`;
const plainRows = (names) => `<div class="trows">${names.map((n) => `<div class="trow">${tok(n, true)}<span class="val val--text">${esc(light.get(n).value)}</span>${light.get(n).note ? `<div class="trow__note">${esc(light.get(n).note)}</div>` : ''}</div>`).join('')}</div>`;
const pageChoosing = `
${head('Guides', 'How to choose', 'Which radius, which gap, which shadow, which text style. These rules come from how the components are built, and they’re proposed, so push back on any that feel wrong.', 'guidelines.md')}
${GUIDES.filter((g) => ['radius', 'spacing', 'elevation'].includes(g.id)).map((g) => card(g.title, g.note, `<p class="prose"><strong>${g.intro}</strong></p>${guideRows(g)}${g.rules.length ? rules(g.rules) : ''}`)).join('')}
${card('Text style', 'Pick by the job the words do', `<div>${TYPE_STYLES.map((s) => `<div class="spec"><div class="spec__sample type-${s.name}">${esc(s.sample || s.label)}</div><div class="spec__meta"><strong style="color:var(--color-foreground)">${s.label}</strong> · ${styleLine(s)}<br>${s.use}</div></div>`).join('')}</div>${rules(TYPE_RULES)}`)}
${card('Color', 'Pick by the job, not the shade', `<p class="prose"><strong>Name the job and the token follows.</strong> Dark mode then works without doing anything.</p><div class="trows">${COLOR_JOBS.map(([j, t]) => `<div class="trow trow--job"><span class="job"><i style="background:var(--${t})"></i>${j}</span>${tok(t)}</div>`).join('')}</div>${rules(['Never pick from the grey or red scales directly in a screen.', 'Status always has a word. Colour alone never carries meaning.'])}`)}
${GUIDES.filter((g) => !['radius', 'spacing', 'elevation'].includes(g.id)).map((g) => card(g.title, g.note, `<p class="prose"><strong>${g.intro}</strong></p>${guideRows(g)}${g.rules.length ? rules(g.rules) : ''}`)).join('')}
`;

const curve = (n) => `<div class="stack" style="gap:var(--spacing-2)">${curveSvg(n)}${tok(n, true)}<span class="demo-label">${esc(light.get(n).note || '')}</span></div>`;
const pageMotion = `
${head('Guides', 'Motion', 'Move very little. Row hovers, typing and tab content change instantly, and motion is never the only signal. These are starting values to tune once components are built.', 'motion.md')}
${card('Try it', 'Live, using the tokens', `<div class="cols cols--3">
  <div class="stack"><h3>Press</h3><div><button type="button" class="w-btn w-btn--primary">Press and hold</button></div><p class="demo-label">Scales to ${light.get('scale-press').value} over ${light.get('duration-fast').value}.</p></div>
  <div class="stack"><h3>Enter and exit</h3><div><ui-menu><ui-menu-trigger><button type="button" class="w-btn w-btn--outline">Actions${icon('chevron-down', 16)}</button></ui-menu-trigger><ui-menu-content hidden><ui-menu-item value="edit">${icon('edit', 16)}Edit bill</ui-menu-item><ui-menu-item value="duplicate">${icon('copy', 16)}Duplicate</ui-menu-item></ui-menu-content></ui-menu></div><p class="demo-label">In over ${light.get('duration-base').value} from ${light.get('scale-enter-sm').value} scale and ${light.get('distance-md').value}. Out in ${light.get('duration-fast').value}.</p></div>
  <div class="stack"><h3>Move from A to B</h3><label class="w-choice"><button type="button" class="w-switch" role="switch" aria-checked="true" aria-label="Auto-approve"></button>Auto-approve</label><p class="demo-label">The thumb uses ease-in-out. It’s the only curve for things that stay on screen.</p></div>
  <div class="stack"><h3>Dialog</h3><div><ui-dialog-trigger for="dlg-delete"><button type="button" class="w-btn w-btn--outline">Open a dialog</button></ui-dialog-trigger></div><p class="demo-label">In over ${light.get('duration-slow').value} from ${light.get('scale-enter-lg').value} scale. The biggest move in the system.</p></div>
  <div class="stack"><h3>Toast</h3><div><button type="button" class="w-btn w-btn--outline" data-toast="Changes saved">Show a toast</button></div><p class="demo-label">Rises ${light.get('distance-md').value} over ${light.get('duration-base').value}, then fades out in ${light.get('duration-fast').value}.</p></div>
</div>`)}
${card('Curves', 'No overshoot, ever', `<div class="cols cols--3">${byGroup('ease').map(curve).join('')}</div>`)}
${card('Tokens', '', plainRows(['duration', 'scale', 'distance'].flatMap(byGroup)))}
${card('Rules', '', rules(['Never use the browser’s ease or ease-in-out.', 'Exits always use --duration-fast.', 'No overshoot or bounce.', 'Under reduced motion, movement and scale become a plain fade. The press scale may stay.', 'Transitions are off while the theme switches.']))}
`;

const pageIcons = `
${head('Reference', 'Icons', `One library, named by role. Code and design layers say “delete”, never “trash-2”, so the library can be swapped by editing one file. Today the roles point at ${cap(iconMap.library)}.`, 'icons.md')}
${card('Roles', `${Object.keys(iconMap.icons).length} icons · tap to copy the role`, `<div class="icons">${Object.entries(iconMap.icons).map(([r, l]) => `<button type="button" data-copy="${r}">${icon(r, 20)}<span><b>${r}</b><span>${l}</span></span></button>`).join('')}</div>`)}
${card('Sizes', 'Stroke stays 1.5px', `<div class="row" style="gap:var(--spacing-6);align-items:flex-end">${iconMap.rules.sizes_px.map((s) => `<div class="stack" style="gap:var(--spacing-1);align-items:center">${icon('store', s)}<span class="demo-label nums">${s}</span></div>`).join('')}</div>${rules([`Sizes are ${iconMap.rules.sizes_px.join(', ')}.`, `The stroke renders at ${iconMap.rules.rendered_stroke_px}px at every size, so small icons don’t look heavy.`, 'Colour comes from the text beside it.', 'An icon that carries meaning has a label or an accessible name.'])}`)}
`;

const compCards = (list) => list.map((c) => { if (!DEMOS[c.id]) throw new Error('No demo ' + c.id); return card(c.name, c.note, DEMOS[c.id] + rules(c.rules) + tokRow(c.tokens)); }).join('');
const pageComponents = `
${head('Guides', 'Components', 'Every example here is live HTML styled only with the tokens, so it follows your theme. Hover, press and tab through them. Tap a token to copy it.', 'components.md')}
${compCards(COMPONENTS)}
`;
const pagePatterns = `
${head('Guides', 'Patterns', 'Components put together for jobs that come up in every WKS product: filtering a table, finding your place, waiting, and uploading.', 'patterns.md')}
${compCards(PATTERNS)}
${card('Designed, not built here yet', '', rules(NOT_BUILT))}
`;

const fileBtn = ([f, d]) => `<li><button type="button" data-file="${f}" aria-pressed="false"><span class="mono">/${f}</span><small>${d}</small><em>${size(FILES[f])}</em></button></li>`;
const prompt = `Build a bills page for one store: a table of bills with a status filter, a way to select rows, and a confirmation before deleting a bill.`;
const pageAgents = `
${head('Agents', 'For agents', 'Everything on this site, plus the full token lists that people don’t need to see, is published as plain files. A coding agent reads one small index, then fetches only the files it needs.')}
${card('How an agent reads it', 'Three steps', `<ol class="flow"><li><b>1. Read /llms.txt</b><span>A ${size(llms)} index with the rules that matter most and a link to every file.</span></li><li><b>2. Fetch the tokens</b><span>tokens.json for tools, tokens.css to drop straight into a build.</span></li><li><b>3. Read components.md</b><span>Markup, states and rules for every component, styled by components.css.</span></li></ol>`)}
${card('Files', `${Object.keys(FILES).length} files · generated`, `<div class="cols"><div class="stack"><h3>Start and data</h3><ul class="files">${[['llms.txt', 'The index. Start here.'], ...DATA].map(fileBtn).join('')}</ul><h3>Pages as Markdown</h3><ul class="files">${[...DOCS.map(([f, , d]) => [f, d]), ['llms-full.txt', 'Every page in one file']].map(fileBtn).join('')}</ul></div>
  <div class="stack" id="viewer"><div class="row" style="justify-content:space-between"><h3 class="mono" id="file-name">/llms.txt</h3><button type="button" class="w-btn w-btn--outline w-btn--sm" data-copy-file>${icon('copy', 14)}Copy file</button></div><ui-select id="file-select" default-value="llms.txt"><ui-select-trigger><button type="button" aria-label="File"><ui-select-value></ui-select-value></button></ui-select-trigger><ui-select-content hidden>${Object.keys(FILES).map((f) => `<ui-select-item value="${f}" label="/${f}"><ui-select-item-text>/${f}</ui-select-item-text><ui-select-item-indicator></ui-select-item-indicator></ui-select-item>`).join('')}</ui-select-content></ui-select><pre class="code" id="file-body" tabindex="0" aria-labelledby="file-name"></pre></div></div>`)}
${card('Set up your agent once', 'Paste into its instructions', `<p class="prose">Paste this where your agent keeps standing instructions. In Claude that is Settings, then Instructions. In Claude Code it is CLAUDE.md. After that, anything it builds for WKS uses these tokens and components without being told each time.</p><pre class="code code--wrap" id="instructions" tabindex="0">${esc(agentInstructions)}</pre><div class="row"><button type="button" class="w-btn w-btn--primary" data-copy-from="#instructions" data-copy-label="the instructions">${icon('copy', 16)}Copy instructions</button>${SITE ? '' : '<span class="demo-label">The address is a placeholder until the site is hosted.</span>'}</div>`)}
${card('Which path an agent takes', 'Decided by what the project has', `<ol class="flow"><li><b>Already has a UI stack</b><span>Effect UI, Solid or any other component library. WKS is a theme only: the tokens map onto that stack, and nothing else is added.</span></li><li><b>No component setup</b><span>A Claude artifact or a plain HTML page. Built with the WKS components and components.css.</span></li><li><b>Interactive parts there</b><span>Select, date picker, dialog, menu, popover, tooltip and toast are UI SDK ${UI_SDK} web components with the WKS theme, as on this site.</span></li></ol>`)}
${card('Then ask for something', 'Example prompt', `<pre class="code code--wrap" id="prompt">${esc(prompt)}</pre><div><button type="button" class="w-btn w-btn--outline" data-copy-from="#prompt">${icon('copy', 16)}Copy prompt</button></div>`)}
${card('How it stays in sync', 'One command, nothing edited by hand', `<ol class="flow"><li><b>Design file</b><span>Designers change a token or an icon role.</span></li><li><b>Two source files</b><span>wks-tokens.css and wks-icons.json are exported.</span></li><li><b>Build</b><span>One script writes this site, tokens.json, the Markdown pages and llms.txt.</span></li></ol><p class="prose">Because people and agents read output from the same build, the docs can’t drift from the tokens.</p>`)}
`;

const PAGES = { overview: pageOverview, components: pageComponents, patterns: pagePatterns, motion: pageMotion, choosing: pageChoosing, brand: pageBrand, icons: pageIcons, agents: pageAgents };
const siteCss = fs.readFileSync(path.join(here, 'site.css'), 'utf8');
const siteJs = fs.readFileSync(path.join(here, 'site.js'), 'utf8');
const fonts = ['primary', 'ui', 'specialty'].map(fontName);
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WKS Design System site</title>
<meta name="claude:search" content="The documentation site for the WKS design system. A splash page with the WKS logo leads to live components, patterns and motion demos, a guide to choosing radius, spacing, text styles and colors, and brand and icon references, on a phone or desktop, in light or dark. A For agents page shows the llms.txt index, the tokens.json and tokens.css files and the Markdown version of each page. Also called a style guide or component library site.">
<style>@layer base, ui-sdk, wks-ui;</style>
${HOSTED_ASSETS ? `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Montserrat:wght@300;400;600&family=Playball&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">` : `<link rel="preload" href="fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="fonts.css">`}
<link rel="stylesheet" href="${UI_BASE}/web.css">
<link rel="stylesheet" href="ui-sdk-theme.css">
<script type="module" src="${UI_BASE}/web.js"></script>
<script type="module">import { toast } from '${UI_BASE}/web/toast.js'; window.wksToast = toast;</script>
<link rel="alternate" type="text/plain" href="llms.txt" title="llms.txt">
<style>
${cssSrc}
${siteCss}
</style>
</head>
<body>
<div class="shell">
  <aside class="sidebar"><div class="nav__brand">WKS Design System</div>${nav()}</aside>
  <div>
    <div class="topbar"><button type="button" class="iconbtn menu-btn" aria-label="Open navigation">${icon('menu', 20)}</button><div class="topbar__title">WKS Design System</div><button type="button" class="iconbtn" id="theme" aria-label="Switch between light and dark">${icon('status', 20)}</button></div>
    <main>${Object.entries(PAGES).map(([id, body]) => `<article class="page" data-page="${id}"${id === 'overview' ? '' : ' hidden'}>${body}</article>`).join('\n')}</main>
  </div>
</div>
<dialog class="drawer" id="drawer" aria-label="Navigation"><div class="drawer__head"><div class="nav__brand">WKS Design System</div><button type="button" class="iconbtn" data-close aria-label="Close navigation">${icon('close', 20)}</button></div>${nav()}</dialog>
${DLG_DELETE}
${TOAST_REGION}
<script type="application/json" id="files">${JSON.stringify(FILES).replace(/</g, '\\u003c')}</script>
<script>
${siteJs}
</script>
</body>
</html>
`;

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
if (!HOSTED_ASSETS) {
  fs.cpSync(path.join(here, 'fonts'), path.join(OUT, 'fonts'), { recursive: true });
  fs.cpSync(path.join(here, 'node_modules/@ui-sdk/web/browser'), path.join(OUT, 'ui'), { recursive: true });
  fs.copyFileSync(path.join(here, 'node_modules/@ui-sdk/web/LICENSE'), path.join(OUT, 'ui/LICENSE'));
}
for (const [f, body] of Object.entries(FILES)) fs.writeFileSync(path.join(OUT, f), body);
/* The same files under /v1/. Links between them stay inside the version; fonts and UI SDK stay at the root. */
fs.mkdirSync(path.join(OUT, VERSION), { recursive: true });
const inVersion = (s) => s.replace(new RegExp(SITE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/(?=(?:fonts/)?[\\w.-]+\\.(?:md|txt|json|css|woff2)\\b)', 'g'), `${SITE}/${VERSION}/`);
for (const [f, body] of Object.entries(FILES)) fs.writeFileSync(path.join(OUT, VERSION, f), /\.(md|txt)$/.test(f) || f === 'fonts.css' ? inVersion(body) : body);
if (!HOSTED_ASSETS) fs.cpSync(path.join(here, 'fonts'), path.join(OUT, VERSION, 'fonts'), { recursive: true });
console.log(`Built ${Object.keys(FILES).length + 1} files to ${OUT}: ${tokenCount} tokens, ${Object.keys(iconMap.icons).length} icons, index.html ${size(html)}`);
