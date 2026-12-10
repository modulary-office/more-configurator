/* MORE configurator – projects (engine 1.5).
   A visitor (usually a designer) collects configured products into a project: quantity, a note and a picture per item.
   Projects live in this browser (localStorage), several per browser. From a project:
   - a presentation for the client (print → PDF), with or without prices
   - a request to MORE (opens the contact page with the full list)
   - a production order sheet (every selected option, decor codes, quantities) – shown with ?mrcfg-admin=1
   Nothing here talks to a server yet: ordering, payment and the CRM come in later stages. */
import { fmtPrice } from './pricing.js';

const KEY = 'mrcfg:projects:v1';
const ADMIN_KEY = 'mrcfg:admin';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });

/* ---------------- storage ---------------- */
function blank() { const id = uid(); return { active: id, list: { [id]: { id, name: 'פרויקט חדש', client: '', items: [], created: Date.now() } } }; }
let mem = null;                                   /* fallback when localStorage is blocked (private mode, blocked site data) */
export function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw); if (d && d.list && d.list[d.active]) return d; } } catch (e) {}
  return mem || (mem = blank());
}
function save(d) {
  mem = d;
  try { localStorage.setItem(KEY, JSON.stringify(d)); return true; }
  catch (e) {
    /* quota: drop the pictures of the oldest items until it fits */
    const all = Object.values(d.list).flatMap(p => p.items).filter(i => i.img || i.views).sort((a, b) => a.added - b.added);
    for (const it of all) { if (it.views) { delete it.views; try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e2) {} } it.img = ''; try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e2) {} }
    return false;
  }
}
const emit = () => dispatchEvent(new CustomEvent('mrcfg-project'));
export function active() { const d = load(); return d.list[d.active]; }
export function count() { return active().items.reduce((n, i) => n + i.qty, 0); }
/* the brand of the site the configurator runs on: exports carry it as a watermark */
export const siteBrand = () => { try { return /modularymore/.test(location.hostname) ? 'MORE by MODULARY' : 'MODULARY'; } catch (e) { return 'MODULARY'; } };
/* the real logo of the site, used as the watermark */
export const siteLogo = () => new URL('../catalogs/brand/' + (siteBrand() === 'MODULARY' ? 'modulary' : 'more') + '.png', import.meta.url).href;
export const copyrightLine = () => `© ${new Date().getFullYear()} ${siteBrand()} · ${siteHost()} — כל הזכויות שמורות`;
export const siteHost = () => { try { return location.hostname.replace(/^www\./, '') || 'modulary.co.il'; } catch (e) { return 'modulary.co.il'; } };
export function isAdmin() {
  try { if (/[?&]mrcfg-admin=1/.test(location.search)) localStorage.setItem(ADMIN_KEY, '1'); if (/[?&]mrcfg-admin=0/.test(location.search)) localStorage.removeItem(ADMIN_KEY); return localStorage.getItem(ADMIN_KEY) === '1'; }
  catch (e) { return /[?&]mrcfg-admin=1/.test(location.search); }
}
export function addItem(item) {
  const d = load(), p = d.list[d.active];
  /* the same configuration again → one more of it */
  const same = p.items.find(i => i.product === item.product && i.code === item.code);
  if (same) { same.qty += 1; if (item.img) same.img = item.img; }
  else p.items.push({ id: uid(), qty: 1, note: '', added: Date.now(), ...item });
  save(d); emit();
  return p;
}
function mutate(fn) { const d = load(); fn(d, d.list[d.active]); save(d); emit(); }

/* ---------------- totals ---------------- */
export function totals(p) {
  let sum = 0, quote = 0, none = 0;
  for (const i of p.items) { if (i.quote) quote += 1; else if (i.price) sum += i.price * i.qty; else none += 1; }
  return { sum, quote, none, units: p.items.reduce((n, i) => n + i.qty, 0) };
}
const priceCell = (i, cur) => i.quote ? 'לפי הצעת מחיר' : i.price ? fmtPrice(i.price, cur) : '—';

/* MODULARY shows no list prices anywhere – not on screen, not in a document, not in a request */
export const pricesAllowed = () => siteBrand() !== 'MODULARY';

/* ---------------- a request: number, link, text ---------------- */
const REQ_KEY = 'mrcfg:request';
const b64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = t => JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/')))));
/* MD-301126-K7P: site, date, three letters. Made in the browser – there is no server counter – so it identifies a request, it does not count them */
function newReq() { const d = new Date(), z = n => String(n).padStart(2, '0'), A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = ''; for (let i = 0; i < 3; i++) r += A[Math.floor(Math.random() * A.length)];
  return (siteBrand() === 'MODULARY' ? 'MD' : 'MR') + '-' + z(d.getDate()) + z(d.getMonth() + 1) + z(d.getFullYear() % 100) + '-' + r; }
const stOf = i => { if (i.st) return i.st; try { const m = (i.url || '').match(/cfg=([^&]+)/); return m ? unb64(m[1]) : {}; } catch (e) { return {}; } };
/* one link that carries the whole request and opens it again as a spec sheet. Kept as short as it can be without a server:
   2.<number>~<product>*<quantity>;key=value;key:json~…  Only the choices travel in it – names and notes stay in the message. */
