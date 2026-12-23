// SEO and crawler output. build.mjs calls buildSeo() and writes what it returns.
// Nothing here edits data. All numbers come from the events, so they never go stale.
//
// What it makes:
//   head       tags for <head>: title, description, robots, canonical, Open Graph, Twitter, icons, JSON-LD
//   bodyText   a static text list of the landmark events (a text alternative to the canvas)
//   files      llms.txt, llms-full.txt, robots.txt and (when siteUrl is set) sitemap.xml
//
// config.json keys used: siteUrl (the public address of the page, for example https://name.github.io/repo/).
// Leave siteUrl empty until the page is live. Then the canonical link, og:url, the share images,
// the JSON-LD url and sitemap.xml are left out, because they need an absolute address.
import fs from 'node:fs';
import path from 'node:path';

export const SITE_NAME = 'World History';
export const SITE_TITLE = 'World History Timeline: From the Big Bang to Today';
export const OG_IMAGE = 'og-image.png';
export const TOUCH_ICON = 'apple-touch-icon.png';
export const THEME_COLOR = '#fbf9f4';

// The icon: a small stack of lanes in the lane colours. Used as the inline favicon and rendered to a PNG by make-assets.mjs.
export const ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
  '<rect width="64" height="64" rx="14" fill="#1b2230"/>' +
  '<rect x="9" y="10" width="26" height="6" rx="3" fill="#f5c542"/>' +
  '<rect x="30" y="19" width="22" height="6" rx="3" fill="#ef5350"/>' +
  '<rect x="14" y="28" width="30" height="6" rx="3" fill="#38bdf8"/>' +
  '<rect x="24" y="37" width="28" height="6" rx="3" fill="#7c93ff"/>' +
  '<rect x="10" y="46" width="20" height="6" rx="3" fill="#c084fc"/>' +
  '</svg>';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n) => n.toLocaleString('en-US');

// Reads siteUrl from config.json (already parsed by build.mjs). Returns '' or an address that ends with a slash.
export function readSiteUrl(cfg, errors) {
  const raw = String(cfg.siteUrl || '').trim();
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) { errors.push(`config.json: siteUrl must start with http:// or https:// (got "${raw}")`); return ''; }
  return raw.endsWith('/') ? raw : raw + '/';
}

// The era list lives in the page template. Read it from there so the names never differ.
function readEras(root) {
  const src = fs.readFileSync(path.join(root, 'src', 'template.html'), 'utf8');
  const m = src.match(/const ERAS = (\[[\s\S]*?\n\]);/);
  if (!m) throw new Error('seo.mjs: cannot find "const ERAS = [...]" in src/template.html');
  return new Function('return ' + m[1])();
}

function eraOf(eras, a) {
  return eras.find((e) => a >= e.a && a < e.b) || eras[eras.length - 1];
}

