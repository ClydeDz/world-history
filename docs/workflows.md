# Workflows

Read `fact-checking.md` first for the checker rules and the report format.

## Conventions

- **Backup before any data change**: `cp -R data factcheck/data-before-<name>`. The folder is not a git repository, so backups are the only history.
- **Event ID** is `FILE:LINE`, for example `04:380`. Reports and `factcheck/changelog.jsonl` use it, so line numbers must never shift. `apply-fixes.mjs` keeps them stable: a removal becomes a `# REMOVED (round N)` comment, and an addition goes at the end of a file. Never insert or delete lines by hand.
- **Round number**: use the next number after the last `round` in `factcheck/changelog.jsonl` (`tail -1 factcheck/changelog.jsonl`).
- **Which data file** holds an event: year up to 476 CE in `01`, to 1499 in `02`, to 1799 in `03`, to 1945 in `04`, later in `05`. `stage-gap.mjs finalize` sets this for you. You need it only for a hand-written `add` entry.
- **Fix files** are JSON arrays for `apply-fixes.mjs`:
  - Edit: `{"id":"01:12","set":{"date":"~-3300","end":"","imp":2,"title":"..","desc":"..","lane":"T"},"why":".."}` (any subset of `date`, `end`, `imp`, `title`, `desc`, `lane`).
  - Remove: `{"id":"01:30","remove":true,"why":".."}`
  - Add: `{"add":"X|~1000||2|Title|Description","file":"02","why":".."}` (six fields, no extra pipe).
- Always finish with the checks in `AGENTS.md` ("Verify").

## A. Add new events

1. **Backup** `data/`.
2. **Research**: copy `factcheck/gap-6/research-brief.md` into `factcheck/<dir>/` and edit the stretch, the lane hints and the caps. Write `existing.txt` there: `DATE|LANE|TITLE` of the nearby events, so the researcher does not repeat events. No script writes it. Run the researcher. It writes `cand-<LETTER>.txt` (event lines, no header, importance 2 or 3) and `cand-<LETTER>.sources.txt`.
3. **Stage**: `node stage-gap.mjs stage <dir> <chunks>`. It validates the lines, writes `staged.json` and `chunk-N.txt`, and prints `PROBLEMS` and `POSSIBLE DUPLICATES`. Fix or drop those candidates. Run it again.
4. **Check**: copy `factcheck/gap-6/INSTRUCTIONS.md` into the dir and adapt it. Start one independent checker per `chunk-N.txt`. Each writes `report-N.json`.
5. **Decide**: write `fixes.json` from the findings. Candidate IDs look like `G-A01`: `{"id":"G-A01","remove":true,"why":".."}` or `{"id":"G-A01","set":{"date":"..","desc":".."}}`. A candidate that no fix removes is added as it is.
6. **Finalize**: `node stage-gap.mjs finalize <dir> fixes.json <round>` writes `add-fixes.json`. Then `node apply-fixes.mjs factcheck/<dir>/add-fixes.json <round>`.
7. **Build and verify**.

## B. Audit or re-check existing events

1. **Backup** `data/`.
2. `node audit.mjs prepare 35` writes `factcheck/audit/chunk-NN.txt` and `index.json`. Start one checker per chunk with `factcheck/audit/INSTRUCTIONS.md`. Each writes `report-NN.json` in the same folder. Add `RECHECK-NOTE.md` to the prompt for lines that lacked a good source.
3. `node audit.mjs compile` checks that every id is covered and writes `findings-all.json`. Read `PROBLEMS` first. Start a new checker for any chunk with a missing or bad report.
4. Review each finding yourself (see "Applying findings" in `fact-checking.md`). Write `fixes.json` with the edits you accept.
5. `node apply-fixes.mjs fixes.json <round>`, then build.
6. To re-check only the lines you changed: write their ids to `ids.json` and run `node build.mjs --chunks <round> --only ids.json`. The chunks mark lines as `EDITED Rn` or `NEW Rn` from the changelog. Run checkers on `factcheck/round-<round>/`.
7. Update `factcheck/summary.json` if the claims about the audit changed.

## C. Change one event

1. Backup `data/`. Find the line: `grep -n "Title text" data/*.txt`. The event ID is `FILE:LINE` (file prefix and line number).
2. If the change touches a fact (date, name, number, claim), fact-check the new text first, in the same way as in A step 4.
3. Write a one-item fixes file and run `node apply-fixes.mjs <fixes.json> <round>`. This keeps the changelog complete.
4. Build and verify.
