import { mountSky } from './sky.mjs';
import { mountGuide } from './guide-ui.mjs';
import { readStitchLink, stitchLink } from './stitch-link.mjs';
import { runAgent } from './agent.mjs';
import { createPublishedProvider } from './nasa.mjs';
import { createPattern } from './pattern.mjs';
import { renderSweater } from './textile.mjs';
import { createGiftCard, renderGiftPng } from './gift.mjs';

const $ = id => document.getElementById(id);
const HISTORY_KEY = 'near-knit-made-v1';
const COLORS = {berry:['#a81743','#fff0d3'],pine:['#07574e','#fff0d3'],midnight:['#243a9c','#fff0a8']};
const state = { days: [], provider: null, result: null, pattern: null, theme: 'berry', row: 1, history: [], consent: false, storage: true, run: 0 };
let guide;
let chosen = null;
const formatDate = date => new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${date}T00:00:00Z`));
const number = (value, digits = 1) => new Intl.NumberFormat('en-GB',{maximumFractionDigits:digits}).format(value);
function node(tag, text, className) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el; }
function list(id, items) { $(id).replaceChildren(...items.map(text => node('li', text))); }

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? 'null');
    if (saved?.consent === true && Array.isArray(saved.ids) && saved.ids.every(id => typeof id === 'string' && /^\d+$/.test(id))) { state.consent = true; state.history = [...new Set(saved.ids)]; }
  } catch { state.storage = false; }
  $('remember').checked = state.consent;
}
function persistHistory() {
  try {
    if (state.consent) localStorage.setItem(HISTORY_KEY, JSON.stringify({consent:true,ids:state.history}));
    else localStorage.removeItem(HISTORY_KEY);
  } catch { state.storage = false; }
  historyNote();
}
function historyNote() {
  $('made-next').disabled = !state.consent || !state.pattern;
  $('clear-history').disabled = state.history.length === 0;
  $('history-note').textContent = !state.storage ? 'Device storage is unavailable. Opted-in history lasts for this open page only.' : state.consent ? `${state.history.length} made asteroid${state.history.length === 1 ? '' : 's'} saved here. Nothing is sent to a server.` : 'No made history is saved until you opt in.';
}

function chartSvg(pattern, theme, row = null) {
  const [ground, contrast] = COLORS[theme];
  const w = pattern.width * 10, h = pattern.height * 10;
  let pixels = '';
  pattern.matrix.forEach((line,y) => {
    let start = 0;
    while (start < line.length) {
      let end = start+1;
      while(end < line.length && line[end] === line[start]) end++;
      if(line[start]) pixels += `<path d="M${start*10} ${y*10}h${(end-start)*10}v10h-${(end-start)*10}z"/>`;
      start = end;
    }
  });
  let grid = '';
  for(let x=0;x<=w;x+=10) grid += `M${x} 0v${h}`;
  for(let y=0;y<=h;y+=10) grid += `M0 ${y}h${w}`;
  let labels='';
  for(let i=1;i<=pattern.height;i++) if(i===1||i%5===0||i===pattern.height) labels += `<text x="${w+9}" y="${h-(i-1)*10-2}" font-size="8" fill="#123f36">${i}</text>`;
  const highlight = row ? `<rect class="row-highlight" x="-2" y="${(pattern.height-row)*10-1}" width="${w+4}" height="12" fill="none" stroke="#e46b13" stroke-width="2.5"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${w+35} ${h+10}" role="img" aria-label="Two-colour knitting chart, ${pattern.width} stitches and ${pattern.height} rows. Row instructions are available alongside the chart."><rect width="${w}" height="${h}" fill="${ground}"/><g fill="${contrast}">${pixels}</g><path d="${grid}" fill="none" stroke="${contrast}" stroke-opacity=".25" stroke-width=".45"/>${labels}${highlight}</svg>`;
}

