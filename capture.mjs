/** Freeze a small set of date buckets for an offline review. Run on a connected Sprite. */
import {createNasaProvider, sanitizeDay} from './nasa.mjs';
const provider=createNasaProvider();
const days=[];
for(const date of ['2026-12-24','2026-12-25','2026-12-26','2026-12-31','2027-01-01']){
  try {
    const day=await provider.fetchDay(date);
    days.push(sanitizeDay(day,{date,mode:'published'}));
  } catch {
    console.error('Snapshot stopped on '+date+'. Verify connector, date and quota.');
    process.exitCode=1;break;
  }
}
if(!process.exitCode) console.log(JSON.stringify(days,null,2));
