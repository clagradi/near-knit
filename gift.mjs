import { renderSweater } from './textile.mjs';
import { stitchLink } from './stitch-link.mjs';
// qrcode-generator 2.0.4, Copyright (c) 2009 Kazuhiko Arase, MIT.
// Unmodified ESM distribution; licence: assets/qrcode-generator.LICENSE.txt.
import qrcode from './assets/qrcode-generator.mjs';

const THEMES = {
  berry: { wool: '#a81743', paper: '#f5c5ce', accent: '#0c6658', name: 'Cranberry & ivory' },
  pine: { wool: '#07574e', paper: '#d3e6dc', accent: '#a51b3e', name: 'Pine & ivory' },
  midnight: { wool: '#243a9c', paper: '#dce0fa', accent: '#a51b3e', name: 'Midnight & warm lemon' },
};
const xml = text => text.replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const clean = (text, limit) => [...(typeof text === 'string' ? text.toWellFormed().normalize('NFC') : '')
  .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')
  .replace(/\s+/gu, ' ').trim()].slice(0, limit).join('');

/** Names remain local text: no storage, link, remote asset, or URL is generated from them. */
export const normalizeGiftName = text => clean(text, 40);
const fit = (text, max, width) => Math.min(max, Math.floor(width / Math.max(1, [...text].reduce((sum,char)=>sum+(char.codePointAt(0)>0x2e80?1:.6),0))));

/** Integer modules, four-module white quiet zone and medium error correction for printing. */
function qrStamp(link, ink) {
  const qr = qrcode(0, 'M'); qr.addData(link, 'Byte'); qr.make();
  const count = qr.getModuleCount(), module = 5, quiet = 4, size = (count + quiet * 2) * module;
  const x = Math.round(1582 - size / 2), y = 858;
  let path = '';
  for (let row = 0; row < count; row++) for (let col = 0; col < count;) {
    if (!qr.isDark(row, col)) { col++; continue; }
    const start = col; while (col < count && qr.isDark(row, col)) col++;
    path += `M${(start + quiet) * module} ${(row + quiet) * module}h${(col - start) * module}v${module}h-${(col - start) * module}z`;
  }
  return `<g data-stitch-link="${xml(link)}" data-qr-modules="${count}" role="img" aria-label="Scan to knit this one"><rect x="1438" y="846" width="288" height="294" rx="2" fill="#fff" stroke="${ink}" stroke-width="2" stroke-dasharray="4 5"/><g transform="translate(${x} ${y})" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#123f36"/></g><text x="1582" y="1125" font-family="Arial, sans-serif" font-size="20" font-weight="600" text-anchor="middle" fill="#123f36">Scan to knit this one</text></g>`;
}