const encV = v => typeof v === 'string' && /^[\w.-]*$/.test(v) ? '=' + v : ':' + encodeURIComponent(JSON.stringify(v)).replace(/~/g, '%7E');
function decReq(raw) {
  if (raw.slice(0, 2) !== '2.') return unb64(raw);
  const [id, ...its] = decodeURI(raw.slice(2)).split('~');
  return { id, i: its.map(t => { const [head, ...kv] = t.split(';'), [p, q] = head.split('*'), s = {};
    for (const x of kv) { const m = x.match(/^(\w+)([=:])(.*)$/); if (!m) continue; try { s[m[1]] = m[2] === '=' ? m[3] : JSON.parse(decodeURIComponent(m[3])); } catch (e) {} }
    return { p, q: +q || 1, s }; }) };
}
export function requestLink(p) {
  const it = p.items.filter(i => !i.pending);
  return location.origin + '/build-3d/?p=' + (it[0] ? it[0].product : '') + '&req=2.' + p.req + it.map(i => '~' + i.product + '*' + i.qty + Object.entries(stOf(i)).map(([k, v]) => ';' + k + encV(v)).join('')).join('');
}
/* the full text for us: every item part by part, and at the very end the one link that opens the request */
export function requestText(p, link) {
  const t = totals(p), out = [`בקשה מס׳ ${p.req || ''}`, `פרויקט: ${p.name}${p.client ? ' · לקוח: ' + p.client : ''}`, ''];
  p.items.filter(i => !i.pending).forEach((i, n) => {
    out.push(`${n + 1}) ${i.name} × ${i.qty}`);
    if (i.parts && i.parts.length) i.parts.forEach(pt => out.push(`   ${pt.title}: ${pt.rows.map(r => String(r[1]).startsWith(r[0]) ? r[1] : `${r[0]} ${r[1]}`).join(' · ')}`));
    else i.lines.forEach(l => out.push('   ' + l));
    if (i.note) out.push(`   הערה: ${i.note}`);
    out.push(`   קוד: ${i.code}`, '');
  });
  if (pricesAllowed() && t.sum) out.push(`סה״כ משוער לפריטים המתומחרים: ${fmtPrice(t.sum, p.items[0] && p.items[0].currency)}`);
  if (t.quote) out.push(`${t.quote} פריטים לתמחור אישי`);
  if (link) out.push('', `פתיחת הבקשה ודף המפרט באתר: ${link}`);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/* send: the visitor sees only a short note on the contact page; the full text waits in this browser and is added to the message when the form is sent */
export function sendRequest(p, quoteUrl, stored) {
  if (!p.req) { p.req = newReq(); if (stored) mutate((d, q) => { q.req = p.req; }); }
  const its = p.items.filter(i => !i.pending), n = its.length, link = requestLink(p), text = requestText(p, link);
  const short = `בקשה מס׳ ${p.req}\n${n === 1 ? its[0].name : n + ' פריטים: ' + its.map(i => i.name + (i.qty > 1 ? ' × ' + i.qty : '')).join(', ')}\nהמפרט המלא יצורף לבקשה אוטומטית. אפשר להוסיף כאן הערות:\n`;
  try { localStorage.setItem(REQ_KEY, JSON.stringify({ id: p.req, short, text, ts: Date.now() })); } catch (e) {}
  const u = quoteUrl || '/contact/'; location.href = u + (u.includes('?') ? '&' : '?') + 'subject=' + encodeURIComponent(`בקשה מס׳ ${p.req}`);
}
/* open a request link: the request becomes a project in this browser; its items are filled in one after the other, each on its own product page */
export function restore() {
  let m, r; try { m = location.search.match(/[?&]req=([^&]+)/); if (!m) return null; r = decReq(m[1]); } catch (e) { return null; }
  if (!r || !Array.isArray(r.i)) return null;
  const d = load(); let p = Object.values(d.list).find(x => x.req && x.req === r.id);
  if (!p) { const id = uid(); p = d.list[id] = { id, name: r.n || 'בקשה ' + (r.id || ''), client: r.c || '', req: r.id || newReq(), created: Date.now(),
    items: r.i.slice(0, 40).map(i => ({ id: uid(), qty: Math.max(1, +i.q || 1), note: String(i.n || '').slice(0, 400), added: Date.now(), product: String(i.p || '').replace(/[^a-z0-9-]/gi, ''), st: i.s && typeof i.s === 'object' ? i.s : {}, name: 'בטעינה…', code: '', lines: [], pending: true })) }; }
  d.active = p.id; save(d); emit();
  return { project: p, next: p.items.find(i => i.pending) || null, raw: m[1] };
}
export const restoreUrl = (prod, raw) => location.origin + location.pathname + '?p=' + prod + '&req=' + raw;
export function fillItem(id, data) { mutate((d, p) => { const i = p.items.find(x => x.id === id); if (i) { Object.assign(i, data); delete i.pending; } }); }

/* ---------------- printable documents ---------------- */
const PRINT_CSS = `@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff;color:#1C1C1A;font-family:Heebo,Assistant,Arial,sans-serif;direction:rtl;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{width:210mm;height:297mm;padding:14mm 15mm 11mm;display:flex;flex-direction:column;gap:5mm;overflow:hidden;page-break-after:always;break-after:page;position:relative}

.pg.wm::after{content:attr(data-wmf);position:absolute;left:15mm;right:15mm;bottom:4mm;font:500 7.5pt Heebo,Arial,sans-serif;color:#5e5a52;text-align:center;pointer-events:none}.pg:last-of-type{page-break-after:auto;break-after:auto}
.brand{display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid #1C1C1A;padding-bottom:3mm;flex:none}.brand b{font-size:19pt;letter-spacing:.08em;direction:ltr;font-weight:700}.brand b i{font-style:normal;background:#F8DC55;padding:0 1.6mm}.brand span{font-size:9.5pt;color:#5e5a52}.brand .blogo{height:11mm;width:auto;display:block}
h1{font-size:30pt;margin:0;line-height:1.1;font-weight:700}h2{font-size:17pt;margin:0;line-height:1.2;font-weight:700}h2 small{font-size:11pt;font-weight:400;color:#5e5a52;margin-inline-start:3mm}
.lead{margin:0;font-size:12.5pt;color:#5e5a52}
.meta{display:grid;grid-template-columns:auto 1fr;gap:1.5mm 8mm;font-size:11pt;margin:0}.meta dt{color:#5e5a52}.meta dd{margin:0;font-weight:600}
.collage{flex:1;min-height:0;display:grid;gap:4mm;grid-template-columns:repeat(var(--c),1fr);grid-auto-rows:1fr}.collage figure{margin:0;background:#F3EEE5;border-radius:3mm;overflow:hidden;display:flex;flex-direction:column}.collage img{flex:1;min-height:0;width:100%;object-fit:contain}.collage figcaption{font-size:9pt;padding:1.5mm 3mm;color:#5e5a52}
.hero{flex:1 1 auto;min-height:60mm;background:#F3EEE5;border-radius:3mm;display:flex;align-items:center;justify-content:center;overflow:hidden}.hero img{width:100%;height:100%;object-fit:contain}
.spec{display:grid;grid-template-columns:1fr 1fr;gap:0 9mm;font-size:9.8pt;flex:none}.spec div{display:flex;justify-content:space-between;gap:4mm;padding:1.5mm 0;border-bottom:1px solid #e3dccf;break-inside:avoid}.spec span{color:#5e5a52}.spec b{font-weight:600;text-align:left}
.price{display:flex;justify-content:space-between;align-items:baseline;background:#F3EEE5;border-radius:2.5mm;padding:3mm 4.5mm;font-size:11pt;flex:none}.price b{font-size:15pt}
.note{background:#FFF7CC;padding:2.5mm 4mm;border-radius:2mm;font-size:10pt;flex:none}
.code{font-family:ui-monospace,Menlo,monospace;direction:ltr;unicode-bidi:embed;font-size:8.5pt;color:#5e5a52}
table{width:100%;border-collapse:collapse;font-size:9.8pt}th,td{text-align:right;padding:1.6mm 2mm;border-bottom:1px solid #e3dccf;vertical-align:middle}th{background:#F3EEE5;font-weight:600}td.n,th.n{text-align:left;direction:ltr;white-space:nowrap;font-variant-numeric:tabular-nums}
.sum td{font-weight:700;border-bottom:0;border-top:1.5px solid #1C1C1A}.small{font-size:8.5pt;color:#5e5a52}.thumb{width:30mm;height:22.5mm;object-fit:contain;background:#F3EEE5;border-radius:1.5mm;display:block}
.foot{margin-top:auto;flex:none;font-size:8pt;color:#77736b;display:flex;justify-content:space-between;border-top:1px solid #e3dccf;padding-top:2mm}
.grid2{display:grid;grid-template-columns:1fr 78mm;gap:6mm;align-items:start}.grid2 img{width:100%;background:#F3EEE5;border-radius:2mm}
.cover .band{background:#F8DC55;border-radius:4mm;padding:9mm 9mm 8mm;display:flex;flex-direction:column;gap:2mm;margin-top:2mm;flex:none}.cover .band span{font-size:11pt;font-weight:700;letter-spacing:.06em}.cover .band h1{font-size:32pt}.cover .band p{margin:0;font-size:13pt}
.chip{display:inline-block;width:4.6mm;height:4.6mm;border-radius:50%;border:.3mm solid rgba(28,28,26,.25);background-size:cover;background-position:center;vertical-align:-1mm;margin-inline-start:1.6mm}
.num{display:inline-grid;place-items:center;width:5.4mm;height:5.4mm;border-radius:50%;background:var(--h);color:#fff;font-size:8.5pt;font-weight:700;flex:none}
.pg.sp{gap:3.2mm}.co{position:relative;display:grid;grid-template-columns:102mm 73mm;gap:5mm;height:76.5mm;flex:none}.co svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.coimg{background:#F3EEE5;border-radius:3mm;overflow:hidden}.coimg img{width:100%;height:100%;display:block}
.cocards{display:flex;flex-direction:column}.cc{flex:1;min-height:0;display:flex;gap:2.2mm;align-items:center;padding:0 2.5mm;border-inline-start:1.3mm solid var(--h);background:linear-gradient(to left,color-mix(in srgb,var(--h) 9%,#fff),#fff);margin:1mm 0;border-radius:1.5mm;overflow:hidden}
.cc div{display:flex;flex-direction:column;min-width:0;line-height:1.25}.cc strong{font-size:10.5pt;color:var(--h)}.cc span{font-size:9.2pt;font-weight:600}.cc small{font-size:7.6pt;color:#5e5a52;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vws{display:grid;grid-template-columns:repeat(3,52mm);justify-content:space-between;flex:none}.vw{margin:0}.vbox{position:relative;aspect-ratio:4/3;background:#F3EEE5;border-radius:2.5mm;overflow:hidden}.vbox img{width:100%;height:100%;display:block}
.dl{position:absolute;transform:translate(-50%,-50%);background:#1C1C1A;color:#fff;font-size:6.6pt;font-weight:600;padding:.35mm 1.5mm;border-radius:2mm;white-space:nowrap}.vw figcaption{font-size:8.5pt;color:#5e5a52;text-align:center;padding-top:1mm}
.pts{columns:2;column-gap:5mm;flex:none}.pt{break-inside:avoid;border:1px solid #e3dccf;border-radius:2.5mm;overflow:hidden;margin-bottom:2.4mm}
.pth{display:flex;justify-content:space-between;align-items:center;gap:3mm;padding:1.3mm 3mm;background:color-mix(in srgb,var(--h) 13%,#fff);font-weight:700;font-size:10pt;color:var(--h)}.pth span:first-child{display:flex;align-items:center;gap:2mm}.pth .num{width:4.8mm;height:4.8mm;font-size:8pt}
.ptr{display:flex;justify-content:space-between;gap:4mm;padding:.75mm 3mm;font-size:8.4pt;border-top:1px solid #efe9dd}.ptr span{color:#5e5a52;flex:none}.ptr b{font-weight:600;text-align:left}
.brk td{vertical-align:top;font-size:8.8pt}.brk tr.first td{border-top:1.2px solid #1C1C1A}.brk tr.cfg td{background:#faf7f0;border-bottom:0}
@media screen{body{background:#e9e4da}.pg{margin:8mm auto;box-shadow:0 2px 14px rgba(0,0,0,.14);background:#fff}.bar{position:sticky;top:0;z-index:2;background:#1C1C1A;color:#fff;padding:10px 16px;display:flex;gap:12px;align-items:center;justify-content:center;font-size:14px}.bar button{font:inherit;background:#F8DC55;border:0;border-radius:8px;padding:8px 16px;font-weight:600;cursor:pointer}}
@media screen and (max-width:820px){.pg{zoom:.45}}
@media print{.bar{display:none}html,body{height:auto}
/* Safari and every iOS browser ignore @page size and margins and print with their own margins, so a full 297 mm page
   spilled onto a second, empty sheet. There the page is kept shorter than the smallest printable area. */
html.saf .pg{width:100%;max-width:210mm;height:248mm;margin:0 auto;padding:6mm 12mm 9mm;zoom:1}
/* the spec sheet is a full A4 of content: on Safari's shorter page it is drawn a little smaller, so nothing spills onto an empty sheet */
html.saf body.ss .pg{zoom:.86;width:210mm;height:auto;min-height:0;overflow:visible}html.saf body.ss .pg .foot{margin-top:4mm}html.saf body.ss .collage img{flex:none;aspect-ratio:4/3}}`;

function openDoc(title, body, cls) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(`<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;600;700&display=swap"><style>${PRINT_CSS}</style></head>
<body class="${cls || ''}"><div class="bar"><span>${esc(title)}</span><button onclick="print()">שמירה כ־PDF / הדפסה</button></div>${body}
<script>(function(){var u=navigator.userAgent;if(/iP(hone|ad|od)/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)||/^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(u))document.documentElement.className+=' saf'})();addEventListener('load',function(){var im=[].slice.call(document.images),n=im.length;function go(){setTimeout(function(){print()},400)}if(!n)return go();im.forEach(function(i){if(i.complete){if(!--n)go()}else{i.onload=i.onerror=function(){if(!--n)go()}}})});<\/script></body></html>`);
  w.document.close();
  return true;
}