function followChart() {
  const panel=$('chart-scroll');
  const box=panel.querySelector('.row-highlight')?.getBoundingClientRect();
  if (!box || !panel.classList.contains('is-enlarged')) return;
  const region=panel.getBoundingClientRect();
  if (box.top < region.top+12 || box.bottom > region.bottom-12)
    panel.scrollTop+=box.top-region.top-(region.height-box.height)/2;
  panel.scrollLeft=state.row%2 ? panel.scrollWidth-panel.clientWidth : 0;
}
function renderRow() {
  if (!state.pattern) return;
  const pattern = state.pattern;
  state.row = Math.max(1,Math.min(pattern.height,Math.round(Number(state.row)||1)));
  guide.setRow(state.row);
  const row = pattern.rows[state.row-1];
  $('row-title').textContent = `Row ${state.row} of ${pattern.height}`;
  $('row-action').textContent = `${row.side === 'RS' ? 'Right side' : 'Wrong side'}: ${row.action} ${row.direction.replaceAll('-',' ')}.`;
  $('row-number').max = pattern.height;
  $('row-number').value = state.row;
  $('row-prev').disabled = state.row === 1;
  $('row-next').disabled = state.row === pattern.height;
  $('row-catches').textContent = row.singleColor ? `One-colour row. Work in ${row.activeColors[0] === 0 ? 'ground' : 'contrast'}; do not carry the unused yarn horizontally. Secure it loosely at the edge if needed.` : row.catches.length ? `On the wrong side (${row.side==='RS'?'away from you':'facing you'}), catch the carried strand after worked stitch${row.catches.length===1?'':'es'} ${row.catches.map(c => c.afterStitch).join(', ')}. Keep the visible colour unchanged.` : 'No horizontal float needs a catch at your chosen limit. Keep the carried yarn loose.';
  const runs = [];
  let start=0;
  while(start<row.stitches.length) {
    let end=start+1;
    while(end<row.stitches.length&&row.stitches[end]===row.stitches[start]) end++;
    runs.push(`${end-start} ${row.stitches[start]===0?'ground':'contrast'}`);start=end;
  }
  $('row-stitches').textContent = `In working order: ${runs.join(' / ')}.`;
  $('chart').innerHTML = chartSvg(pattern,state.theme,state.row);
  followChart();
}

function mappingReceipt() {
  if(!state.pattern) return;
  const selected=state.result.selected, m=state.pattern.mapping;
  const entries = [
    [chosen?'Your chosen visitor':'The closest unused visitor',`NASA lists an Earth approach for ${selected.name} on ${formatDate(selected.date)} UTC, ${number(selected.lunarDistance,2)} lunar distances away. That is ${number(selected.kilometers,0)} km, not a close call.`],
    ['Diameter becomes a little face',`NASA estimates ${number(selected.diameterMeters.min,0)}–${number(selected.diameterMeters.max,0)} metres. The midpoint sets a ${m.radiusStitches}-stitch radius, capped to fit your swatch.`],
    ['Distance leaves a trail',`${number(m.lunarDistance,2)} lunar distances becomes ${m.trailCount} wake streaks. Closer approaches get more streaks; this is playful mapping, not an orbit diagram.`],
    ['An identity in every crater',`Object ${selected.id} and ${selected.date} seed the craters and rough outline. The date is knitted into the lower band. Same choices, same chart.`],
    ['Your hands get the last word',`${state.pattern.width} stitches, ${state.pattern.height} rows. Your plan splits horizontal floats to at most ${m.maxFloatStitches} stitches, using ${state.pattern.catchPlan.length} wrong-side catches across the swatch.`],
  ];
  $('mapping').replaceChildren(...entries.flatMap(([title,copy])=>[node('dt',title),node('dd',copy)]));
}

function renderQueue() {
  const made = new Set(state.consent?state.history:[]);
  $('queue').replaceChildren(...(state.result?.candidates??[]).map(record=>{
    const same=[record,...(record.aliases??[])];
    const current=same.some(r=>r.id===state.result.selected?.id);
    const item=node('li',record.name,current?'is-selected':'');
    item.append(node('span',`${number(record.lunarDistance,2)} lunar distances / ${current?'On the needles':same.some(r=>made.has(r.id))?'Already made':'Waiting its turn'}`));
    return item;
  }));
  list('audit',(state.result?.audit??[]).map(entry=>entry.message));
}

function renderPattern() {
  const selected=state.result.selected;
  state.pattern=createPattern(selected,{width:Number($('width').value),skill:$('skill').value});
  state.row=guide.use(state.pattern,state.theme);
  $('chart-scroll').style.setProperty('--full-chart',state.pattern.width*14+'px');
  $('sweater').innerHTML=renderSweater(state.pattern,state.theme);
  $('sweater').setAttribute('aria-busy','false');
  $('pattern-content').hidden=false;
  const count=state.result.candidates.length;
  const day=selected.date==='2026-12-25'?'Christmas Day':formatDate(selected.date);
  const words=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven'];
  const first=state.result.candidates[0].id===selected.id;
  $('pitch').textContent=`${words[count]??count} ${count===1?'asteroid passed':'asteroids passed'} Earth on ${day}. We gave ${first?'the closest':'this'} one a woolly hat. Knit it or send a card.`;
  $('sky-ticket').disabled=$('open-gift').disabled=$('knit-now').disabled=false;
  $('asteroid-name').textContent=selected.name;
  $('asteroid-detail').textContent=`${formatDate(selected.date)} UTC / ${number(selected.lunarDistance,2)} lunar distances`;
  $('chart-caption').textContent=`${state.pattern.width} stitches × ${state.pattern.height} rows / two colours`;
  list('instructions',state.pattern.instructions);
  document.documentElement.style.setProperty('--ground',COLORS[state.theme][0]);
  document.documentElement.style.setProperty('--contrast',COLORS[state.theme][1]);
  renderRow();mappingReceipt();historyNote();
}

