#!/usr/bin/env node
// Renders one page per locale from src/template.html + i18n/<locale>.json into dist/.
// Fails (exit 1) on any missing, extra-empty or unknown key, so no locale ships half-translated.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const read = (p) => readFileSync(join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));

const { source, locales } = json('i18n/locales.json');
const site = json('src/site.json');
const template = read('src/template.html');
const errors = [];

const flatten = (obj, prefix = '') =>
  Object.entries(obj).reduce((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(acc, flatten(v, key));
    else acc[key] = v;
    return acc;
  }, {});

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// --- load and validate copy -------------------------------------------------
const dicts = Object.fromEntries(locales.map((l) => [l.code, flatten(json(`i18n/${l.code}.json`))]));
const ref = dicts[source];
const refKeys = Object.keys(ref);
const templateKeys = [...template.matchAll(/(?<!\{)\{\{([a-zA-Z0-9_.]+)\}\}(?!\})/g)].map((m) => m[1]);

for (const k of new Set(templateKeys)) if (!(k in ref)) errors.push(`template uses "${k}", missing from ${source}.json`);
for (const l of locales) {
  if (typeof l.needsReview !== 'boolean') errors.push(`${l.code}: needsReview must be true or false in locales.json`);
  const d = dicts[l.code];
  for (const k of refKeys) {
    if (!(k in d)) errors.push(`${l.code}: missing key "${k}"`);
    else if (typeof d[k] !== 'string' || !d[k].trim()) errors.push(`${l.code}: key "${k}" is empty or not a string`);
  }
  for (const k of Object.keys(d)) if (!(k in ref)) errors.push(`${l.code}: unknown key "${k}" (not in ${source}.json)`);
}
const srcCount = refKeys.filter((k) => /^sources\.s\d+$/.test(k)).length;
if (srcCount !== site.sources.length) errors.push(`sources: ${srcCount} labels in ${source}.json vs ${site.sources.length} URLs in src/site.json`);

if (errors.length) fail(errors);

// --- shared partials --------------------------------------------------------
function flower() {
  let s = '';
  for (const [n, r, len, w, fill] of [[18, 0, 58, 13, '#e9e6df'], [14, 10, 44, 12, '#f6f4ef'], [10, 20, 30, 10, '#ffffff']])
    for (let i = 0; i < n; i++)
      s += `<ellipse cx="0" cy="${-len / 2 - 6}" rx="${w / 2}" ry="${len / 2}" fill="${fill}" stroke="#cfcac0" stroke-width="1" transform="rotate(${+(i * 360 / n + r).toFixed(2)})"/>`;
  return `<g>${s}</g>`;
}
const FLOWER = flower();

function fontLinks(l) {
  const fams = ['Archivo:wght@400;600;700;800'];
  if (l.font) fams.push(`${l.font.replace(/ /g, '+')}:wght@400;700`);
  const main = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f}`).join('&')}&display=swap`;
  const marker = 'https://fonts.googleapis.com/css2?family=Permanent+Marker&text=JUSTICE4ACKY&display=swap';
  return `<link rel="stylesheet" href="${esc(main)}">\n<link rel="stylesheet" href="${esc(marker)}">`;
}

// --- render -----------------------------------------------------------------
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'src/assets'), join(out, 'assets'), { recursive: true });

