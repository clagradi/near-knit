import test from 'node:test';
import assert from 'node:assert/strict';
import { createPattern } from '../pattern.mjs';

const asteroid = { id: '20271224', name: 'Santa Stone', date: '2027-12-24', lunarDistance: 1.8, diameterMeters: { min: 70, max: 130 } };

test('deterministic, serializable two-colour charts at every supported width and skill', () => {
  for (let width = 40; width <= 120; width++) for (const skill of ['beginner', 'intermediate', 'advanced']) {
    const pattern = createPattern(asteroid, { width, skill });
    assert.equal(pattern.matrix.length, pattern.height);
    assert.ok(pattern.matrix.every(row => row.length === width && row.every(token => token === 0 || token === 1)));
    assert.deepEqual(JSON.parse(JSON.stringify(pattern)), pattern);
    assert.deepEqual(createPattern(asteroid, { width, skill }), pattern);
    assert.ok(pattern.warnings.some(warning => warning.includes('does not certify beginner')));
  }
});

test('every catch preserves pixels and bounds each horizontal carried segment', () => {
  for (const width of [40, 64, 120]) for (const skill of ['beginner', 'intermediate', 'advanced']) {
    const pattern = createPattern(asteroid, { width, skill });
    assert.equal(pattern.catchPlan.length, pattern.rows.reduce((sum, row) => sum + row.catches.length, 0));
    for (const row of pattern.rows) {
      assert.deepEqual(row.stitches, row.side === 'RS' ? [...pattern.matrix[row.chartY]].reverse() : pattern.matrix[row.chartY]);
      if (row.singleColor) { assert.equal(row.catches.length, 0); assert.equal(row.floats.length, 0); }
      for (const float of row.floats) {
        const catches = row.catches.filter(c => c.afterStitch >= float.from && c.afterStitch < float.to);
        const breaks = [float.from - 1, ...catches.map(c => c.afterStitch), float.to];
        for (let i = 1; i < breaks.length; i++) assert.ok(breaks[i] - breaks[i-1] <= pattern.mapping.maxFloatStitches);
        for (const item of catches) {
          assert.equal(item.carriedColor, float.color);
          assert.equal(pattern.matrix[row.chartY][item.chartX], 1 - item.carriedColor);
        }
      }
    }
  }
});

test('real approach values control meaningful, documented features', () => {
  const close = createPattern({ ...asteroid, lunarDistance: 0.1 });
  const distant = createPattern({ ...asteroid, lunarDistance: 50 });
  assert.ok(close.mapping.trailCount > distant.mapping.trailCount);
  assert.notDeepEqual(close.matrix, distant.matrix);
  const small = createPattern({ ...asteroid, diameterMeters: { min: 1, max: 2 } });
  const large = createPattern({ ...asteroid, diameterMeters: { min: 1000, max: 2000 } });
  assert.ok(small.mapping.radiusStitches < large.mapping.radiusStitches);
  const another = createPattern({ ...asteroid, id: 'different-object' });
  assert.notEqual(another.mapping.seed, close.mapping.seed);
  assert.notDeepEqual(another.mapping.craterCenters, close.mapping.craterCenters);
  assert.notDeepEqual(createPattern({ ...asteroid, date: '2027-12-25' }).matrix, createPattern(asteroid).matrix);
  assert.ok(createPattern(asteroid, { width: 120 }).mapping.trailLength > createPattern(asteroid, { width: 40 }).mapping.trailLength);
});

test('invalid inputs fail explicitly rather than inventing astronomical data', () => {
  for (const width of [24, 39, 121, 64.5, '64', NaN]) assert.throws(() => createPattern(asteroid, { width }), /width/);
  assert.throws(() => createPattern(asteroid, { skill: 'expert' }), /skill/);
  assert.throws(() => createPattern(null), /record/);
  for (const date of ['2027-02-29', '2027-13-01', '24-12-2027']) assert.throws(() => createPattern({ ...asteroid, date }), /ISO date/);
  assert.throws(() => createPattern({ ...asteroid, lunarDistance: -1 }), /lunarDistance/);
  assert.throws(() => createPattern({ ...asteroid, diameterMeters: { min: 30, max: 10 } }), /diameterMeters/);
});

test('visual inspection: compact swatch', t => {
  const pattern = createPattern(asteroid, { width: 40 });
  t.diagnostic('\n' + pattern.matrix.map(row => row.map(p => p ? '██' : '  ').join('')).join('\n'));
});
