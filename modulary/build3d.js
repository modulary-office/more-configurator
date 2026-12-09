/* MODULARY / MORE – "בונים בתלת־ממד": one page, every configurator product.
   Loads the shared MORE configurator engine (pinned commit) and swaps products with ?p=<id>.
   #mb3d data attributes: data-quote (contact URL), data-brand (title suffix), data-prices="on" to show list prices. */
const ENGINE = 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@40c87a52400ac69c8ae46518a04a0ced912acb84/dist/';
const GROUPS = [
  ['שולחנות', [['office-desk', 'שולחן עבודה'], ['manager-desk', 'שולחן מנהל'], ['desk-frame', 'שלד לשולחן'], ['meeting-table', 'שולחן ישיבות']]],
  ['עמדות עבודה', [['bench-desk', 'עמדות משותפות'], ['duo-bench', 'Duo Bench עם מחיצות']]],
  ['חדרי שקט', [['quiet-pod', 'חדר שקט אקוסטי']]],
  ['מחיצות Open Space', [['partition-thin', 'מחיצה דקה'], ['partition-thick', 'מחיצה עבה'], ['partition-frameless', 'מחיצה פריימלס'], ['partition-mobile', 'מחיצה ניידת']]],
  ['ארונות ואחסון', [['cabinet-custom', 'ארון בהתאמה'], ['cabinet-low', 'ארון נמוך'], ['cabinet-tall', 'ארון גבוה'], ['cabinet-sliding', 'דלתות הזזה'], ['file-cabinet', 'ארון תיקיות'], ['credenza', 'שלוחת מנהל'], ['drawer-unit', 'מגירות ועגלה'], ['shelf-open', 'כוננית'], ['cubby', 'כוורת תאים']]],
  ['קונסולות וספריות מתכת', [['metal-console', 'קונסולת מתכת'], ['metal-shelf', 'ספריית מתכת']]],
  ['דלפקים', [['counter', 'דלפק קבלה']]],
  ['מטבחים', [['kitchenette', 'מטבחון']]],
  ['שילוט', [['logo-sign', 'שלט לוגו']]],
  ['ספות וישיבה', [['hofi', 'Hofi מערכת ישיבה'], ['agatha', 'Agatha'], ['austin', 'Austin'], ['boomer', 'Boomer'], ['break', 'Break'], ['bully', 'Bully'], ['daffy', 'Daffy'], ['dobby', 'Dobby'], ['domino', 'Domino'], ['douglas', 'Douglas'], ['ellipse', 'Ellipse'], ['elora-duo', 'Elora Duo'], ['forma', 'Forma'], ['harley', 'Harley'], ['honey', 'Honey'], ['humi', 'Humi'], ['joyce', 'Joyce'], ['juan', 'Juan'], ['julie', 'Julie'], ['lento', 'Lento'], ['lunaro', 'Lunaro'], ['onem-3-seater', 'Onem 3-Seater'], ['peanut', 'Peanut'], ['rivano', 'Rivano'], ['sorano', 'Sorano'], ['velora', 'Velora'], ['wolf', 'Wolf'], ['zorro', 'Zorro'], ['zoya', 'Zoya']]],
  ['כורסאות', [['bed-lounger', 'כורסת מיטה'], ['alfie', 'Alfie'], ['bailey', 'Bailey'], ['bella', 'Bella'], ['bruno', 'Bruno'], ['charlie', 'Charlie'], ['chester', 'Chester'], ['chico', 'Chico'], ['daisy', 'Daisy'], ['hero', 'Hero'], ['lola', 'Lola'], ['louie', 'Louie'], ['lucky', 'Lucky'], ['milky', 'Milky'], ['moana', 'Moana'], ['mocha', 'Mocha'], ['orven', 'Orven'], ['oscar', 'Oscar'], ['panda', 'Panda'], ['panda-pu', 'Panda PU'], ['petalo', 'Petalo'], ['rex', 'Rex'], ['rio', 'Rio'], ['rocky', 'Rocky'], ['ruby', 'Ruby'], ['simba', 'Simba'], ['sky', 'Sky'], ['teddy', 'Teddy'], ['tito', 'Tito'], ['zeus', 'Zeus']]],
  ['הדומים', [['onem-d80', 'Onem Ø80'], ['onem-d120', 'Onem Ø120'], ['onem-80x80', 'Onem 80×80'], ['onem-60x160', 'Onem 60×160'], ['onem-80x160', 'Onem 80×160'], ['onem-oval-60x180', 'Onem Oval 60×180'], ['onem-oval-80x180', 'Onem Oval 80×180'], ['archie', 'Archie'], ['atlas', 'Atlas'], ['bubble', 'Bubble'], ['caramel', 'Caramel'], ['chapo', 'Chapo'], ['checkmate', 'Checkmate'], ['cloud', 'Cloud'], ['felix', 'Felix'], ['kobi', 'Kobi'], ['nubo', 'Nubo'], ['pablo', 'Pablo'], ['pepita', 'Pepita'], ['pico', 'Pico'], ['scooter', 'Scooter'], ['sputnik', 'Sputnik']]]
];
/* the desks, one card per frame: [frame id, name, top shade and frame colour it opens with]. Shown on category pages that list the group שולחנות;
   a card opens the desk builder locked to that frame (?p=office-desk&desk=<frame>). The full builder page keeps every frame in one product. */