for (const l of locales) {
  const d = dicts[l.code];
  const cite = (nums) =>
    `<sup class="cite">${nums.map((n) => {
      if (!site.sources[n - 1]) errors.push(`template cites source ${n}, which does not exist`);
      return `<a href="#src-${n}" aria-label="${esc(d.cite)} ${n}">[${n}]</a>`;
    }).join('')}</sup>`;
  const partials = {
    fontLinks: fontLinks(l),
    fontStack: [`Archivo`, l.font && `"${l.font}"`, 'system-ui', 'sans-serif'].filter(Boolean).join(','),
    switcher: locales
      .map((o) => `<a href="../${o.code}/" lang="${o.htmlLang}" hreflang="${o.htmlLang}" data-locale="${o.code}"${o.code === l.code ? ' aria-current="page"' : ''}>${esc(o.label)}</a>`)
      .join(''),
    reviewBand: l.needsReview
      ? `<div class="review" role="note"><div class="wrap"><p>${esc(d['review.text'])} <a href="../${source}/" hreflang="${source}" lang="${source}" data-locale="${source}">${esc(d['review.link'])}</a></p></div></div>`
      : '',
    flower: FLOWER,
    gofundmeUrl: esc(site.gofundmeUrl),
    sourceList: site.sources
      .map((url, i) => `<li id="src-${i + 1}"><a href="${esc(url)}" rel="noopener">${esc(d[`sources.s${i + 1}`])}</a></li>`)
      .join('\n    '),
  };
  const html = template
    .replace(/\{\{\{cite ([\d ]+)\}\}\}/g, (_, n) => cite(n.trim().split(/\s+/).map(Number)))
    .replace(/\{\{\{(\w+)\}\}\}/g, (m, k) => (k in partials ? partials[k] : (errors.push(`unknown partial ${m}`), '')))
    .replace(/\{\{@htmlLang\}\}/g, l.htmlLang)
    .replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (_, k) => esc(d[k]));

  if (/\{\{|\}\}/.test(html)) errors.push(`${l.code}: unrendered placeholder left in output`);
  guard(l.code, html);
  mkdirSync(join(out, l.code), { recursive: true });
  writeFileSync(join(out, l.code, 'index.html'), html);
}

// Root: redirect to the saved choice, else the browser's language; links for no-JS readers.
const pick = locales.map((l) => `<li><a href="./${l.code}/" lang="${l.htmlLang}" hreflang="${l.htmlLang}">${esc(dicts[l.code]['meta.title'])}</a></li>`).join('\n');
writeFileSync(join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(dicts[source]['meta.title'])}</title>
<script>
(function () {
  var codes = ${JSON.stringify(locales.map((l) => l.code))}, saved = null;
  try { saved = localStorage.getItem('jfj-lang'); } catch (e) {}
  function match(tag) {
    tag = String(tag || '').toLowerCase();
    if (tag.indexOf('zh') === 0) return 'zh-hant'; // only Traditional so far; zh-Hans is an open decision
    if (tag.indexOf('ja') === 0) return 'ja';
    if (tag.indexOf('ko') === 0) return 'ko';
    if (tag.indexOf('en') === 0) return 'en';
    return null;
  }
  var code = codes.indexOf(saved) >= 0 ? saved : null;
  var langs = navigator.languages || [navigator.language];
  for (var i = 0; !code && i < langs.length; i++) code = match(langs[i]);
  location.replace('./' + (code || '${source}') + '/');
})();
</script>
</head>
<body style="font-family:system-ui,sans-serif;margin:2rem">
<ul>
${pick}
</ul>
</body>
</html>
`);
writeFileSync(join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
writeFileSync(join(out, '.nojekyll'), '');

if (errors.length) fail(errors);
console.log(`built ${locales.length} locales → dist/ (${locales.filter((l) => l.needsReview).map((l) => l.code).join(', ') || 'none'} flagged for review)`);

// Content-rule guard: no third-party scripts, no embedded media, noindex present.
function guard(code, html) {
  for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g))
    if (/^(https?:)?\/\//.test(m[1])) errors.push(`${code}: external script ${m[1]}`);
  if (/<(iframe|video|embed|object)\b/i.test(html)) errors.push(`${code}: embedded media is not allowed`);
  if (/youtube\.com|youtu\.be|tiktok\.com|twitter\.com\/.+\/video|x\.com\/.+\/video/i.test(html)) errors.push(`${code}: link to a video platform`);
  if (!/<meta name="robots" content="noindex/.test(html)) errors.push(`${code}: missing noindex`);
}

function fail(list) {
  console.error(`build failed:\n  - ${list.join('\n  - ')}`);
  process.exit(1);
}
