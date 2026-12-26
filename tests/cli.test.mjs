import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir, lstat, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli, parseArguments } from '../cli.mjs';
import { createPublishedProvider } from '../nasa.mjs';
import christmas from '../christmas.json' with { type: 'json' };

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'near-knit-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
async function invoke(args, dependencies = {}) {
  let output = '';
  const code = await runCli(args, { stdout: { write: chunk => { output += chunk; } }, ...dependencies });
  return { code, output, data: args.includes('--json') && !args.includes('--help') ? JSON.parse(output) : null };
}
const offline = ['--published', '--date', '2026-12-25', '--json'];
const forbiddenProvider = { fetchDay() { throw Error('A cloud request must not run in this test.'); } };

test('offline CLI produces exactly one JSON with chart and no storage side effects', async t => {
  const root = await temporary(t);
  const store = join(root, 'absent');
  const { code, output, data } = await invoke([...offline, '--store', store], { liveProvider: forbiddenProvider });
  assert.equal(code, 0);
  assert.equal(output.trim().split('\n').length, 1);
  assert.equal(data.result.status, 'ready');
  assert.equal(data.result.source.mode, 'published');
  assert.equal(data.result.selected.id, '3959221');
  assert.equal(data.pattern.width, 64);
  assert.equal(data.pattern.rows.length, data.pattern.height);
  assert.equal(data.storage.remembered, false);
  await assert.rejects(() => lstat(store), { code: 'ENOENT' });
});

test('remember saves only selected ID and future runs skip it without rewriting', async t => {
  const store = await temporary(t);
  const first = await invoke([...offline, '--store', store, '--remember']);
  assert.equal(first.data.storage.remembered, true);
  const before = await readFile(join(store, 'history.json'), 'utf8');
  const history = JSON.parse(before);
  assert.equal(history.items.length, 1);
  assert.deepEqual(Object.keys(history.items[0]).sort(), ['date', 'id', 'madeAt']);
  assert.equal(history.items[0].id, first.data.result.selected.id);
  const second = await invoke([...offline, '--store', store]);
  assert.equal(second.code, 0);
  assert.notEqual(second.data.result.selected.id, first.data.result.selected.id);
  assert.equal(second.data.result.fallbacks[0].type, 'history');
  assert.equal(await readFile(join(store, 'history.json'), 'utf8'), before);
  assert.equal((await lstat(join(store, 'history.json'))).mode & 0o777, 0o600);
});

test('save-cache stores validated day then reuse avoids even an injected live provider', async t => {
  const store = await temporary(t);
  const first = await invoke([...offline, '--store', store, '--save-cache']);
  assert.equal(first.data.storage.cacheSaved, true);
  const cacheText = await readFile(join(store, 'cache.json'), 'utf8');
  assert.equal(JSON.parse(cacheText).days.length, 1);
  assert.doesNotMatch(cacheText, /api_key|Authorization/);
  const reused = await invoke(['--date', '2026-12-25', '--json', '--store', store, '--reuse'], { liveProvider: forbiddenProvider });
  assert.equal(reused.code, 0);
  assert.equal(reused.data.result.source.mode, 'snapshot');
  assert.equal(reused.data.storage.cacheLoaded, true);
  assert.equal(reused.data.storage.cacheSaved, false);
  assert.equal(await readFile(join(store, 'cache.json'), 'utf8'), cacheText);
});

test('a cache is ignored unless reuse is explicitly requested', async t => {
  const store = await temporary(t);
  await invoke([...offline, '--store', store, '--save-cache']);
  let calls = 0;
  const provider = createPublishedProvider(christmas);
  const result = await invoke(['--json', '--store', store], { liveProvider: { async fetchDay(date) { calls++; return provider.fetchDay(date); } } });
  assert.equal(calls, 1);
  assert.equal(result.data.result.source.mode, 'published');
  assert.equal(result.data.storage.cacheLoaded, false);
});

test('missing cache with reuse explicitly falls through to selected offline provider', async t => {
  const root = await temporary(t);
  const store = join(root, 'absent');
  const result = await invoke([...offline, '--reuse', '--store', store]);
  assert.equal(result.code, 0);
  assert.equal(result.data.storage.cacheLoaded, false);
  assert.equal(result.data.result.source.mode, 'published');
  await assert.rejects(() => lstat(store), { code: 'ENOENT' });
});

test('no-match published day reports exit 1 as unavailable coverage and writes no state', async t => {
  const store = await temporary(t);
  const result = await invoke([...offline.filter(value => value !== '2026-12-25' && value !== '--date'), '--date', '2027-01-01', '--store', store, '--remember', '--save-cache']);
  assert.equal(result.code, 1);
  assert.equal(result.data.result.reason, 'OFFLINE_DATE_UNAVAILABLE');
  assert.equal(result.data.pattern, null);
  await assert.rejects(() => lstat(join(store, 'history.json')), { code: 'ENOENT' });
  await assert.rejects(() => lstat(join(store, 'cache.json')), { code: 'ENOENT' });
});