const DESKS = [['venice', 'ונציה', 'm6810', '9005'], ['spider', 'ספיידר', 'm7903', '8017'], ['barcelona', 'ברצלונה', 'm8200', '9005'], ['lotus', 'לוטוס', 'm7903', '9005'], ['trapez', 'טרפז', 'm5172', '9005'], ['rose', 'רוז', 'm8200', '9016'], ['bari', 'בארי', 'm7905', '9005'], ['wood', 'עץ', 'm6810', '9005'], ['latte', 'לאטה', 'm8206', '9016'], ['intel', 'אינטל', 'm5172', '9005'], ['x', 'איקס', 'm6810', '8017'], ['verona', 'ורונה', 'm7905', '9005'], ['arco', 'ארקו', 'm8200', '9005'], ['quadro', 'קואדרו', 'm7905', '8017'], ['joy-open', 'ג׳וי פתוח', 'm5172', '9005'], ['joy-closed', 'ג׳וי חלון סגור', 'm8200', '9016'], ['electric', 'חשמלי מתכוונן', 'm8200', '9016'], ['torino', 'טורינו מתקפל', 'm5172', '9005'], ['napoli', 'נאפולי מתקפל', 'm8200', '9016'], ['sydney', 'סידני מתקפל', 'm7903', '9016'], ['play', 'FLY', 'm8206', '9016']];
/* the reception counter, one card per look. A card opens the counter builder with that look fixed (?p=counter&look=<look>); the pictures come with the engine */
const LOOKS = [['berlin', 'Berlin'], ['milano', 'Milano'], ['paris', 'Paris'], ['vienna', 'Vienna'], ['brooklyn', 'Brooklyn'], ['chicago', 'Chicago'], ['london', 'London'], ['boston', 'Boston']];
/* the explainer film at the top of the builder page follows the category: [film, seconds, what is seen]. The films are served from a fixed commit */
const FILM_AT = 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@0af99d16d1002832016232ca5b7a2ad8cd770084/modulary/film3d/modulary-3d-';
const FILM_NEW = 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@4452d5a61e19a739b234eb54b7326f1be12b090c/modulary/film3d/modulary-3d-';
const FILMS = {
  'שולחנות': ['desks', 'שולחן עבודה: מחליפים רגליים, מידה וגוון, ורואים את המידות ואיך הוא בנוי.'],
  'עמדות עבודה': ['workstations', 'עמדות עבודה משותפות: מחליפים שלד, מוסיפים מחיצה אקוסטית על השולחן בגובה 40 ס״מ, רואים עם כיסאות ובלי, ואחריהן Duo Bench.', FILM_NEW],
  'מחיצות Open Space': ['partitions', 'מחיצות: מחיצה דקה בכמה תצורות ובדים, מחיצה עבה עם זכוכית, ומחיצה פריימלס עם פלטות עבודה.', FILM_NEW],
  'שילוט': ['signs', 'שלט לוגו: צורת השלט, חלק או בולט, תאורה פנימית חמה או קרה, מידה, ותלייה על קיר או עמידה על בסיס.', FILM_NEW],
  'חדרי שקט': ['quiet-rooms', 'חדר שקט: בוחרים מידה, פינות, גוון ואבזור פנימי.'],
  'ארונות ואחסון': ['storage', 'ארונות: בוחרים דגם, רוחב, חזיתות וגוון, ורואים איך הארון בנוי.'],
  'קונסולות וספריות מתכת': ['storage', 'ארונות: בוחרים דגם, רוחב, חזיתות וגוון, ורואים איך הארון בנוי.'],
  'דלפקים': ['counters', 'דלפקי קבלה: שמונת הסגנונות אחד אחרי השני, לוגו מואר על החזית, תאורת לד נסתרת בבסיס, ובחירת אורך עם מידות.', FILM_NEW],
  'מטבחים': ['kitchens', 'מטבחון: בוחרים רוחב, מחליפים גוון, מוסיפים משטח אבן, כיור וברז, ארון עליון וידיות, ורואים איך הוא בנוי.', FILM_NEW],
  'ספות וישיבה': ['seating', 'ספות וכורסאות: מחליפים דגם, בד וצבע.'],
  'כורסאות': ['seating', 'ספות וכורסאות: מחליפים דגם, בד וצבע.'],
  'הדומים': ['seating', 'ספות וכורסאות: מחליפים דגם, בד וצבע.']
};
const host = document.getElementById('mb3d');
if (host) {
  /* on a category page only the groups that belong there are offered: data-groups="name,name", data-default="product id",
     data-title="off" keeps the page title, data-lazy loads the 3D engine only when the block comes near the screen */
  /* 'נגרות' was one group until the counters and the kitchens got a tab each: a page that still asks for it gets both */
  const want = (host.dataset.groups || '').split(',').map(x => x.trim()).filter(Boolean).flatMap(x => x === 'נגרות' ? ['דלפקים', 'מטבחים'] : [x]);
  if (want.length) { const keep = GROUPS.filter(g => want.includes(g[0])); if (keep.length) GROUPS.splice(0, GROUPS.length, ...keep); }
  const ALL = GROUPS.flatMap(g => g[1].map(p => p[0]));
  const QUOTE = host.dataset.quote || '/צור-קשר/', BRAND = host.dataset.brand || 'מודולרי';
  const qs = new URLSearchParams(location.search), q = qs.get('p'), qd = qs.get('desk');
  const id = ALL.includes(q) ? q : ALL.includes(host.dataset.default) ? host.dataset.default : ALL.includes('office-desk') ? 'office-desk' : ALL[0];
  /* desk cards: on a category page with the desks group. With no desk asked for, the first one opens – unless the link carries a saved configuration */
  const deskMode = want.includes('שולחנות') && ALL.includes('office-desk');
  const desk = deskMode && id === 'office-desk' ? (DESKS.find(d => d[0] === qd) || (/cfg=/.test(location.hash) ? null : DESKS[0])) : null;
  const look = id === 'counter' ? LOOKS.find(l => l[0] === qs.get('look')) || null : null, lookMode = ALL.includes('counter');
  const name = desk ? 'שולחן ' + desk[1] : look ? 'דלפק קבלה ' + look[1] : GROUPS.flatMap(g => g[1]).find(p => p[0] === id)[1];
  const img = f => 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@62dc2c6707ec7644747e4955d766d603c029f5e0/modulary/desks/' + f + '.webp';   /* the desk pictures live at a fixed commit of the site-assets branch */
  /* every product is a card with its picture (from the 3D engine, transparent). A card switches the builder below in place; on the full builder
     page choosing a category also opens its first product, so the click visibly does something, and each category links to its own page. */
  /* pictures from a fixed version of this branch: the CDN stops serving new files once the branch is over 50 MB */
  /* a product added after that version keeps its picture with the engine, which the CDN serves */
  const PIC2 = { 'logo-sign': 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@40c87a52400ac69c8ae46518a04a0ced912acb84/products/thumbs/logo-sign.webp', 'cabinet-custom': 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@40c87a52400ac69c8ae46518a04a0ced912acb84/products/thumbs/cabinet-custom.webp' };
  const pimg = pid => PIC2[pid] || 'https://cdn.jsdelivr.net/gh/modulary-office/more-configurator@39b5aa9ca2965f6abbf4ff8e4f818df4911d84a0/modulary/thumbs/' + pid + '.webp';
  const cards = ps => `<div class="mb3d-cards">${ps.map(([pid, he]) => `<a class="mb3d-card" data-pid="${pid}" href="?p=${pid}#mb3d-build"${pid === id && !desk ? ' aria-current="page"' : ''}><img src="${pimg(pid)}" alt="${he}" width="480" height="360" loading="lazy" decoding="async"><span>${he}</span></a>`).join('')}</div>`;
  const CATPAGE = BRAND === 'מודולרי' && !want.length ? { 'שולחנות': '/שולחנות/', 'עמדות עבודה': '/open-space/', 'מחיצות Open Space': '/open-space/', 'ארונות ואחסון': '/פתרונות-אחסון/', 'קונסולות וספריות מתכת': '/פתרונות-אחסון/', 'דלפקים': '/נגרות-אמן/', 'מטבחים': '/נגרות-אמן/', 'ספות וישיבה': '/המתנה-ואירוח/', 'כורסאות': '/המתנה-ואירוח/', 'הדומים': '/המתנה-ואירוח/' } : {};
  const CATNAME = { 'דלפקים': 'נגרות אמן', 'מטבחים': 'נגרות אמן' };
  const more = g => CATPAGE[g] ? `<a class="mb3d-all" href="${CATPAGE[g]}">לעמוד ${CATNAME[g] || g} המלא <span aria-hidden="true">←</span></a>` : '';
  const panel = (g, ps) => (deskMode && g === 'שולחנות'
    ? `<div class="mb3d-desks">${DESKS.map(([f, he]) => `<a class="mb3d-desk" href="?p=office-desk&desk=${f}#mb3d-build"${desk && desk[0] === f ? ' aria-current="page"' : ''}><img src="${img(f)}" alt="שולחן ${he}" width="748" height="592" loading="lazy" decoding="async"><span>${he}</span></a>`).join('')}</div><div class="mb3d-more">${cards(ps.filter(p => p[0] !== 'office-desk'))}</div>`
    : lookMode && ps.some(p => p[0] === 'counter')
    ? `<div class="mb3d-desks">${LOOKS.map(([l, he]) => `<a class="mb3d-desk" href="?p=counter&look=${l}#mb3d-build"${look && look[0] === l ? ' aria-current="page"' : ''}><img src="${ENGINE}../products/pics/counter/${l}.webp" alt="דלפק קבלה ${he}" width="480" height="360" loading="lazy" decoding="async"><span>${he}</span></a>`).join('')}</div>${ps.length > 1 ? `<div class="mb3d-more">${cards(ps.filter(p => p[0] !== 'counter'))}</div>` : ''}`
    : cards(ps)) + more(g);
  const svg = b => `<svg viewBox="0 0 48 48" fill="none" stroke="#1C1C1A" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
  const ICONS = {
    'שילוט': '<rect x="6" y="12" width="36" height="20" rx="4" fill="#F8DC55"/><path d="M14 27V17l5 6 5-6v10M29 17v10h6M24 32v8M16 40h16"/>',
    'שולחנות': '<rect x="6" y="14" width="36" height="6" fill="#F8DC55"/><path d="M10 20v20M38 20v20"/>',
    'חדרי שקט': '<rect x="12" y="6" width="24" height="36" rx="3"/><rect x="16" y="10" width="11" height="28" fill="#F8DC55"/><path d="M27 10v28M30 24h3"/>',
    'עמדות עבודה': '<rect x="21" y="8" width="6" height="18" fill="#F8DC55"/><path d="M4 22h40M8 22v18M40 22v18M24 26v14"/>',
    'מחיצות Open Space': '<rect x="8" y="10" width="14" height="26" fill="#F8DC55"/><rect x="8" y="10" width="32" height="26"/><path d="M22 10v26M12 36v4M36 36v4"/>',
    'ארונות ואחסון': '<rect x="8" y="8" width="32" height="32"/><rect x="8" y="8" width="16" height="16" fill="#F8DC55"/><path d="M24 8v32M8 24h32"/>',
    'קונסולות וספריות מתכת': '<rect x="10" y="20" width="28" height="4" fill="#F8DC55"/><path d="M10 6v36M38 6v36M10 8h28M10 34h28M24 8v12M18 24v10"/>',
    'דלפקים': '<rect x="6" y="20" width="36" height="20" fill="#F8DC55"/><path d="M6 20v20M42 20v20M4 40h40M4 20h14M18 20v-7h26M42 13v7M18 20h24M13 26v9M19 26v9M25 26v9"/>',
    'מטבחים': '<rect x="8" y="28" width="32" height="14" fill="#F8DC55"/><path d="M8 6h32v11H8zM24 6v11M6 28h36M8 28v14M40 28v14M8 42h32M24 28v14M19 33v3M29 33v3M30 28v-5a3 3 0 0 1 6 0v1"/>',
    'כורסאות': '<path d="M12 24v-8a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v8" /><rect x="12" y="24" width="24" height="8" fill="#F8DC55"/><path d="M8 22h4v12H8zM36 22h4v12h-4zM12 34h24M14 34v5M34 34v5"/>',
    'הדומים': '<ellipse cx="24" cy="20" rx="15" ry="6" fill="#F8DC55"/><path d="M9 20v10c0 3.3 6.7 6 15 6s15-2.7 15-6V20"/><ellipse cx="24" cy="20" rx="15" ry="6"/>',
    'ספות וישיבה': '<rect x="10" y="22" width="28" height="8" fill="#F8DC55"/><path d="M12 22v-8h24v8M6 20h4v14H6zM38 20h4v14h-4zM10 34h28M11 34v5M37 34v5"/>'
  };
  const cur = GROUPS.findIndex(g => g[1].some(p => p[0] === id));
  /* on a phone every category is in view at once: a grid of bigger tiles in rows, not a strip that scrolls sideways */
  const ncol = GROUPS.length <= 4 ? GROUPS.length : GROUPS.length <= 6 ? 3 : 4;
  if (!document.getElementById('mb3d-phone')) { const st = document.createElement('style'); st.id = 'mb3d-phone';
    st.textContent = '@media (max-width:700px){#mb3d .mb3d-tabs{display:grid;grid-template-columns:repeat(var(--mb3d-n,4),minmax(0,1fr));gap:6px;padding:8px;overflow:visible;border-bottom:0}'
      + '#mb3d .mb3d-tabs button{min-width:0;padding:10px 4px 8px;gap:5px;border:1px solid #e8e4dc;border-radius:12px;background:#fff;font-size:11.5px;line-height:1.2;justify-content:flex-start}'
      + '#mb3d .mb3d-tabs button svg{width:40px;height:40px}#mb3d .mb3d-tabs button span{white-space:normal;text-align:center;text-wrap:balance}'
      + '#mb3d .mb3d-tabs button small{top:4px;inset-inline-end:6px;font-size:10px}'
      + '#mb3d .mb3d-tabs button[aria-selected="true"]{border-color:#F8DC55;background:#FBF3C8;box-shadow:inset 0 -3px 0 #F8DC55}}';
    document.head.appendChild(st); }
  host.innerHTML = `<nav class="mb3d-nav" aria-label="בחירת מוצר"><div class="mb3d-tabs" role="tablist" aria-label="קטגוריות" style="--mb3d-n:${ncol}">${GROUPS.map(([g, ps], i) =>
    `<button type="button" role="tab" id="mb3d-t${i}" aria-controls="mb3d-p${i}" aria-selected="${i === cur}" tabindex="${i === cur ? 0 : -1}">${svg(ICONS[g] || '')}<span>${g}</span><small>${lookMode && ps.some(p => p[0] === 'counter') ? LOOKS.length + ps.length - 1 : ps.length}</small></button>`).join('')}</div>
    ${GROUPS.map(([g, ps], i) => `<div class="mb3d-g mb3d-gd" role="tabpanel" id="mb3d-p${i}" aria-labelledby="mb3d-t${i}"${i === cur ? '' : ' hidden'}>${panel(g, ps)}</div>`).join('')}</nav>
    <div id="mb3d-build"></div>
    <div id="mrcfg-mount" data-product="${id}" data-quote="${QUOTE}"${desk ? ` data-name="${name}" data-lock='{"frame":"${desk[0]}"}' data-init='{"decor":"${desk[2]}","fcolor":"${desk[3]}"}'` : look ? ` data-name="${name}" data-lock='{"look":"${look[0]}"}'` : ''}></div>
    <p class="mb3d-note">המידות, הגימורים והגוונים במסך להמחשה. אחרי שבניתם, שלחו לנו את התצורה ונחזור עם הצעת מחיר מדויקת.</p>`;
  const tabs = [...host.querySelectorAll('.mb3d-tabs [role="tab"]')];
  const pick = (i, focus) => { tabs.forEach((t, j) => { const on = j === i; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; host.querySelector('#mb3d-p' + j).hidden = !on; }); if (focus) tabs[i].focus(); tabs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  /* switch the builder to another product without leaving the page */
  /* swap the film in the page's hero (.mbv) for the one of the chosen category; the hero's own script keeps handling play, pause and the progress bar */
  let filmNow = null, desc0 = null, k0 = null;
  const setFilm = g => { const f = FILMS[g], sec = document.querySelector('.mbv'), v = sec && sec.querySelector('video'), key = f ? f[0] : 'general'; if (!v || (filmNow || 'general') === key) return; filmNow = key;
    const mob = matchMedia('(max-width:767px)').matches, d = v.dataset, base = f && (f[2] || FILM_AT) + f[0] + (mob ? '-9x16' : '-16x9'), was = !v.paused, ol = sec.querySelector('#mbv-desc'), k = sec.querySelector('.mbv-k span');
    if (desc0 === null) { desc0 = ol ? ol.innerHTML : ''; k0 = k ? k.textContent : ''; }
    v.pause(); v.querySelectorAll('source').forEach(x => x.remove()); v.removeAttribute('src'); v.poster = f ? base + '-poster.webp' : d[mob ? 'mPoster' : 'dPoster'];
    [['webm', 'video/webm'], ['mp4', 'video/mp4']].forEach(([e, t]) => { const x = document.createElement('source'); x.src = f ? base + '.' + e : d[(mob ? 'm' : 'd') + e[0].toUpperCase() + e.slice(1)]; x.type = t; v.appendChild(x); });
    v.load(); const bar = sec.querySelector('.mbv-bar i'); if (bar) bar.style.transform = 'scaleX(0)';
    if (ol) ol.innerHTML = f ? '<li>' + f[1] + '</li>' : desc0;
    if (k) k.textContent = f ? '· סרטון קצר, בלי קול' : k0;
    if (was) { const r = v.play(); if (r && r.catch) r.catch(() => {}); } };
  const groupOf = pid => (GROUPS.find(g => g[1].some(p => p[0] === pid)) || [])[0];
  let curId = id;
  const show = (pid, scroll) => { if (!window.MRCFG || !ALL.includes(pid)) return false;
    const m = document.getElementById('mrcfg-mount'); if (!m) return false; ['lock', 'init', 'name'].forEach(k => delete m.dataset[k]);
    try { history.replaceState(null, '', location.pathname + '?p=' + pid); } catch (e) {}
    setFilm(groupOf(pid)); curId = pid; host.querySelectorAll('.mb3d-card,.mb3d-desk').forEach(a => { if (a.dataset.pid === pid) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (host.dataset.title !== 'off') document.title = GROUPS.flatMap(g => g[1]).find(p => p[0] === pid)[1] + ' – בונים בתלת־ממד | ' + BRAND;
    const hh = m.offsetHeight; if (hh) { m.style.minHeight = hh + 'px'; setTimeout(() => { m.style.minHeight = ''; }, 5000); }   /* the page must not collapse (and lose its scroll) while the next product loads */
    window.MRCFG.load(pid);
    if (scroll) { const b = document.getElementById('mb3d-build'); if (b) b.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
    return true; };
  host.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a.mb3d-card'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; if (show(a.dataset.pid, true)) e.preventDefault(); });
  tabs.forEach((t, i) => { t.addEventListener('click', () => { pick(i);
      /* on the full builder page a category opens its first product straight away, and the cards come into view */
      if (!want.length) { const ps = GROUPS[i][1]; if (!ps.some(p => p[0] === curId)) show(ps[0][0], false);
        host.querySelector('.mb3d-nav').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' }); } });
    t.addEventListener('keydown', e => { const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (d) { e.preventDefault(); pick((i + d + tabs.length) % tabs.length, true); } else if (e.key === 'Home') { e.preventDefault(); pick(0, true); } else if (e.key === 'End') { e.preventDefault(); pick(tabs.length - 1, true); } }); });
  { const tb = host.querySelector('.mb3d-tabs'), ct = tabs[cur]; if (ct) tb.scrollLeft = ct.offsetLeft - (tb.clientWidth - ct.offsetWidth) / 2; }
  const load = () => { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = ENGINE + 'mrcfg.min.css'; document.head.appendChild(css);
    import(ENGINE + 'mrcfg.min.js').catch(() => { const m = document.getElementById('mrcfg-mount'); if (m) m.textContent = 'לא ניתן לטעון את הקונפיגורטור כרגע.'; }); };
  if (host.dataset.lazy && 'IntersectionObserver' in window && !q && !qd) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' }); io.observe(host); }
  else load();
  if (host.dataset.title !== 'off') document.title = name + ' – בונים בתלת־ממד | ' + BRAND;
  if (q) setFilm(groupOf(id));   /* a link to one product opens with that category's film */
}