function leaveChoice() {
  chosen=null;
  $('incoming').hidden=true;
  if (location.hash.startsWith('#knit=')) history.replaceState(null,'',location.pathname+location.search);
}
async function loadChoice(config, origin) {
  const visitor=config && state.days.find(day=>day.source.date===config.date)?.records.find(r=>r.id===config.id);
  if (!visitor) {
    chosen=null;
    $('incoming').hidden=false;
    $('incoming-label').textContent='That pattern is unavailable. Showing your workshop instead.';
    await generate();return false;
  }
  chosen={id:visitor.id,date:visitor.date,origin};
  $('date').value=config.date;
  $('skill').value=config.skill;
  $('width').value=config.width;
  $('width-value').value=config.width+' stitches';
  $('preferences').elements.namedItem('theme').value=config.theme;
  $('incoming').hidden=false;
  $('incoming-label').textContent=origin==='flight log' ? 'You picked '+visitor.name+' from the flight log.' : origin==='card' ? 'Someone picked '+visitor.name+' for you.' : 'Back to '+visitor.name+' from your bookmark.';
  await generate();
  return state.result?.selected?.id===visitor.id;
}
async function generate() {
  if(!state.provider) return;
  const run=++state.run;
  $('status').textContent='Checking the published visitors and your knitting preferences…';
  $('sweater').setAttribute('aria-busy','true');
  state.theme=document.querySelector('[name="theme"]:checked').value;
  const result=await runAgent({date:$('date').value,width:Number($('width').value),skill:$('skill').value,history:!chosen&&state.consent?state.history:[],allowNearbyDates:false},{provider:state.provider});
  if(run!==state.run)return;
  if(chosen&&result.status==='ready') {
    const record = result.candidates.flatMap(r=>[r,...(r.aliases??[])]).find(r=>r.id===chosen.id&&r.date===chosen.date);
    if (!record) { leaveChoice();return generate(); }
    result.selected=record;
    result.audit=result.audit.filter(item=>item.step!=='select');
    result.audit.push({step:'pick',message:`Opened ${record.name} from a ${chosen.origin==='card'?'shared pattern':chosen.origin}. Your made list did not change this selection.`});
  }
  state.result=result;
  renderQueue();
  $('recovery').hidden=result.status==='ready';
  if(result.status==='ready') {
    renderPattern();
    $('status').textContent=`Ready: ${result.selected.name}. ${chosen?'Chosen visitor':'Closest unused visitor'} for ${formatDate(result.selected.date)} UTC. Published-data replay.`;
  } else {
    state.pattern=null;
    $('pitch').textContent='Choose a fresh date from the winter skies to knit another visitor.';
    $('sky-ticket').disabled=$('open-gift').disabled=$('knit-now').disabled=true;
    $('pattern-content').hidden=true;
    $('sweater').replaceChildren(node('p',result.reason==='ALREADY_MADE'?'Every visitor in this window has been knitted.':'No visitor on the needles yet.','loading-knit'));
    $('sweater').setAttribute('aria-busy','false');
    $('asteroid-name').textContent='A little pause between encounters.';
    $('asteroid-detail').textContent='No replacement date or invented observation used.';
    const message=result.reason==='ALREADY_MADE'?'You have marked every visitor for this date as made. Pick another covered date or clear your made history.':result.status==='no-match'?'No Earth approaches in this published day. Choose another covered date; your agent will not silently change it.':result.error?.message??'The published observations could not be read. Return to Christmas Day to retry.';
    $('status').textContent=message;
    $('recovery-message').textContent=message;
    $('recover-history').hidden=state.history.length===0;
    $('mapping').replaceChildren(node('dt','The agent stopped here'),node('dd',message));
    historyNote();
  }
  const source=result.selected?.source??result.source;
  if(source)$('source-note').textContent=`Published NASA NeoWs observations for ${formatDate(source.date)} UTC. Retrieved ${new Date(source.retrievedAt).toISOString().replace('T',' ').replace(/\.\d+Z$/,' UTC')}. This is a replay, not live sky data.`;
  else $('source-note').textContent=`The requested published day, ${$('date').value} UTC, could not be read. No live request or replacement date was used.`;
}