test('valid empty selected-provider day exits 2 and saves nothing', async t => {
  const store = await temporary(t);
  const empty = { ...christmas, records: [] };
  const result = await invoke(['--json', '--remember', '--save-cache', '--store', store], { liveProvider: createPublishedProvider(empty) });
  assert.equal(result.code, 2);
  assert.equal(result.data.result.status, 'no-match');
  assert.equal(result.data.storage.cacheSaved, false);
  await assert.rejects(() => lstat(join(store, 'cache.json')), { code: 'ENOENT' });
});

test('argument mistakes fail before acquisition and always return one JSON', async t => {
  const store = await temporary(t);
  const invalidCases = [ ['--width', '40.5'], ['--width', '4e1'], ['--width', '120x'],
    ['--date', '2026-02-30'], ['--skill', 'wizard'], ['--width'], ['--nearby', '--nearby'],
    ['--unknown'], ['stray'], ['--store', ''], ['--reuse=true'] ];
  for (const flags of invalidCases) {
    const result = await invoke(['--json', '--store', store, ...flags], { liveProvider: forbiddenProvider });
    assert.equal(result.code, 1);
    assert.equal(result.data.result.status, 'blocked');
    assert.equal(result.data.result.reason, 'ARGUMENT_ERROR');
    assert.equal(result.output.trim().split('\n').length, 1);
  }
});

test('help has no storage or provider side effect', async () => {
  const result = await invoke(['--help', '--store', '/path/that/does/not/exist'], { liveProvider: forbiddenProvider });
  assert.equal(result.code, 0);
  assert.match(result.output, /--remember/);
  assert.match(result.output, /--published/);
  assert.match(result.output, /No API key/);
});

test('corrupt history is preserved and blocks acquisition and writes', async t => {
  const store = await temporary(t);
  for (const raw of ['{broken', 'null', '[]', '{"version":1,"items":[{"id":"bad"}]}']) {
    await writeFile(join(store, 'history.json'), raw);
    const result = await invoke([...offline, '--remember', '--store', store], { liveProvider: forbiddenProvider });
    assert.equal(result.code, 1);
    assert.equal(result.data.result.reason, 'STORE_INVALID');
    assert.equal(await readFile(join(store, 'history.json'), 'utf8'), raw);
  }
});

test('corrupt cache is ignored without cache flags and rejected without overwriting on reuse', async t => {
  const store = await temporary(t);
  await writeFile(join(store, 'cache.json'), 'null');
  const normal = await invoke([...offline, '--store', store]);
  assert.equal(normal.code, 0);
  const reuse = await invoke([...offline, '--store', store, '--reuse']);
  assert.equal(reuse.code, 1);
  assert.equal(reuse.data.result.reason, 'STORE_INVALID');
  assert.equal(await readFile(join(store, 'cache.json'), 'utf8'), 'null');
});

test('symlink store and symlink state file are refused', async t => {
  const root = await temporary(t);
  const real = join(root, 'real');
  const link = join(root, 'link');
  await mkdir(real);
  await symlink(real, link);
  const linkedStore = await invoke([...offline, '--store', link]);
  assert.equal(linkedStore.data.result.reason, 'STORE_UNSAFE');
  const outside = join(root, 'outside.json');
  await writeFile(outside, '{"version":1,"items":[]}');
  await symlink(outside, join(real, 'history.json'));
  const linkedHistory = await invoke([...offline, '--remember', '--store', real]);
  assert.equal(linkedHistory.data.result.reason, 'STORE_UNSAFE');
  assert.equal(await readFile(outside, 'utf8'), '{"version":1,"items":[]}');
});

test('skill and width reach the exported chart and human summary remains concise', async t => {
  const store = await temporary(t);
  const json = await invoke([...offline, '--width', '80', '--skill', 'advanced', '--store', store]);
  assert.equal(json.data.pattern.width, 80);
  assert.equal(json.data.pattern.mapping.skill, 'advanced');
  const summary = await invoke(['--published', '--store', store]);
  assert.equal(summary.code, 0);
  assert.match(summary.output, /published NASA data/);
  assert.match(summary.output, /Chart: 64 ×/);
  assert.ok(summary.output.split('\n').length < 20);
});

test('parser has stable defaults and rejects concatenated values', () => {
  assert.equal(parseArguments([]).width, 64);
  assert.equal(parseArguments([]).skill, 'beginner');
  assert.throws(() => parseArguments(['--date=2026-12-25']), { code: 'ARGUMENT_ERROR' });
});
