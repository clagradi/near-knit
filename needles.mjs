// An enlarged row on one beech needle. Stitches are placed in chart coordinates.
// The labels count *worked* stitches even on rows read from right to left.
export function needleStrip(position, colours) {
  const { current, line, worked } = position;
  if (!current) return '';
  const count = line.stitches.length, reversed = line.side === 'RS';
  const cells = 12, size = 32;
  const first = Math.max(0, Math.min(count - cells, Math.floor((worked + current.end - cells) / 2)));
  let svg = '';
  const x = n => 32 + size * (reversed ? cells - (n - first) : n - first - 1);
  const a = Math.min(x(current.start), x(current.end)) - 16;
  const b = a + size * current.size;
  for (let n = first + 1; n <= first + cells; n++) {
    const active = n > worked && n <= current.end;
    const yarn = line.stitches[n - 1];
    const colour = colours[yarn];
    svg += `<g transform="translate(${x(n)},0)" opacity="${active ? 1 : .35}">
      <path d="M-9 13Q-18 25-2 53Q2 59 8 41Q14 21 9 13" fill="none" stroke="#382c2890" stroke-linecap="round" stroke-width="14"/>
      <path d="M-9 13Q-18 25-2 53Q2 59 8 41Q14 21 9 13" fill="none" stroke="${colour}" stroke-linecap="round" stroke-width="12"/>
      <path d="M-10 12Q-17 26-3 49M8 12Q14 25 4 46" fill="none" stroke="#fff9" stroke-linecap="round" stroke-width="2.2"/>
      <path d="M-14 23l8-5m-8 12 9-6m-7 11 8-5m-5 13 6-6m8-18 10 5m-10 2 10 5M3 32l10 5M1 38l9 5" fill="none" stroke="#33241a30" stroke-width="1.5"/>
      </g>
      <text x="${x(n)}" y="89" text-anchor="middle" fill="#123f36" font-size="${active?15:13}" font-weight="${active?750:450}">${n}</text>`;
  }
  return `<svg aria-hidden="true" viewBox="0 0 416 99" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="birch" x2="0" y2="100%"><stop stop-color="#b35e2c"/><stop offset=".26" stop-color="#ffd898"/><stop offset=".69" stop-color="#e79751"/><stop offset="1" stop-color="#8f492d"/></linearGradient></defs>
    <path d="M0 19H416V33H0Z" fill="url(#birch)"/>
    <path d="M2 23Q230 21 415 23M2 30Q232 28 415 30" fill="none" stroke="#55260947"/>
    <path d="M${a+1} 60v6H${b-1}v-6" fill="none" stroke="#a51b3e" stroke-width="2.5" stroke-linejoin="round"/>
    ${svg}
  </svg>`;
}

// Reuse a single stitch repeat. The image is proportional to the supplied gauge.
// No element in this illustration is generated from a user-supplied string.
export function fabric(pattern, colours, { aspect = .76, position = null } = {}) {
  const {width:w, height:h} = pattern;
  const id = position ? 'guide' : 'sample';
  let contrast = '';
  pattern.matrix.forEach((row, y) => {
    let x = 0;
    while (x < w) {
      let end = x + 1;
      while (end < w && row[end] === row[x]) end++;
      if (row[x]) contrast += `M${x} ${y}H${end}v1H${x}z`;
      x = end;
    }
  });
  const point = position?.current, y = position?.line.chartY;
  const next = point ? (point.startX + point.endX + 1)/2 : 0;
  let highlight = '';
  if (point) {
    const l = Math.min(point.startX, point.endX) - .12;
    highlight = `<path fill="#fffbed" fill-opacity=".54" d="M0 0H${w}V${y}H0Z"/>
    <path d="M-1.6 ${y+.5}H${w+1.6}" fill="none" stroke="#143532" stroke-width="1.33"/>
    <path d="M-1.6 ${y+.5}H${w+1.6}" fill="none" stroke="#fcdc84" stroke-width=".58"/>
    <rect x="${l}" y="${y-1.08}" width="${point.size+.24}" height="3.16" rx=".38" fill="#ffd454" stroke="#143532" stroke-width=".35"/>
    <path d="M${next-1.9} ${y-5.7}h3.8l-1.9 3.9z" fill="#143532" stroke="#fffbee" stroke-width=".31"/>`;
  }
  return `<svg aria-hidden="true" viewBox="-4 -4 ${w+8} ${h*aspect+11}" xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id="${id}-loop" patternUnits="userSpaceOnUse" width="1" height="1">
      <path d="M0 0h1v1H0z" fill="#2c102414"/>
      <path d="M.03-.03Q.35.45.5.95Q.89.33.97-.05" stroke="#160719" stroke-opacity=".27" stroke-width=".18" fill="none"/>
      <path d="M.19.05Q.46.38.46.67M.59.76Q.65.31.9.06" stroke="#fffffa" stroke-opacity=".39" stroke-width=".092" fill="none"/>
      </pattern>
      <linearGradient id="${id}-light"><stop stop-color="#250b22" stop-opacity=".2"/><stop offset=".11" stop-color="#fff" stop-opacity=".02"/><stop offset=".67" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#250b22" stop-opacity=".14"/></linearGradient></defs>
    <g transform="scale(1 ${aspect})">
      <path d="M.7 1.5h${w}v${h}H.7Z" fill="#10373225"/>
      <rect width="${w}" height="${h}" rx=".24" fill="${colours[0]}"/>
      <path d="${contrast}" fill="${colours[1]}"/>
      <rect width="${w}" height="${h}" fill="url(#${id}-loop)"/>
      <rect width="${w}" height="${h}" fill="url(#${id}-light)"/>
      <path d="M.5 ${h-.5}q-2.6 5 1.9 4.7t6 1.3q2 2 6 0" fill="none" stroke="${colours[0]}" stroke-width=".68" stroke-linecap="round"/>
      ${highlight}
    </g>
  </svg>`;
}

export function skein(colour) {
  return `<svg aria-hidden="true" viewBox="0 0 53 53" xmlns="http://www.w3.org/2000/svg">
    <path d="M28 42C51 36 36 52 51 49" stroke="#123f36" stroke-width="4" fill="none"/>
    <path d="M28 42C51 36 36 52 51 49" stroke="${colour}" stroke-width="2.5" fill="none"/>
    <circle cx="23" cy="24" r="20.5" fill="${colour}" stroke="#123f36" stroke-width="1.3"/>
    <g stroke="currentColor" color="#301725" stroke-width="1.6" stroke-opacity=".36" fill="none">
      <path d="M5 33Q26 9 42 17M3 27Q20 9 38 11M3 21Q14 9 32 6M8 14l13-10M8 38Q21 20 43 21"/>
      <path d="M29 24Q35 30 33 42M25 25Q31 34 29 44M21 27Q26 36 24 44M19 30Q20 36 19 43"/>
      <path d="M32 23Q41 29 39 36M37 22Q43 26 42 30M10 40L18 31M13 42L18 36"/>
    </g><path d="M5 28Q23 11 41 16M24 28Q30 34 28 42" stroke="#fff" stroke-opacity=".52" stroke-width="2.1" fill="none"/>
  </svg>`;
}
