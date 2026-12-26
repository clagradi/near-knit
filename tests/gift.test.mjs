import test from 'node:test';
import assert from 'node:assert/strict';
import { createPattern } from '../pattern.mjs';
import { createGiftCard, normalizeGiftName } from '../gift.mjs';

const approach={id:'3959221',name:'(2019 YZ3)',date:'2026-12-25',lunarDistance:22.851,diameterMeters:{min:149,max:334}};
const pattern=createPattern(approach);
test('postcard is deterministic, carries the real chart, and names never reach links or filenames',()=>{
  for(const theme of ['berry','pine','midnight']){
    const card=createGiftCard(pattern,approach,{theme,to:'Ada',from:'Claudio'});
    assert.deepEqual(card,createGiftCard(pattern,approach,{theme,to:'Ada',from:'Claudio'}));
    assert.equal(card.width,1800);assert.equal(card.height,1200);
    assert.match(card.svg,/For Ada/);assert.match(card.svg,/From Claudio/);
    assert.match(card.svg,/25 December 2026 UTC/);assert.match(card.svg,/22.85 × the Earth–Moon distance/);
    assert.ok(card.svg.includes(`nk-${theme}-`));
    assert.ok(!card.filename.includes('Ada'));assert.ok(!card.filename.includes('Claudio'));
    assert.doesNotMatch(card.svg,/<script|<foreignObject|<image|<style|onload|onclick|href="(?!#)/i);
    const restored=Array.from({length:pattern.height},()=>Array(pattern.width).fill(null));
    for(const match of card.svg.matchAll(/data-row="(\d+)" data-col="(\d+)" data-count="(\d+)" data-token="([01])"/g)){
      const [,y,x,count,color]=match.map(Number);for(let i=x;i<x+count;i++)restored[y][i]=color;
    }
    assert.deepEqual(restored,pattern.matrix);
  }
});
test('untrusted optional names are bounded, XML escaped and never interpreted as markup',()=>{
  const card=createGiftCard(pattern,approach,{to:'</text><script>alert("X")</script>',from:'A&B <C>'});
  assert.ok(!card.svg.includes('<script>'));assert.ok(card.svg.includes('&lt;script&gt;'));
  assert.ok(card.svg.includes('A&amp;B &lt;C&gt;'));
  assert.equal(normalizeGiftName('  Ad\u0000a\u202e   Lovelace  '),'Ada Lovelace');
  assert.equal([...normalizeGiftName('🧶'.repeat(100))].length,40);
  assert.equal(normalizeGiftName(null),'');
  assert.ok(createGiftCard(pattern,approach).svg.includes('A Christmas encounter'));
});
test('record mismatch or invalid data cannot silently produce a misleading gift',()=>{
  assert.throws(()=>createGiftCard(pattern,{...approach,date:'2026-12-24'}),/same approach/);
  assert.throws(()=>createGiftCard(pattern,{...approach,id:'different'}),/real selected/);
  assert.throws(()=>createGiftCard(pattern,{...approach,lunarDistance:9}),/same approach/);
  assert.throws(()=>createGiftCard(pattern,{...approach,date:'2026-02-31'}),/real selected/);
  assert.throws(()=>createGiftCard(pattern,approach,{theme:'unknown'}),/Choose/);
});
