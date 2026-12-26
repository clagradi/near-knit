const THEMES = {
  berry: { wool: '#a81743', shade: '#600f30', light: '#e73c65', cream: '#fff0d3', accent: '#33a58a' },
  pine: { wool: '#07574e', shade: '#043a37', light: '#128576', cream: '#fff0d3', accent: '#f35362' },
  midnight: { wool: '#243a9c', shade: '#14245b', light: '#556ce1', cream: '#fff0a8', accent: '#f66e8a' },
};
const n = value => Number(value.toFixed(3));

/** Render an original festive sweater. The supplied chart is the actual knitted central panel. */
export function renderSweater(pattern, theme = 'berry') {
  if (typeof theme !== 'string' || !Object.hasOwn(THEMES, theme)) throw new RangeError('theme must be berry, pine, or midnight');
  const { matrix, width, height } = pattern ?? {};
  if (!Number.isInteger(width) || width < 40 || width > 120 || !Number.isInteger(height) || height < 1 || height > 100 || !Array.isArray(matrix) || matrix.length !== height || !matrix.every(row => Array.isArray(row) && row.length === width && row.every(cell => cell === 0 || cell === 1))) throw new TypeError('Expected a rectangular binary chart, 40–120 stitches wide and 1–100 rows high');
  const c = THEMES[theme];
  let hash = 2166136261;
  for (const cell of matrix.flat()) hash = Math.imul(hash ^ cell, 16777619) >>> 0;
  const id = `nk-${theme}-${width}-${height}-${hash.toString(16)}`;
  const ref = name => `${id}-${name}`;
  const url = name => `url(#${ref(name)})`;
  const cellW = Math.min(304 / width, 268 / (height * .76));
  const cellH = cellW * .76;
  const panelW = cellW * width;
  const panelH = cellH * height;
  const panelX = (720 - panelW) / 2;
  const panelY = 462 - panelH / 2;
  let chart = '';
  for (let y = 0; y < height; y++) {
    let start = 0;
    while (start < width) {
      let end = start + 1;
      while (end < width && matrix[y][end] === matrix[y][start]) end++;
      chart += `<path data-row="${y}" data-col="${start}" data-count="${end-start}" data-token="${matrix[y][start]}" fill="${matrix[y][start] ? c.cream : c.wool}" d="M${n(start*cellW)} ${n(y*cellH)}h${n((end-start)*cellW)}v${n(cellH+.01)}h-${n((end-start)*cellW)}z"/>`;
      start = end;
    }
  }
  const snow = 'M0-12V12M-12 0H12M-9-9 9 9M-9 9 9-9M-3-9 0-6 3-9M-3 9 0 6 3 9M-9-3-6 0-9 3M9-3 6 0 9 3';
  const yoke = [244, 282, 321, 360, 399, 438, 476].map((x,i) => `<use href="#${ref('snow')}" transform="translate(${x} ${217 + Math.abs(3-i)*-5}) scale(.7)"/>`).join('');
  const collarRibs = Array.from({ length: 19 }, (_,i) => {
    const x = 278 + i * 9.1;
    const bend = 23 * Math.sin(Math.PI * i / 18);
    return `<path d="M${n(x)} ${n(84+bend)}l-3 39" stroke="${c.shade}" stroke-width="3" opacity=".55"/><path d="M${n(x+3)} ${n(85+bend)}l-3 37" stroke="${c.cream}" stroke-width="1.4" opacity=".27"/>`;
  }).join('');
  const hemRibs = Array.from({ length: 48 }, (_,i) => `<path d="M${181+i*7.6} 668v44" stroke="${i%2 ? c.cream : c.shade}" opacity="${i%2 ? '.16' : '.48'}" stroke-width="2.6"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 790" role="img" aria-labelledby="${ref('title')} ${ref('desc')}" preserveAspectRatio="xMidYMid meet">
  <title id="${ref('title')}">Near Knit — a visitor in a woolly hat</title>
  <desc id="${ref('desc')}">An original festive knitted sweater with raglan sleeves, chunky ribs, snowflakes and a central two-colour asteroid chart. The central panel contains the exact supplied stitch matrix.</desc>
  <defs>
    <path id="${ref('shape')}" d="M245 108 278 89Q360 127 442 89L475 108 517 143 681 290Q697 304 684 321L612 414 552 378 530 349 545 695Q546 715 526 720L194 720Q174 715 175 695L190 349 168 378 108 414 36 321Q23 304 39 290L203 143Z"/>
    <clipPath id="${ref('clip')}"><use href="#${ref('shape')}"/></clipPath>
    <linearGradient id="${ref('body')}" x1="0" x2="1"><stop stop-color="${c.shade}"/><stop offset=".13" stop-color="${c.wool}"/><stop offset=".48" stop-color="${c.light}"/><stop offset=".74" stop-color="${c.wool}"/><stop offset="1" stop-color="${c.shade}"/></linearGradient>
    <linearGradient id="${ref('satin')}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#170c25" stop-opacity=".23"/></linearGradient>
    <pattern id="${ref('knit')}" width="5" height="4" patternUnits="userSpaceOnUse"><path d="M.3.2Q.5 2.5 2.4 3.8M4.7.2Q4.5 2.5 2.6 3.8" fill="none" stroke="${c.cream}" stroke-opacity=".17" stroke-width=".8"/><path d="M1 .5 2.4 3.3 4 .5" fill="none" stroke="${c.shade}" stroke-opacity=".28" stroke-width=".55"/></pattern>
    <pattern id="${ref('chartknit')}" width="${n(cellW)}" height="${n(cellH)}" patternUnits="userSpaceOnUse"><path d="M${n(cellW*.12)} ${n(cellH*.08)}Q${n(cellW*.2)} ${n(cellH*.6)} ${n(cellW*.46)} ${n(cellH*.95)}M${n(cellW*.88)} ${n(cellH*.08)}Q${n(cellW*.8)} ${n(cellH*.6)} ${n(cellW*.54)} ${n(cellH*.95)}" fill="none" stroke="${c.shade}" stroke-opacity=".34" stroke-width="${n(cellW*.14)}"/><path d="M${n(cellW*.17)} ${n(cellH*.08)} ${n(cellW*.46)} ${n(cellH*.83)}M${n(cellW*.83)} ${n(cellH*.08)} ${n(cellW*.54)} ${n(cellH*.83)}" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="${n(cellW*.08)}"/></pattern>
    <path id="${ref('snow')}" d="${snow}" stroke="${c.cream}" stroke-width="2.7" stroke-linecap="square" fill="none"/>
  </defs>
  <use href="#${ref('shape')}" transform="translate(0 11)" fill="${c.shade}" opacity=".12"/>
  <use href="#${ref('shape')}" fill="${url('body')}" stroke="${c.shade}" stroke-width="3" stroke-linejoin="round"/>
  <g clip-path="${url('clip')}">
    <path d="M245 108 190 349 168 378 108 414 36 321 39 290 203 143Z" fill="${c.wool}"/>
    <path d="M475 108 530 349 552 378 612 414 684 321 681 290 517 143Z" fill="${c.wool}"/>
    <g fill="none" stroke="${c.cream}" stroke-width="19"><path d="M78 242 178 347M111 213 211 318M542 347 642 242M509 318 609 213"/></g>
    <g fill="none" stroke="${c.accent}" stroke-width="8"><path d="M96 226 196 331M524 331 624 226"/></g>
    <g fill="${c.cream}"><path d="m155 214 8-8 8 8-8 8Zm-34 34 8-8 8 8-8 8Zm427-34 8-8 8 8-8 8Zm34 34 8-8 8 8-8 8Z"/></g>
    <path d="M212 167Q360 222 508 167M203 246Q360 291 517 246" fill="none" stroke="${c.cream}" stroke-width="8"/>
    <path d="M208 181Q360 234 512 181M200 259Q360 303 520 259" fill="none" stroke="${c.accent}" stroke-width="4"/>
    ${yoke}
    <path d="M192 620H528M189 637H531" stroke="${c.cream}" stroke-width="7"/>
    <path d="M191 629H529" stroke="${c.accent}" stroke-width="4"/>
    <path d="M175 666H545V723H175Z" fill="${c.wool}"/>
    ${hemRibs}
    <path d="M178 670H542M180 710H540" stroke="${c.cream}" stroke-opacity=".28" stroke-width="2"/>
    <path d="M37 316 113 412 139 391 62 293ZM607 412 683 316 658 293 581 391Z" fill="${c.cream}"/>
    <path d="M44 311l76 94M53 303l76 94M62 295l76 94M676 311l-76 94M667 303l-76 94M658 295l-76 94" fill="none" stroke="${c.wool}" stroke-width="3" opacity=".65"/>
    <use href="#${ref('shape')}" fill="${url('knit')}"/>
    <path d="M245 112Q229 227 190 349M475 112Q491 227 530 349" fill="none" stroke="${c.shade}" stroke-width="5" opacity=".5"/>
    <path d="M250 115Q235 227 196 348M470 115Q485 227 524 348" fill="none" stroke="${c.cream}" stroke-width="2" opacity=".32" stroke-dasharray="3 4"/>
    <rect x="${n(panelX-6)}" y="${n(panelY-6)}" width="${n(panelW+12)}" height="${n(panelH+12)}" rx="4" fill="${c.shade}" opacity=".28"/>
    <g data-knit-chart="true" data-columns="${width}" data-rows="${height}" transform="translate(${n(panelX)} ${n(panelY)})" shape-rendering="crispEdges">${chart}<rect width="${n(panelW)}" height="${n(panelH)}" fill="${url('chartknit')}"/></g>
    <path d="M192 350 181 655M528 350 539 655" fill="none" stroke="${c.cream}" stroke-opacity=".13" stroke-width="3"/>
    <use href="#${ref('shape')}" fill="${url('satin')}"/>
  </g>
  <path d="M278 89Q360 127 442 89L454 125Q360 169 266 125Z" fill="${c.wool}" stroke="${c.shade}" stroke-width="3"/>
  ${collarRibs}
  <path d="M279 89Q360 125 441 89" fill="none" stroke="${c.cream}" stroke-width="4" opacity=".7"/>
  <path d="M267 126Q360 168 453 126" fill="none" stroke="${c.cream}" stroke-width="2" opacity=".25"/>
  <path d="M274 89Q360 127 446 89" fill="none" stroke="${c.shade}" stroke-width="5"/>
  </svg>`;
}
