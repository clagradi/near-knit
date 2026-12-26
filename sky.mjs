import {createPattern} from './pattern.mjs';
import {fabric} from './needles.mjs';
const $ = id=>document.getElementById(id);
const fmt = value=>value.toFixed(2);
const iso = stamp=>new Date(stamp).toISOString().slice(0,16).replace('T',' ')+' UTC';

export function mountSky({state,palettes,formatDate,onChoice}) {
  const panel=$('sky'), list=$('sky-list');
  let preview, proof;
  function showVisitor(record) {
    preview=record;
    const chart=createPattern(preview,{width:state.pattern.width,skill:state.pattern.mapping.skill});
    const {radiusStitches,trailCount}=chart.mapping;
    const diameter=record.diameterMeters;
    $('sky-name').textContent=record.name;
    $('sky-face').textContent=`${Math.round(diameter.min)}–${Math.round(diameter.max)} m → ${radiusStitches}-stitch radius`;
    $('sky-trails').textContent=`${fmt(record.lunarDistance)} × Moon distance → ${trailCount} streaks`;
    $('sky-motif').innerHTML=fabric(chart,palettes[state.theme]);
    for (const button of list.children) {
      button.setAttribute('aria-pressed',String([button.dataset.id,...button.dataset.aliases.split(',')].includes(record.id)));
    }
    $('sky-pick').textContent=record.id===state.result.selected.id?'Back to my sweater →':'Use this visitor →';
  }
  async function open(){
    if(!state.pattern) return;
    const {selected,candidates}=state.result;
    $('sky-ticket').focus({preventScroll:true});
    $('sky-date').textContent=`${formatDate(selected.date)} · ${candidates.length} visitors`;
    list.replaceChildren();
    const max=Math.max(...candidates.map(r=>r.lunarDistance));
    for (const record of candidates) {
      const row=document.createElement('button');row.type='button';
      row.dataset.id=record.id;
      row.dataset.aliases=(record.aliases??[]).map(r=>r.id).join(',');
      const title=document.createElement('span'),range=document.createElement('span'),label=document.createElement('strong');
      title.textContent=record.name;
      if (state.consent && [record,...(record.aliases??[])].some(r=>state.history.includes(r.id))) {
        const made=document.createElement('small');made.textContent=' Made';title.append(made);
      }
      range.className='sky-range';range.setAttribute('aria-hidden','true');
      range.style.setProperty('--distance',`${100*record.lunarDistance/max}%`);
      label.textContent=fmt(record.lunarDistance);
      row.append(title,range,label);row.onclick=()=>showVisitor(record);list.append(row);
    }
    showVisitor(selected);
    $('sky-proof').textContent=`Replaying a feed collected on a Fly Sprite at ${iso(selected.source.retrievedAt)}. No live request.`;
    panel.showModal();panel.scrollTop=0;
    list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    // The raw receipt is historical. Check it against the separately published feed.
    if(selected.date!=='2026-12-25')return;
    try {
      if(!proof){
        const res=await fetch('./evidence/flight.json');
        if(!res.ok)return;
        proof=await res.json();
      }
      if (!panel.open || selected!==state.result.selected) return;
      if(proof.source.mode==='live' && proof.source.date===selected.date &&
        proof.count===candidates.length && proof.selected.id===candidates[0].id &&
        proof.selected.lunarDistance===candidates[0].lunarDistance && proof.repeat.selected===candidates[1]?.id){
        $('sky-proof').textContent=`The Christmas Sprite run found ${candidates[0].name} first. With it marked as made, the agent chose ${candidates[1].name} from the same feed. Recorded ${iso(proof.source.retrievedAt)}.`;
      }
    } catch { /* Leave the labelled replay visible if the extra receipt is unavailable. */ }
  }
  $('sky-ticket').onclick=open;
  $('sky-close').onclick=()=>panel.close();
  $('sky-pick').onclick=()=>{
    panel.close();
    if(preview.id!==state.result.selected.id)onChoice(preview);
  };
}