const brand = sub => `<div class="brand"><img class="blogo" src="${siteLogo()}" alt="${siteBrand()}"><span>${esc(sub)}</span></div>`;
const foot = (n, of) => `<div class="foot"><span>${siteBrand()} · ${siteHost()}</span><span>${today()}${n ? ` · עמוד ${n} מתוך ${of}` : ''}</span></div>`;
/* the client sees what was chosen; "no" answers (no tray, no screen) only add noise there. The production sheet shows everything, with codes */
const specGrid = (i, all) => { const rows = (i.spec || []).filter(r => all || (r[1] !== 'לא' && r[1] !== '0'));
  return `<div class="spec">${rows.map(r => `<div><span>${esc(r[0])}</span><b>${esc(r[1])}${all && r[2] ? ` <span class="code">${esc(r[2])}</span>` : ''}</b></div>`).join('')}</div>`; };

export function presentation(p, withPrices) {
  const t = totals(p), cur = p.items[0] && p.items[0].currency, N = p.items.length + 2;
  const pics = p.items.filter(i => i.img).slice(0, 6), c = pics.length <= 1 ? 1 : pics.length <= 4 ? 2 : 3;
  const pages = [`<section class="pg">${brand('הצעה לפרויקט')}<div style="display:flex;flex-direction:column;gap:3mm;margin-top:6mm"><h1>${esc(p.name)}</h1>${p.client ? `<p class="lead">עבור ${esc(p.client)}</p>` : ''}</div>
<dl class="meta"><dt>תאריך</dt><dd>${today()}</dd><dt>פריטים</dt><dd>${p.items.length} דגמים · ${t.units} יחידות</dd>${withPrices && t.sum ? `<dt>סה״כ משוער</dt><dd>${fmtPrice(t.sum, cur)}${t.quote ? ' + פריטים לתמחור' : ''}</dd>` : ''}</dl>
${pics.length ? `<div class="collage" style="--c:${c}">${pics.map(i => `<figure><img src="${i.img}" alt=""><figcaption>${esc(i.name)}${i.qty > 1 ? ` × ${i.qty}` : ''}</figcaption></figure>`).join('')}</div>` : ''}${foot(1, N)}</section>`];
  p.items.forEach((i, n) => pages.push(`<section class="pg">${brand(`פריט ${n + 1} מתוך ${p.items.length}`)}<h2>${esc(i.name)}${i.qty > 1 ? `<small>כמות ${i.qty}</small>` : ''}</h2>
<div class="hero">${i.img ? `<img src="${i.img}" alt="">` : ''}</div>${specGrid(i, false)}
${withPrices ? `<div class="price"><span>${i.quote ? 'מחיר' : i.qty > 1 ? `מחיר ליחידה ${priceCell(i, cur)} · סה״כ ל־${i.qty}` : 'מחיר'}</span><b>${i.quote ? 'לפי הצעת מחיר' : i.price ? fmtPrice(i.price * i.qty, cur) : '—'}</b></div>` : ''}
${i.note ? `<div class="note">${esc(i.note)}</div>` : ''}${foot(n + 2, N)}</section>`));
  pages.push(`<section class="pg">${brand('ריכוז')}<h2>ריכוז הפריטים</h2><table><tr><th></th><th>פריט</th><th class="n">כמות</th>${withPrices ? '<th class="n">ליחידה</th><th class="n">סה״כ</th>' : ''}</tr>
${p.items.map(i => `<tr><td style="width:32mm">${i.img ? `<img class="thumb" src="${i.img}" alt="">` : ''}</td><td><b>${esc(i.name)}</b><br><span class="small">${esc(i.lines.join(' · '))}</span></td><td class="n">${i.qty}</td>${withPrices ? `<td class="n">${priceCell(i, cur)}</td><td class="n">${!i.quote && i.price ? fmtPrice(i.price * i.qty, cur) : ''}</td>` : ''}</tr>`).join('')}
${withPrices && t.sum ? `<tr class="sum"><td></td><td>סה״כ משוער${t.quote ? ' (ללא פריטים לתמחור)' : ''}</td><td class="n">${t.units}</td><td></td><td class="n">${fmtPrice(t.sum, cur)}</td></tr>` : ''}</table>
<p class="small">${withPrices ? `המחירים כוללים מע״מ ומשוערים לפי המחירון ביום ההפקה. ההצעה הסופית תישלח מ־${siteBrand()}. ` : ''}ההדמיות להמחשה. גוונים במציאות עשויים להיות שונים מעט מהמסך.</p>${foot(N, N)}</section>`);
  /* every page of the client presentation carries the brand as a watermark and a rights line (not for the admin) */
  const wm = isAdmin() ? '' : ` wm" data-wm="${siteBrand()}" data-wmf="© ${siteBrand()} · ${siteHost()} · ההדמיות והמפרט שייכים ל-${siteBrand()}. אין להעתיק, להפיץ או להשתמש בהם ללא אישור בכתב.`;
  return openDoc(`${p.name} – ${siteBrand()}`, pages.join('').replace(/<section class="pg">/g, `<section class="pg${wm}">`));
}

