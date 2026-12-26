import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPattern } from '../pattern.mjs';
import { marker, advance, bookmark, signature, readBookmark, stepsForRow, swatchSize } from '../stitch-guide.mjs';
import { fabric, needleStrip } from '../needles.mjs';
const days = JSON.parse(readFileSync(new URL('../days.json',import.meta.url)));
const visitor = days[1].records.find(r=>r.id==='3959221');
const p = createPattern(visitor);
test('every published design, all catch spacings and edge widths reproduce the chart and its full ordered catch list',()=>{
  let charts=0,stitches=0;
  for (const day of days) for (const record of day.records) for (const width of [40,64,83,120]) for(const skill of ['beginner','intermediate','advanced']){
    const pattern=createPattern(record,{width,skill});
    for (const row of pattern.rows) {
      const steps=stepsForRow(row);
      assert.deepEqual(steps.flatMap(s=>Array(s.size).fill(s.yarn)),row.stitches);
      assert.deepEqual(steps.filter(s=>s.catchYarn!==null).map(s=>[s.end,s.catchYarn,s.endX]), row.catches.map(c=>[c.afterStitch,c.carriedColor,c.chartX]));
      for(const s of steps) {
        assert.ok(s.size>0&&s.size<=10);
        assert.equal(Math.abs(s.endX-s.startX)+1,s.size);
        assert.equal(pattern.matrix[row.chartY][s.startX],s.yarn);
        assert.equal(pattern.matrix[row.chartY][s.endX],s.yarn);
        if(s.catchYarn!==null)assert.notEqual(s.catchYarn,s.yarn);
        stitches+=s.size;
      }
    }
    charts++;
  }
  assert.equal(charts,360); assert.ok(stitches>1_500_000);
});
test('row 24 purl reminders match all nine carry points; first row uses a counting break without a catch',()=>{
  const work=marker(p,24);
  assert.equal(work.line.action,'purl');assert.equal(work.current.startX,0);
  assert.deepEqual(work.steps.filter(g=>g.catchYarn!==null).map(g=>g.end),[5,10,15,20,35,40,49,54,59]);
  assert.equal(marker(p,1).current.startX,63);
  assert.equal(marker(p,1).current.size,10);
  assert.equal(marker(p,1).current.catchYarn,null);
});
test('undo at group, turn and bind-off boundaries is exact. No phantom row or extra stitch',()=>{
  let pos=marker(p);assert.equal(advance(p,pos,-1),pos);
  const positions=[];
  while(!pos.finished){
    positions.push([pos.row,pos.group,pos.completed]);
    const next=advance(p,pos,1);
    assert.equal(next.completed-pos.completed,pos.current.size);
    pos=next;
  }
  assert.equal(pos.completed,p.height*p.width);assert.equal(advance(p,pos,1),pos);
  for(const path of positions.reverse()){
    pos=advance(p,pos,-1);
    assert.deepEqual([pos.row,pos.group,pos.completed],path);
  }
  assert.throws(()=>advance(p,pos,3),RangeError);
});
test('invalid rows, partial types, unknown dates, stale group numbers and injected theme names cannot resume',()=>{
  const saved=bookmark(p,marker(p,24,3),'pine');
  const read=x=>readBookmark(JSON.stringify(x),days,createPattern);
  assert.equal(read(saved).key,signature(p));
  assert.equal(read({...saved,theme:'midnight'}).key,signature(p));
  for (const change of [{row:-2},{row:null},{row:p.height+1},{width:121},{date:'1900-12-25'},{id:'1'},{group:14},{group:1.5},{group:'0'},{theme:'constructor'},{theme:['pine']},{skill:{}}]) {
    assert.equal(read({...saved,...change}),null);
  }
  assert.equal(readBookmark('bad json',days,createPattern),null);
  assert.equal(readBookmark(null,days,createPattern),null);
  const final=marker(p,p.height,stepsForRow(p.rows.at(-1)).length);
  assert.equal(read(bookmark(p,final,'pine')).group,final.group);
});
test('shape identity includes object, date, stitch count and catch plan, never the chosen colour',()=>{
  assert.notEqual(signature(p),signature(createPattern(visitor,{width:65})));
  assert.notEqual(signature(p),signature(createPattern(visitor,{skill:'advanced'})));
  assert.notEqual(signature(p),signature(createPattern(days[1].records[0])));
  assert.notEqual(signature(p),signature(createPattern({...visitor,date:'2026-12-26'})));
});
test('washed gauge changes physical proportions without changing a pixel of the plan',()=>{
  const matrix=JSON.stringify(p.matrix);
  assert.deepEqual(swatchSize(p,20,25),{width:32,height:23.6,aspect:.8});
  for (const val of [0,2,NaN,Infinity,'10',121])assert.equal(swatchSize(p,val,30),null);
  assert.match(fabric(p,['red','ivory'],{aspect:.8}),/scale\(1 0\.8\)/);
  assert.equal(matrix,JSON.stringify(p.matrix));
});
test('the magnifier counts from the working edge in both directions and keeps every active group in view',()=>{
  for (const width of [40,64,120]){
    const chart=createPattern(visitor,{width});
    let pos=marker(chart);
    while(!pos.finished) {
      const strip=needleStrip(pos,['red','ivory']);
      const cells=[...strip.matchAll(/<text x="(\d+)".*?font-weight="750">(\d+)<\/text>/g)].map(m=>[+m[1],+m[2]]);
      assert.equal(cells.length,pos.current.size);
      assert.equal(cells[0][1],pos.current.start);
      assert.equal(cells.at(-1)[1],pos.current.end);
      if (cells.length>1) assert.equal(cells[0][0]>cells[1][0],pos.line.side==='RS');
      pos=advance(chart,pos,1);
    }
    assert.equal(needleStrip(pos,['red','ivory']),'');
  }
});
