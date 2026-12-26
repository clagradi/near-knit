#!/usr/bin/env node
import { readFile, mkdir, lstat, writeFile, rename, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { runAgent } from './agent.mjs';
import { createPattern } from './pattern.mjs';
import { createNasaProvider, createPublishedProvider, sanitizeDay, validateDate } from './nasa.mjs';
import christmas from './christmas.json' with { type: 'json' };

export const HELP = `Near Knit — a bounded personal asteroid-to-knitting agent (Node 22+)

Usage: node cli.mjs [options]
  --date YYYY-MM-DD     Requested approach date (default: ${christmas.source.date})
  --skill LEVEL         beginner (default), intermediate, advanced
  --width STITCHES      Whole stitch width, 40–120 (default: 64)
  --nearby              Allow nearest ±1–3 days only after an empty valid date
  --published           Use the included NASA snapshot, fully offline
  --remember            Explicitly mark only the selected asteroid as already made
  --reuse               Reuse saved day snapshots; if absent, use selected provider
  --save-cache          Save validated acquired days after a ready result
  --store DIRECTORY     Local history/cache directory (default: .nk-store/)
  --json                Emit one JSON object: result, pattern, storage
  --help                Show this help; no provider or storage access

Default provider: NASA through the Sprite connector only. No API key, direct
NASA fallback, server, or daemon. History is read when present; writing needs
--remember. Cache use and cache writing require separate explicit flags.

Offline example:
  node cli.mjs --published --date ${christmas.source.date} --skill beginner --width 64
Exit codes: 0 ready/help, 2 no matching unused approach, 1 blocked/error.
`;

class CliError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new CliError(code, message); };
const VALUE_OPTIONS = new Map([['--date', 'date'], ['--skill', 'skill'], ['--width', 'width'], ['--store', 'store']]);
const BOOL_OPTIONS = new Map([['--nearby', 'allowNearbyDates'], ['--published', 'published'],
  ['--remember', 'remember'], ['--reuse', 'reuseSnapshot'], ['--save-cache', 'saveSnapshot'], ['--json', 'json'], ['--help', 'help']]);

export function parseArguments(args) {
  const options = { date: christmas.source.date, skill: 'beginner', width: 64, store: '.nk-store' };
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (seen.has(flag)) fail('ARGUMENT_ERROR', `Repeated option: ${flag}.`);
    seen.add(flag);
    if (BOOL_OPTIONS.has(flag)) { options[BOOL_OPTIONS.get(flag)] = true; continue; }
    if (!VALUE_OPTIONS.has(flag)) fail('ARGUMENT_ERROR', 'Unknown option or positional argument. Run --help for supported options.');
    const value = args[++index];
    if (typeof value !== 'string' || !value.trim() || value.startsWith('--')) fail('ARGUMENT_ERROR', `Missing value for ${flag}.`);
    options[VALUE_OPTIONS.get(flag)] = value;
  }
  if (options.help) return options;
  try { validateDate(options.date); } catch { fail('ARGUMENT_ERROR', 'Date must be a real calendar date in YYYY-MM-DD format.'); }
  if (!['beginner', 'intermediate', 'advanced'].includes(options.skill)) fail('ARGUMENT_ERROR', 'Skill must be beginner, intermediate, or advanced.');
  if (!/^\d+$/.test(String(options.width)) || !Number.isInteger(Number(options.width)) || Number(options.width) < 40 || Number(options.width) > 120) fail('ARGUMENT_ERROR', 'Width must be a whole number from 40 to 120 stitches.');
  options.width = Number(options.width);
  if (options.store.includes('\0')) fail('ARGUMENT_ERROR', 'Store directory is invalid.');
  return options;
}

async function checkStore(directory) {
  try {
    const stat = await lstat(directory);
    if (stat.isSymbolicLink() || !stat.isDirectory()) fail('STORE_UNSAFE', 'Store must be a real directory, not a symlink or file.');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      if (error instanceof CliError) throw error;
      fail('STORE_UNAVAILABLE', 'Cannot inspect local storage. Choose an accessible --store directory.');
    }
  }
}
async function readJson(path, limit) {
  try {
    const stat = await lstat(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) fail('STORE_UNSAFE', 'Local state must be a regular, bounded JSON file.');
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    if (error instanceof CliError) throw error;
    fail('STORE_INVALID', 'Local state is unreadable or malformed. Preserve it and select a different --store directory.');
  }
}
async function atomicJson(directory, filename, data) {
  const temporary = join(directory, `.${filename}.${randomUUID()}.tmp`);
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await checkStore(directory);
    // Refuse existing symlinks before replacing the local state file.
    await readJson(join(directory, filename), 10 * 1024 * 1024);
    await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await rename(temporary, join(directory, filename));
  } catch (error) {
    if (error instanceof CliError) throw error;
    fail('STORE_WRITE_FAILED', 'Could not save local state. The chart may be ready, but this write is unconfirmed.');
  } finally { await unlink(temporary).catch(() => {}); }
}
async function loadState(options) {
  const directory = resolve(options.store);
  await checkStore(directory);
  const savedHistory = await readJson(join(directory, 'history.json'), 1024 * 1024);
  if (savedHistory !== undefined && (!savedHistory || savedHistory.version !== 1 || !Array.isArray(savedHistory.items) ||
      savedHistory.items.some(item => !item || !/^\d+$/.test(item.id) || typeof item.date !== 'string' || typeof item.madeAt !== 'string'))) {
    fail('STORE_INVALID', 'Local made-history has an invalid schema. Use a separate --store; existing data was preserved.');
  }
  const snapshots = new Map();
  let cacheLoaded = false;
  if (options.reuseSnapshot || options.saveSnapshot) {
    const cache = await readJson(join(directory, 'cache.json'), 10 * 1024 * 1024);
    if (cache !== undefined) {
      if (!cache || cache.version !== 1 || !Array.isArray(cache.days)) fail('STORE_INVALID', 'Local day cache has an invalid schema. Use a separate --store.');
      try {
        for (const day of cache.days) {
          const clean = sanitizeDay(day, { date: day?.source?.date });
          if (snapshots.has(clean.source.date)) throw Error('duplicate');
          snapshots.set(clean.source.date, clean);
        }
      } catch { fail('STORE_INVALID', 'Local day cache contains invalid NASA records. It was not used or overwritten.'); }
      cacheLoaded = true;
    }
  }
  return { directory, history: savedHistory?.items ?? [], snapshots, cacheLoaded };
}

