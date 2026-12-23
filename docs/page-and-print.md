# Page and print

All page code is in `src/template.html`: one `<style>`, the HTML and one `<script>`. `build.mjs` replaces five placeholders in it: `/*__EVENTS__*/[]`, `/*__META__*/{}`, `/*__CREDIT__*/{}`, `<!--__SEO_HEAD__-->` (in `<head>`) and `<!--__SEO_TEXT__-->` (after `#print`). Keep them exactly as they are. The build stops if a `<!--__SEO_…-->` marker is missing.

## Template map

- **Data**: `EV` holds one object per event: `{id, l (lane), a (start), b (end or null), i (importance), t (title), d (description), s (date label), m (matches the search box)}`. `a` and `b` are astronomical years with a fraction for the month. Astronomical years have a year 0, so a BCE year in a data file is one higher here (44 BCE is -43).
- **Lanes and eras**: `LANES` and `LANE` give lane names, icons and keys. `ERAS` is a list of `{n, s?, a, b, h}`: name, short name, start, end and hue. The time axis is piecewise linear, with a different pixels-per-year in each stretch.
- **State**: `S = {zoom, detail, off, q, ...}`. `S.detail` is 1, 2 or 3 and is set by the `.seg button[data-d]` buttons. The page shows an event when `e.i <= S.detail`. The default is 2 (Balanced).
- **Theme**: light by default (`data-theme="light"` on `<html>`). The `#theme` button toggles it.
- **Focus mode**: the `F` key hides the header and filters. The page keeps the choice in `localStorage` under `tl-focus`.
- **About dialog** (`#dlg`): the text lists the controls, the keys, the print list and the fact-check summary (from `factcheck/summary.json`).
- **Credit**: `config.json` has `creditName` and `creditUrl`. `build.mjs` injects them as `CREDIT`, and `creditHtml()` builds the "Created by" line for the About dialog and the print list. An empty name hides it. A URL must start with `http://` or `https://`, or the build stops.
- **Text to keep in step**: when you change a feature, update the About dialog bullets, the intro text in `buildPrint()` and the button `title` attributes.
- **Test hook**: `window.__timeline` exposes `{S, EV, render, setZoom, select, X, by, bx, TOTAL, buildPrint}`.

## SEO, share and crawler files

`seo.mjs` makes all of this from the events, so no number goes stale. `build.mjs` calls it and writes the files next to `index.html`.

| Output | What it is |
|---|---|
| Head tags (in `index.html`) | Title, description (about 150 characters), robots, theme colour, inline SVG favicon, `apple-touch-icon`, Open Graph, Twitter card, JSON-LD (`WebApplication`) |
| `#seo-text` (in `index.html`) | A list of the landmark events (importance 1) by era. It is hidden with the standard screen-reader-only CSS, so it is a text alternative to the canvas. With scripts off, a `<noscript>` style shows it as the page |
| `llms.txt`, `llms-full.txt` | The summary for AI tools, and every event as plain text by era |
| `robots.txt`, `sitemap.xml` | Crawl rules. The sitemap exists only when `siteUrl` is set |
| `og-image.png`, `apple-touch-icon.png` | Made by `node make-assets.mjs` (headless Chrome). Run it again after a big data or colour change |

- **`siteUrl`** in `config.json` is the public address, for example `https://name.github.io/repo/`. It is empty until the page is live. While it is empty, the canonical link, `og:url`, the share image tags, the JSON-LD `url` and `sitemap.xml` are left out, and the build prints a warning. The build stops if `siteUrl` does not start with `http://` or `https://`.
- Era names for the lists come from `ERAS` in the template (`seo.mjs` reads them from there). The head title is `SITE_TITLE` in `seo.mjs`. Keep the title under 60 characters and the description under 160. The build warns if it is longer.
- The workflow `.github/workflows/publish-gh-pages.yml` copies these files to `gh-pages`. They must be committed to `main`, because the workflow does not run the build.
- `robots.txt` and `sitemap.xml` work only at the root of a domain. On a project address such as `name.github.io/repo/` search engines ignore `robots.txt`. Submit the sitemap in Search Console instead.
- **Not checked**: how Google, Bing or a social site shows the page, and screen-reader behaviour of `#seo-text`. Test with the Rich Results Test and a share-preview tool after the page is live.

## Print list

- On screen `#print` is hidden. In `@media print` the header, `main`, the tooltip and the dialog are hidden and `#print` shows.
- `buildPrint()` runs on the print button, on `beforeprint` and on a change of `matchMedia('print')`. It rebuilds only when `S.detail` differs from `printLevel`. So the list follows the detail switch: Highlights prints importance 1, Balanced 1 and 2, Everything all. Lane chips do not filter it.
- **Rows**: `printCuts()` lists the period boundaries. `splitPeriod()` splits a period with more than 26 events at its middle year and drops empty halves. The last boundary is 2027, so the last row reads "2021 to 2026". Era names appear as band rows with an event count.
- **Layout**: `@page` is A4 with 14 mm and 12 mm margins. The table `.pt` has two columns: period (28 mm) and events. Each event `.pe` has a left bar in its lane colour (`--c: var(--c-<lane>)`). There is no lane text on an event line.
- **Footer**: `.pf` is `position:fixed` at the bottom, so Chrome repeats the colour key on every page. A repeating `tfoot` row (12.5 mm high) keeps content clear of it. The browser's own "Headers and footers" print in the page margin (not checked in a real print dialog).
- **Credit row**: the last `<tr class="pcr">` in the table body. It sits inside the table so that it flows above the footer space.
- **Known limit**: a period row that crosses a page break leaves the period cell blank on the next page.

## Test a print change

1. Build, then copy `index.html` to a scratch folder. Add `<script>document.querySelector('.seg button[data-d="1"]').click();</script>` before `</body>` to choose a level (1, 2 or 3).
2. Print it with headless Chrome:
   `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=4000 --print-to-pdf=out.pdf file:///path/to/copy.html`
3. Count pages: `strings out.pdf | grep -c "/Type /Page$"`.
4. Look at the first page, a middle page and the last page. `sips` renders only page 1 of a PDF. To see other pages, render them with a small PDFKit script or open the PDF in Preview.
5. In the preview page, call `__timeline.buildPrint()` at each level and check the DOM: event counts, the footer key (10 items), the credit row, and no empty rows.
6. Report what you did not check. The real print dialog and other browsers are not covered by headless Chrome.
