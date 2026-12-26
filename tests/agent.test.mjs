import test from 'node:test';
import assert from 'node:assert/strict';
import { runAgent } from '../agent.mjs';
import { AcquisitionError, createNasaProvider, createPublishedProvider, normalizeFeed, sanitizeDay } from '../nasa.mjs';

const DATE = '2026-12-25';
const TIME = '2026-12-26T14:00:00.000Z';
function rawRecord(id = '1', lunar = 3, date = DATE) {
  return { id, name: `(test ${id})`, is_potentially_hazardous_asteroid: false,
    estimated_diameter: { meters: { estimated_diameter_min: 12, estimated_diameter_max: 24 } },
    links: { self: 'https://api.nasa.gov/secret?api_key=SECRET_VALUE' },
    close_approach_data: [{ orbiting_body: 'Earth', close_approach_date: date,
      miss_distance: { lunar: String(lunar), kilometers: String(lunar * 384400) },
      relative_velocity: { kilometers_per_second: '7.4' } }] };
}
function feed(records = [], date = DATE) {
  return { links: { self: 'https://api.nasa.gov/secret?api_key=SECRET_VALUE' }, near_earth_objects: { [date]: records } };
}
function day(records = [], date = DATE, mode = 'published') {
  return normalizeFeed(feed(records, date), { date, retrievedAt: TIME, mode });
}
function providerFor(days) {
  const calls = [];
  return { calls, async fetchDay(date) {
    calls.push(date);
    const response = days[date];
    if (response instanceof Error) throw response;
    return response ?? day([], date);
  } };
}
const opts = { date: DATE, skill: 'beginner', width: 64 };

test('normalizer retains measurements and provenance, strips raw links and keys', () => {
  const result = day([rawRecord('42', 1.5)]);
  assert.equal(result.records[0].lunarDistance, 1.5);
  assert.equal(result.records[0].velocityKmS, 7.4);
  assert.deepEqual(result.records[0].diameterMeters, { min: 12, max: 24 });
  assert.equal(result.source.mode, 'published');
  assert.match(result.records[0].sourceUrl, /sstr=42$/);
  assert.doesNotMatch(JSON.stringify(result), /SECRET_VALUE|api_key/);
});

test('closest exact-date candidate wins and returns an auditable design plan', async () => {
  const provider = providerFor({ [DATE]: day([rawRecord('10', 5), rawRecord('11', 0.8)]) });
  const result = await runAgent(opts, { provider });
  assert.equal(result.status, 'ready');
  assert.equal(result.selected.id, '11');
  assert.deepEqual(result.candidates.map(item => item.id), ['11', '10']);
  assert.equal(result.plan.width, 64);
  assert.match(result.plan.designBrief, /short floats/);
  assert.equal(result.source.mode, 'published');
  assert.deepEqual(provider.calls, [DATE]);
  assert.ok(result.audit.some(item => item.step === 'select'));
});

test('local made-history skips closest and explains the different choice', async () => {
  const provider = providerFor({ [DATE]: day([rawRecord('1', 1), rawRecord('2', 2)]) });
  const result = await runAgent({ ...opts, history: [{ id: '1' }] }, { provider });
  assert.equal(result.selected.id, '2');
  assert.equal(result.fallbacks[0].type, 'history');
  assert.match(result.plan.reasons.join(' '), /already-made/);
});

test('all already made stops without unauthorized nearby recovery', async () => {
  const provider = providerFor({ [DATE]: day([rawRecord('1')]) });
  const result = await runAgent({ ...opts, history: ['1'], allowNearbyDates: true }, { provider });
  assert.equal(result.reason, 'ALREADY_MADE');
  assert.equal(result.selected, null);
  assert.deepEqual(provider.calls, [DATE]);
});

test('empty exact date does not expand without explicit permission', async () => {
  const provider = providerFor({});
  const result = await runAgent(opts, { provider });
  assert.equal(result.status, 'no-match');
  assert.deepEqual(provider.calls, [DATE]);
});