/* ---------------- the spec sheet ---------------- */
const HUES = { frame: '#2F6FED', top: '#E8833A', ret: '#2E9E6B', extra: '#8A5CD1' }, HUE_LIST = ['#2F6FED', '#E8833A', '#2E9E6B', '#8A5CD1', '#D1495B', '#1E8FA6'];
const hue = (k, n) => HUES[k] || HUE_LIST[n % HUE_LIST.length];
const catUrl = rel => new URL('../catalogs/' + rel, import.meta.url).href;
const chip = c => c ? `<i class="chip" style="background-color:${esc(c.hex || '#ddd')}${c.img ? `;background-image:url('${catUrl(c.img)}')` : ''}"></i>` : '';
/* the hero picture with an arrow from every part to its card */
function callouts(i) {
  const parts = i.parts || [], IW = 102, IH = 76.5, GAP = 5, CW = 73, n = parts.length || 1, slot = IH / n;
  const lines = parts.map((pt, k) => { const a = i.pts && i.pts[pt.k]; if (!a || a[0] < 0 || a[0] > 1 || a[1] < 0 || a[1] > 1) return '';
    const ax = a[0] * IW, ay = a[1] * IH, ex = IW + GAP, ey = slot * (k + .5), mx = ex - 8, c = hue(pt.k, k);
    return `<path d="M${ax.toFixed(1)} ${ay.toFixed(1)} L${mx} ${ey.toFixed(1)} L${ex} ${ey.toFixed(1)}" fill="none" stroke="${c}" stroke-width=".6" stroke-linejoin="round"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.1" fill="#fff" stroke="${c}" stroke-width=".8"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r=".9" fill="${c}"/>`; }).join('');
  const cards = parts.map((pt, k) => `<div class="cc" style="--h:${hue(pt.k, k)}"><b class="num">${k + 1}</b><div><strong>${esc(pt.title)}${chip(pt.chip)}${chip(pt.chip2)}</strong><span>${esc(pt.head || '')}</span><small>${esc(pt.rows.slice(1).map(r => r[1]).filter(v => !(pt.head || '').includes(v)).slice(0, 4).join(' · '))}</small></div></div>`).join('');
  return `<div class="co" dir="ltr"><div class="coimg">${i.img ? `<img src="${i.img}" alt="">` : ''}</div><div class="cocards" dir="rtl">${cards}</div><svg viewBox="0 0 ${IW + GAP + CW} ${IH}" preserveAspectRatio="none">${lines}</svg></div>`;
}
function viewRow(i) {
  const V = i.views || {}, names = [['front', 'חזית'], ['side', 'צד'], ['top', 'מבט על']].filter(([k]) => V[k] && V[k].img);
  if (!names.length) return '';
  return `<div class="vws">${names.map(([k, he]) => { const kept = []; (V[k].labels || []).forEach(l => { if (!kept.some(o => Math.abs(o[0] - l[0]) < .1 && Math.abs(o[1] - l[1]) < .07)) kept.push(l); });
    return `<figure class="vw"><div class="vbox"><img src="${V[k].img}" alt="">${kept.map(l => `<span class="dl" style="left:${(l[0] * 100).toFixed(1)}%;top:${(l[1] * 100).toFixed(1)}%">${esc(l[2])}</span>`).join('')}</div><figcaption>${he}</figcaption></figure>`; }).join('')}</div>`;
}
const partCards = (i, internal) => `<div class="pts">${(i.parts || []).map((pt, k) => `<div class="pt" style="--h:${hue(pt.k, k)}"><div class="pth"><span><b class="num">${k + 1}</b>${esc(pt.title)}</span>${internal && pt.code ? `<span class="code">${esc(pt.code)}</span>` : ''}</div>${pt.rows.map(r => `<div class="ptr"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`).join('')}</div>`;
/* opts.prices: show prices (never on MODULARY). opts.internal: our own copy – part codes, the configuration code and a breakdown for ordering part by part */
export function specSheet(p, opts = {}) {
  const items = p.items.filter(i => !i.pending), withPrices = !!opts.prices && pricesAllowed(), internal = !!opts.internal, t = totals(p), cur = items[0] && items[0].currency;
  const N = items.length + 2 + (internal ? 1 : 0), sub = `דף מפרט${p.req ? ' · בקשה ' + p.req : ''}`, pics = items.filter(i => i.img).slice(0, 6), c = pics.length <= 1 ? 1 : pics.length <= 4 ? 2 : 3;
  let pn = 0; const pages = [];
  pages.push(`<section class="pg cover">${brand(internal ? 'עותק פנימי' : 'דף מפרט')}<div class="band"><span>${internal ? 'מפרט להזמנה' : 'דף מפרט'}</span><h1>${esc(p.name)}</h1>${p.client ? `<p>עבור ${esc(p.client)}</p>` : ''}</div>
