import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { serve } from '../serve.mjs';
import { GUIDE_KEY } from '../stitch-guide.mjs';

const server = process.env.NEAR_KNIT_URL ? null : await serve();
const base = process.env.NEAR_KNIT_URL || `http://127.0.0.1:${server.address().port}/`;
const dir = '/tmp/near-knit-count';
await mkdir(dir,{recursive:true});
const errors=[],outside=[],tested=[];
const ready = async page => {
  await page.waitForFunction(()=>document.querySelector('#status')?.textContent.startsWith('Ready:'),null,{timeout:10000});
  await page.evaluate(()=>document.fonts.ready);
};
const audit = async page => {
  const violations = (await new AxeBuilder({page}).analyze()).violations;
  assert.deepEqual(violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[],'Accessibility: '+page.url());
};
const watch = page => {
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{
    if(!['blob:','data:'].includes(new URL(req.url()).protocol)&&!req.url().startsWith(base))outside.push(req.url());
  });
  page.setDefaultTimeout(5000);
};
try {
  for (const [engine,w,h] of [[chromium,1366,800],[chromium,390,844],[chromium,320,568],[webkit,390,844],[webkit,820,692],[webkit,1560,940]]) {
    const browser=await engine.launch();
    try {
      const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',hasTouch:w<=390});
      const p=await ctx.newPage();watch(p);
      const el=id=>p.locator('#'+id),txt=id=>el(id).innerText(),click=id=>el(id).click();
      const saved=async()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),GUIDE_KEY);
      const checkSize=async()=>{
        assert.ok(await p.evaluate(()=>{
          const dlg=document.querySelector('#guide');
          return document.documentElement.scrollWidth<=innerWidth && dlg.scrollWidth<=dlg.clientWidth+1;
        }),'fits horizontally');
        const b=await el('guide-next').boundingBox();
        assert.ok(b && b.y>=0&&b.y+b.height<=h+1,'next action within viewport, '+w+'px');
        assert.ok(await p.evaluate(()=>{
          const button=document.querySelector('#guide-next'),r=button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }),'next group not occluded');
      };
      await p.goto(base);await ready(p);
      await click('sky-ticket');
      await el('sky-proof').filter({hasText:'Recorded'}).waitFor();
      assert.equal(await el('sky-list').locator('button').count(),5);
      assert.match(await txt('sky-trails'),/22.85 .*5 streaks/);
      if (engine===chromium) await audit(p);
      await el('sky-list').locator('button').nth(1).click();
      assert.match(await txt('sky-trails'),/42.69 .*4 streaks/);
      await click('sky-pick');await ready(p);
      assert.match(await txt('asteroid-name'),/2016 AG9/);
      assert.equal(await p.evaluate(()=>Object.keys(localStorage).length),0);
      await click('leave-link');await ready(p);
      assert.match(await txt('asteroid-name'),/2019 YZ3/);
      await el('date').selectOption('2027-01-01');await ready(p);
      await click('sky-ticket');
      assert.equal(await el('sky-list').locator('button').count(),10);
      await el('sky-list').locator('button').last().click();
      assert.ok(await el('sky').evaluate(d=>d.scrollWidth<=d.clientWidth+1),'flight log fits');
      await p.keyboard.press('Escape');
      await el('date').selectOption('2026-12-25');await ready(p);
      await click('knit-now');
      assert.match(await txt('guide-tip'),/cast on 64/);
      await el('guide-row').fill('24');await el('guide-row').press('Enter');
      await checkSize();
      assert.match(await txt('guide-side'),/Wrong side/);
      assert.match(await txt('guide-verb'),/Purl 5 in cranberry/);
      assert.match(await txt('guide-tip'),/ivory strand on the side facing you/);
      if (engine===chromium) await audit(p);
      await p.screenshot({path:`${dir}/${engine.name()}-${w}.png`});
      await click('guide-next');await click('guide-next');
      assert.match(await txt('guide-count'),/Stitches 11–15/);
      await p.keyboard.press('Escape');
      assert.equal(await el('knit-now').evaluate(b=>b===document.activeElement),true);
      await p.locator('[name=theme][value=pine]').check();await ready(p);
      assert.match(await txt('row-title'),/Row 24 of/);
      await click('open-guide');
      assert.equal(await saved(),null);
      assert.match(await txt('guide-verb'),/Purl 5 in pine/);
      assert.match(await txt('guide-count'),/Stitches 11–15/);
      await el('guide-save').check();await click('close-guide');
      assert.deepEqual([...(await p.evaluate(()=>Object.keys(localStorage)))],[GUIDE_KEY]);
      assert.equal((await saved()).group,2);
      await p.reload();await ready(p);
      await click('resume-guide');
      assert.match(await txt('guide-count'),/Stitches 11–15/);
      assert.match(await txt('guide-verb'),/in pine/);
      await p.keyboard.press('ArrowLeft');assert.match(await txt('guide-count'),/Stitches 6–10/);
      await p.keyboard.press('ArrowRight');assert.equal((await saved()).group,2);
      await click('close-guide');
      await el('skill').selectOption('advanced');await ready(p);
      assert.match(await txt('row-title'),/^Row 1 of/);
      await click('open-guide');await click('guide-save');
      await click('guide-cancel');assert.equal((await saved()).skill,'intermediate');
      await click('guide-save');await click('guide-confirm');assert.equal((await saved()).skill,'advanced');
      await el('guide-row').fill('59');await el('guide-row').press('Enter');
      for(let i=0;i<20&&!await el('guide').evaluate(d=>d.classList.contains('all-knit'));i++) await click('guide-next');
      assert.match(await txt('guide-verb'),/You caught it/);
      await click('guide-prev');assert.match(await txt('guide-next'),/Finish swatch/);
      await click('guide-next');await click('guide-next');
      assert.equal(await el('made-next').isDisabled(),true);
      await click('forget-guide');assert.equal(await saved(),null);
      await el('zoom-chart').check();await el('row-number').fill('2');await el('row-number').dispatchEvent('change');
      const visible=await el('chart-scroll').evaluate(panel=>{
        const row=panel.querySelector('.row-highlight').getBoundingClientRect(),r=panel.getBoundingClientRect();
        return row.top>=r.top&&row.bottom<=r.bottom&&panel.scrollLeft===0;
      });
      assert.ok(visible,'selected purl row in view at left edge');
      await click('row-next');assert.ok(await el('chart-scroll').evaluate(b=>b.scrollLeft>=b.scrollWidth-b.clientWidth-1));
      await el('gauge').locator('summary').click();
      await el('gauge-stitches').fill('20');await el('gauge-rows').fill('25');
      assert.equal(await txt('gauge-size'),'About 32.0 cm wide × 23.6 cm tall');
      await el('gauge-rows').fill('0');assert.match(await txt('gauge-size'),/Enter counts/);
      await el('gauge-rows').fill('33');assert.equal(await el('gauge-preview').locator('svg').count(),1);
      await el('remember').check();await click('made-next');await ready(p);
      const name=await txt('asteroid-name');
      await click('open-gift');await el('gift-from').fill('NeverInTheLink');
      const link=await p.locator('[data-stitch-link]').getAttribute('data-stitch-link');
      assert.ok(!link.includes('NeverInTheLink'));
      const hash=new URL(link).hash;
      const receiver=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce'});
      const r=await receiver.newPage();watch(r);
      await r.addInitScript(id=>localStorage.setItem('near-knit-made-v1',JSON.stringify({consent:true,ids:[id]})), hash.slice(6).split(',')[0]);
      await r.goto(base+hash);await ready(r);
      assert.equal(await r.locator('#asteroid-name').innerText(),name);
      assert.equal(await r.locator('#skill').inputValue(),'advanced');
      assert.equal(await r.locator('[name=theme]:checked').inputValue(),'pine');
      assert.match(await r.locator('#incoming-label').innerText(),/Someone picked/);
      assert.equal(await r.locator('#sweater').innerHTML(),await el('sweater').innerHTML(),'identical artwork on a second device despite made history');
      await r.locator('#knit-now').click();assert.match(await r.locator('#guide-count').innerText(),/Stitches 1–10/);
      await r.locator('#close-guide').click();await r.locator('#leave-link').click();await ready(r);
      assert.notEqual(await r.locator('#asteroid-name').innerText(),name);
      assert.equal(await r.evaluate(()=>Object.keys(localStorage).length),1);
      await r.goto(base+'#knit=999999,2026-12-25,64,beginner,berry');
      await r.getByText('That pattern is unavailable.',{exact:false}).waitFor();
      await r.goto(base+'#knit=__proto__');await ready(r);
      assert.equal(await r.locator('#incoming').isVisible(),true);
      await receiver.close();
      if(w===390) {
        const denied=await browser.newPage({viewport:{width:w,height:h}});watch(denied);
        await denied.addInitScript(()=>Object.defineProperty(window,'localStorage',{get:()=>{throw new Error('disabled');}}));
        await denied.goto(base);await ready(denied);await denied.locator('#knit-now').click();await denied.locator('#guide-save').click();
        assert.match(await denied.locator('#guide-privacy').innerText(),/open page only/);
        assert.equal(await denied.locator('#guide-save').isChecked(),false);
        await denied.locator('#guide-next').click();assert.match(await denied.locator('#guide-count').innerText(),/11–20/);
        await denied.close();
      }
      tested.push([engine.name(),w,h]);await ctx.close();
    } finally {await browser.close();}
  }
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,tested,external:outside,errors,checks:['real flight receipt','distinct visitors','manual selection','stepper','turn','undo','resume','replace','forget','denied storage','end','zoom','gauge','axe chromium','pinned round trip','unavailable link','exact second-device SVG']}));
} finally {if(server) await new Promise(resolve=>server.close(resolve));}
