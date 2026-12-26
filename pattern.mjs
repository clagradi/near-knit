/** Original two-colour flat-swatch chart. No browser, network, or runtime dependencies. */
const LIMITS = { beginner: 3, intermediate: 5, advanced: 7 };
const DIGITS = {
  0: ['111','101','101','101','111'], 1: ['010','110','010','010','111'],
  2: ['111','001','111','100','111'], 3: ['111','001','111','001','111'],
  4: ['101','101','111','001','001'], 5: ['111','100','111','001','111'],
  6: ['111','100','111','101','111'], 7: ['111','001','010','010','010'],
  8: ['111','101','111','101','111'], 9: ['111','101','111','001','111'],
  '-': ['000','000','111','000','000'],
};
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
function hash(text) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return value;
}
function random(seed) {
  let state = seed;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

/**
 * @param {object} approach Normalized NASA approach: id, date, lunarDistance, diameterMeters.
 * @param {{width?:number,skill?:'beginner'|'intermediate'|'advanced'}} options
 * @returns {object} Serializable chart, with matrix[y][x] viewed from the right side.
 */
export function createPattern(approach, { width = 64, skill = 'intermediate', edition = 2 } = {}) {
  if (edition !== 1 && edition !== 2) throw new RangeError('Choose chart edition 1 or 2');
  if (!Number.isInteger(width) || width < 40 || width > 120) throw new RangeError('width must be an integer from 40 to 120 stitches');
  if (!Object.hasOwn(LIMITS, skill)) throw new RangeError('skill must be beginner, intermediate, or advanced');
  if (!approach || typeof approach !== 'object') throw new TypeError('An approach record is required');
  const date = approach.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new TypeError('approach.date must be a real ISO date (YYYY-MM-DD)');
  const distance = approach.lunarDistance;
  const minimum = Number(approach.diameterMeters?.min);
  const maximum = Number(approach.diameterMeters?.max);
  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(minimum) || minimum <= 0 || !Number.isFinite(maximum) || maximum < minimum) throw new TypeError('Approach requires nonnegative lunarDistance and positive diameterMeters.min/max');
  const meanDiameter = (minimum + maximum) / 2;
  const seed = hash(`${approach.id ?? approach.name ?? 'asteroid'}|${date}`);
  const rng = random(seed);
  const radius = Math.round(clamp(7 + Math.log10(meanDiameter) * 2, 8, Math.min(15, (width - 18) / 2)));
  const height = 47 + radius;
  const matrix = Array.from({ length: height }, () => Array(width).fill(0));
  const put = (x, y, colour = 1) => { if (x >= 0 && x < width && y >= 0 && y < height) matrix[y][x] = colour; };
  const stamp = (pixels, x, y) => pixels.forEach((row, dy) => [...row].forEach((p, dx) => { if (p === '1') put(x + dx, y + dy); }));
  const line = (x1, y1, x2, y2, colour = 1) => {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    for (let t = 0; t <= steps; t++) put(Math.round(x1 + (x2 - x1) * t / (steps || 1)), Math.round(y1 + (y2 - y1) * t / (steps || 1)), colour);
  };
  // Paired hems and tiny checker stars establish a repeat without stretching the main motif.
  for (const y of [1, height - 2]) for (let x = 1; x < width - 1; x++) put(x, y, x % 4 === 0 ? 0 : 1);
  for (let x = 3; x < width - 3; x += 6) stamp(['010','111','010'], x - 1, 4);
  const snow = ['100010001','010010010','001010100','000111000','111111111','000111000','001010100','010010010','100010001'];
  if (width >= 56) { stamp(snow, 3, 10); stamp(snow, width - 12, 10); }
  else { stamp(['010','111','010'], 3, 11); stamp(['010','111','010'], width-6, 11); }
  const cx = Math.floor(width / 2) + 2;
  const cy = 23 + Math.floor(radius / 2);
  const ry = radius - 2;
  // Edition 1 reproduces the recorded Sprite run. On the winter feed that
  // curve saturates. Edition 2 spaces the bands 40 lunar distances apart.
  const band = edition === 1 ? Math.floor(Math.log2(distance + 1)) : Math.floor(distance / 40);
  const trailCount = clamp(5 - band, 2, 5);
  const trailLength = Math.max(4, cx - radius - 3);
  for (let i = 0; i < trailCount; i++) {
    const y = cy - (edition === 1 ? 5 : 9) + i * 3;
    line(3 + (i % 2) * 2, y + 2, 3 + trailLength - 2, y);
  }
  for (let y = -ry; y <= ry; y++) for (let x = -radius; x <= radius; x++) {
    const rough = 1 + 0.045 * Math.sin((x + y + seed % 9) * 1.7);
    if (x*x/(radius*radius) + y*y/(ry*ry) <= rough) put(cx+x,cy+y);
  }
  // Seeded craters stay above/left of the face; the black eyes and smile remain readable.
  const craterCenters = [
    [-Math.round(radius * .52), -Math.round(ry * .35)],
    [Math.round(radius * .35), -Math.round(ry * .57)],
    [-Math.round(radius * .55), Math.round(ry * .45)],
  ].map(([x,y]) => [x + Math.floor(rng()*3)-1, y + Math.floor(rng()*3)-1]);
  // Excavate rather than add colour: two stitches are the only tokens in this chart.
  craterCenters.forEach(([x,y]) => { put(cx+x,cy+y,0); put(cx+x+1,cy+y,0); put(cx+x,cy+y+1,0); });
  put(cx + 1, cy + 1, 0); put(cx + 5, cy + 1, 0);
  line(cx + 2, cy + 4, cx + 4, cy + 4, 0); put(cx + 1, cy + 3, 0); put(cx + 5, cy + 3, 0);
  // Tilted cap: stepped triangular crown, open stripe, chunky brim and hanging pompom.
  const brimY = cy - ry - 2;
  for (let dy = 0; dy < 8; dy++) {
    const left = cx - 5 + Math.round((7-dy) * 1.6);
    const right = cx + 6 + Math.round((7-dy) * .15);
    for (let x = left; x <= right; x++) put(x, brimY - 8 + dy);
  }
  line(cx + 7, brimY - 8, cx + 10, brimY - 4);
  stamp(['11','11'], cx + 9, brimY - 4);
  for (let x = cx - 6; x <= cx + 7; x++) { put(x,brimY); put(x,brimY+1); }
  const tree = ['0001000','0011100','0111110','0011100','0111110','1111111','0001000'];
  const treeY = height - 18;
  stamp(tree, 3, treeY); stamp(tree, width - 10, treeY);
  // Additional width buys repeated small ornaments; it never stretches a pixel.
  if (width >= 72) { stamp(['010','101','010'], 15, treeY + 2); stamp(['010','101','010'], width-18, treeY + 2); }
  const dateX = Math.floor((width - 39) / 2);
  [...date].forEach((digit, i) => stamp(DIGITS[digit], dateX+i*4, height-10));
  const maxFloat = LIMITS[skill];
  const rows = [];
  const catchPlan = [];
  for (let number = 1; number <= height; number++) {
    const chartY = height - number;
    const side = number % 2 ? 'RS' : 'WS';
    const direction = side === 'RS' ? 'right-to-left' : 'left-to-right';
    const stitches = side === 'RS' ? [...matrix[chartY]].reverse() : [...matrix[chartY]];
    const activeColors = [...new Set(stitches)].sort();
    const floats = [];
    const catches = [];
    if (activeColors.length === 2) {
      let start = 0;
      while (start < width) {
        let end = start + 1;
        while (end < width && stitches[end] === stitches[start]) end++;
        const length = end - start;
        const float = { color: 1 - stitches[start], from: start + 1, to: end, length, edge: start === 0 || end === width };
        floats.push(float);
        // Positions count worked stitches. Offset alternate rows to avoid vertical catch columns.
        let after = start + maxFloat - (number % 2 && maxFloat > 2 ? 1 : 0);
        while (length > maxFloat && after < end) {
          const item = { row: number, afterStitch: after, chartX: side === 'RS' ? width - after : after - 1, carriedColor: float.color };
          catches.push(item); catchPlan.push(item); after += maxFloat;
        }
        start = end;
      }
    }
    rows.push({ number, chartY, side, direction, action: side === 'RS' ? 'knit' : 'purl', stitches, activeColors, floats, catches, longestFloat: Math.max(0, ...floats.map(f => f.length)), singleColor: activeColors.length === 1 });
  }
  const warnings = [
    'Pattern for a flat swatch only; not a sweater, garment size, or gauge prescription.',
    'Stranded purl rows and catching floats require practice. Skill selection changes catch spacing; it does not certify beginner suitability.',
    'Catch positions are a planning aid. Spread stitches on the needle, keep floats loose, and check tension in a washed sample.',
    'One-colour rows use only the active yarn. Carry the other yarn loosely at the edge if needed; secure ends and do not leave long vertical floats.',
    'The chart shows right-side appearance. Float catches happen on the wrong side and must not add visible colour stitches.',
  ];
  return {
    width, height, matrix, rows, catchPlan, warnings,
    palette: [{ token: 0, name: 'Midnight sky', hex: '#14283c' }, { token: 1, name: 'Moonlit wool', hex: '#f9ecd4' }],
    mapping: { edition, seed, meanDiameterMeters: meanDiameter, radiusStitches: radius, lunarDistance: distance, trailCount, trailLength, craterCenters, date, maxFloatStitches: maxFloat, skill },
    approach: { id: approach.id ?? null, name: approach.name ?? 'Asteroid', date },
    instructions: [
      `Cast on ${width} stitches in colour 0. Work a separate garter border if desired; border stitches are additional to the chart.`,
      `Work ${height} chart rows in stockinette, starting at the bottom right. Odd rows: knit right-to-left. Even rows: purl left-to-right.`,
      `Use the row catch plan to split horizontal floats longer than ${maxFloat} stitches, catching the carried yarn on the wrong side (away on knit rows, facing you on purl rows). Keep the stitch colour unchanged.`,
      'Bind off loosely. Weave in ends, wash/block the swatch, and inspect gauge, puckering, and catch show-through before adapting any garment.',
    ],
  };
}