<dl class="meta">${p.req ? `<dt>מספר בקשה</dt><dd dir="ltr" style="text-align:right">${esc(p.req)}</dd>` : ''}<dt>תאריך</dt><dd>${today()}</dd><dt>פריטים</dt><dd>${items.length} דגמים · ${t.units} יחידות</dd>${withPrices && t.sum ? `<dt>סה״כ משוער</dt><dd>${fmtPrice(t.sum, cur)}${t.quote ? ' + פריטים לתמחור' : ''}</dd>` : ''}</dl>
${pics.length ? `<div class="collage" style="--c:${c}">${pics.map(i => `<figure><img src="${i.img}" alt=""><figcaption>${esc(i.name)}${i.qty > 1 ? ` × ${i.qty}` : ''}</figcaption></figure>`).join('')}</div>` : ''}${foot(++pn, N)}</section>`);
  if (internal) pages.push(`<section class="pg">${brand(sub)}<h2>פירוק להזמנה<small>כל חלק בשורה משלו</small></h2><table class="brk"><tr><th class="n">#</th><th>פריט</th><th>חלק</th><th>פירוט</th><th>קוד</th><th class="n">כמות</th></tr>
${items.map((i, n) => (i.parts && i.parts.length ? i.parts : [{ title: '—', rows: i.lines.map(l => ['', l]) }]).map((pt, k) => `<tr${k ? '' : ' class="first"'}><td class="n">${k ? '' : n + 1}</td><td>${k ? '' : `<b>${esc(i.name)}</b>`}</td><td><b style="color:${hue(pt.k, k)}">${esc(pt.title)}</b></td><td class="small">${esc(pt.rows.map(r => (r[0] && !String(r[1]).startsWith(r[0]) ? r[0] + ' ' : '') + r[1]).join(' · '))}</td><td class="code">${esc(pt.code || '')}</td><td class="n">${i.qty}</td></tr>`).join('') + `<tr class="cfg"><td></td><td colspan="5"><span class="code">${esc(i.code)}</span>${i.note ? ` · הערת לקוח: ${esc(i.note)}` : ''}</td></tr>`).join('')}</table>${foot(++pn, N)}</section>`);
  items.forEach((i, n) => pages.push(`<section class="pg sp">${brand(sub)}<h2>${esc(i.name)}<small>פריט ${n + 1} מתוך ${items.length}${i.qty > 1 ? ` · כמות ${i.qty}` : ''}</small></h2>
