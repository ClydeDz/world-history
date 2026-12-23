# AGENTS.md: World History timeline

A single-page, horizontally scrolling world-history timeline, from the Big Bang to today. The deliverable is one standalone file, `index.html`, with ten colour-coded swimlanes.

This folder is **not a git repository**. The backups in `factcheck/` are the only history.

## Read next

| If you will... | Read |
|---|---|
| Add events, audit events, or change one event | [docs/workflows.md](docs/workflows.md) |
| Fact-check anything (checker rules, report format, search caps) | [docs/fact-checking.md](docs/fact-checking.md) |
| Change the page, the print list, the credit line, or the SEO and crawler files | [docs/page-and-print.md](docs/page-and-print.md) |

## Layout

| Path | Purpose |
|---|---|
| `data/01-…05-*.txt` | The events, one per line. The source of truth. |
| `src/template.html` | All page code: HTML, CSS, JS, print layout. Edit this, never `index.html`. |
| `build.mjs` | Checks `data/` and `config.json` (stops with `DATA ERRORS`), then writes `index.html`, `llms.txt`, `llms-full.txt`, `robots.txt` and, when `siteUrl` is set, `sitemap.xml`. Outputs are never edited by hand. Always rebuild after a change. |
| `config.json` | `creditName` and `creditUrl` for the "Created by" line. `siteUrl` is the public address, for SEO tags and the sitemap. |
| `seo.mjs`, `make-assets.mjs` | `seo.mjs` makes the head tags, the text list, `llms.txt`, `llms-full.txt`, `robots.txt` and `sitemap.xml` during the build. `make-assets.mjs` makes `og-image.png` and `apple-touch-icon.png`. |
| `apply-fixes.mjs` | The only safe way to change `data/`. It also writes `factcheck/changelog.jsonl`. |
| `audit.mjs`, `stage-gap.mjs` | Helpers for the audit and for new events (see Commands). |
| `factcheck/` | Briefs, chunks, reports, fixes, the changelog, and backups of `data/` and the template. |
| `factcheck/summary.json` | One `summary` sentence. The About dialog shows it as the "Fact-check:" line. |
| `docs/` | Detail pages for the tasks above. |
| `.github/workflows/publish-gh-pages.yml` | Copies `index.html` and the crawler and share files to `gh-pages` on a push to `main`. Never run yet. |

## Commands

```bash
node build.mjs                                  # validate data, write index.html
node build.mjs --chunks <round> [--only ids.json]  # also write fact-check chunks to factcheck/round-<round>/
node make-assets.mjs                            # redraw og-image.png and apple-touch-icon.png (needs Chrome)
node audit.mjs prepare 35                       # chunk every event into factcheck/audit/chunk-NN.txt
node audit.mjs compile                          # read report-NN.json, check coverage, write findings-all.json
node stage-gap.mjs stage <dir> <chunks>         # validate factcheck/<dir>/cand-*.txt, write staged.json + chunk files
node stage-gap.mjs finalize <dir> <fixes.json> <round>   # apply checker fixes, write add-fixes.json
node apply-fixes.mjs <fixes.json> <round>       # change data/*.txt and log each change
```

## Event format

`LANE|DATE|END|IMPORTANCE|TITLE|DESCRIPTION`

- **LANE**: `P` Politics & Empires, `W` Wars & Conflicts, `R` Revolutions & Reform, `E` Economy & Trade, `S` Science & Discovery, `T` Technology & Engineering, `X` Exploration & Geography, `D` Disasters & Pandemics, `C` Culture & Arts, `F` Religion & Philosophy.
- **DATE**: `[~]YEAR[/MONTH[/DAY]]`. A negative year is BCE (`-44/3/15` is 15 March 44 BCE). There is no year 0. `~` means approximate. A whole year of one million BCE or older shows as "N million years ago".
- **END**: same format, `now`, or empty for a single point in time.
- **IMPORTANCE**: 1 landmark, 2 major, 3 notable. It sets what the Highlights, Balanced and Everything switch shows. Candidates use 2 or 3 (`stage-gap.mjs` turns a 1 into a 2).
- **TITLE**: under 50 characters, neutral, no final full stop.
- **DESCRIPTION**: one sentence, at most 25 words, present tense, neutral. Use "about" for estimates. Add a qualifier ("traditionally", "estimates vary") when sources disagree. State a legend only as a legend.
- Never use a pipe character (`|`) in any field.
- **Event ID** is `FILE:LINE`, for example `04:380`. Reports and the changelog use it, so **line numbers must never shift**. Never insert or delete lines by hand. Use `apply-fixes.mjs`.

## Standing rules (do not break)

Rules 1, 2, 3, 5 and 6 come from the user. Rules 4 and 7 are working habits from earlier rounds.

1. The page shows only verified facts. Every new or changed event needs an independent fact-check with web search **before** it enters `data/`. Do not skip this for "obvious" events.
2. Add an event only if it is true **and** significant for a timeline of world history. Reject trivia.
3. Do not add "people" or "region" features or pages.
4. Ask before you remove an event.
5. Keep `index.html` standalone: it needs no other file to work. `llms.txt`, `robots.txt`, `sitemap.xml` and the two images only help search engines, AI tools and share previews. The default theme is light. Navigation hints live in the About dialog, not in a pop-up.
6. The original budget was $100 for the whole project, and the full audit alone cost about $46. Tell the user the scale before you start a run with many agents.
7. Events stop at the present (`NOW_YEAR` in `build.mjs`). Add no prediction or scheduled future event.

## Fact-checking in brief

Details and the report format are in [docs/fact-checking.md](docs/fact-checking.md).

- Use an independent checker agent with web search. It reads the sources it cites. It gets only its chunk and its instruction file, and it must not edit data files.
- Search caps: 60 per agent in the audit, 40 for new candidates, 34 for a re-check. The search limit is also shared by all agents in one turn (about 200). Plan chunks so the total fits.
- A report is evidence, not an order. Read the suggested text before you apply it, and keep each fix as small as the evidence needs.

## Verify (before you say it is done)

1. `node build.mjs` prints the event count. Check the total.
2. Start the preview "timeline" (`.claude/launch.json`, `python3 -m http.server 8765 --bind 127.0.0.1`) and open `http://127.0.0.1:8765/index.html`. Check the console, click the changed feature, then stop the preview.
3. For print changes, follow "Test a print change" in [docs/page-and-print.md](docs/page-and-print.md).
4. Say what you did not check (other browsers, the real print dialog).

## Gotchas

- Before a risky template change, copy it to `factcheck/template-before-<name>.html`.
- macOS: `sed -i` needs a suffix argument and `timeout` does not exist. Use `python3` for multi-line edits.
- Keep scratch files outside the project.