export function buildSeo({ root, events, meta, siteUrl, laneNames, laneOrder, lastYear, warn }) {
  const total = events.length;
  const lanes = [...laneOrder].map((k) => laneNames[k]);
  const eras = readEras(root);
  const levels = { 1: 0, 2: 0, 3: 0 };
  for (const e of events) levels[e.imp]++;

  const description =
    `Explore ${num(total)} events from the Big Bang to today on a scrolling world history timeline. ` +
    'Ten colour-coded lanes cover politics, wars, science and culture.';
  if (description.length > 160) warn.push(`SEO description is ${description.length} characters. Search results cut it near 160.`);
  if (SITE_TITLE.length > 60) warn.push(`SEO title is ${SITE_TITLE.length} characters. Search results cut it near 60.`);

  // ---------- head ----------
  const abs = (f) => (siteUrl ? siteUrl + f : '');
  const tags = [];
  const add = (s) => tags.push(s);
  add(`<title>${esc(SITE_TITLE)}</title>`);
  add(`<meta name="description" content="${esc(description)}">`);
  add('<meta name="robots" content="index, follow, max-image-preview:large">');
  if (siteUrl) add(`<link rel="canonical" href="${esc(siteUrl)}">`);
  add(`<meta name="theme-color" content="${THEME_COLOR}">`);
  add(`<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(ICON_SVG)}">`);
  add(`<link rel="apple-touch-icon" href="${TOUCH_ICON}">`);
  add('<meta property="og:type" content="website">');
  add(`<meta property="og:site_name" content="${esc(SITE_NAME)}">`);
  add(`<meta property="og:title" content="${esc(SITE_TITLE)}">`);
  add(`<meta property="og:description" content="${esc(description)}">`);
  if (siteUrl) {
    add(`<meta property="og:url" content="${esc(siteUrl)}">`);
    add(`<meta property="og:image" content="${esc(abs(OG_IMAGE))}">`);
    add('<meta property="og:image:width" content="1200">');
    add('<meta property="og:image:height" content="630">');
    add(`<meta property="og:image:alt" content="${esc(SITE_NAME + ': ' + num(total) + ' events in ten colour-coded lanes, from the Big Bang to today')}">`);
  }
  add(`<meta name="twitter:card" content="${siteUrl ? 'summary_large_image' : 'summary'}">`);
  add(`<meta name="twitter:title" content="${esc(SITE_TITLE)}">`);
  add(`<meta name="twitter:description" content="${esc(description)}">`);
  if (siteUrl) add(`<meta name="twitter:image" content="${esc(abs(OG_IMAGE))}">`);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    headline: SITE_TITLE,
    description,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Any',
    inLanguage: 'en',
    isAccessibleForFree: true,
    about: 'World history from the Big Bang to the present',
  };
  if (siteUrl) ld.url = siteUrl;
  add(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  // With scripts off the page cannot draw the timeline. Show the text list instead.
  add('<noscript><style>header.top .tools,#chips,#ovwrap,main{display:none!important}html,body{height:auto}body{display:block;overflow:auto}header.top{padding-bottom:9px}' +
    '#seo-text{position:static!important;width:auto!important;height:auto!important;margin:0 auto!important;padding:24px 16px!important;' +
    'overflow:visible!important;clip:auto!important;clip-path:none!important;white-space:normal!important;max-width:820px;line-height:1.5}' +
    '#seo-text h2,#seo-text h3{font-family:var(--serif)}</style></noscript>');
  const head = tags.join('\n');

  // ---------- static text for crawlers and screen readers ----------
  const landmarks = events.filter((e) => e.imp === 1);
  let body = `<section id="seo-text" aria-label="Landmark events, as text">\n`;
  body += `<h2>World history timeline: ${num(landmarks.length)} landmark events</h2>\n`;
  body += `<p>This timeline holds ${num(total)} events from the Big Bang to ${lastYear}, in ten lanes: ${esc(lanes.join(', '))}. `;
  body += `The interactive timeline draws them on a canvas and needs JavaScript. This list gives the ${num(landmarks.length)} landmark events in time order.</p>\n`;
  const byEra = new Map(eras.map((e) => [e.n, []]));
  for (const e of landmarks) byEra.get(eraOf(eras, e.a.a).n).push(e);
  for (const era of eras) {
    const list = byEra.get(era.n);
    if (!list.length) continue;
    body += `<h3>${esc(era.n)}</h3>\n<ul>\n`;
    for (const e of list) body += `<li><strong>${esc(e.title)}</strong> (${esc(e.label)}): ${esc(e.desc)}</li>\n`;
    body += '</ul>\n';
  }
  body += '</section>';

  // ---------- llms.txt and llms-full.txt ----------
  const fc = meta.factcheck && meta.factcheck.summary ? meta.factcheck.summary : '';
  const rel = (f) => (siteUrl ? siteUrl + f : f);
  const home = siteUrl || 'index.html';
  let llms = `# ${SITE_NAME}\n\n`;
  llms += `> A single-page, horizontally scrolling timeline of world history, from the Big Bang to ${lastYear}. `;
  llms += `It holds ${num(total)} events in ten colour-coded lanes. Each event has a date, a title and a one-sentence description.\n\n`;
  llms += `The page draws the events on a canvas, so a crawler that reads only HTML sees the ${num(landmarks.length)} landmark events as a text list. `;
  llms += `The file llms-full.txt gives every event as plain text, in time order, grouped by period.\n\n`;
  llms += `## Pages\n\n`;
  llms += `- [${SITE_NAME} timeline](${home}): the interactive timeline. Drag or use the arrow keys to move through time, zoom, search, and choose how much detail to show.\n`;
  llms += `- [All ${num(total)} events as plain text](${rel('llms-full.txt')}): every event, grouped by period, with its date, lane and description.\n\n`;
  llms += `## About the data\n\n`;
  llms += `- Lanes: ${lanes.join('; ')}.\n`;
  llms += `- Detail levels: ${num(levels[1])} landmark events, ${num(levels[2])} major events and ${num(levels[3])} notable events.\n`;
  llms += `- Dates: BCE and CE. "c." marks an approximate date. Events older than one million years use "years ago". Dates for ancient and prehistoric events are scholarly estimates.\n`;
  llms += `- Scope: a curated overview, not a complete record. It holds no prediction and no future event.\n`;
  if (fc) llms += `- Fact-check: ${fc}\n`;
  llms += `- Updated: ${meta.built}.\n`;

  let full = `# ${SITE_NAME}: all ${num(total)} events\n\n`;
  full += `> Every event on the ${SITE_NAME} timeline, from the Big Bang to ${lastYear}, in time order and grouped by period. `;
  full += `Each line gives the date, the title, the lane and a one-sentence description.\n\n`;
  full += `Lanes: ${lanes.join('; ')}.\n\n`;
  const grouped = new Map(eras.map((e) => [e.n, []]));
  for (const e of events) grouped.get(eraOf(eras, e.a.a).n).push(e);
  for (const era of eras) {
    const list = grouped.get(era.n);
    if (!list.length) continue;
    full += `## ${era.n} (${num(list.length)} events)\n\n`;
    for (const e of list) full += `- ${e.label}: ${e.title} [${laneNames[e.lane]}]. ${e.desc}\n`;
    full += '\n';
  }

  // ---------- robots.txt and sitemap.xml ----------
  let robots = 'User-agent: *\nAllow: /\n';
  if (siteUrl) robots += `\nSitemap: ${siteUrl}sitemap.xml\n`;
  const files = { 'llms.txt': llms, 'llms-full.txt': full, 'robots.txt': robots };
  if (siteUrl) {
    files['sitemap.xml'] =
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      `  <url>\n    <loc>${esc(siteUrl)}</loc>\n    <lastmod>${meta.built}</lastmod>\n  </url>\n</urlset>\n`;
  }
  return { head, bodyText: body, files, description };
}