${i.parts && i.parts.length ? callouts(i) + viewRow(i) + partCards(i, internal) : `<div class="hero">${i.img ? `<img src="${i.img}" alt="">` : ''}</div>${specGrid(i, internal)}`}
${withPrices ? `<div class="price"><span>${i.quote ? 'מחיר' : i.qty > 1 ? `מחיר ליחידה ${priceCell(i, cur)} · סה״כ ל־${i.qty}` : 'מחיר משוער'}</span><b>${i.quote ? 'לפי הצעת מחיר' : i.price ? fmtPrice(i.price * i.qty, cur) : '—'}</b></div>` : ''}
${i.note ? `<div class="note">${esc(i.note)}</div>` : ''}${internal ? `<div class="code">קוד תצורה: ${esc(i.code)}</div>` : ''}${foot(++pn, N)}</section>`));
  pages.push(`<section class="pg">${brand(sub)}<h2>ריכוז הפריטים</h2><table><tr><th></th><th>פריט</th><th class="n">כמות</th>${withPrices ? '<th class="n">ליחידה</th><th class="n">סה״כ</th>' : ''}</tr>
${items.map(i => `<tr><td style="width:32mm">${i.img ? `<img class="thumb" src="${i.img}" alt="">` : ''}</td><td><b>${esc(i.name)}</b><br><span class="small">${esc((i.parts && i.parts.length ? i.parts.map(pt => pt.title + ': ' + (pt.head || '')) : i.lines).join(' · '))}</span></td><td class="n">${i.qty}</td>${withPrices ? `<td class="n">${priceCell(i, cur)}</td><td class="n">${!i.quote && i.price ? fmtPrice(i.price * i.qty, cur) : ''}</td>` : ''}</tr>`).join('')}
${withPrices && t.sum ? `<tr class="sum"><td></td><td>סה״כ משוער${t.quote ? ' (ללא פריטים לתמחור)' : ''}</td><td class="n">${t.units}</td><td></td><td class="n">${fmtPrice(t.sum, cur)}</td></tr>` : ''}</table>
<p class="small">${withPrices ? `המחירים כוללים מע״מ ומשוערים לפי המחירון ביום ההפקה. ההצעה הסופית תישלח מ־${siteBrand()}. ` : `הצעת מחיר מסודרת תישלח מ־${siteBrand()}. `}ההדמיות להמחשה: ייתכנו הבדלים קלים בגוון, במרקם ובפרטי הצורה בין ההדמיה למוצר בפועל. המידות והבחירות שבדף הן הקובעות.</p>${foot(++pn, N)}</section>`);
  const wm = internal || isAdmin() ? '' : ` wm" data-wm="${siteBrand()}" data-wmf="© ${siteBrand()} · ${siteHost()} · ההדמיות והמפרט שייכים ל-${siteBrand()}. אין להעתיק, להפיץ או להשתמש בהם ללא אישור בכתב.`;
  return openDoc(`${internal ? 'מפרט להזמנה' : 'דף מפרט'}${p.req ? ' ' + p.req : ''} – ${p.name}`, pages.join('').replace(/<section class="pg(| cover| sp)">/g, (m, a) => `<section class="pg${a}${wm}">`), 'ss');
}

export function orderSheet(p) {
  const N = p.items.length + 1;
  const pages = [`<section class="pg">${brand('מפרט הזמנה לייצור')}<h2>${esc(p.name)}${p.client ? `<small>${esc(p.client)}</small>` : ''}</h2>