function render({ result, pattern, storage }) {
  if (result.status !== 'ready') return `Near Knit: ${result.status}. ${result.error?.message ?? result.audit.at(-1)?.message ?? result.reason}\n`;
  const selected = result.selected;
  const lines = [`Near Knit: ${selected.name} on ${selected.date}`,
    `${selected.lunarDistance.toFixed(3)} lunar distances · ${result.source.mode} NASA data · observed ${result.source.retrievedAt}`,
    `Chart: ${pattern.width} × ${pattern.height} stitches · ${result.plan.skill} · ${pattern.catchPlan.length} float-catch instructions`,
    ...result.plan.reasons, `Source: ${selected.sourceUrl}`,
    ...(pattern.warnings ?? []),
    storage.remembered ? 'Selected asteroid recorded as already made.' : 'Not marked as made; add --remember when you choose to record it.',
    storage.cacheSaved ? 'Validated day cache saved locally.' : 'Day cache was not written.',
    'Use --json for the complete chart, row instructions, catch plan, and audit trace.'];
  return `${lines.join('\n')}\n`;
}

/** Injectable live provider keeps CLI checks hermetic; normal use discovers sprite-env. */
export async function runCli(args, { stdout = process.stdout, liveProvider, now = () => new Date().toISOString() } = {}) {
  const wantsJson = args.includes('--json');
  let envelope;
  let exitCode = 1;
  try {
    const options = parseArguments(args);
    if (options.help) { stdout.write(HELP); return 0; }
    const state = await loadState(options);
    const provider = options.published ? createPublishedProvider(christmas) : (liveProvider ?? createNasaProvider());
    const result = await runAgent({ date: options.date, skill: options.skill, width: options.width,
      allowNearbyDates: Boolean(options.allowNearbyDates), history: state.history,
      reuseSnapshot: Boolean(options.reuseSnapshot), saveSnapshot: Boolean(options.saveSnapshot) },
    { provider, snapshots: state.snapshots });
    const pattern = result.status === 'ready' ? createPattern(result.selected, { skill: options.skill, width: options.width }) : null;
    const storage = { remembered: false, cacheSaved: false, cacheLoaded: state.cacheLoaded,
      historyCount: state.history.length };
    envelope = { result, pattern, storage };
    if (result.status === 'ready') {
      if (options.remember) {
        state.history.push({ id: result.selected.id, date: result.selected.date, madeAt: now() });
        await atomicJson(state.directory, 'history.json', { version: 1, items: state.history });
        storage.remembered = true;
        storage.historyCount = state.history.length;
      }
      if (options.saveSnapshot) {
        await atomicJson(state.directory, 'cache.json', { version: 1, days: [...state.snapshots.values()] });
        storage.cacheSaved = true;
      }
    }
    exitCode = result.status === 'ready' ? 0 : result.status === 'no-match' ? 2 : 1;
  } catch (error) {
    const safe = error instanceof CliError;
    const issue = { code: safe ? error.code : 'CLI_FAILED', message: safe ? error.message : 'The CLI could not complete this run. No success is claimed.' };
    if (envelope) {
      envelope.storage.error = issue;
    } else {
      envelope = { result: { status: 'blocked', selected: null, candidates: [], plan: null,
        audit: [{ step: 'stop', ...issue }], fallbacks: [], source: null, reason: issue.code, error: issue },
      pattern: null, storage: { remembered: false, cacheSaved: false } };
    }
    envelope.error = issue;
  }
  stdout.write(wantsJson ? `${JSON.stringify(envelope)}\n` :
    `${render(envelope)}${envelope.error ? `Local operation failed: ${envelope.error.message}\n` : ''}`);
  return exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await runCli(process.argv.slice(2));
}
