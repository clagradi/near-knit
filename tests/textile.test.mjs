import test from 'node:test';
import assert from 'node:assert/strict';
import { createPattern } from '../pattern.mjs';
import { renderSweater } from '../textile.mjs';

const approach = { id: 'elf', date: '2027-12-24', lunarDistance: 1.8, diameterMeters: { min: 70, max: 130 } };
test('all themes faithfully encode every chart stitch at narrow, default and wide sizes', () => {
  for (const width of [40, 64, 120]) for (const theme of ['berry', 'pine', 'midnight']) {
    const pattern = createPattern(approach, { width });
    const svg = renderSweater(pattern, theme);
    const restored = Array.from({length: pattern.height}, () => Array(width).fill(null));
    for (const match of svg.matchAll(/data-row="(\d+)" data-col="(\d+)" data-count="(\d+)" data-token="([01])"/g)) {
      const [, y, x, count, colour] = match.map(Number);
      for (let i = x; i < x+count; i++) { assert.equal(restored[y][i], null); restored[y][i] = colour; }
    }
    assert.deepEqual(restored, pattern.matrix);
    assert.equal(renderSweater(pattern, theme), svg);
    assert.ok(svg.length < 500_000, 'bounded SVG render size');
    assert.match(svg, /viewBox="0 0 720 790"/);
    assert.doesNotMatch(svg, /<svg[^>]*\s(?:width|height)=/);
    assert.doesNotMatch(svg, /<script|<style|foreignObject|onload|onclick|https?:\/\/(?!www.w3.org\/2000\/svg)/i);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const reference of svg.matchAll(/(?:href="#|url\(#)([^"\)]+)/g)) assert.ok(ids.includes(reference[1]), `resolved local reference ${reference[1]}`);
  }
});

test('does not interpolate acquisition metadata and rejects invalid charts/themes', () => {
  const pattern = createPattern({...approach, name: '<script>bad</script>'});
  assert.ok(!renderSweater(pattern).includes('<script>'));
  assert.throws(() => renderSweater(pattern, '<script>'), /theme/);
  assert.throws(() => renderSweater(pattern, {toString: () => 'berry'}), /theme/);
  assert.throws(() => renderSweater({...pattern, matrix: []}), /binary chart/);
  assert.throws(() => renderSweater({...pattern, width: 999}), /binary chart/);
  assert.throws(() => renderSweater({...pattern, matrix: pattern.matrix.map(row => row.map(() => '1'))}), /binary chart/);
});