<table><tr><th class="n">#</th><th></th><th>פריט</th><th class="n">כמות</th></tr>${p.items.map((i, n) => `<tr><td class="n">${n + 1}</td><td style="width:32mm">${i.img ? `<img class="thumb" src="${i.img}" alt="">` : ''}</td><td><b>${esc(i.name)}</b><br><span class="small">${esc(i.lines.join(' · '))}</span><br><span class="code">${esc(i.code)}</span></td><td class="n">${i.qty}</td></tr>`).join('')}</table>
<p class="small">לכל פריט עמוד עם כל הבחירות וקודי הגוונים. פירוק לפלטות (עובי, קנט, פרזול) יתווסף כשכללי הייצור יאושרו.</p>${foot(1, N)}</section>`];
  p.items.forEach((i, n) => pages.push(`<section class="pg">${brand(`פריט ${n + 1} מתוך ${p.items.length}`)}<h2>${esc(i.name)}<small>כמות ${i.qty}</small></h2>
<div class="grid2"><div style="display:flex;flex-direction:column;gap:3mm">${specGrid(i, true).replace('class="spec"', 'class="spec" style="grid-template-columns:1fr"')}<div class="code">קוד תצורה: ${esc(i.code)}</div></div>${i.img ? `<img src="${i.img}" alt="">` : '<div></div>'}</div>
${i.note ? `<div class="note">הערת לקוח: ${esc(i.note)}</div>` : ''}${foot(n + 2, N)}</section>`));
  return openDoc(`מפרט הזמנה – ${p.name}`, pages.join(''));
}

/* ---------------- drawer UI ---------------- */
const CSS = `
.mrp-dlg{direction:rtl;border:0;padding:0;margin:0 0 0 auto;width:min(480px,100vw);max-width:100vw;height:100vh;height:100dvh;max-height:100dvh;background:#fff;color:#1C1C1A;box-shadow:0 0 40px rgba(0,0,0,.25);font-family:inherit;line-height:1.45}
.mrp-dlg::backdrop{background:rgba(28,28,26,.45)}
.mrp-dlg[open]{display:flex;flex-direction:column}
.mrp-dlg *{box-sizing:border-box}
.mrp-dlg button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;margin:0;padding:0;min-height:0;line-height:inherit;text-transform:none;letter-spacing:normal}
.mrp-dlg button:focus-visible,.mrp-dlg input:focus-visible,.mrp-dlg textarea:focus-visible,.mrp-dlg select:focus-visible{outline:2px solid #1C1C1A;outline-offset:2px}
.mrp-h{display:flex;align-items:center;gap:10px;padding:16px max(16px,env(safe-area-inset-right)) 12px max(16px,env(safe-area-inset-left));border-bottom:1px solid rgba(28,28,26,.12)}
.mrp-h strong{font-size:18px;flex:1}
.mrp-x{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-size:22px!important;background:#F3EEE5!important}
.mrp-meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px 16px;border-bottom:1px solid rgba(28,28,26,.08)}
.mrp-meta label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#5e5a52}
.mrp-meta input,.mrp-meta select,.mrp-it textarea{font:inherit;font-size:14px;color:#1C1C1A;border:1px solid rgba(28,28,26,.2);border-radius:9px;padding:8px 10px;background:#fff;width:100%;margin:0}
.mrp-meta .mrp-sel{grid-column:1/-1;display:flex;gap:8px;align-items:end}
.mrp-meta .mrp-sel label{flex:1}
.mrp-meta .mrp-new{padding:9px 12px!important;border:1px solid rgba(28,28,26,.2)!important;border-radius:9px;font-size:13px!important;white-space:nowrap}
.mrp-list{flex:1;overflow:auto;padding:8px 16px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
.mrp-empty{color:#5e5a52;text-align:center;padding:40px 10px;font-size:14px}
.mrp-it{display:grid;grid-template-columns:92px minmax(0,1fr);gap:4px 12px;padding:10px;border:1px solid rgba(28,28,26,.12);border-radius:14px}
.mrp-it img,.mrp-it .mrp-noimg{width:92px;height:74px;object-fit:contain;background:#F3EEE5;border-radius:10px;grid-row:span 2}
.mrp-it b{font-size:15px}
.mrp-it small{display:block;font-size:12px;color:#5e5a52;overflow-wrap:anywhere}
.mrp-row{grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.mrp-q{display:flex;align-items:center;border:1px solid rgba(28,28,26,.2);border-radius:99px}
.mrp-q button{width:34px;height:34px;font-size:18px!important}
.mrp-q output{min-width:26px;text-align:center;font-weight:600}
.mrp-pr{margin-inline-start:auto;font-weight:600;font-size:14px;font-variant-numeric:tabular-nums}
.mrp-lnk{font-size:13px!important;text-decoration:underline!important;color:#5e5a52!important}
.mrp-it textarea{grid-column:1/-1;min-height:38px;resize:vertical;font-size:13px}
.mrp-f{border-top:1px solid rgba(28,28,26,.12);padding:12px 16px max(14px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px;background:#fff}
.mrp-tot{display:flex;justify-content:space-between;align-items:baseline;font-size:14px}
.mrp-tot b{font-size:18px}
.mrp-chk{display:flex;align-items:center;gap:8px;font-size:13px;color:#5e5a52}
.mrp-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.mrp-btns button{padding:11px 10px!important;border-radius:11px;border:1px solid #1C1C1A!important;font-weight:600!important;font-size:14px!important}
.mrp-btns .mrp-main{background:#1C1C1A!important;color:#fff!important}
.mrp-btns .mrp-wide{grid-column:1/-1}
.mrp-admin{border-style:dashed!important}
@media (max-width:520px){.mrp-dlg{width:100vw}.mrp-meta{grid-template-columns:1fr}}
`;

let dlg = null, cfg = { quoteUrl: '/contact/' };
function ensureDialog() {
  if (dlg) return dlg;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  dlg = document.createElement('dialog'); dlg.className = 'mrp-dlg'; dlg.setAttribute('aria-labelledby', 'mrp-title');
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
  dlg.addEventListener('click', onClick);
  dlg.addEventListener('input', onInput);
  dlg.addEventListener('change', onChange);
  addEventListener('mrcfg-project', () => { const f = document.activeElement; if (dlg.open && !(f && dlg.contains(f) && f.matches('input,textarea'))) render(); });
  return dlg;
}
function render() {
  const d = load(), p = d.list[d.active], t = totals(p), cur = p.items[0] && p.items[0].currency, admin = isAdmin();
  const opts = Object.values(d.list).sort((a, b) => b.created - a.created).map(x => `<option value="${x.id}"${x.id === d.active ? ' selected' : ''}>${esc(x.name)} (${x.items.length})</option>`).join('');
  dlg.innerHTML = `<div class="mrp-h"><strong id="mrp-title">הפרויקט שלי</strong><button class="mrp-x" data-a="close" aria-label="סגירה">×</button></div>
<div class="mrp-meta"><div class="mrp-sel"><label>פרויקט<select data-f="switch">${opts}</select></label><button class="mrp-new" data-a="new">+ פרויקט חדש</button></div>
<label>שם הפרויקט<input data-f="name" value="${esc(p.name)}" maxlength="80"></label><label>שם הלקוח (לא חובה)<input data-f="client" value="${esc(p.client)}" maxlength="80"></label></div>
<div class="mrp-list">${p.items.length ? p.items.map(i => `<div class="mrp-it" data-id="${i.id}">${i.img ? `<img src="${i.img}" alt="">` : '<span class="mrp-noimg"></span>'}
<div><b>${esc(i.name)}</b><small>${esc(i.lines.join(' · '))}</small></div><div><small class="code" dir="ltr">${esc(i.code)}</small></div>
<div class="mrp-row"><div class="mrp-q"><button data-a="minus" aria-label="פחות">−</button><output>${i.qty}</output><button data-a="plus" aria-label="יותר">+</button></div>${i.url ? `<a class="mrp-lnk" href="${esc(i.url)}">פתיחה</a>` : ''}<button class="mrp-lnk" data-a="del">הסרה</button><span class="mrp-pr">${!pricesAllowed() ? '' : !i.quote && i.price ? fmtPrice(i.price * i.qty, cur) : priceCell(i, cur)}</span></div>
<textarea data-f="note" placeholder="הערה לפריט (חדר, מיקום, בקשה מיוחדת)" maxlength="400">${esc(i.note)}</textarea></div>`).join('')
    : '<p class="mrp-empty">עדיין אין פריטים. בחרו תצורה בקונפיגורטור ולחצו "הוספה לפרויקט".</p>'}</div>
<div class="mrp-f">${p.items.length ? `<div class="mrp-tot"><span>${t.units} יחידות${t.quote ? ` · ${t.quote} לתמחור` : ''}</span><b>${pricesAllowed() && t.sum ? fmtPrice(t.sum, cur) : ''}</b></div>
${pricesAllowed() ? `<label class="mrp-chk"><input type="checkbox" data-f="prices"${p.showPrices !== false ? ' checked' : ''}> להציג מחירים בדף המפרט</label>` : ''}${p.req ? `<div class="mrp-chk">מספר בקשה: <b dir="ltr">${esc(p.req)}</b></div>` : ''}
<div class="mrp-btns"><button class="mrp-main" data-a="pdf">דף מפרט (PDF)</button><button data-a="send">שליחת בקשה אלינו</button>${admin ? '<button class="mrp-admin mrp-wide" data-a="sheet">מפרט להזמנה – עותק פנימי (PDF)</button>' : ''}</div>` : ''}</div>`;
}
function onClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.a, itId = b.closest('[data-id]') && b.closest('[data-id]').dataset.id;
  if (a === 'close') { dlg.close(); return; }
  if (a === 'new') { mutate(d => { const x = blank().list; const id = Object.keys(x)[0]; d.list[id] = x[id]; d.active = id; }); render(); dlg.querySelector('[data-f="name"]').select(); return; }
  if (a === 'plus' || a === 'minus') { mutate((d, p) => { const i = p.items.find(x => x.id === itId); i.qty = Math.max(1, Math.min(999, i.qty + (a === 'plus' ? 1 : -1))); }); render(); return; }
  if (a === 'del') { mutate((d, p) => { p.items = p.items.filter(x => x.id !== itId); }); render(); return; }
  const p = active();
  if (a === 'pdf') { if (!specSheet(p, { prices: p.showPrices !== false })) alertBlocked(); return; }
  if (a === 'sheet') { if (!specSheet(p, { prices: p.showPrices !== false, internal: true })) alertBlocked(); return; }
  if (a === 'send') sendRequest(p, cfg.quoteUrl, true);
}
function alertBlocked() { const f = dlg.querySelector('.mrp-f'); if (f && !f.querySelector('.mrp-blk')) f.insertAdjacentHTML('afterbegin', '<p class="mrp-blk" style="margin:0;color:#a33;font-size:13px">הדפדפן חסם חלון חדש. אפשרו חלונות קופצים לאתר ונסו שוב.</p>'); }
function onInput(e) {
  const f = e.target.dataset.f; if (!f) return;
  if (f === 'name' || f === 'client') mutate((d, p) => { p[f] = e.target.value; });
  if (f === 'note') { const id = e.target.closest('[data-id]').dataset.id; mutate((d, p) => { p.items.find(x => x.id === id).note = e.target.value; }); }
}
function onChange(e) {
  const f = e.target.dataset.f;
  if (f === 'switch') { mutate(d => { d.active = e.target.value; }); render(); }
  if (f === 'prices') mutate((d, p) => { p.showPrices = e.target.checked; });
  if (f === 'name') render();
}
export function openDrawer(opts = {}) {
  Object.assign(cfg, opts);
  ensureDialog(); render();
  if (!dlg.open) { dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', ''); document.documentElement.style.overflow = 'hidden'; }
}
