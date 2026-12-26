import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

import { serve } from '../serve.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';

const local=process.env.NEAR_KNIT_URL ? null : await serve();
const base=process.env.NEAR_KNIT_URL?.replace(/\/+$/,'')??'http://127.0.0.1:'+local.address().port;
const artifacts=await mkdtemp(join(tmpdir(),'near-knit-web-'));
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
const page=await context.newPage();
const errors=[];const external=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',route=>{
  const url=route.request().url();
  if(url.startsWith(base)||url.startsWith('blob:')||url.startsWith('data:'))return route.continue();
  external.push(url);return route.abort();
});
async function ready(){await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Ready:'));}
async function noOverflow(){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no document horizontal overflow');}
try{
  await page.goto(base);await ready();await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.locator('#sweater svg').count());
  assert.equal(await page.locator('#date').inputValue(),'2026-12-25');
  assert.match(await page.locator('#source-note').innerText(),/replay, not live sky data/);
  assert.equal(await page.locator('#made-next').isDisabled(),true);
  await noOverflow();
  await page.screenshot({path:`${artifacts}/desktop-window.png`});
  await page.screenshot({path:`${artifacts}/desktop.png`,fullPage:true});
  const desktopAxe=await new AxeBuilder({page}).analyze();
  assert.deepEqual(desktopAxe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],'desktop accessibility');

  const original=await page.locator('#asteroid-name').innerText();
  await page.locator('#remember').check();await ready();
  assert.equal(await page.locator('#asteroid-name').innerText(),original,'opting in alone does not mark a visitor made');
  await page.locator('#made-next').click();await ready();
  assert.notEqual(await page.locator('#asteroid-name').innerText(),original);
  assert.match(await page.locator('#history-note').innerText(),/1 made asteroid saved/);
  await page.reload();await ready();
  assert.notEqual(await page.locator('#asteroid-name').innerText(),original,'made ID persists only after explicit consent');
  assert.equal(await page.locator('#remember').isChecked(),true);
  await page.locator('#clear-history').click();await ready();
  assert.equal(await page.locator('#asteroid-name').innerText(),original);

  await page.locator('#width').evaluate(el=>{el.value='96';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});await ready();
  assert.match(await page.locator('#chart-caption').innerText(),/^96 stitches/);
  await page.locator('#skill').selectOption('beginner');await ready();
  assert.match(await page.locator('#mapping').innerText(),/at most 3 stitches/);
  await page.locator('[name="theme"][value="pine"]').check();await ready();
  assert.match(await page.locator('#sweater').innerHTML(),/nk-pine-/);
  await page.locator('#row-next').click();assert.match(await page.locator('#row-title').innerText(),/^Row 2/);
  assert.match(await page.locator('#row-action').innerText(),/Wrong side: purl left to right/);
  await page.locator('#row-number').fill('999');await page.locator('#row-number').dispatchEvent('change');
  assert.equal(await page.locator('#row-next').isDisabled(),true,'row tracker clamps at final row');
  await page.locator('#zoom-chart').check();await noOverflow();
  const downloadWait=page.waitForEvent('download');await page.locator('#download-matrix').click();
  const download=await downloadWait;const matrixFile=`${artifacts}/stitches.json`;await download.saveAs(matrixFile);
  const json=JSON.parse(await readFile(matrixFile,'utf8'));assert.equal(json.width,96);assert.equal(json.matrix[0].length,96);assert.equal(json.source.mode,'published');
  await page.evaluate(()=>{window.print=()=>{window.__printed=true;};});
  await page.locator('#print-pattern').click();assert.equal(await page.evaluate(()=>window.__printed),true);
  assert.equal(await page.locator('#print-sheet tbody tr').count(),json.height);
  await page.emulateMedia({media:'print'});await page.screenshot({path:`${artifacts}/print.png`,fullPage:true});await page.emulateMedia({media:'screen'});

  await page.locator('#reset-workshop').click();await ready();
  assert.match(await page.locator('#chart-caption').innerText(),/^64 stitches/);
  const dayOptions=await page.locator('#date option').evaluateAll(options=>options.map(o=>o.value));
  assert.ok(dayOptions.length>=1);
  for(const date of dayOptions){
    await page.locator('#date').selectOption(date);await page.waitForFunction(()=>!document.querySelector('#sweater').matches('[aria-busy="true"]'));
    assert.ok(!(await page.locator('#status').innerText()).includes('undefined'));
  }
  await page.locator('#date').selectOption('2026-12-25');await ready();
  const total=await page.locator('#queue li').count();
  for(let i=0;i<total;i++){
    if(await page.locator('#pattern-content').isHidden())break;
    await page.locator('#made-next').click();await page.waitForFunction(()=>!document.querySelector('#sweater').matches('[aria-busy="true"]'));
  }
  assert.equal(await page.locator('#pattern-content').isHidden(),true,'exhausted queue has no stale pattern');
  assert.match(await page.locator('#status').innerText(),/every visitor/);
  await page.locator('#recover-history').click();await ready();

  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.scrollTo(0,0));await noOverflow();
  await page.screenshot({path:`${artifacts}/phone.png`,fullPage:true});
  await page.screenshot({path:`${artifacts}/phone-window.png`});
  const mobileAxe=await new AxeBuilder({page}).analyze();assert.deepEqual(mobileAxe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],'mobile accessibility');
  await page.setViewportSize({width:320,height:740});await noOverflow();
  await page.screenshot({path:`${artifacts}/small-phone.png`,fullPage:true});
  await page.setViewportSize({width:768,height:1024});await noOverflow();
  const proof=await context.request.get(`${base}/evidence/flight.json`);assert.equal(proof.status(),200);
  const method=await context.request.get(`${base}/assets/pattern-method.txt`);assert.equal(method.status(),200);
  const fallback=await context.newPage();
  await fallback.route('**/days.json',route=>route.abort());
  await fallback.goto(base);await fallback.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Ready:'));
  assert.equal(await fallback.locator('#date option').count(),1,'Christmas remains usable if optional days cannot load');
  await fallback.close();
  const empty=await context.newPage();
  const snapshot=await (await context.request.get(`${base}/christmas.json`)).json();
  await empty.route('**/days.json',route=>route.fulfill({json:[{records:[],source:{...snapshot.source,date:'2026-12-24'}}]}));
  await empty.goto(base);await empty.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Ready:'));
  await empty.locator('#date').selectOption('2026-12-24');
  await empty.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('No Earth approaches'));
  assert.equal(await empty.locator('#pattern-content').isHidden(),true,'empty published day has no stale chart');
  await empty.locator('#recover-christmas').click();await empty.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Ready:'));
  await empty.close();
  const blocked=await context.newPage();await blocked.route('**/christmas.json',route=>route.abort());
  await blocked.goto(base);await blocked.waitForFunction(()=>document.querySelector('#status').textContent.includes('observations are unavailable'));
  assert.equal(await blocked.locator('#pattern-content').isHidden(),true);await blocked.close();
  assert.deepEqual(errors,[],'no browser exceptions');assert.deepEqual(external,[],'no external requests');
  console.log(JSON.stringify({ok:true,sizes:['1440×1100','390×844','320×740','768×1024'],coveredDates:dayOptions,checks:['NASA replay','actual sweater','width/skill/theme','row tracking','made opt-in and persistence','queue exhaustion and recovery','JSON download','print row plan','proof receipt','no overflow','axe desktop + phone','zero external requests'],screenshots:artifacts},null,2));
}finally{await browser.close();local?.close();}
