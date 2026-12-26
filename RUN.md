# Run Near Knit

Requires Node.js 22 or later. No npm dependencies, accounts, API keys, server, or daemon are needed for the published-data demo. Commands below run from the project directory.

## Offline: a real Christmas approach

```sh
node cli.mjs --published --date 2026-12-25 --skill beginner --width 64
node cli.mjs --published --date 2026-12-25 --json > near-knit-chart.json
```

The included `christmas.json` contains sanitized NASA NeoWs observations fetched on 2026-12-26. The source mode remains `published`; this is not a live API request. It covers only 2026-12-25. Asking for an uncovered date stops with `OFFLINE_DATE_UNAVAILABLE`, not fabricated data or a hidden network request.

JSON contains `{result, pattern, storage}`. `result` includes the selected approach, ranked candidates, plan, provenance, decisions and fallbacks. `pattern` includes the binary chart, knitting row order, palette, float-catch positions and limitations. The output is a flat swatch, not a garment sizing or gauge prescription. Beginner selection still requires practising stranded colourwork and catching floats.

## Make a second, different gift

```sh
node cli.mjs --published --date 2026-12-25 --store .nk-store/demo --save-cache --remember
node cli.mjs --date 2026-12-25 --store .nk-store/demo --reuse
```

The first command explicitly records only the selected asteroid as already made and saves validated day observations. The second reads that history, selects another eligible asteroid, and identifies the reused data as `snapshot`. It makes no live request while the requested day is available in cache. It does not record the second choice unless `--remember` is also present.

`--remember` marks the selection immediately; use it only when you intend to add that gift to your made-history. Reading history does not itself write anything. By default the local directory is `.nk-store/`; change it with `--store DIRECTORY`. History and cache use versioned JSON files, private file permissions and atomic replacement. Invalid files or symlinks are refused and preserved; select a new store directory to continue without changing them. Do not run simultaneous writers against the same directory.

`--reuse` and `--save-cache` are independent. If a day is absent from cache, `--reuse` uses the selected provider: published data with `--published`, otherwise the live connector. Cache persistence occurs only after a ready result; it can include validated empty days examined during an explicitly allowed nearby search. No-match and blocked runs do not write history or cache.

## Live through the Fly connector

Inside an already configured Sprite, default mode discovers NASA with `sprite-env connectors find api.nasa.gov`, checks `match == connected`, then uses only its `connector.gateway_base_url` and the fixed NASA feed path. Credentials stay in the connector. A denied connector, rate limit, malformed response or transport error stops the run. There is no direct NASA fallback and no supplied-key option.

From the host, with these files already copied to the existing `near-knit` Sprite:

```sh
flyctl sprites exec -s near-knit -- node cli.mjs --date 2026-12-25 --skill beginner --width 64 --json
```

This command requires an existing authorized Sprite and NASA connector. It does not create an account, provision a Sprite or guarantee that use is free. The local offline recipe requires neither Fly nor a card. See `evidence/flight.json` for the separately captured real execution receipt; rerunning the command creates a new live request.

## Date recovery and controls

```sh
node cli.mjs --date 2026-12-25 --nearby --width 80 --skill intermediate
node cli.mjs --help
```

`--nearby` explicitly permits a search up to ±3 days, only after a valid empty date. The agent checks both equidistant days, prefers the nearest nonempty date group, and ranks unused Earth approaches in that group by lunar distance. It never expands the search after a 429, denied request or malformed response. A run makes at most seven day requests. All date changes appear in the plan and audit.

Exit status: `0` ready/help, `2` no matching unused approach, `1` acquisition, argument or local-state error. With `--json`, one JSON object is written even on failure. If persistence fails after chart generation, the chart remains available with a top-level `error`, `storage.error` and a nonzero exit status; the saved flags report only confirmed writes.

Focused local verification, no network:

```sh
node --test tests/cli.test.mjs
```