test('nearby recovery searches both equidistant days and ranks by lunar distance', async () => {
  const provider = providerFor({
    '2026-12-24': day([rawRecord('1', 4, '2026-12-24')], '2026-12-24'),
    '2026-12-26': day([rawRecord('2', 2, '2026-12-26')], '2026-12-26'),
    '2026-12-23': day([rawRecord('3', 0.1, '2026-12-23')], '2026-12-23'),
  });
  const result = await runAgent({ ...opts, allowNearbyDates: true }, { provider });
  assert.equal(result.selected.id, '2');
  assert.equal(result.plan.selectedDate, '2026-12-26');
  assert.equal(result.fallbacks[0].distanceDays, 1);
  assert.deepEqual(provider.calls, [DATE, '2026-12-24', '2026-12-26']);
});

test('empty recovery is bounded to seven requests across ±3 days', async () => {
  const provider = providerFor({});
  const result = await runAgent({ ...opts, allowNearbyDates: true }, { provider });
  assert.equal(result.status, 'no-match');
  assert.deepEqual(provider.calls, [DATE, '2026-12-24', '2026-12-26', '2026-12-23', '2026-12-27', '2026-12-22', '2026-12-28']);
});

test('recovery handles month and year boundaries in UTC', async () => {
  const provider = providerFor({ '2027-01-01': day([rawRecord('1', 2, '2027-01-01')], '2027-01-01') });
  const result = await runAgent({ ...opts, date: '2026-12-31', allowNearbyDates: true }, { provider });
  assert.equal(result.selected.date, '2027-01-01');
  assert.deepEqual(provider.calls, ['2026-12-31', '2026-12-30', '2027-01-01']);
});

for (const code of ['RATE_LIMITED', 'MALFORMED_DATA', 'CONNECTOR_DENIED', 'HTTP_ERROR']) {
  test(`${code} never triggers nearby requests`, async () => {
    const provider = providerFor({ [DATE]: new AcquisitionError(code, 'Controlled acquisition failure.') });
    const result = await runAgent({ ...opts, allowNearbyDates: true }, { provider });
    assert.equal(result.status, 'blocked');
    assert.equal(result.reason, code);
    assert.deepEqual(provider.calls, [DATE]);
    assert.equal(result.selected, null);
  });
}

test('a failure during nearby recovery stops instead of hiding partial results', async () => {
  const provider = providerFor({
    '2026-12-24': day([rawRecord('1', 2, '2026-12-24')], '2026-12-24'),
    '2026-12-26': new Error('api_key=SECRET_VALUE'),
  });
  const result = await runAgent({ ...opts, allowNearbyDates: true }, { provider });
  assert.equal(result.status, 'blocked');
  assert.equal(result.selected, null);
  assert.doesNotMatch(JSON.stringify(result), /SECRET_VALUE|api_key/);
});

test('snapshot reuse is opt-in and never claims live data', async () => {
  const snapshots = new Map([[DATE, day([rawRecord('7')], DATE, 'live')]]);
  const provider = providerFor({ [DATE]: day([rawRecord('8')], DATE, 'live') });
  const saved = await runAgent({ ...opts, reuseSnapshot: true }, { provider, snapshots });
  assert.equal(saved.selected.id, '7');
  assert.equal(saved.source.mode, 'snapshot');
  assert.equal(saved.selected.source.mode, 'snapshot');
  assert.equal(provider.calls.length, 0);
  const current = await runAgent(opts, { provider, snapshots });
  assert.equal(current.selected.id, '8');
  assert.equal(current.source.mode, 'live');
  assert.equal(provider.calls.length, 1);
});

test('saving a snapshot is separately explicit and stores a detached record', async () => {
  const snapshots = new Map();
  const provider = providerFor({ [DATE]: day([rawRecord('3')]) });
  await runAgent(opts, { provider, snapshots });
  assert.equal(snapshots.size, 0);
  const result = await runAgent({ ...opts, saveSnapshot: true }, { provider, snapshots });
  assert.equal(snapshots.size, 1);
  result.selected.name = 'Edited';
  assert.notEqual(snapshots.get(DATE).records[0].name, 'Edited');
});

test('published provider works offline and rejects missing dates honestly', async () => {
  const provider = createPublishedProvider(day([rawRecord('5')], DATE, 'live'));
  const result = await runAgent(opts, { provider });
  assert.equal(result.source.mode, 'published');
  const missing = await runAgent({ ...opts, date: '2026-12-24' }, { provider });
  assert.equal(missing.reason, 'OFFLINE_DATE_UNAVAILABLE');
});

