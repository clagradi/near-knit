/** Collect a public, human-readable demo receipt. No key is required inside the Sprite. */
import {createNasaProvider} from './nasa.mjs';
import {runAgent} from './agent.mjs';
import {createPattern} from './pattern.mjs';
const request = {date:process.argv[2] ?? '2026-12-25', width:64,skill:'beginner',edition:2};
const cache = new Map();
const provider = createNasaProvider({});
const result = await runAgent({...request,saveSnapshot:true}, {provider,snapshots:cache});
if (result.status !== 'ready') {
  console.error(JSON.stringify({status:result.status,reason:result.reason,error:result.error}));
  process.exitCode = 1;
} else {
  const pattern = createPattern(result.selected,request);
  const second = await runAgent({...request,history:[result.selected.id],reuseSnapshot:true},{provider,snapshots:cache});
  console.log(JSON.stringify({
    request,
    runtime:process.version, result:result.status,
    source:result.source, count:result.candidates.length, selected:result.selected,
    chart:{width:pattern.width,height:pattern.height,catches:pattern.catchPlan.length},
    repeat:{status:second.status, source:second.source, selected:second.selected?.id, fallbacks:second.fallbacks},
    audit:result.audit
  },null,2));
}
