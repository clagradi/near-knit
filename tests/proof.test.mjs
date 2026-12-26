import test from 'node:test';
import assert from 'node:assert/strict';
import {runAgent,distinctVisitors} from '../agent.mjs';
import {createPublishedProvider} from '../nasa.mjs';
import {createPattern} from '../pattern.mjs';
import days from '../days.json' with {type:'json'};
import christmas from '../christmas.json' with {type:'json'};
import flight from '../evidence/flight.json' with {type:'json'};

test('independent captures reproduce the connected selection and a second gift',async()=>{
  assert.equal(flight.source.mode,'live');
  assert.equal(flight.repeat.source.mode,'snapshot');
  for(const snapshot of [days,christmas]) {
    const provider=createPublishedProvider(snapshot);
    const first=await runAgent(flight.request,{provider});
    assert.equal(first.status,'ready');
    assert.equal(first.source.mode,'published');
    assert.equal(first.candidates.length,flight.count);
    assert.equal(first.selected.id,flight.selected.id);
    assert.equal(first.selected.lunarDistance,flight.selected.lunarDistance);
    const pattern=createPattern(first.selected,{...flight.request,edition:flight.request.edition??1});
    assert.deepEqual({width:pattern.width,height:pattern.height,catches:pattern.catchPlan.length},flight.chart);
    const next=await runAgent({...flight.request,history:[first.selected.id]},{provider});
    assert.equal(next.selected.id,flight.repeat.selected);
    assert.notEqual(next.selected.id,first.selected.id);
  }
});

test('the 30 published observations yield 29 visitors; each can be made once before the agent stops',async()=>{
  const provider=createPublishedProvider(days);
  assert.equal(days.length,5);
  assert.equal(days.flatMap(d=>d.records).length,30);
  let total=0;
  for(const {source,records} of days) {
    const history=[];
    // The JPL designation 2006 FE also appears as 613397 (2006 FE).
    const unique=records.filter(r=>r.id!=='3328554');
    for (const record of [...unique].sort((a,b)=>a.lunarDistance-b.lunarDistance)) {
      total++;
      const result=await runAgent({...flight.request,date:source.date,history},{provider});
      assert.equal(result.selected.id,record.id);
      history.push(result.selected.id);
    }
    const empty=await runAgent({...flight.request,date:source.date,history},{provider});
    assert.notEqual(empty.status,'ready');
    assert.ok(!empty.selected);
  }
  assert.equal(total,29);
});

test('the numbered and old 2006 FE records are interchangeable in made history, unrelated names stay distinct',async()=>{
  const jan=days.at(-1),pairs=jan.records.filter(r=>r.name.includes('2006 FE'));
  const [record]=distinctVisitors(pairs);
  assert.equal(record.id,'2613397');
  assert.equal(record.aliases[0].id,'3328554');
  const altered={...pairs[0],name:'99999 (2007 CD)'};
  assert.equal(distinctVisitors([...pairs,altered]).length,2);
  assert.equal(distinctVisitors([...pairs,{...altered,name:record.name,lunarDistance:2}]).length,2);
  for (const id of ['3328554','2613397']) {
    const history=jan.records.filter(r=>!pairs.includes(r)).map(r=>r.id);
    const result=await runAgent({...flight.request,date:jan.source.date,history:[...history,id]},{provider:createPublishedProvider(days)});
    assert.equal(result.reason,'ALREADY_MADE');
  }
});

test('the newer stitching bands span the winter data while the original receipt remains reproducible',()=>{
  const captures=days.flatMap(day=>day.records);
  const count=edition=>[...new Set(captures.map(r=>createPattern(r,{edition}).mapping.trailCount))].sort();
  assert.deepEqual(count(1),[2]);
  assert.deepEqual(count(2),[2,3,4,5]);
  assert.deepEqual([39.99,40,80,120].map(lunarDistance=>createPattern({...flight.selected,lunarDistance}).mapping.trailCount),[5,4,3,2]);
  assert.throws(()=>createPattern(flight.selected,{edition:4}),RangeError);
});