/** Original 1800×1200 postcard. Pure ESM; the supplied chart is the sweater's actual panel. */
export function createGiftCard(pattern, approach, { theme = 'berry', to = '', from = '' } = {}) {
  if (typeof theme !== 'string' || !Object.hasOwn(THEMES, theme)) throw new RangeError('Choose berry, pine, or midnight');
  if (!approach || !/^\d+$/.test(String(approach.id)) || typeof approach.name !== 'string' || !approach.name.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(approach.date ?? '') || !Number.isFinite(Date.parse(`${approach.date}T00:00:00Z`)) ||
      new Date(`${approach.date}T00:00:00Z`).toISOString().slice(0,10) !== approach.date ||
      !Number.isFinite(approach.lunarDistance) || approach.lunarDistance <= 0) throw new TypeError('A real selected approach record is required');
  if (pattern?.approach?.date !== approach.date || String(pattern?.approach?.id) !== String(approach.id) || pattern?.mapping?.lunarDistance !== approach.lunarDistance) throw new TypeError('The postcard and chart must describe the same approach');
  const c = THEMES[theme];
  const recipient = normalizeGiftName(to), sender = normalizeGiftName(from);
  const date = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(`${approach.date}T00:00:00Z`));
  const distance = new Intl.NumberFormat('en-GB',{maximumFractionDigits:2}).format(approach.lunarDistance);
  const name = clean(approach.name,80);
  const title = recipient ? `For ${recipient}` : 'A Christmas encounter';
  const signoff = sender ? `From ${sender}` : '';
  const stitchUrl = stitchLink(pattern, theme);
  // Nested SVGs carry their own viewBox. All their resources are local fragment references.
  const sweater = renderSweater(pattern,theme).replaceAll('nk-','gift-nk-').replace('<svg ', '<svg x="70" y="168" width="775" height="850" ');
  const seal = `<g transform="translate(1610 145) rotate(12)" fill="none" stroke="${c.wool}"><circle r="76" stroke-width="2"/><circle r="64" stroke-width="1" stroke-dasharray="3 5"/><path d="M0-36V36M-36 0H36M-26-26 26 26M-26 26 26-26M-12-30 0-17 12-30M-30-12-17 0-30 12M-12 30 0 17 12 30M30-12 17 0 30 12" stroke-width="3"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1200" width="1800" height="1200" role="img" aria-labelledby="gift-title gift-description">
  <title id="gift-title">${xml(title)} — Near Knit postcard</title>
  <desc id="gift-description">An illustrated Christmas sweater knitted from the chart for asteroid ${xml(name)}, approaching Earth on ${approach.date} UTC. ${xml(c.name)} yarns.${sender ? ` From ${xml(sender)}.` : ''}</desc>
  <rect width="1800" height="1200" fill="#fff9e9"/>
  <rect x="28" y="28" width="1744" height="1144" fill="none" stroke="${c.wool}" stroke-width="2"/>
  <rect x="48" y="48" width="820" height="1104" rx="3" fill="${c.paper}"/>
  <path d="M900 78v1044" stroke="#123f36" stroke-opacity=".25" stroke-width="2" stroke-dasharray="3 9"/>
  <g fill="#123f36" font-family="Arial, sans-serif">
    <text x="88" y="120" font-size="36" font-weight="700" letter-spacing="-1">Near Knit</text>
    <text x="88" y="158" font-size="21">A real space rock. A very festive knit.</text>
    ${sweater}
    <text x="458" y="1090" font-size="25" text-anchor="middle">${xml(c.name)}</text>
    ${seal}
    <text x="970" y="175" font-size="${fit(title,27,530)}" font-weight="600">${xml(title)}</text>
    <g font-family="Georgia, serif" font-size="94" letter-spacing="-2"><text x="960" y="340">A very cosmic</text><text x="960" y="450">Christmas.</text></g>
    <path d="M968 490q210 17 418-3" fill="none" stroke="${c.accent}" stroke-width="4" stroke-linecap="round"/>
    <text x="970" y="594" font-size="${fit(name,53,720)}" font-weight="700">${xml(name)}</text>
    <text x="970" y="640" font-size="27">Earth approach: ${xml(date)} UTC.</text>
    <text x="970" y="685" font-size="27">${distance} × the Earth–Moon distance.</text>
    ${signoff ? `<text x="970" y="786" font-family="Georgia, serif" font-style="italic" font-size="${fit(signoff,36,710)}">${xml(signoff)}</text>` : ''}
    <path d="M970 879h724" stroke="#123f36" stroke-opacity=".3" stroke-width="1"/>
    <text x="970" y="926" font-size="23">Two colours. ${pattern.width} stitches.</text>
    <text x="970" y="964" font-size="22">A flat swatch, ready for your needles.</text>
    <text x="970" y="1060" font-size="18">NASA NeoWs / ${approach.date} UTC</text>
    <text x="970" y="1095" font-size="18">Object ${approach.id} / Near Knit</text>
    ${qrStamp(stitchUrl, c.wool)}
  </g>
  </svg>`;
  return { svg, width:1800, height:1200, filename:`near-knit-${approach.id}-${approach.date}-postcard.png`, recipient, sender, stitchUrl };
}

/** Browser-only rasterization of our own self-contained SVG. Never draws a remote image. */
export async function renderGiftPng(pattern, approach, options) {
  const card = createGiftCard(pattern,approach,options);
  const url = URL.createObjectURL(new Blob([card.svg],{type:'image/svg+xml;charset=utf-8'}));
  try {
    const image = new Image();
    await new Promise((resolve,reject) => { image.onload=resolve;image.onerror=()=>reject(new Error('The postcard image could not be prepared. Please try again.'));image.src=url; });
    const canvas=document.createElement('canvas');canvas.width=card.width;canvas.height=card.height;
    const context=canvas.getContext('2d');
    if(!context)throw new Error('PNG export is unavailable in this browser.');
    context.drawImage(image,0,0);
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('The postcard could not be exported.')),'image/png'));
    return {blob,filename:card.filename,width:card.width,height:card.height};
  } finally { URL.revokeObjectURL(url); }
}
