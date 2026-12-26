import test from 'node:test';
import assert from 'node:assert/strict';
import { createPattern } from '../pattern.mjs';
import { stitchLink, readStitchLink } from '../stitch-link.mjs';
import { createGiftCard } from '../gift.mjs';

const approach = { id: '3959221', name: '(2019 YZ3)', date: '2026-12-25', lunarDistance: 22.851, diameterMeters: { min: 149, max: 334 } };

test('public chart identity round trips without names, history or arbitrary pattern fields', () => {
  for (const width of [40, 64, 120]) for (const skill of ['beginner', 'intermediate', 'advanced']) for (const theme of ['berry', 'pine', 'midnight']) {
    const pattern = { ...createPattern(approach, { width, skill }), to: 'PRIVATE RECIPIENT', from: 'PRIVATE SENDER', history: ['999'] };
    const url = new URL(stitchLink(pattern, theme));
    assert.equal(url.origin + url.pathname, 'https://clagradi.github.io/near-knit/');
    assert.equal(url.search, '');
    assert.deepEqual(readStitchLink(url.hash), { id: approach.id, date: approach.date, width, skill, theme });
    assert.doesNotMatch(url.href, /PRIVATE|999|recipient|sender|history/);
  }
});

test('invalid, noncanonical and extra fields cannot create or restore a chart identity', () => {
  const hash = '#knit=3959221,2026-12-25,64,intermediate,berry';
  for (const bad of [null, {}, 64, '', hash + '\n', ' ' + hash, hash + ',Ada', hash + '&to=Ada', hash.replace('3959221', '123456789012345'), hash.replace('3959221', '-1'), hash.replace('3959221', '1e3'), hash.replace('2026-12-25', '2026-02-29'), hash.replace('2026-12-25', '2026-04-31'), hash.replace('2026-12-25', '0000-01-01'), hash.replace(',64,', ',39,'), hash.replace(',64,', ',121,'), hash.replace(',64,', ',064,'), hash.replace(',64,', ',64.0,'), hash.replace('intermediate', 'expert'), hash.replace('berry', 'red'), hash.replace(',', '%2C'), 'https://clagradi.github.io/near-knit/' + hash]) {
    assert.equal(readStitchLink(bad), null, String(bad));
  }
  const pattern = createPattern(approach);
  for (const overrides of [{ width: 39 }, { width: '64' }, { approach: { ...approach, id: 3959221 } }, { approach: { ...approach, id: '123456789012345' } }, { approach: { ...approach, date: '2026-02-29' } }, { mapping: { ...pattern.mapping, skill: 'expert' } }]) assert.throws(() => stitchLink({ ...pattern, ...overrides }, 'berry'), TypeError);
  assert.throws(() => stitchLink(pattern, 'red'), TypeError);
  assert.throws(() => stitchLink(null, 'berry'), TypeError);
  assert.deepEqual(readStitchLink('#knit=00000000000001,2024-02-29,120,advanced,midnight'), { id: '00000000000001', date: '2024-02-29', width: 120, skill: 'advanced', theme: 'midnight' });
});

test('the real postcard includes a private-data-free QR stamp by default', () => {
  const pattern = createPattern(approach);
  const card = createGiftCard(pattern, approach, { to: 'PRIVATE RECIPIENT', from: 'PRIVATE SENDER' });
  assert.equal(card.stitchUrl, stitchLink(pattern, 'berry'));
  assert.match(card.svg, /Scan to knit this one/);
  assert.ok(card.svg.includes(`data-stitch-link="${card.stitchUrl}"`));
  assert.match(card.svg, /data-qr-modules="\d+"/);
  assert.doesNotMatch(card.stitchUrl, /PRIVATE|recipient|sender/);
  assert.equal(card.width, 1800); assert.equal(card.height, 1200);
});
