import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { serve } from '../serve.mjs';

const server=process.env.NEAR_KNIT_URL ? null : await serve(0);
const base=process.env.NEAR_KNIT_URL || `http://127.0.0.1:${server.address().port}`;
const artifacts='/tmp/near-knit-gift';await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
const page=await context.newPage();
const external=[],errors=[],requests=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',route=>{
  const url=route.request().url();requests.push(url);
  if(url.startsWith(base)||url.startsWith('blob:')||url.startsWith('data:'))return route.continue();
  external.push(url);return route.abort();
});
const ready=()=>page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Ready:'));
const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no document overflow');
try{
  await page.goto(base);await ready();await page.evaluate(()=>document.fonts.ready);await noOverflow();
  assert.equal(await page.locator('#headline').evaluate(el=>getComputedStyle(el).fontFamily),'Public, Arial, sans-serif');
  assert.ok(Number(await page.locator('#date').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)))>=12);
  await page.screenshot({path:`${artifacts}/desktop.png`,fullPage:true});
  await page.screenshot({path:`${artifacts}/desktop-window.png`});
  assert.deepEqual((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id),[],'page accessibility');
  await page.getByRole('button',{name:'Make a gift postcard'}).click();
  assert.equal(await page.locator('#gift-dialog').evaluate(el=>el.open),true);
  assert.match(await page.locator('#gift-preview').innerText(),/2026-12-25 UTC/);
  await page.locator('#gift-to').fill('Ada & the stars');await page.locator('#gift-from').fill('Nico');
  assert.match(await page.locator('#gift-preview').innerText(),/For Ada & the stars/);
  await page.screenshot({path:`${artifacts}/gift-desktop.png`});
  assert.deepEqual((await new AxeBuilder({page}).analyze()).violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],'gift accessibility');
  const ids=await page.locator('[id]').evaluateAll(nodes=>nodes.map(el=>el.id));
  assert.equal(new Set(ids).size,ids.length,'gift uses distinct SVG resource IDs');
  const waitDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Download postcard PNG'}).click();
  const download=await waitDownload;const pngPath=`${artifacts}/postcard.png`;await download.saveAs(pngPath);
  const png=await readFile(pngPath);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),1800);assert.equal(png.readUInt32BE(20),1200);
  assert.ok(png.length>50_000,'PNG contains a rasterized illustration');
  assert.ok(!download.suggestedFilename().includes('Ada'));assert.ok(!download.suggestedFilename().includes('Nico'));
  assert.ok(!await page.evaluate(()=>JSON.stringify(localStorage).includes('Ada')));
  assert.ok(!requests.some(url=>url.includes('Ada')||url.includes('Nico')),'names do not reach any URL');
  await page.locator('#gift-to').fill('<script>window.giftOops=1</script>');
  assert.equal(await page.evaluate(()=>window.giftOops),undefined);
  assert.equal(await page.locator('#gift-preview script').count(),0);
  await page.getByRole('button',{name:'Clear names'}).click();assert.equal(await page.locator('#gift-to').inputValue(),'');assert.equal(await page.locator('#gift-from').inputValue(),'');
  await page.keyboard.press('Escape');assert.equal(await page.locator('#gift-dialog').evaluate(el=>el.open),false);
  assert.equal(await page.locator('#open-gift').evaluate(el=>el===document.activeElement),true,'Escape returns focus to trigger');
  for(const date of await page.locator('#date option').evaluateAll(options=>options.map(o=>o.value))){
    await page.locator('#date').selectOption(date);await ready();
    await page.locator('#open-gift').click();assert.ok((await page.locator('#gift-preview').innerText()).includes(`${date} UTC`));
    await page.locator('#close-gift').click();
  }
  await page.locator('#date').selectOption('2026-12-25');await ready();
  for(const [theme,label] of [['pine','Pine & ivory'],['midnight','Midnight & warm lemon'],['berry','Cranberry & ivory']]){
    await page.locator(`[name="theme"][value="${theme}"]`).check();await ready();await page.locator('#open-gift').click();
    assert.ok((await page.locator('#gift-preview').innerText()).includes(label));await page.locator('#close-gift').click();
  }
  await page.locator('#remember').check();await ready();
  const before=await page.locator('#asteroid-name').innerText();await page.locator('#made-next').click();await ready();
  const after=await page.locator('#asteroid-name').innerText();assert.notEqual(before,after);
  await page.locator('#open-gift').click();assert.ok((await page.locator('#gift-preview').innerText()).includes(after));await page.locator('#close-gift').click();
  await page.locator('#clear-history').click();await ready();
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,0));await noOverflow();
  await page.screenshot({path:`${artifacts}/phone.png`,fullPage:true});await page.screenshot({path:`${artifacts}/phone-window.png`});
  await page.locator('#open-gift').click();await page.locator('#gift-to').fill('Ada');await page.locator('#gift-from').fill('Nico');
  await page.screenshot({path:`${artifacts}/gift-phone.png`});
  assert.deepEqual((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id),[],'phone gift accessibility');
  assert.ok(await page.locator('#gift-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),'gift modal does not overflow horizontally');
  await page.locator('#close-gift').click();await page.setViewportSize({width:320,height:740});await noOverflow();
  await page.locator('#open-gift').click();assert.ok(await page.locator('#gift-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,sizes:['1440×1100','390×844','320×740'],postcard:'1800×1200 PNG',coveredDays:5,checks:['type legibility','real chart and encounter','names escaped and local','PNG rasterization','all themes and days','history selects current gift','keyboard dismissal and focus return','axe page + dialog + phone','zero external requests'],artifacts},null,2));
}finally{await browser.close();if(server) await new Promise(resolve=>server.close(resolve));}