function download(content,filename,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const anchor=node('a');anchor.href=url;anchor.download=filename;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  $('status').textContent=`Prepared ${filename} for download.`;
}
function printPattern() {
  if(!state.pattern)return;
  const p=state.pattern,s=state.result.selected;
  const sheet=$('print-sheet');sheet.replaceChildren();
  sheet.append(node('h1','Near Knit / encounter swatch'),node('p',`${s.name} / ${s.date} UTC / ${p.width} stitches × ${p.height} rows / ${$('skill').value}`),node('p','Original flat swatch only. The sweater illustration is not a garment pattern. Ground = 0; contrast = 1. Chart viewed from the right side. Start at the bottom right.'));
  const chart=node('div',undefined,'print-chart');chart.innerHTML=chartSvg(p,state.theme);sheet.append(chart,node('h2','Before you start'));
  const instructions=node('ol');p.instructions.forEach(copy=>instructions.append(node('li',copy)));sheet.append(instructions);
  p.warnings.forEach(warning=>sheet.append(node('p',warning)));
  sheet.append(node('h2','Row plan / catches after worked stitches'));
  const table=node('table');const head=node('thead'),heading=node('tr');['Row','Work','Catch after stitch'].forEach(text=>heading.append(node('th',text)));head.append(heading);table.append(head);
  const body=node('tbody');p.rows.forEach(row=>{const tr=node('tr');tr.append(node('td',String(row.number)),node('td',`${row.side}: ${row.action}, ${row.direction}`),node('td',row.singleColor?'Single colour; no horizontal carry.':row.catches.length?row.catches.map(c=>c.afterStitch).join(', '):'No catches needed.'));body.append(tr);});table.append(body);sheet.append(table,node('p',`Source: published NASA NeoWs observations retrieved ${s.source.retrievedAt}. Object ${s.id}. ${s.sourceUrl}`));
  window.print();
}

$('preferences').addEventListener('submit',async event=>{
  event.preventDefault();await generate();
  if(state.pattern){$('pattern-heading').focus({preventScroll:true});$('pattern').scrollIntoView({block:'start'});}
});
$('leave-link').onclick=()=>{leaveChoice();generate();};
$('width').addEventListener('input',()=>{$('width-value').value=`${$('width').value} stitches`;});
$('preferences').addEventListener('change',event=>{
  if(event.target.id==='date') leaveChoice();
  if (event.target.name==='theme') guide?.recolour(event.target.value);
  generate();
});
$('row-prev').addEventListener('click',()=>{state.row--;renderRow();});
$('row-next').addEventListener('click',()=>{state.row++;renderRow();});
$('row-number').addEventListener('change',()=>{state.row=Number($('row-number').value);renderRow();});
$('zoom-chart').addEventListener('change',()=>{$('chart-scroll').classList.toggle('is-enlarged',$('zoom-chart').checked);followChart();});
$('remember').addEventListener('change',()=>{state.consent=$('remember').checked;persistHistory();generate();});
$('made-next').addEventListener('click',()=>{if(!state.consent||!state.result?.selected)return;leaveChoice();state.history=[...new Set([...state.history,state.result.selected.id])];persistHistory();generate();});
function clearHistory(){state.history=[];persistHistory();generate();}
$('clear-history').addEventListener('click',clearHistory);$('recover-history').addEventListener('click',clearHistory);
$('recover-christmas').addEventListener('click',()=>{$('date').value='2026-12-25';generate();});
$('reset-workshop').addEventListener('click',()=>{leaveChoice();$('preferences').reset();$('width-value').value='64 stitches';$('zoom-chart').checked=false;$('chart-scroll').classList.remove('is-enlarged');generate();});
$('download-chart').addEventListener('click',()=>{if(state.pattern)download(chartSvg(state.pattern,state.theme),`near-knit-${state.result.selected.id}-chart.svg`,'image/svg+xml');});
$('download-sweater').addEventListener('click',()=>{if(state.pattern)download(renderSweater(state.pattern,state.theme),`near-knit-${state.result.selected.id}-sweater.svg`,'image/svg+xml');});
$('download-matrix').addEventListener('click',()=>{if(state.pattern)download(JSON.stringify({version:2,source:state.result.selected.source,selected:state.result.selected,palette:COLORS[state.theme],width:state.pattern.width,height:state.pattern.height,matrix:state.pattern.matrix,mapping:state.pattern.mapping,rows:state.pattern.rows,warnings:state.pattern.warnings},null,2),`near-knit-${state.result.selected.id}-stitches.json`,'application/json');});
$('print-pattern').addEventListener('click',printPattern);

