import { createPattern } from './pattern.mjs';
import { advance, bookmark, GUIDE_KEY, marker, readBookmark, signature, swatchSize, yarnNames } from './stitch-guide.mjs';
import { fabric, needleStrip, skein } from './needles.mjs';

const $ = id => document.getElementById(id);
const title = s => s[0].toUpperCase()+s.slice(1);
const say = (id,text) => { $(id).textContent = text; };

export function mountGuide({days, palettes, onRow, onRestore}) {
  const positions = new Map();
  const dialog = $('guide');
  let pattern, theme, pos, saved = null, pending = false;
  try { saved = readBookmark(localStorage.getItem(GUIDE_KEY), days, createPattern); } catch {}
  if (saved) positions.set(saved.key,{ row:saved.row, group:saved.group });

  function note(message = '') {
    const linked = Boolean(saved && pattern && saved.key === signature(pattern));
    $('saved-work').hidden = !saved;
    if (saved) say('saved-name',`${saved.name} · Row ${saved.row} · ${saved.width} stitches`);
    $('guide-save').checked = linked;
    $('guide-save').disabled = pending;
    $('replace-mark').hidden = !pending;
    say('guide-privacy',message || (pending ? `Replace your bookmark for ${saved.name}, row ${saved.row}?`
      : linked ? 'Saved here as you go. Untick to remove the bookmark.'
      : 'Saves one pattern and its current step. Names stay off the bookmark.'));
  }
  function save() {
    pending = false;
    const value = bookmark(pattern, pos, theme);
    try {
      localStorage.setItem(GUIDE_KEY, JSON.stringify(value));
      saved = { ...value, name:pattern.approach.name, key:signature(pattern) };
      note();
    } catch { note('Could not update your bookmark. This step will last on the open page only.'); }
  }
  function forget() {
    try {
      localStorage.removeItem(GUIDE_KEY);
      saved = null; pending = false; note('Bookmark removed. Current steps last while this page stays open.');
    } catch { note('Your browser did not allow removal. Clear the site data to erase this bookmark.'); }
  }
  function keep() {
    positions.set(signature(pattern),{row:pos.row, group:pos.group});
    if (saved && signature(pattern) === saved.key) save();
  }
  $('guide-save').addEventListener('change',()=>{
    if (!$('guide-save').checked) return forget();
    if (saved && saved.key !== signature(pattern)) {
      pending = true; note(); $('guide-cancel').focus();
    } else save();
  });
  $('guide-cancel').onclick = () => {pending = false;note();$('guide-save').focus();};
  $('guide-confirm').onclick = () => {save();$('guide-save').focus();};
  $('forget-guide').onclick = forget;
  $('resume-guide').onclick = async () => {
    if (!saved) return;
    if (await onRestore(saved)) open($('resume-guide'));
  };

  function draw() {
    const {row, group, steps, finished, current, next, line} = pos;
    $('guide-row').max = pattern.height;
    $('guide-row').value = row;
    say('guide-total',`of ${pattern.height}`);
    $('guide-back').disabled = row === 1;
    $('guide-ahead').disabled = row === pattern.height;
    $('guide-prev').disabled = !pos.completed;
    say('guide-visitor',`${pattern.approach.name}  /  ${pattern.approach.date}`);
    $('guide-fabric').innerHTML = fabric(pattern, palettes[theme], {position:pos});
    say('guide-overview',finished ? 'All rows worked. Ready to bind off.' : 'Front view. Gold marks this group.');
    const rs = line.side === 'RS';
    const names = yarnNames[theme];
    dialog.classList.toggle('all-knit',finished);
    if (finished) {
      say('guide-side',`${pos.completed.toLocaleString('en-GB')} chart stitches`);
      $('guide-tip').classList.remove('is-catch');
      $('guide-wool').innerHTML = '<span class="star-finish" aria-hidden="true">✶</span>';
      say('guide-verb','You caught it.');
      say('guide-count',`All ${pattern.height} rows of your swatch.`);
      $('guide-strip').replaceChildren();
      say('guide-tip','Bind off loosely, weave in the ends, then wash and block your swatch. Check how it feels once it’s dry.');
      say('guide-next-up','Mark this visitor as made below the chart when you’re ready.');
      say('guide-next','Back to the pattern');
      return;
    }
    const last = row === pattern.height;
    const word = s => `${title(line.action)} ${s.size} in ${names[s.yarn]}`;
    say('guide-side',rs ? 'Right side  ·  Read chart right to left  ←' : 'Wrong side  ·  Read chart left to right  →');
    $('guide-wool').innerHTML = skein(palettes[theme][current.yarn]);
    say('guide-verb',word(current));
    say('guide-count',`${current.size === 1 ? 'Stitch '+current.start : 'Stitches '+current.start+'–'+current.end} of ${pattern.width}  ·  Group ${group+1} of ${steps.length}`);
    $('guide-strip').innerHTML = needleStrip(pos,palettes[theme]);
    const reminder = current.catchYarn !== null
      ? `After ${current.end}, catch the ${names[current.catchYarn]} strand ${rs ? 'on the far side' : 'on the side facing you'}. Keep it loose. No extra stitch.`
      : row === 1 && group === 0
      ? `First cast on ${pattern.width} in ${names[0]}. Start the chart at the bottom right.`
      : line.singleColor
      ? `Use ${names[current.yarn]} for this whole row. Leave the other yarn at the edge.`
      : `Keep the ${names[1 - current.yarn]} strand loose on the wrong side, ${rs ? 'away from you' : 'facing you'}.`;
    say('guide-tip',reminder);
    $('guide-tip').classList.toggle('is-catch',current.catchYarn !== null);
    say('guide-next-up',next ? 'Next · '+word(next) : last ? 'Last group. Bind off after this row.' :
      `Then turn for row ${row+1} · ${rs?'Purl':'Knit'}`);
    say('guide-next',next ? 'Done, next group →' : last ? 'Finish swatch ✶' : 'Done, turn the work →');
  }
  function move(to) {
    if (!to) return;
    const changedRow = to.row !== pos.row;
    pos = to;
    keep();
    if (changedRow) onRow(pos.row);
    draw();
  }
  function jump(input) {
    const next = Math.max(1,Math.min(pattern.height, Math.round(Number(input)||pos.row)));
    if (pos.row !== next) move(marker(pattern,next));
    else $('guide-row').value = pos.row;
  }
  function close() { dialog.close(); }
  function go() {
    if (pos.finished) { close(); return; }
    move(advance(pattern,pos,1));
  }
  function open(trigger) {
    if (!pattern) return;
    // A pointer click need not focus buttons in WebKit. Give the native dialog a return target.
    trigger.focus({preventScroll:true});
    draw();
    dialog.showModal();
    dialog.scrollTop = 0;
    $('guide-next').focus({preventScroll:true});
  }
  dialog.onclose = () => { if(pending) {pending=false;note();} };
  $('guide-prev').onclick = () => move(advance(pattern,pos,-1));
  $('guide-next').onclick = go;
  $('guide-back').onclick = () => jump(pos.row-1);
  $('guide-ahead').onclick = () => jump(pos.row+1);
  $('guide-row').onchange = e => jump(e.target.value);
  $('guide-row').onkeydown = e => { if (e.key === 'Enter') {e.preventDefault();e.target.blur();$('guide-next').focus();} };
  dialog.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (!e.repeat) move(advance(pattern,pos,e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  $('close-guide').onclick = close;
  for (const id of ['open-guide','knit-now']) $(id).onclick = e => open(e.currentTarget);

  function gauge() {
    if (!pattern || !$('gauge').open) return;
    const size = swatchSize(pattern, $('gauge-stitches').valueAsNumber, $('gauge-rows').valueAsNumber);
    if (!size) {
      $('gauge-preview').replaceChildren();
      say('gauge-size','Enter counts from 4 to 120 per 10 cm.');
      return;
    }
    $('gauge-preview').innerHTML = fabric(pattern,palettes[theme],size);
    say('gauge-size',`About ${size.width.toFixed(1)} cm wide × ${size.height.toFixed(1)} cm tall`);
  }
  $('gauge').ontoggle = gauge;
  $('gauge-stitches').oninput = gauge;
  $('gauge-rows').oninput = gauge;
  return {
    use(p,colour) {
      pattern = p; theme = colour;
      const previous = positions.get(signature(p));
      pos = previous && marker(p,previous.row,previous.group) || marker(p);
      pending = false; note(); gauge();
      if (dialog.open) draw();
      return pos.row;
    },
    recolour(colour) {
      if (pattern && saved?.key === signature(pattern) && Object.hasOwn(yarnNames,colour)) {
        theme=colour;save();
      }
    },
    setRow(row) {
      if (!pattern || row === pos.row) return;
      pos = marker(pattern,row);
      keep();
    },
  };
}