test('malformed feeds and saved records fail closed', () => {
  assert.throws(() => normalizeFeed({}, { date: DATE, retrievedAt: TIME }), { code: 'MALFORMED_DATA' });
  const bad = rawRecord();
  bad.close_approach_data[0].miss_distance.lunar = 'NaN';
  assert.throws(() => day([bad]), { code: 'MALFORMED_DATA' });
  const wrongDate = rawRecord('1', 2, '2026-12-24');
  assert.throws(() => day([wrongDate]), { code: 'MALFORMED_DATA' });
  const saved = day([rawRecord()]);
  saved.records[0].diameterMeters.min = 999;
  assert.throws(() => sanitizeDay(saved, { date: DATE }), { code: 'MALFORMED_DATA' });
});

test('non-Earth approaches cannot become candidates', () => {
  const record = rawRecord();
  record.close_approach_data[0].orbiting_body = 'Mars';
  assert.deepEqual(day([record]).records, []);
});

test('invalid preferences make no provider request', async () => {
  const provider = providerFor({});
  for (const change of [{ date: '2026-02-30' }, { date: '2026-2-2' }, { width: 39 },
    { width: 121 }, { width: 60.5 }, { skill: 'expert' }, { allowNearbyDates: 'true' }, { history: {} }]) {
    const result = await runAgent({ ...opts, ...change }, { provider });
    assert.equal(result.status, 'blocked');
  }
  assert.equal(provider.calls.length, 0);
});

test('gateway transport only uses its allowlisted feed path, no headers with secrets', async () => {
  const calls = [];
  let discoveries = 0;
  const provider = createNasaProvider({
    resolveConnector: async () => { discoveries++; return { match: 'connected', connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/nasa' } }; },
    now: () => TIME,
    fetchImpl: async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => feed([rawRecord()]) }; },
  });
  const first = await provider.fetchDay(DATE);
  await provider.fetchDay(DATE);
  assert.equal(first.source.mode, 'live');
  assert.equal(discoveries, 1);
  assert.equal(calls[0].url, 'http://sprite.internal/v1/gateway/nasa/neo/rest/v1/feed?start_date=2026-12-25&end_date=2026-12-25');
  assert.deepEqual(calls[0].init.headers, { Accept: 'application/json' });
  assert.equal(calls[0].init.redirect, 'error');
  assert.doesNotMatch(JSON.stringify(calls), /api_key|Authorization/);
});

for (const match of ['restricted', 'available', 'none']) {
  test(`connector ${match} does not make any API call`, async () => {
    let calls = 0;
    const provider = createNasaProvider({ resolveConnector: async () => ({ match }), fetchImpl: async () => { calls++; } });
    await assert.rejects(() => provider.fetchDay(DATE), { code: 'CONNECTOR_DENIED' });
    assert.equal(calls, 0);
  });
}

test('a direct NASA URL is rejected as a gateway', async () => {
  let calls = 0;
  const provider = createNasaProvider({ resolveConnector: async () => ({ match: 'connected', connector: { gateway_base_url: 'https://api.nasa.gov' } }), fetchImpl: async () => { calls++; } });
  await assert.rejects(() => provider.fetchDay(DATE), { code: 'INVALID_GATEWAY' });
  assert.equal(calls, 0);
});

test('HTTP 429 and malformed JSON are terminal acquisition errors', async () => {
  for (const response of [{ ok: false, status: 429 }, { ok: true, json: async () => { throw Error('private payload'); } }]) {
    let calls = 0;
    const provider = createNasaProvider({ resolveConnector: async () => ({ match: 'connected', connector: { gateway_base_url: 'http://sprite.internal/gateway/nasa' } }), fetchImpl: async () => { calls++; return response; } });
    const result = await runAgent({ ...opts, allowNearbyDates: true }, { provider });
    assert.equal(result.status, 'blocked');
    assert.equal(result.reason, response.status === 429 ? 'RATE_LIMITED' : 'MALFORMED_DATA');
    assert.equal(calls, 1);
    assert.doesNotMatch(JSON.stringify(result), /private payload/);
  }
});