function giftOptions(){return {theme:state.theme,to:$('gift-to').value,from:$('gift-from').value};}
$('copy-pattern').onclick=async()=>{
  if (!state.pattern) return;
  const link=stitchLink(state.pattern,state.theme);
  try{
    await navigator.clipboard.writeText(link);
    $('gift-status').textContent='Pattern link copied. Only the pattern travels.';
  }catch{
    $('pattern-link').hidden=false;$('pattern-link').value=link;$('pattern-link').select();
    $('gift-status').textContent='Copy the selected link to share your pattern.';
  }
};
function previewGift(){
  $('pattern-link').hidden=true;
  if(!state.pattern)return;
  const card=createGiftCard(state.pattern,state.result.selected,giftOptions());
  $('gift-preview').innerHTML=card.svg;
  $('gift-encounter').textContent=`${state.result.selected.name} / ${formatDate(state.result.selected.date)} UTC`;
  $('gift-status').textContent='';
}
$('open-gift').addEventListener('click',()=>{if(!state.pattern)return;$('open-gift').focus({preventScroll:true});previewGift();$('gift-dialog').showModal();});
$('close-gift').addEventListener('click',()=>{$('gift-dialog').close();});
$('gift-to').addEventListener('input',previewGift);$('gift-from').addEventListener('input',previewGift);
$('clear-gift-names').addEventListener('click',()=>{$('gift-to').value='';$('gift-from').value='';previewGift();$('gift-to').focus();});
$('gift-form').addEventListener('submit',async event=>{
  event.preventDefault();if(!state.pattern)return;
  $('download-gift').disabled=true;$('gift-status').textContent='Preparing your postcard…';
  try{
    const result=await renderGiftPng(state.pattern,state.result.selected,giftOptions());
    const url=URL.createObjectURL(result.blob);const anchor=node('a');anchor.href=url;anchor.download=result.filename;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
    $('gift-status').textContent='Your postcard PNG is ready. Save it, then send it your way.';
  }catch(error){$('gift-status').textContent=error instanceof Error?error.message:'The postcard could not be prepared. Please try again.';}
  finally{$('download-gift').disabled=false;}
});

async function loadJSON(file){const response=await fetch(file);if(!response.ok)throw new Error('Published file unavailable');return response.json();}
async function init(){
  readHistory();historyNote();
  try{
    const [christmas,extra]=await Promise.all([loadJSON('./christmas.json'),loadJSON('./days.json').catch(()=>[])]);
    const days=new Map();
    for(const day of [christmas,...(Array.isArray(extra)?extra:[])])if(day?.source?.date&&Array.isArray(day.records))days.set(day.source.date,day);
    if(!days.has('2026-12-25'))throw new Error('Christmas replay unavailable');
    state.days=[...days.values()].sort((a,b)=>a.source.date.localeCompare(b.source.date));
    state.provider=createPublishedProvider(state.days);
    $('date').replaceChildren(...state.days.map(day=>{const option=node('option',formatDate(day.source.date));option.value=day.source.date;option.defaultSelected=day.source.date==='2026-12-25';return option;}));
    $('date').value='2026-12-25';
    guide=mountGuide({days:state.days,palettes:COLORS,onRow:row=>{state.row=row;renderRow();},
      onRestore:config=>{leaveChoice();return loadChoice(config,'bookmark');}});
    mountSky({state,palettes:COLORS,formatDate,onChoice:record=>{
      leaveChoice();
      return loadChoice({id:record.id,date:record.date,width:state.pattern.width,skill:state.pattern.mapping.skill,theme:state.theme},'flight log');
    }});
    const showLink=()=>loadChoice(readStitchLink(location.hash),'card');
    addEventListener('hashchange',()=>{
      if(!location.hash.startsWith('#knit='))return;
      document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
      showLink();
    });
    if(location.hash.startsWith('#knit=')) await showLink(); else await generate();
  }catch{
    $('status').textContent='The published Christmas observations are unavailable. Reload this page to retry, or read the pattern method below.';
    $('sweater').setAttribute('aria-busy','false');$('sweater').replaceChildren(node('p','The Christmas window is resting.','loading-knit'));
    $('source-note').textContent='Published NASA data could not be loaded. No live request or invented observation was used.';
  }
}
init();
