import test from 'node:test';
import assert from 'node:assert/strict';
import {runAgent} from '../agent.mjs';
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
    const pattern=createPattern(first.selected,flight.request);
    assert.deepEqual({width:pattern.width,height:pattern.height,catches:pattern.catchPlan.length},flight.chart);
    const next=await runAgent({...flight.request,history:[first.selected.id]},{provider});
    assert.equal(next.selected.id,flight.repeat.selected);
    assert.notEqual(next.selected.id,first.selected.id);
  }
});

test('each of the 30 published observations can be made once, then the agent stops',async()=>{
  const provider=createPublishedProvider(days);
  assert.equal(days.length,5);
  assert.equal(days.flatMap(d=>d.records).length,30);
  for(const {source,records} of days) {
    const history=[];
    for (const record of [...records].sort((a,b)=>a.lunarDistance-b.lunarDistance)) {
      const result=await runAgent({...flight.request,date:source.date,history},{provider});
      assert.equal(result.selected.id,record.id);
      history.push(result.selected.id);
    }
    const empty=await runAgent({...flight.request,date:source.date,history},{provider});
    assert.notEqual(empty.status,'ready');
    assert.ok(!empty.selected);
  }
});
