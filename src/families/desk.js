import { easeBox } from '../engine/geo.js';
/* Family: desk – office desks and desk frames on metal legs.
   Frame styles (model.frames[id].type): fold · loop · trapez · posts · aframe · splay · bow · zigzag · tripod · angled · xleg · electric
   Layouts: single · row (desks side by side sharing legs, "riders") · pair (two facing desks) · bench (long double-sided table)
   State keys: frame · layout · n · w · d (cm) · top (top type or "none") · decor · fcolor (RAL id) · holes · tray · motor */
import { genTop, topTexture, slabTexture, thumbTop, finishRelief } from '../engine/textures.js';
import { makeChair, chairTone } from '../engine/chair.js';
import { taskchair } from './taskchair.js';


const FALLBACK = { id: '', he: '', hex: '#2b2b2d', base: '#d8d2c8', kind: 'solid' };
const byId = (arr, id) => (arr || []).find(x => x.id === id) || (arr || [])[0] || FALLBACK;
const allControls = product => product.sections.flatMap(s => s.controls);
const label = (product, k, v) => {
  const c = allControls(product).find(c => c.key === k); if (!c) return String(v);
  const o = (c.options || []).find(o => o.v === v); if (o) return o.label ?? String(o.v);
  if (c.optionsBy) for (const list of Object.values(c.optionsBy.map)) { const x = list.find(o => (o && o.v) === v); if (x) return x.label; }
  return String(v);
};
const BOARD = [280, 210];  /* melamine / formica board size in cm */
function perBoard(a, b) {
  const fit = (x, y) => Math.floor(BOARD[0] / x) * Math.floor(BOARD[1] / y);
  return Math.max(1, Math.min(4, Math.max(fit(a, b), fit(b, a))));
}
/* tops for a layout: count and size of each top (cm) */
function tops(S) {
  const L = S.w, D = S.d;
  switch (S.layout) {
    case 'row': return { n: S.n || 2, L, D };
    case 'pair': return { n: 2, L, D: D / 2 };
    case 'bench': return { n: 4, L: L / 2, D: D / 2 };
    default: return { n: 1, L, D };
  }
}

export const desk = {
  ui(product, cat, S) {
    const M = product.model || {}, F = () => (M.frames || {})[S.frame] || {};
    const nk = () => S.frame === 'spider' && !!S.nickel, mod = () => F().type === 'tripod' && S.modesty !== false && (S.layout === 'single' || S.layout === 'row');
    const DEC = (cat.decors && cat.decors.items) || [], COL = ((cat['frame-colors'] || cat.ral) || {}).items || [];
    const hasTop = () => S.top && S.top !== 'none';
    const hasRet = () => S.layout === 'single' && (S.ret === 'right' || S.ret === 'left');
    const scrOn = () => !!S.scr && (S.layout === 'pair' || S.layout === 'bench');   /* desk-top acoustic screen between facing desks */
    const isAtt = () => F().type !== 'electric' && (S.rtype ? S.rtype === 'att' : M.ret === 'attached');   /* as in create(): harnessed or riding, an electric desk only rides */
    const ARR = { dd: 'דלתות + מגירות', ddd: 'מגירות + דלתות + מגירות', dod: 'דלתות + תא פתוח + מגירות', od: 'תאים פתוחים + מגירות', dr: 'מגירות בלבד' };
    const isRound = () => hasRet() && !isAtt() && S.rshape === 'round';   /* rounded return: a pill-shaped cabinet on its own legs or plinth */
    const RBASE = { barcelona: 'רגלי ברצלונה', spider: 'רגלי ספיידר', posts: 'רגליים ישרות', plinth: 'צוקל' };
    const retDesc = () => {
      const b = byId(DEC, S.rbody), f = S.rfaceOn ? byId(DEC, S.rface) : null;
      return [isAtt() ? `שלוחה רתומה ${S.rw}×45 ס״מ ${S.ret === 'right' ? 'מימין' : 'משמאל'}, מתחברת בשני פלחים` : `שלוחה ${isRound() ? 'מעוגלת ' : ''}${S.rw}×${isRound() ? 50 : 40}×${F().type === 'spider' ? 60 : F().type === 'aframe' ? 55 : 65} ס״מ ${S.ret === 'right' ? 'מימין' : 'משמאל'}, השלד רוכב עליה${isRound() ? `, על ${RBASE[S.rbase] || RBASE.barcelona}` : ''}`,
        isAtt() ? `מתחת: ${S.rped === 'drd' ? 'מגירות + יחידת דלת' : 'יחידת מגירות'} 40×45` : `סידור: ${ARR[S.rarr] || ARR.dd}`,
        `גוף: ${b.he}${f ? `, חזיתות: ${f.he}` : ''}`, `חזיתות ${S.rinset === 'inset' ? 'שקועות' : 'על הגוף'}, ${(S.rhandle === 'wide' ? `ידיות רוכבות ${+S.rhlen || 10} ס״מ, ${({ white: 'לבן', black: 'שחור', silver: 'כסוף', gold: 'זהב' })[S.rhcolor] || 'שחור'}` : ({ touch: 'פתיחה בלחיצה', own: 'ללא ידיות – קידוח לפי מידת הידיות של הלקוח' }[S.rhandle] || 'ידיות ח בצבע השלד'))}`].join(' · ');
    };
    const retTxt = () => hasRet() ? ` + שלוחה ${S.rw} ס״מ ${S.ret === 'right' ? 'מימין' : 'משמאל'}` : '';
    const total = () => S.layout === 'row' ? S.w * (S.n || 2) : S.w;
    const seats = () => ({ single: 1, row: S.n || 2, pair: 2, bench: 4 }[S.layout] || 1);
    return {
      metrics: () => {
        const t = tops(S);
        return { w: S.w, d: S.d, seats: seats(), riders: S.layout === 'row' ? (S.n || 2) - 1 : 0, units: S.layout === 'row' ? (S.n || 2) : 1,
          tops: hasTop() ? t.n : 0, perBoard: perBoard(t.L, t.D), holes: hasTop() && S.holes ? t.n : 0, pbox: hasTop() && S.holes && S.pbox ? t.n : 0, lengthM: total() / 100,
          retTop: hasRet() && isAtt() ? 1 : 0, retPB: perBoard(S.rw || 90, 45) };
      },
      outputs: () => ({
        dimtag: `${total()} × ${S.d} × 75 ס״מ<small>${F().he || ''} · ${label(product, 'layout', S.layout)}${retTxt()}</small>`,
        summary: `${total()}×${S.d}×75 · ${seats()} ${seats() > 1 ? 'עמדות' : 'עמדה'}`
      }),
      sectionValue: k => {
        if (k === 'color' && nk()) return `<i style="background:#c4c2ba"></i>ניקל טבעי`;
        if (k === 'frame') return F().he;
        if (k === 'ret') return hasRet() ? `${S.rw} ס״מ ${S.ret === 'right' ? 'מימין' : 'משמאל'}` : (S.layout === 'single' ? 'ללא' : 'רק בשולחן יחיד');
        if (k === 'size') return `${total()}×${S.d}`;
        if (k === 'top') { if (!hasTop()) return 'ללא פלטה'; const t = byId(DEC, S.decor); return `<i style="background-image:url(${thumbTop(t)})"></i>${t.he}`; }
        if (k === 'color') { const c = byId(COL, S.fcolor); return `<i style="background:${c.hex}"></i>${c.he}`; }
        if (k === 'extra') return [S.holes && (S.pbox ? 'פתח כבלים + תיבת חשמל' : 'פתחי כבלים'), (S.tray || S.frame === 'electric') && 'תעלת חשמל', mod() && 'סינר צניעות'].filter(Boolean).join(' · ') || 'ללא';
      },
      toast: k => {
        if (k === 'decor') { const t = byId(DEC, S.decor); return [`פלטה: ${t.he}`, `background-image:url(${thumbTop(t)})`]; }
        if (k === 'fcolor') { const c = byId(COL, S.fcolor); return [`שלד: RAL ${c.id} ${c.he}`, `background:${c.hex}`]; }
        if (k === 'frame') return [`שלד ${F().he}`];
        if (['w', 'd', 'n', 'layout'].includes(k)) return [`${total()} × ${S.d} ס״מ · ${label(product, 'layout', S.layout)}`];
        if (k === 'rbody') { const t = byId(DEC, S.rbody); return [`גוף השלוחה: ${t.he}`, `background-image:url(${thumbTop(t)})`]; }
        if (k === 'rface') { const t = byId(DEC, S.rface); return [`חזיתות השלוחה: ${t.he}`, `background-image:url(${thumbTop(t)})`]; }
        if (k === 'rarr') return [`סידור השלוחה: ${ARR[S.rarr]}`];
        if (k === 'rshape') return [S.rshape === 'round' ? 'שלוחה מעוגלת: ארון בפינות ברדיוס, על רגליים' : 'שלוחה ישרה'];
        if (k === 'rbase') return [`בסיס השלוחה: ${RBASE[S.rbase] || RBASE.barcelona}`];
        if (k === 'rped') return [S.rped === 'drd' ? 'נוספה יחידת דלת ליד המגירות' : 'יחידת מגירות בלבד'];
        if (k === 'ret' || k === 'rw') return [hasRet() ? `שלוחה ${S.rw} ס״מ ${S.ret === 'right' ? 'מימין' : 'משמאל'}${isAtt() ? ', רתומה לשולחן' : ', השלד רוכב עליה'}` : 'ללא שלוחה'];
        const c = allControls(product).find(c => c.key === k);
        if (c && c.type === 'toggle') return [`${S[k] ? 'נוסף' : 'הוסר'}: ${c.title}`];
        return [c ? `${c.label}: ${label(product, k, S[k])}` : ''];
      },
      code: () => [product.codePrefix || 'MD', String(S.frame).toUpperCase(), { single: 'S', row: 'R' + (S.n || 2), pair: 'P', bench: 'B' }[S.layout] || 'S', `${S.w}x${S.d}`, hasTop() ? String(S.top).toUpperCase() + '-' + String(S.decor).toUpperCase() : 'NOTOP', nk() ? 'NICKEL' : 'R' + S.fcolor, S.motor && S.frame === 'electric' ? S.motor.toUpperCase() : '', S.holes && hasTop() ? (S.pbox ? 'CNC-PB' : 'CNC') : '', S.tray ? 'TR' : '', mod() ? 'MP' : '', hasRet() ? ['RET' + S.rw + (S.ret === 'right' ? 'R' : 'L'), String(isAtt() ? (S.rped || 'dr') : (S.rarr || 'dd')).toUpperCase(), String(S.rbody).toUpperCase(), S.rfaceOn ? String(S.rface).toUpperCase() : '', S.rinset === 'inset' ? 'INS' : '', (S.rhandle === 'wide' ? 'HR' + (+S.rhlen || 10) + ({ white: 'W', silver: 'S', gold: 'G' }[S.rhcolor] || 'B') : ({ touch: 'TCH', own: 'HOWN' }[S.rhandle] || 'HH'))].filter(Boolean).join('-') : ''].filter(Boolean).join('-'),
      /* the product as the parts it is ordered in – frame, top, return, extras – for the spec sheet's arrows and for ordering each part on its own */
      parts: () => {
        const c = byId(COL, S.fcolor), t = byId(DEC, S.decor), tp = tops(S), out = [], fin = k => { const v = S[k + 'Fin']; if (!v) return null; const l = label(product, k + 'Fin', v); return l && l !== v ? ['גימור', l] : null; };
        out.push({ k: 'frame', title: 'שלד', head: `${F().he} · ${nk() ? 'ניקל טבעי' : 'RAL ' + c.id}`, chip: { hex: nk() ? '#c4c2ba' : c.hex },
          rows: [['דגם', F().he], ['צבע', nk() ? 'ניקל טבעי' : `RAL ${c.id} · ${c.he}`], ['תצורה', `${label(product, 'layout', S.layout)} · ${seats()} ${seats() > 1 ? 'עמדות' : 'עמדה'}`], ['מידות כלליות', `${total()}×${S.d}×75 ס״מ`],
            S.frame === 'electric' && S.motor ? ['הנעה', label(product, 'motor', S.motor)] : null].filter(Boolean), code: [String(S.frame).toUpperCase(), nk() ? 'NICKEL' : 'RAL' + S.fcolor].join(' · ') });
        if (hasTop()) out.push({ k: 'top', title: 'פלטה', head: `${t.he} · ${label(product, 'top', S.top)}`, chip: { hex: t.base, img: t.thumb },
          rows: [['סוג', label(product, 'top', S.top)], ['גוון', t.he], fin('decor'), ['מידת פלטה', `${Math.round(tp.L)}×${Math.round(tp.D)} ס״מ`], ['כמות פלטות', String(tp.n)]].filter(Boolean), code: String(t.code || t.id) });
        if (hasRet()) { const b = byId(DEC, S.rbody), f = S.rfaceOn ? byId(DEC, S.rface) : null, att = isAtt(), rh = F().type === 'spider' ? 60 : F().type === 'aframe' ? 55 : 65;
          out.push({ k: 'ret', title: 'שלוחה', head: `${S.rw} ס״מ ${S.ret === 'right' ? 'מימין' : 'משמאל'}`, chip: { hex: b.base, img: b.thumb }, chip2: f ? { hex: f.base, img: f.thumb } : null,
            rows: [['מידות', att ? `${S.rw}×45 ס״מ` : `${S.rw}×${isRound() ? 50 : 40}×${rh} ס״מ`], isRound() ? ['צורה', 'מעוגלת, פינות ברדיוס'] : null, isRound() ? ['בסיס', RBASE[S.rbase] || RBASE.barcelona] : null, ['צד', S.ret === 'right' ? 'מימין ליושב' : 'משמאל ליושב'], ['חיבור', att ? 'רתומה לשולחן' : 'השלד רוכב עליה'],
              ['סידור', att ? (S.rped === 'drd' ? 'מגירות + יחידת דלת' : 'יחידת מגירות') : (ARR[S.rarr] || ARR.dd)], ['גוף', b.he], ['חזיתות', f ? f.he : 'בגוון הגוף'],
              att ? null : ['חזיתות שקועות', S.rinset === 'inset' ? 'כן' : 'לא, על הגוף'], att ? null : ['ידיות', S.rhandle === 'wide' ? `רוכבות, ${+S.rhlen || 10} ס״מ, ${({ white: 'לבן', black: 'שחור', silver: 'כסוף', gold: 'זהב' })[S.rhcolor] || 'שחור'}` : ({ touch: 'פתיחה בלחיצה', own: 'של הלקוח – קידוח לפי מידה' }[S.rhandle] || 'ח, בצבע השלד')]].filter(Boolean),
            code: [String(b.code || b.id), f ? String(f.code || f.id) : ''].filter(Boolean).join(' / ') }); }
        const ex = [S.holes && hasTop() ? ['פתח כבלים CNC', `${tp.n} יח׳`] : null, S.holes && S.pbox && hasTop() ? ['תיבת חשמל ו-USB עגולה', `${tp.n} יח׳`] : null,
          S.frame === 'electric' ? ['תעלת כבלים', 'כלולה'] : S.tray ? ['תעלת תקשורת', 'כן'] : null, S.frame === 'electric' ? ['לוח בקרה', hasRet() ? 'בצד הנגדי לשלוחה' : S.panel === 'left' ? 'משמאל' : 'מימין'] : null, mod() ? ['סינר צניעות', 'אלומיניום מחורר'] : null].filter(Boolean);
        if (ex.length) out.push({ k: 'extra', title: 'תוספות', head: ex.map(r => r[0]).slice(0, 2).join(' · '), rows: ex });
        return out;
      },
      summary: () => {
        const c = byId(COL, S.fcolor), t = byId(DEC, S.decor);
        return [`שלד ${F().he}, ${label(product, 'layout', S.layout)}`, `מידות ${total()}×${S.d}×75 ס״מ, ${seats()} ${seats() > 1 ? 'עמדות' : 'עמדה'}`,
          hasTop() ? `פלטה: ${label(product, 'top', S.top)}, ${t.he}` : 'שלד בלבד, ללא פלטה', nk() ? 'גוון שלד: ניקל טבעי' : `צבע שלד: RAL ${c.id} ${c.he}`,
          S.frame === 'electric' && S.motor ? label(product, 'motor', S.motor) : '', S.holes && hasTop() ? (S.pbox ? 'פתח כבלים CNC עם תיבה עגולה אינטגרלית (חשמל ו-USB)' : 'פתחי כבלים CNC') : '', S.frame === 'electric' ? 'תעלת כבלים ולוח בקרה עם 4 זיכרונות (כלולים)' : S.tray ? 'תעלת חשמל' : '', mod() ? 'סינר צניעות אלומיניום מחורר' : '', hasRet() ? retDesc() : '', scrOn() ? `מחיצה אקוסטית על השולחן, גובה 40 ס״מ, פינות מעוגלות, על מחזיקי מחיצה · גוון ${byId((cat.fabrics && cat.fabrics.items) || [], S.scrfab).he || S.scrfab}` : ''];
      }
    };
  },

  create({ THREE, scene, maxAniso, ao, S, product, cat, tweenColor, showDims }) {
    const M = product.model || {};
    const DEC = (cat.decors && cat.decors.items) || [], COL = ((cat['frame-colors'] || cat.ral) || {}).items || [];
    const F = () => (M.frames || {})[S.frame] || { type: 'posts' };
    /* the return is either harnessed to the desk (רתומה: a casket top on a pedestal, joined with two brackets) or a cabinet the frame rides on (רוכבת).
       The customer chooses (S.rtype); an electric desk moves, so it can only ride – its column comes up through the cabinet. */
    const isAtt = () => F().type !== 'electric' && (S.rtype ? S.rtype === 'att' : M.ret === 'attached');
    const nk = () => S.frame === 'spider' && !!S.nickel, mod = () => F().type === 'tripod' && S.modesty !== false && (S.layout === 'single' || S.layout === 'row');
    const TOPS = M.tops || {};

    /* table tops get their own board-sized texture: grain and veins along the length */
    const topMats = {};
    /* fin: the surface finish chosen for that decor (S.<key>Fin). It gives the board its relief and its sheen, so יער, מטריקס and בטון look different from one another */
    const relief = (m, fin, alongV) => { const r = finishRelief(THREE, fin, alongV); if (r) { m.bumpMap = r.tex; m.bumpScale = r.scale; m.roughness = r.rough; m.lightMap = r.lt; m.lightMapIntensity = r.light; } return m; };
    function topMat(id, alongV, fin) { const k = id + (alongV ? '|v' : '') + '|' + (fin || '');
      if (topMats[k]) return topMats[k];
      const def = byId(DEC, id);
      return topMats[k] = relief(new THREE.MeshStandardMaterial({ map: slabTexture(THREE, def, alongV, maxAniso), roughness: def.kind === 'stone' ? .32 : def.kind === 'wood' ? .6 : .5, envMapIntensity: .7 }), fin, alongV); }
    const decMats = {};
    function decMat(id, fin) { const k = id + '|' + (fin || '');
      if (decMats[k]) return decMats[k];
      const def = byId(DEC, id), tex = topTexture(THREE, def, 1024);
      tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; tex.anisotropy = maxAniso;
      const span = def.kind === 'wood' ? .9 : 1.2; tex.repeat.set(1 / span, 1 / span);
      return decMats[k] = relief(new THREE.MeshStandardMaterial({ map: tex, roughness: def.kind === 'marble' ? .28 : def.kind === 'wood' ? .6 : .5, envMapIntensity: .7 }), fin);
    }
    const metal = new THREE.MeshStandardMaterial({ color: byId(COL, S.fcolor).hex, roughness: .4, metalness: .35, envMapIntensity: .9 });
    const applyColor = instant => { const c = byId(COL, S.fcolor); if (instant) metal.color.set(c.hex); else tweenColor(metal, c.hex); metal.metalness = c.metal ? .8 : .35; metal.roughness = c.metal ? .3 : .4; };
    applyColor(true);
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: .6 });
    let castMats = [];
    /* natural nickel: a finish offered on the Spider frame only */
    const nickel = new THREE.MeshStandardMaterial({ color: 0xc4c2ba, roughness: .26, metalness: .92, envMapIntensity: 1.1 });
    /* perforated aluminium sheet (modesty panel) */
    const perfTex = (() => { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.fillStyle = '#000'; x.beginPath(); x.arc(n / 2, n / 2, n * .17, 0, 7); x.fill();
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const panelMat = (() => { const c = document.createElement('canvas'); c.width = 768; c.height = 216; const x = c.getContext('2d'); x.fillStyle = '#060607'; x.fillRect(0, 0, 768, 216);
      x.font = '700 104px system-ui, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      ['\u2227', '\u2228', '1', '2', '3', '4', 'M'].forEach((ch, i) => { const cx = 60 + i * 108; x.strokeStyle = '#3a3a3d'; x.lineWidth = 4; x.strokeRect(cx - 48, 34, 96, 148); x.fillStyle = '#fbf7ea'; x.fillText(ch, cx, 110); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .85, roughness: .4 }); })();
    const alu = new THREE.MeshStandardMaterial({ color: 0xc9cbcd, roughness: .38, metalness: .8 });
    const foldLite = new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: .5, metalness: .25 }), foldRed = new THREE.MeshStandardMaterial({ color: 0xb5322a, roughness: .5 }), castorMat = new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: .6 });
    /* solid wood legs: worked and sanded block, clear lacquer */
    const woodTex = (() => { const n = 256, c = document.createElement('canvas'); c.width = 64; c.height = n; const x = c.getContext('2d'); x.fillStyle = '#d8a56a'; x.fillRect(0, 0, 64, n); let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 90; i++) { const px = rnd() * 64, w = .5 + rnd() * 1.6, v = rnd() < .5 ? '120,74,30' : '236,196,140'; x.fillStyle = `rgba(${v},${.06 + rnd() * .12})`; x.fillRect(px, 0, w, n); }
      for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(110,66,28,${.1 + rnd() * .12})`; x.fillRect(rnd() * 64, rnd() * n, .8, 3 + rnd() * 7); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const groove = new THREE.MeshStandardMaterial({ color: 0xb07a3e, roughness: .7 });
    const wood = new THREE.MeshPhysicalMaterial({ map: woodTex, roughness: .42, clearcoat: .55, clearcoatRoughness: .25, envMapIntensity: .7 });
    /* a straight-sided block from a to b whose section shrinks from (w0 × d0) at a to (w1 × d1) at b */
    const taperBar = (a, b, w0, d0, w1, d1, mat) => { const dv = new THREE.Vector3().subVectors(b, a), len = dv.length(), g = new THREE.BoxGeometry(1, len, 1, 1, 1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; p.setX(i, p.getX(i) * (top ? w1 : w0)); p.setZ(i, p.getZ(i) * (top ? d1 : d0)); }
      g.computeVertexNormals(); const m = sh(new THREE.Mesh(g, mat)); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, dv.normalize()); return m; };
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc9cccf, roughness: .2, metalness: .95 });
    const RET_D = .40;
    /* return (שלוחה) height: 65 cm, lowered where the frame's tie beams hang deeper so they pass over it – 60 under Spider, 55 under Barcelona */
    const retH = () => { const t = (M.frames || {})[S.frame] || {}; return isAtt() ? .65 : t.type === 'spider' ? .60 : t.type === 'aframe' ? .55 : .65; };
    const RET_D0 = RET_D;   /* return (שלוחה): 65 cm high, 40 cm deep */
    const retOn = () => S.layout === 'single' && (S.ret === 'right' || S.ret === 'left');
    const retSide = () => S.ret === 'left' ? -1 : 1;
    const retLen = () => (Number(S.rw) || 120) / 100;

    const G = { top: new THREE.Group(), frame: new THREE.Group(), dims: new THREE.Group() };
    Object.values(G).forEach(g => scene.add(g));
    let tuliProto = null;
    const chairsG = new THREE.Group(); chairsG.userData.aux = true; scene.add(chairsG);   /* chairs for scale only */
    const sh = m => { m.castShadow = m.receiveShadow = true; return m; };
    const UP = new THREE.Vector3(0, 1, 0);
    /* rectangular tube between two points; sx across, sz depth of profile */
    const bar = (a, b, sx, sz, mat = metal) => { const d = new THREE.Vector3().subVectors(b, a), m = sh(new THREE.Mesh(easeBox(new THREE.BoxGeometry(sx, d.length(), sz), .002), mat)); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m; };
    /* round tube between two points, optional taper */
    const tube = (a, b, r1, r2 = r1, mat = metal) => { const d = new THREE.Vector3().subVectors(b, a), m = sh(new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, d.length(), 16), mat)); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m; };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const box = (w, h, d, mat, x, y, z) => { const m = sh(new THREE.Mesh(easeBox(new THREE.BoxGeometry(w, h, d)), mat)); m.position.set(x, y, z); return m; };
    function rr(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2); s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }

    let ext = { x: S.w / 100, z: S.d / 100 }, dims = { L: S.w / 100, D: S.d / 100, n: S.n || 2 }, dimT = null, hotPts = {}, dimLabels = [], anch = {}, retPt = null, holePt = null;
    const target = () => ({ L: S.w / 100, D: S.d / 100, n: S.n || 2 });
    function clear(g) { for (let i = g.children.length - 1; i >= 0; i--) { const o = g.children[i]; g.remove(o); o.traverse(c => c.geometry && c.geometry.dispose()); } }

    /* one leg assembly at x, spanning depth Ds (centre z0); yt = underside of the top */
    /* a lofted bar along a bowed line a → c → b: sections w(t) wide (in the upright plane of the line) and th(t) thick, offset sideways by off(t), corners eased */
    function loft(a, c, b, w, th, off, uo) {
      const n = 22, pos = [], idx = [], P = t => a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(b, t * t);
      for (let i = 0; i <= n; i++) { const t = i / n, p = P(t), tg = P(Math.min(1, t + .01)).sub(P(Math.max(0, t - .01))).normalize();
        const u = UP.clone().addScaledVector(tg, -UP.dot(tg)).normalize(), v = new THREE.Vector3().crossVectors(tg, u).normalize(), W = w(t) / 2, H = th(t) / 2, o = off(t), q = uo(t), r = Math.min(W, H) * .45;
        [[-W + r, -H], [W - r, -H], [W, -H + r], [W, H - r], [W - r, H], [-W + r, H], [-W, H - r], [-W, -H + r]].forEach(([cu, cv]) => { const k = p.clone().addScaledVector(u, cu + q).addScaledVector(v, cv + o); pos.push(k.x, k.y, k.z); }); }
      for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const A = i * 8 + j, B = i * 8 + (j + 1) % 8, Cc = A + 8, D = B + 8; idx.push(A, B, Cc, B, D, Cc); }
      const base = pos.length / 3; [0, n].forEach(e => { const p = P(e ? 1 : 0); pos.push(p.x, p.y, p.z); });
      for (let j = 0; j < 8; j++) { idx.push(base, (j + 1) % 8, j); idx.push(base + 1, n * 8 + j, n * 8 + (j + 1) % 8); }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setIndex(idx); const flat = gg.toNonIndexed(); flat.computeVertexNormals();
      const mm = metal.clone(); mm.side = THREE.DoubleSide; castMats.push(mm); return sh(new THREE.Mesh(flat, mm)); }
    function castBlade(a, c, b, s, w0, w1, pocket) {
      const w = t => w1 + (w0 - w1) * Math.pow(1 - t, 1.5), full = t => .03 - .006 * t, k = t => pocket && t > .1 && t < .58 ? Math.sin((t - .1) / .48 * Math.PI) : 0;
      const out = [loft(a, c, b, w, t => full(t) * (1 - .55 * Math.min(1, k(t) * 3)), t => -s * full(t) * .275 * Math.min(1, k(t) * 3), () => 0)];
      if (pocket) [-1, 1].forEach(e => out.push(loft(a, c, b, t => Math.min(.011, w(t) * .3), full, () => 0, t => e * (w(t) / 2 - Math.min(.011, w(t) * .3) / 2))));
      return out; }
    function leg(type, x, Ds, yt, z0 = 0, side = 1, fy = 0) {   /* fy: height the legs land on (the top of a return, when the frame rides on one) */
      const g = G.frame, p = .06, q = .03, zi = Ds / 2 - .05, monoLeg = type === 'electric' && S.motor === 'mono' && (S.layout || 'single') === 'single' && !retOn();
      switch (type) {
        case 'loop': {
          /* a closed rectangular loop at each end. "front" (cm) is the profile face seen from the front of the desk, "edge" the one seen from its end: Rose is 7 × 3 */
          const lw = (F().front || 3) / 100, ld = (F().edge || 6) / 100, zl = Ds / 2 - .02 - ld / 2;
          [-1, 1].forEach(s => g.add(box(lw, yt, ld, metal, x, yt / 2, z0 + s * zl)));
          g.add(box(lw, ld > .04 ? .03 : ld, 2 * zl - ld, metal, x, yt - (ld > .04 ? .015 : ld / 2), z0));
          g.add(box(lw, ld > .04 ? .03 : ld, 2 * zl - ld, metal, x, ld > .04 ? .015 : ld / 2, z0));
          break;
        }
        case 'vtrap': {
          /* Trapez: a closed loop of 60/30 profile at each end, full depth under the top and narrowing towards the floor */
          const pt = .07, pd = .03, cut = Math.min(.14, zi * .4);   /* 7 cm seen from the front of the desk, 3 cm seen from its end */
          [-1, 1].forEach(s => g.add(bar(V(x, pd / 2, z0 + s * (zi - cut)), V(x, yt - pd / 2, z0 + s * zi), pt, pd)));
          g.add(box(pt, pd, 2 * zi + pd, metal, x, yt - pd / 2, z0));
          g.add(box(pt, pd, 2 * (zi - cut) + pd, metal, x, pd / 2, z0));
          break;
        }
        case 'trapez': {
          /* Lotus: an open A of 60/30 profile at each end: a bar under the top, and two legs that splay towards the floor both across the depth and, at the outer ends, along the length */
          const pt = .06, pd = .03,   /* 60 mm seen from the front of the desk, 30 mm seen from its end */
             sp = Math.min(.12, zi * .35), zt = zi - sp, lean = side * .07;
          [-1, 1].forEach(s => { g.add(bar(V(x + lean, .012, z0 + s * zi), V(x, yt - pd / 2, z0 + s * zt), pt, pd));
            g.add(box(.07, .012, .04, dark, x + lean, .006, z0 + s * zi)); });
          g.add(box(pt, pd, 2 * zt + pd, metal, x, yt - pd / 2, z0));
          break;
        }
        case 'posts':
          { const pw = (F().post || 5) / 100, rail = Math.min(.04, pw);   /* post: square leg profile in cm (Intel is slimmer than the rest) */
            [-1, 1].forEach(s => g.add(box(pw, yt, pw, metal, x, yt / 2, z0 + s * zi)));
            [-1, 1].forEach(s => g.add(box(.012, .01, pw, dark, x, .005, z0 + s * zi)));
            g.add(box(rail, rail, 2 * zi, metal, x, yt - rail / 2, z0)); }
          break;
        case 'aframe': {
          /* Barcelona: one flat rounded aluminium profile, 5 cm wide along the desk and about 2.5 cm thick, used throughout. Seen from the front every leg is plumb;
             seen from the end the two legs splay towards the floor. A cross bar of the same profile hangs under the top, and a short neck climbs from each corner to a bracket. */
          const drop = .095, yb = yt - drop, zb = Math.max(.16, zi - .13), W = .05, T = .026, Zax = new THREE.Vector3(0, 0, 1);
          const flat = (p, q, w = W, t = T) => { const d = new THREE.Vector3().subVectors(q, p), L = d.length(), m = sh(new THREE.Mesh(new THREE.ExtrudeGeometry(rr(w, t, t / 2), { depth: L, bevelEnabled: false, curveSegments: 8 }), metal)); m.position.copy(p); m.quaternion.setFromUnitVectors(Zax, d.normalize()); return m; };
          if (fy && yb - .03 < fy) {   /* riding on a return with too little room for the full end: the same profile, squeezed into the gap between the return and the top */
            const ym = (fy + yt) / 2; g.add(flat(V(x, ym, z0 - zb), V(x, ym, z0 + zb), W, .026));
            [-1, 1].forEach(s => { g.add(flat(V(x, fy + .008, z0 + s * zb), V(x, yt - .004, z0 + s * zb), W, .028)); g.add(box(W - .012, .008, .02, dark, x, fy + .004, z0 + s * zb)); g.add(box(W + .01, .005, .04, metal, x, yt - .0025, z0 + s * zb)); });
            break;
          }
          g.add(flat(V(x, yb, z0 - zb), V(x, yb, z0 + zb), W, .03));
          [-1, 1].forEach(s => { const C = V(x, yb, z0 + s * zb), Fp = V(x, fy + .008, z0 + s * (zb + (zi + .03 - zb) * (yb - fy) / yb));   /* same slope as a full leg, cut off where it lands */
            const j = sh(new THREE.Mesh(new THREE.CylinderGeometry(.0175, .0175, W, 20), metal)); j.rotation.z = Math.PI / 2; j.position.copy(C); g.add(j);   /* rounded corner */
            g.add(flat(C, Fp));
            g.add(box(W - .012, .008, T - .006, dark, Fp.x, fy + .004, Fp.z));                                   /* glide */
            g.add(flat(C, V(x, yt - .004, z0 + s * zb), W, .028));                                          /* neck */
            g.add(box(W + .01, .005, .04, metal, x, yt - .0025, z0 + s * zb));                       /* bracket under the top */
          });
          break;
        }
        case 'wood': {
          /* four solid beech legs, machine-shaped: a square head held in a painted steel collar, a scooped shoulder below it, then a long taper leaning out to the corner,
             with a routed groove down the middle of each broad face. Collars and tie profile are one height and sit flush, so the corner reads as one clean joint. */
          const ch = .05, cs = .08, zs = zi - .04;
          [-1, 1].forEach(s => {
            const cz = z0 + s * zs, T = V(x, yt - ch + .004, cz);
            g.add(box(cs, ch, cs, metal, x, yt - ch / 2, cz));                                                      /* collar: the leg runs straight up into it */
            if (fy) {   /* riding on a return: a short leg of the same wood, as tall as the gap between the return and the top */
              g.add(taperBar(V(x, fy + .012, cz), T, .058, .058, .07, .07, wood)); g.add(box(.02, .012, .02, dark, x, fy + .006, cz)); return; }
            const Fp = V(x + side * .12, .014, z0 + s * (zi + .03)), sk = new THREE.Vector3().subVectors(Fp, T).normalize(), S1 = T.clone().addScaledVector(sk, .13);
            g.add(taperBar(T, S1, .07, .07, .058, .05, wood));                                                      /* scooped shoulder, straight out of the collar */
            g.add(taperBar(S1, Fp, .058, .05, .034, .03, wood));                                                    /* the long taper */
            [-1, 1].forEach(fc => { const L = Fp.clone().sub(S1).length(), gg = new THREE.BoxGeometry(1, L * .9, 1), p = gg.attributes.position;
              for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0, d = (top ? .03 : .05) / 2; p.setX(i, p.getX(i) * .008); p.setZ(i, fc * (p.getZ(i) * fc > 0 ? d + .0007 : d - .001)); }
              gg.computeVertexNormals(); const gm = new THREE.Mesh(gg, groove); gm.position.copy(S1).add(Fp).multiplyScalar(.5); gm.quaternion.setFromUnitVectors(UP, sk); g.add(gm); });
            g.add(box(.02, .014, .02, dark, Fp.x, .007, Fp.z));                                                     /* glide */
          });
          g.add(box(.02, ch, 2 * zs - cs, metal, x + (side || 0) * (cs / 2 - .01), yt - ch / 2, z0));                 /* end tie, flush with the collars' outer face */
          break;
        }
        case 'spider': {
          /* Spider: cast aluminium. Under the top runs a beam, 12 cm down; at each end two cast nodes, and from every node a leg
             runs out and down on the diagonal (breaking to near-upright just above its round foot) while a short arm climbs to a
             round rosette that carries the top. */
          const sm = nk() ? nickel : metal, bh = .055, yb = yt - .12 + bh, zn = Ds / 6;   /* the two tie beams split the depth into thirds */
          if (fy) {   /* riding on a return: the same cast nodes and rosettes, on short legs that land on the return's top */
            [-1, 1].forEach(s => { const N = V(x, yb - bh / 2, z0 + s * zn), Fp = V(x, fy + .012, z0 + s * (zn + .05)), R = V(x, yt - .008, z0 + s * (zn + .13));
              g.add(tube(Fp, N, .013, .021, sm)); g.add(tube(R, N, .012, .02, sm));
              const nd = sh(new THREE.Mesh(new THREE.SphereGeometry(.027, 16, 12), sm)); nd.position.copy(N); nd.scale.set(1, 1.15, 1); g.add(nd);
              const ro = sh(new THREE.Mesh(new THREE.CylinderGeometry(.036, .03, .008, 24), sm)); ro.position.set(R.x, yt - .004, R.z); g.add(ro);
              const ft = sh(new THREE.Mesh(new THREE.CylinderGeometry(.028, .032, .008, 24), dark)); ft.position.set(Fp.x, fy + .004, Fp.z); g.add(ft); });
            g.add(box(.05, bh, 2 * zn, sm, x, yb - bh / 2, z0));
            break;
          }
          [-1, 1].forEach(s => {
            const N = V(x, yb - bh / 2, z0 + s * zn), Fp = V(x + side * .17, .014, z0 + s * (zi + .03)), K = V(Fp.x - side * .018, .13, Fp.z - s * .014), R = V(x + side * .075, yt - .008, z0 + s * (zn + .13));
            g.add(tube(K, N, .014, .023, sm)); g.add(tube(Fp, K, .012, .014, sm));
            const kn = sh(new THREE.Mesh(new THREE.SphereGeometry(.014, 14, 10), sm)); kn.position.copy(K); g.add(kn);
            g.add(tube(R, N, .012, .02, sm));
            const nd = sh(new THREE.Mesh(new THREE.SphereGeometry(.027, 16, 12), sm)); nd.position.copy(N); nd.scale.set(1, 1.15, 1); g.add(nd);
            const ro = sh(new THREE.Mesh(new THREE.CylinderGeometry(.036, .03, .008, 24), sm)); ro.position.set(R.x, yt - .004, R.z); g.add(ro);
            const ft = sh(new THREE.Mesh(new THREE.CylinderGeometry(.03, .034, .008, 24), dark)); ft.position.set(Fp.x, .004, Fp.z); g.add(ft);
          });
          g.add(box(.05, bh, 2 * zn, sm, x, yb - bh / 2, z0));
          break;
        }
        case 'kink':
          /* Latte: a tapered leg that runs out on the diagonal and then breaks, near the floor, into an almost upright last stretch on a round foot */
          [-1, 1].forEach(s => {
            const T = V(x, yt - .02, z0 + s * (zi - .07)), K = V(x + side * .145, yt * .25, z0 + s * (zi + .035)), Fp = V(x + side * .155, .012, z0 + s * (zi + .042));
            g.add(tube(K, T, .016, .024)); g.add(tube(Fp, K, .011, .016));
            const kn = sh(new THREE.Mesh(new THREE.SphereGeometry(.016, 14, 10), metal)); kn.position.copy(K); g.add(kn);
            const ft = sh(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .006, 24), dark)); ft.position.set(Fp.x, .003, Fp.z); g.add(ft);
            g.add(tube(V(Fp.x, .006, Fp.z), V(Fp.x, .014, Fp.z), .007));
          });
          g.add(box(.04, .03, 2 * zi - .1, metal, x, yt - .015, z0));
          break;
        case 'cast': {
          /* Bari: solid cast aluminium. Each leg is a gently bowed blade, broad under the top and slim at the floor, leaning out to the corner like Latte;
             its inner face carries a long recessed pocket framed by two ribs, and nothing on it is quite straight. */
          [-1, 1].forEach(s => {
            const T = V(x, yt - .012, z0 + s * (zi - .06));
            if (fy) {   /* riding on a return: the head of the same casting, cut short where it lands */
              const F0 = V(x, fy + .01, z0 + s * (zi - .04)); castBlade(T, T.clone().lerp(F0, .5), F0, s, .075, .05, false).forEach(m => g.add(m));
              g.add(box(.09, .008, .05, metal, x, yt - .004, T.z)); g.add(box(.03, .01, .03, dark, F0.x, fy + .005, F0.z)); return; }
            const Fp = V(x + side * .15, .016, z0 + s * (zi + .04)), mid = T.clone().lerp(Fp, .5), C = V(mid.x + side * .01, mid.y - .006, mid.z + s * .004);   /* only a slight bow: on the desk the leg reads as almost straight */
            castBlade(T, C, Fp, s, .068, .028, true).forEach(m => g.add(m));
            g.add(box(.09, .008, .05, metal, x, yt - .004, T.z));                                                        /* fixing plate under the top */
            const ft = sh(new THREE.Mesh(new THREE.CylinderGeometry(.013, .015, .016, 16), dark)); ft.position.set(Fp.x, .008, Fp.z); g.add(ft);
          });
          g.add(box(.04, .03, 2 * zi - .12, metal, x, yt - .015, z0));
          break;
        }
        case 'splay':
          [-1, 1].forEach(s => g.add(tube(V(x + side * .07, 0, z0 + s * (zi + .03)), V(x, yt, z0 + s * (zi - .04)), .011, .02)));
          g.add(box(.03, .03, 2 * zi - .1, metal, x, yt - .015, z0));
          break;
        case 'bow':
          [-1, 1].forEach(s => {
            const c = new THREE.QuadraticBezierCurve3(V(x, yt, z0 + s * (zi - .05)), V(x + side * .16, yt * .45, z0 + s * (zi + .05)), V(x + side * .05, 0, z0 + s * (zi + .06)));
            g.add(sh(new THREE.Mesh(new THREE.TubeGeometry(c, 24, .018, 10), metal)));
            g.add(box(.05, .012, .05, dark, x + side * .05, .006, z0 + s * (zi + .06)));
          });
          g.add(box(.035, .035, 2 * zi, metal, x, yt - .018, z0));
          break;
        case 'zigzag': {
          /* Venice: a closed loop of folded steel at each end. The two uprights are flat blades set on the diagonal
             (each turned 45° towards the middle of the desk), wide under the top and cut narrower towards the floor,
             standing with a slight outward lean; a flat strip lies on the floor between them. Under the top they are tied by a folded steel
             fascia about 6.5 cm high whose face is chamfered: its upper edge is flush with the end of the desk and its face slopes inwards down to a rounded lower edge.
             The tie beams sit behind it, tight under the top, so nothing of them shows from the end. */
          const wt = .125, wb = .05, th = .014, leanZ = .035, r2 = Math.SQRT1_2;
          [-1, 1].forEach(s => {
            const u = V(-side * r2, 0, -s * r2), n = V(-s * r2, 0, side * r2);   /* u: along the blade towards the centre, n: its thickness */
            const sh2 = new THREE.Shape(); sh2.moveTo(0, yt - .001); sh2.lineTo(wt, yt - .001); sh2.lineTo(wt - .012, yt - .03); sh2.lineTo(wb, .006); sh2.lineTo(wb, 0); sh2.lineTo(0, 0); sh2.closePath();
            const geo = new THREE.ExtrudeGeometry(sh2, { depth: th, bevelEnabled: false }); geo.translate(0, 0, -th / 2);
            /* lean: shear the foot outwards along the depth of the desk */
            const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - p.getY(i) / yt; p.setZ(i, p.getZ(i)); p.setX(i, p.getX(i) - k * .0); p.userK = 0; void k; }
            const m4 = new THREE.Matrix4().makeBasis(u, UP, n); geo.applyMatrix4(m4);
            const q = geo.attributes.position; for (let i = 0; i < q.count; i++) { const k = 1 - q.getY(i) / yt; q.setZ(i, q.getZ(i) + s * leanZ * k); } q.needsUpdate = true; geo.computeVertexNormals();
            const mesh = sh(new THREE.Mesh(geo, metal)); mesh.position.set(x, 0, z0 + s * zi); g.add(mesh);
          });
          { const fh = .065, fd = .03, ft = .005, yo = yt - .0015, L = 2 * zi - .004, X = a => -side * a, fs = new THREE.Shape();   /* fascia: a = distance in from the end of the desk. Its top edge is flush with the end, then the face folds and slopes inwards down to a rounded lower edge */
            fs.moveTo(X(.003), yo); fs.quadraticCurveTo(X(0), yo, X(0), yo - .003); fs.lineTo(X(0), yt - .02); fs.quadraticCurveTo(X(0), yt - .026, X(.003), yt - .03);
            fs.lineTo(X(fd - .002), yt - fh + .005); fs.quadraticCurveTo(X(fd + .001), yt - fh, X(fd + .005), yt - fh + .001); fs.lineTo(X(fd + .006), yt - fh + .006);
            fs.lineTo(X(.008), yt - .031); fs.quadraticCurveTo(X(ft), yt - .027, X(ft), yt - .021); fs.lineTo(X(ft), yo - ft); fs.lineTo(X(fd + .05), yo - ft); fs.lineTo(X(fd + .05), yo); fs.closePath();
            const fg = new THREE.ExtrudeGeometry(fs, { depth: L, bevelEnabled: false, curveSegments: 6 }), fp = fg.attributes.position;
            /* mitre both ends along the diagonal blades, so the fascia dies into them instead of poking through */
            for (let i = 0; i < fp.count; i++) { const e = Math.max(.02, zi - Math.abs(fp.getX(i)) - .005); fp.setZ(i, L / 2 + (fp.getZ(i) < L / 2 ? -e : e)); } fg.computeVertexNormals();
            const fm = sh(new THREE.Mesh(fg, metal)); fm.position.set(x, 0, z0 - L / 2); g.add(fm); }
          g.add(box(.045, .008, 2 * (zi + leanZ) - .03, metal, x - side * .02, .004, z0));                 /* strip on the floor */
          break;
        }
        case 'fold': {
          /* folding tables on castors, with a flip-top arm under each end of the top.
             Torino: a round column in the frame colour standing in a dark collar on a cast aluminium foot whose two arms splay front and back; light arm and beam, red release lever.
             Napoli (split): one colour throughout – the column divides low down into two legs that sweep out front and back to the castors.
             Sydney (bar): a flat oval column in the frame colour with a dark rounded elbow under the top, on a polished bar foot; for tops up to 180 × 80. */
          const zf = Ds / 2 - .05, sp = !!F().split, bar = !!F().bar, yc = sp ? .3 : bar ? .095 : .17, lite = sp || bar ? metal : foldLite, ft = sp ? metal : alu;
          if (bar) { const c2 = sh(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, yt - .08 - yc, 28), metal)); c2.scale.set(.8, 1, 1.35); c2.position.set(x, (yt - .08 + yc) / 2, z0); g.add(c2);
            const el = sh(new THREE.Mesh(new THREE.SphereGeometry(.036, 22, 16), dark)); el.scale.set(.85, 1.25, 1.35); el.position.set(x, yt - .075, z0); g.add(el);
            g.add(box(.045, .028, 2 * zf - .02, chrome, x, .082, z0)); } else {
          const col = sh(new THREE.Mesh(new THREE.CylinderGeometry(sp ? .027 : .03, sp ? .03 : .03, yt - .035 - yc, 28), metal)); col.position.set(x, (yt - .035 + yc) / 2, z0); g.add(col);
          if (!sp) { const cl = sh(new THREE.Mesh(new THREE.CylinderGeometry(.037, .04, .075, 28), dark)); cl.position.set(x, yc + .01, z0); g.add(cl); }
          else { const kn = sh(new THREE.Mesh(new THREE.SphereGeometry(.031, 20, 14), metal)); kn.scale.set(1, 1.5, 1.25); kn.position.set(x, yc - .01, z0); g.add(kn); } }
          [-1, 1].forEach(s => {
            if (sp) { const P0 = V(x, yc - .005, z0 + s * .012), P1 = V(x, .2, z0 + s * (zf * .42)), P2 = V(x, .088, z0 + s * (zf - .012));   /* a leg that sweeps out: two tapered runs */
              g.add(tube(P0, P1, .027, .022, metal)); g.add(tube(P1, P2, .022, .015, metal)); const el = sh(new THREE.Mesh(new THREE.SphereGeometry(.022, 16, 12), metal)); el.position.copy(P1); g.add(el); }
            else if (!bar) g.add(tube(V(x, yc - .005, z0 + s * .02), V(x, .088, z0 + s * (zf - .015)), .024, .015, alu));                 /* cast arm of the foot */
            const hub = sh(new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .03, 16), ft)); hub.position.set(x, .08, z0 + s * (zf - .008)); g.add(hub);
            g.add(box(.034, .03, .012, ft, x, .058, z0 + s * (zf - .008)));
            const wh = sh(new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .022, 24), castorMat)); wh.rotation.z = Math.PI / 2; wh.position.set(x, .034, z0 + s * zf); g.add(wh);
            const cap = sh(new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .026, 16), ft)); cap.rotation.z = Math.PI / 2; cap.position.set(x, .034, z0 + s * zf); g.add(cap);
          });
          G.top.add(box(.055, .022, Ds - .16, lite, x, yt - .011, z0));                                 /* flip-top arm under the top: it tips up with it */
          g.add(box(.07, .03, .09, lite, x, yt - .04, z0));                                            /* hinge block on the column */
          if (!sp && !bar) { const lv = sh(new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .03, 20), foldRed)); lv.position.set(x, yt - .07, z0 - .045); g.add(lv);
            g.add(box(.012, .05, .012, foldRed, x + side * .028, yt - .1, z0 - .045)); }               /* release lever */
          break;
        }
        case 'tripod': {
          /* FLY: a cast wing-shaped plate under each end of the top; from its two tips a round tapered leg runs out to the corner on a black cone foot */
          const a = Math.min(zi - .03, .3), th = .022, bul = .075;
          const shp = new THREE.Shape(); shp.moveTo(-.012, -a - .03); shp.lineTo(.02, -a - .03); shp.quadraticCurveTo(bul * 1.9, 0, .02, a + .03); shp.lineTo(-.012, a + .03); shp.quadraticCurveTo(-.03, 0, -.012, -a - .03);
          const pg = new THREE.ExtrudeGeometry(shp, { depth: th, bevelEnabled: true, bevelThickness: .003, bevelSize: .003, bevelSegments: 2, curveSegments: 16 }); pg.rotateX(Math.PI / 2);
          const plate = sh(new THREE.Mesh(pg, metal)); plate.scale.x = side || 1; plate.position.set(x, yt - .004, z0); g.add(plate);
          [-1, 1].forEach(s => { const T = V(x + side * .012, yt - th - .004, z0 + s * a), Fp = V(x + side * .15, .03, z0 + s * (zi + .03));
            g.add(tube(Fp, T, .013, .022));
            const cone = tube(V(Fp.x + (Fp.x - T.x) * .045, 0.006, Fp.z + (Fp.z - T.z) * .045), Fp, .008, .0135, dark); g.add(cone);
            const ft = sh(new THREE.Mesh(new THREE.CylinderGeometry(.024, .028, .006, 20), dark)); ft.position.set(Fp.x + (Fp.x - T.x) * .045, .003, Fp.z + (Fp.z - T.z) * .045); g.add(ft); });
          break;
        }
        case 'angled':
          [-1, 1].forEach(s => { g.add(bar(V(x + side * .12, 0, z0 + s * zi), V(x, yt, z0 + s * zi), .04, .04)); g.add(bar(V(x + side * .06, yt * .5, z0 + s * zi), V(x - side * .05, yt - .02, z0 + s * zi), .025, .025)); });
          g.add(box(.04, .04, 2 * zi, metal, x, yt - .02, z0));
          break;
        case 'xleg':
          g.add(bar(V(x, 0, z0 - zi), V(x, yt, z0 + zi), .04, .04)); g.add(bar(V(x, 0, z0 + zi), V(x, yt, z0 - zi), .04, .04));
          g.add(box(.04, .03, 2 * zi + .04, metal, x, yt - .015, z0));
          break;
        case 'electric': {
          const yb = .75 - .025;   /* the columns are sized for sitting height; raising the top draws the inner column out */
          if (monoLeg) {   /* one central column on a wide foot plate, a frame under the top */
            const zc = z0 - Ds * .12;
            g.add(box(.56, .014, Math.min(.6, Ds - .1), metal, x, .007, z0));
            g.add(box(.1, yb * .56, .085, metal, x, .014 + yb * .28, zc));
            g.add(box(.085, yt - .03 - yb * .32, .07, metal, x, (yt - .03 + yb * .32) / 2, zc));
            const fw = Math.min(.9, dims.L - .3), fd = Ds - .22;
            [-1, 1].forEach(s => { g.add(box(fw, .03, .04, metal, x, yt - .015, z0 + s * fd / 2)); g.add(box(.04, .03, fd, metal, x + s * fw / 2, yt - .015, z0)); });
            g.add(box(.12, .03, fd, metal, x, yt - .015, z0));
            break;
          }
          g.add(box(.07, .025, Ds - .08, metal, x, .0125, z0));                                       /* foot */
          g.add(box(.07, yb * .55, .05, metal, x, .025 + yb * .275, z0 - .05));                        /* outer column */
          g.add(box(.06, yt - .03 - yb * .3, .042, metal, x, (yt - .03 + yb * .3) / 2, z0 - .05));      /* inner column, drawn out as the top rises */
          g.add(box(.05, .03, Ds - .12, metal, x, yt - .015, z0));                                    /* top arm */
          [-1, 1].forEach(s => g.add(box(.05, .012, .05, dark, x, .006, z0 + s * (Ds / 2 - .06))));
          break;
        }
        default:
          [-1, 1].forEach(s => g.add(box(.05, yt, .05, metal, x, yt / 2, z0 + s * zi)));
      }
    }
    /* beams between two leg stations */
    function beams(type, x0, x1, Ds, yt, z0 = 0) {
      const zi = Ds / 2 - .05, len = Math.abs(x1 - x0), cx = (x0 + x1) / 2;
      if (type === 'electric') { G.frame.add(box(len, .05, .05, metal, cx, yt - .06, z0 - .05)); return; }
      if (type === 'fold') { G.frame.add(box(len - .05, .05, .03, F().split ? metal : foldLite, cx, yt - .075, z0)); return; }   /* Torino: one light beam between the columns, just under the flip-top arms */
      if (type === 'tripod') {   /* FLY: two beams side by side between the end plates */
        [-1, 1].forEach(sg => G.frame.add(box(len, .022, .034, metal, cx, yt - .017, z0 + sg * .085)));
        if (mod()) {   /* perforated aluminium modesty panel, hung under the far edge of the top on two brackets */
          const pw = len - .16, ph = .3, zp = z0 - Ds / 2 + .1, t2 = perfTex.clone(); t2.needsUpdate = true; t2.repeat.set(Math.round(pw / .028), Math.round(ph / .028));
          const pm = new THREE.MeshStandardMaterial({ color: 0xc9cbcd, roughness: .38, metalness: .8, alphaMap: t2, alphaTest: .5, side: THREE.DoubleSide });
          const pn = sh(new THREE.Mesh(new THREE.PlaneGeometry(pw, ph - .05), pm)); pn.position.set(cx, yt - .06 - ph / 2, zp); G.frame.add(pn);
          [1, -1].forEach(e => G.frame.add(box(pw, .025, .006, alu, cx, yt - .06 - ph / 2 + e * (ph / 2 - .0125), zp)));   /* solid top and bottom folds */
          [-1, 1].forEach(e => G.frame.add(box(.03, .065, .006, alu, cx + e * (pw / 2 - .12), yt - .0325, zp)));          /* brackets */
        }
        return;
      }
      if (type === 'vtrap') { [-1, 1].forEach(sg => { G.frame.add(box(len - .03, .03, .04, metal, cx, yt - .015, z0 + sg * (zi - .1))); [x0, x1].forEach(xe => G.frame.add(box(.07, .008, .09, metal, xe + (xe < cx ? .05 : -.05), yt - .034, z0 + sg * (zi - .1)))); }); return; }   /* two tie beams with joining plates */
      if (type === 'trapez') { const sp = Math.min(.12, zi * .35); [-1, 1].forEach(sg => { G.frame.add(box(len - .03, .03, .04, metal, cx, yt - .015, z0 + sg * (zi - sp - .06))); [x0, x1].forEach(xe => G.frame.add(box(.07, .008, .09, metal, xe + (xe < cx ? .05 : -.05), yt - .034, z0 + sg * (zi - sp - .06)))); }); return; }   /* Lotus: two adjustable tie beams with joining plates */
      if (type === 'aframe') {   /* Barcelona: two tie beams of one rounded section (flat on top, round underneath) for their whole length, with a cap at each end */
        const zb = Math.max(.16, zi - .13), zt = zb - .075;
        const U = (w, h) => { const rb = Math.min(w / 2 - .004, .034), rt = .006, p = new THREE.Shape(); p.moveTo(-w / 2 + rt, h / 2); p.lineTo(w / 2 - rt, h / 2); p.quadraticCurveTo(w / 2, h / 2, w / 2, h / 2 - rt); p.lineTo(w / 2, -h / 2 + rb); p.quadraticCurveTo(w / 2, -h / 2, w / 2 - rb, -h / 2); p.lineTo(-w / 2 + rb, -h / 2); p.quadraticCurveTo(-w / 2, -h / 2, -w / 2, -h / 2 + rb); p.lineTo(-w / 2, h / 2 - rt); p.quadraticCurveTo(-w / 2, h / 2, -w / 2 + rt, h / 2); return p; };
        let xa = Math.min(x0, x1), xb = Math.max(x0, x1); const bw = .08, bh = .092, rsd = retOn() && !isAtt() ? retSide() : 0, room = yt - bh - .004 >= retH();
        if (rsd && !room) { if (rsd > 0) xb -= RET_D / 2 + .05; else xa += RET_D / 2 + .05; }   /* never into the return: stop at its face */
        const bl = xb - xa;
        [-1, 1].forEach(sg => { const m = sh(new THREE.Mesh(new THREE.ExtrudeGeometry(U(bw, bh), { depth: bl + .06, bevelEnabled: false, curveSegments: 10 }), metal)); m.rotation.y = Math.PI / 2; m.position.set(xa - .03, yt - bh / 2 - .001, z0 + sg * zt); G.frame.add(m);
          [xa, xb].forEach(xe => { const c = sh(new THREE.Mesh(new THREE.ExtrudeGeometry(U(bw + .006, bh + .004), { depth: .09, bevelEnabled: true, bevelThickness: .003, bevelSize: .002, bevelSegments: 2, curveSegments: 10 }), metal)); c.rotation.y = Math.PI / 2; c.position.set(xe - .045, yt - (bh + .004) / 2 - .001, z0 + sg * zt); G.frame.add(c); }); });
        return;
      }
      if (type === 'wood') { [-1, 1].forEach(sg => G.frame.add(box(len - .08, .05, .02, metal, cx, yt - .025, z0 + sg * (zi - .04 + .03)))); return; }   /* steel tie profile between the sockets */
      if (type === 'spider') {   /* two beams in the frame's own colour, a third of the depth in from each edge; their underside is 12 cm below the top */
        let xa = Math.min(x0, x1), xb = Math.max(x0, x1);
        if (retOn() && !isAtt() && yt - .12 < retH()) { if (retSide() > 0) xb -= RET_D / 2 + .012; else xa += RET_D / 2 + .012; }
        [-1, 1].forEach(sg => G.frame.add(box(xb - xa, .055, .04, nk() ? nickel : metal, (xa + xb) / 2, yt - .12 + .0275, z0 + sg * Ds / 6))); return; }
      if (type === 'zigzag') { [-1, 1].forEach(sg => G.frame.add(box(len - .1, .025, .05, metal, cx, yt - .0125 - .009, z0 + sg * .12))); return; }   /* Venice: two flat beams tight under the top, ending behind the chamfered fascias – hidden from the end and from the side */
      if (type === 'bow' || type === 'splay' || type === 'kink' || type === 'cast') { G.frame.add(box(len, .03, .03, metal, cx, yt - .015, z0)); }
      [-1, 1].forEach(s => G.frame.add(box(len, .035, .02, metal, cx, yt - .02, z0 + s * (zi - .02))));
    }

    /* the return cabinet (שלוחה): 65 cm, body + fronts in their own finishes, fronts overlay or recessed, ח-handles or push-to-open */
    function board(w, h, d, mat, x, y, z) {   /* texture scaled to the board's real size */
      const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, U = [d, d, w, w, w, w], V = [h, h, d, d, h, h];
      for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4), u = uv.getX(i) * U[f], v = uv.getY(i) * V[f]; if (f === 2 || f === 3) uv.setXY(i, u, v); else uv.setXY(i, v, u); }
      const m = sh(new THREE.Mesh(g, mat)); m.position.set(x, y, z); return m;
    }
    const shade = new THREE.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: .14, depthWrite: false });
    const hmetal = new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: .3, metalness: .9 });
    function retModules(L) {   /* columns along the return, from the desk end outwards; widths in m */
      const DR = .40, OP = .40, a = S.rarr || 'dd', fill = (n) => Math.max(.3, L - n);
      switch (a) {
        case 'ddd': return [['drawers', DR], ['doors', fill(2 * DR)], ['drawers', DR]];
        case 'dod': return [['doors', fill(DR + OP)], ['open', OP], ['drawers', DR]];
        case 'od': return [['open', fill(DR)], ['drawers', DR]];
        case 'dr': { const n = Math.max(2, Math.round(L / .45)); return Array(n).fill(0).map(() => ['drawers', L / n]); }
        default: return [['doors', fill(DR)], ['drawers', DR]];
      }
    }
    /* what a rounded return stands on. Two stations along its length; the leg takes the frame colour.
       barcelona: a cast pair of tapered, splayed legs joined by a bar (the default, as on the Barcelona desk) · spider: four thin splayed legs ·
       posts: four straight round legs · plinth: a recessed base that follows the rounded outline */
    function roundBase(kind, xc, z0, z1, Dp, r, bh) {
      const g = G.frame, zc = (z0 + z1) / 2, rl = z1 - z0;
      if (kind === 'plinth') { const pg = new THREE.ExtrudeGeometry(rr(Dp - .07, rl - .07, Math.max(.02, r - .035)), { depth: bh, bevelEnabled: false, curveSegments: 10 }); pg.rotateX(-Math.PI / 2); const pm = sh(new THREE.Mesh(pg, dark)); pm.position.set(xc, 0, zc); g.add(pm); return; }
      const cyl = (rt, rb, x0, y0, zz0, x1, y1, zz1, mat) => { const a = V(x0, y0, zz0), b = V(x1, y1, zz1), d = b.clone().sub(a), m = sh(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, d.length(), 16), mat)); m.position.copy(a.clone().add(b).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); g.add(m); };
      const zs = [z0 + Math.max(.16, r * .9), z1 - Math.max(.16, r * .9)], hx = Dp / 2 - .085;
      zs.forEach((z, si) => { const out = si ? 1 : -1;
        if (kind === 'spider') { [-1, 1].forEach(e => { cyl(.011, .013, xc + e * (hx + .035), 0, z + out * .05, xc + e * (hx - .02), bh, z - out * .01, metal); g.add(box(.05, .004, .05, metal, xc + e * (hx - .02), bh - .002, z - out * .01)); }); return; }
        if (kind === 'posts') { [-1, 1].forEach(e => { cyl(.02, .02, xc + e * hx, .006, z, xc + e * hx, bh, z, metal); cyl(.016, .016, xc + e * hx, 0, z, xc + e * hx, .006, z, dark); }); return; }
        /* barcelona */
        [-1, 1].forEach(e => { cyl(.019, .026, xc + e * (hx + .028), .012, z, xc + e * (hx - .012), bh, z, metal); cyl(.017, .017, xc + e * (hx + .03), 0, z, xc + e * (hx + .028), .012, z, dark); });
        cyl(.016, .016, xc - (hx + .004), bh * .56, z, xc + (hx + .004), bh * .56, z, metal);            /* the bar between the pair */
        g.add(box(.05, bh * .5, .028, metal, xc, bh * .56 + bh * .22, z));                                /* the lug that rises from the bar to the cabinet */
        g.add(box(Dp - .16, .006, .06, metal, xc, bh - .003, z));                                         /* fixing plate under the cabinet */
      });
    }
    function retBox(xo, xin, z0, z1, rs, rl, o = {}) {
      const g = G.frame, bm = decMat(S.rbody || 'm8205', S.rbodyFin), fm = S.rfaceOn ? decMat(S.rface || 'm5172', S.rfaceFin) : bm, rnd = !!o.round;
      const xc = (xo + xin) / 2, zc = (z0 + z1) / 2, t = .018, tt = o.tt || .025, H = o.H || retH(), D = Math.abs(xo - xin);
      const rbase = S.rbase || 'barcelona', rad = rnd ? Math.min(.15, D / 2 - .03) : 0, pl = rnd ? (rbase === 'plinth' ? .08 : .15) : .05;
      retPt = V(xin, H * .6, zc + (z1 - z0) * .15);   /* where the spec sheet's arrow lands: on the fronts */
      const yIn0 = pl + t, yIn1 = H - tt, inset = !rnd && S.rinset === 'inset', touch = S.rhandle === 'touch', wide = S.rhandle === 'wide', own = S.rhandle === 'own';
      if (rnd) {   /* rounded return: one shell with a radius at every corner, a top of the same outline, standing clear of the floor */
        const bg = new THREE.ExtrudeGeometry(rr(D - .012, rl - .012, rad), { depth: H - tt - pl, bevelEnabled: false, curveSegments: 14 }); bg.rotateX(-Math.PI / 2);
        const body = sh(new THREE.Mesh(bg, bm)); body.position.set(xc, pl, zc); g.add(body);
        const tg = new THREE.ExtrudeGeometry(rr(D, rl, rad + .006), { depth: tt - .006, bevelEnabled: true, bevelThickness: .003, bevelSize: .003, bevelSegments: 3, curveSegments: 14 }); tg.rotateX(-Math.PI / 2);
        const top = sh(new THREE.Mesh(tg, S.rtop && !o.plainTop ? decMat(S.rtop, S.rtopFin) : bm)); top.position.set(xc, H - tt + .003, zc); g.add(top);
        roundBase(rbase, xc, z0, z1, D, rad, pl);
      } else {
      /* carcass */
      { const ov = inset ? .006 : .018 + .006, oe = .003;   /* top: stands proud of the fronts so it covers their top edge, overlay or inset; a hair over the ends */
        g.add(board(D + ov, tt, rl + 2 * oe, S.rtop && !o.plainTop ? decMat(S.rtop, S.rtopFin) : bm, xc - rs * ov / 2, H - tt / 2, zc)); }   /* rtop: the return's top board (קסקט) in a decor of its own */
      [z0 + t / 2, z1 - t / 2].forEach(z => g.add(board(D, H - tt, t, bm, xc, (H - tt) / 2, z)));          /* ends, to the floor */
      g.add(board(t, H - tt - pl, rl - 2 * t, bm, xo - rs * t / 2, pl + (H - tt - pl) / 2, zc));            /* back (outer side) */
      g.add(board(D - t, t, rl - 2 * t, bm, xc - rs * t / 2, pl + t / 2, zc));                              /* bottom */
      g.add(board(t, pl, rl - 2 * t, dark, xin + rs * .04, pl / 2, zc));                                     /* recessed plinth */
      }
      /* columns */
      const zs0 = rnd ? z0 + rad + .01 : z0, zs1 = rnd ? z1 - rad - .01 : z1;   /* the fronts of a rounded return live on its straight run, between the radii */
      const mods = (o.mods || retModules(rnd ? zs1 - zs0 : rl - 2 * t)).map(m => rnd && m[0] === 'open' ? ['doors', m[1]] : m), gap = .005, fT = .018;   /* a clear 5 mm shadow line between neighbouring fronts */
      const fx = rnd ? xin + rs * (.006 + fT / 2 - .004) : inset ? xin + rs * (fT / 2 + .001) : xin - rs * (fT / 2 + .001);   /* front plane (rounded: let into the shell, standing 4 mm proud of it) */
      const hx = fx - rs * (fT / 2 + .022);                                          /* handle bar plane */
      const frontPanel = (za, zb, ya, yb) => g.add(board(fT, yb - ya - gap, zb - za - gap, fm, fx, (ya + yb) / 2, (za + zb) / 2));
      const hBar = (zA, zB, yA, yB) => {   /* ח handle: bar on two posts, standing off the front */
        const vert = Math.abs(yB - yA) > Math.abs(zB - zA), len = vert ? yB - yA : zB - zA, cy = (yA + yB) / 2, cz = (zA + zB) / 2;
        if (own) { [-1, 1].forEach(k => g.add(board(.002, .007, .007, dark, fx - rs * (fT / 2 + .0012), vert ? cy + k * len * .42 : cy, vert ? cz : cz + k * len * .42))); return; }   /* the customer's own handles: we only drill, to their spacing */
        /* handles are never silver: they take the frame colour. One bent piece of 10 mm bar, 96 mm between the holes:
           the grip and its two legs run into each other with no rosettes */
        const C = .096, p = .01, L = C + p, ff = fx - rs * fT / 2, legX = (hx + ff) / 2 - rs * p / 4, legL = Math.abs(hx - ff) + p / 2;   /* legs run from the face of the front into the grip */
        g.add(board(p, vert ? L : p, vert ? p : L, metal, hx, cy, cz));
        [-1, 1].forEach(k => g.add(board(legL, p, p, metal, legX, vert ? cy + k * C / 2 : cy, vert ? cz : cz + k * C / 2)));
      };
      /* riding handle (ידית רוכבת): a short quarter-round shell that hooks over the top edge of a front and curls out and down.
         10 cm by default, longer on request; white, black, silver or gold only. zc2: its middle, yT: the top edge of the front. */
      const rhL = Math.max(.06, (+S.rhlen || 10) / 100), rhMat = wide ? new THREE.MeshStandardMaterial(({ white: { color: 0xf1f0ec, roughness: .5, metalness: .05 }, silver: { color: 0xc8c8c5, roughness: .34, metalness: .88 }, gold: { color: 0xc9a14a, roughness: .3, metalness: .92 } })[S.rhcolor] || { color: 0x17171a, roughness: .42, metalness: .55 }) : null;
      const rideH = (zc2, yT, maxL) => {
        const L = Math.min(rhL, maxL), P = .024, Dp = .034, th = .0022, y0 = yT + th, xf = fx - rs * fT / 2, X = a => -rs * a, sp = new THREE.Shape(), N = 10;
        for (let i = 0; i <= N; i++) { const q = i / N * Math.PI / 2, a = P * Math.sin(q), y = y0 - Dp * (1 - Math.cos(q)); i ? sp.lineTo(X(a), y) : sp.moveTo(X(a), y); }
        for (let i = N; i >= 0; i--) { const q = i / N * Math.PI / 2; sp.lineTo(X((P - th) * Math.sin(q)), y0 - th - (Dp - th) * (1 - Math.cos(q))); }
        sp.closePath();
        const m = sh(new THREE.Mesh(new THREE.ExtrudeGeometry(sp, { depth: L, bevelEnabled: false }), rhMat)); m.position.set(xf, 0, zc2 - L / 2); g.add(m);
        g.add(board(fT * .7, th, L, rhMat, xf + rs * fT * .35, yT + th / 2, zc2));   /* the lip that sits on the edge of the front */
      };
      if (rnd) { const bk = board(.002, H - tt - pl - .05, zs1 - zs0, dark, xin + rs * (.006 - .001), pl + (H - tt - pl) / 2, (zs0 + zs1) / 2); bk.castShadow = false; g.add(bk); }
      let z = rnd ? zs0 : z0 + t;
      mods.forEach(([kind, w], ci) => {
        const za = z, zb = z + w; z = zb;
        if (ci > 0 && !rnd) g.add(board(D - t - .02, yIn1 - yIn0, t, bm, xc - rs * t / 2 + rs * .01, (yIn0 + yIn1) / 2, za));   /* divider */
        /* front extents: overlay fronts cover the carcass edges, recessed ones sit inside the opening */
        const fz0 = inset ? za + (ci > 0 ? t / 2 : 0) : (ci === 0 ? zs0 : za), fz1 = inset ? zb - (ci < mods.length - 1 ? t / 2 : 0) : (ci === mods.length - 1 ? zs1 : zb);
        const fy0 = rnd ? pl + .025 : inset ? yIn0 : pl + .002, fy1 = rnd ? H - tt - .025 : inset ? yIn1 : H - tt - .002;
        if (kind === 'open') {
          const n = 2; for (let i = 1; i < n; i++) g.add(board(D - t - .03, t, w - (ci > 0 ? t : 0), bm, xc - rs * .015, yIn0 + i * (yIn1 - yIn0) / n, (za + zb) / 2 + (ci > 0 ? t / 2 : 0)));
          const s2 = board(.002, yIn1 - yIn0 - .004, w - .02, shade, xo - rs * (t + .002), (yIn0 + yIn1) / 2, (za + zb) / 2); s2.castShadow = false; g.add(s2);
          return;
        }
        if (!rnd) { const bk = board(.002, fy1 - fy0 - .004, fz1 - fz0 - .004, dark, fx + rs * (fT / 2 + .0015), (fy0 + fy1) / 2, (fz0 + fz1) / 2); bk.castShadow = false; g.add(bk); }   /* dark behind the fronts, so the gaps read as lines */
        if (kind === 'drawers') {
          const n = rnd ? 2 : (+S.rdrn === 3 ? 3 : 4), h = (fy1 - fy0) / n;   /* 4 drawers by default, 3 on request (v1.80.5) */
          for (let i = 0; i < n; i++) { const ya = fy0 + i * h; frontPanel(fz0, fz1, ya, ya + h); if (wide) rideH((fz0 + fz1) / 2, ya + h - gap / 2, fz1 - fz0 - .04); else if (!touch) { const L = Math.min(.16, (fz1 - fz0) * .5); hBar((fz0 + fz1) / 2 - L / 2, (fz0 + fz1) / 2 + L / 2, ya + h * .72, ya + h * .72); } }
          if (inset) for (let i = 1; i < n; i++) g.add(board(.003, .003, fz1 - fz0, dark, fx - rs * .0085, fy0 + i * h, (fz0 + fz1) / 2));
          return;
        }
        /* doors: as many leaves as needed so none is wider than 60 cm, hinged at the outer edges */
        const nd = Math.max(1, Math.ceil((fz1 - fz0) / .6)), dw = (fz1 - fz0) / nd;
        for (let i = 0; i < nd; i++) {
          const a = fz0 + i * dw, b = a + dw; frontPanel(a, b, fy0, fy1);
          if (wide) { const right = nd === 1 || i % 2 === 0, L = Math.min(rhL, dw - .06); rideH(right ? b - .02 - L / 2 : a + .02 + L / 2, fy1 - gap / 2, dw - .06); }
          else if (!touch) { const edge = nd === 1 ? b - .05 : (i % 2 === 0 ? b - .05 : a + .05), hy = fy1 - .12; hBar(edge, edge, hy - .16, hy); }
        }
      });
      if (touch) /* push-to-open: a thin shadow gap under the top instead of handles */
        g.add(board(.004, .004, rnd ? zs1 - zs0 : rl - 2 * t, dark, fx - rs * .0085, (rnd ? H - tt - .025 : inset ? yIn1 : H - tt) - .001, zc));
    }

    let lift = 0, liftT = null;   /* electric desk: how far the top is raised above sitting height, and its running animation */
    const STAND = .43;
    /* folding tables: the top tips up about its long axis, at the height of the columns (0 open … 1 folded). Shown as a demonstration, like the electric lift. */
    let fold = 0, foldT = null, exY = 0, topZ = 0;
    const foldGoal = () => (F().type === 'fold' && S.fold === 'folded' ? 1 : 0);
    const applyFold = () => { const a = -fold * Math.PI / 2 * .96, yp = .73; G.top.rotation.x = a; G.top.position.y = exY + yp * (1 - Math.cos(a)); G.top.position.z = topZ - yp * Math.sin(a) - fold * .09; };   /* the hinge is off-centre: folded, the top hangs beside the columns, clear of the hinge blocks, the beam and the release levers */
    function build() {
      castMats.forEach(m => m.dispose()); castMats = []; retPt = null; holePt = null;
      clear(G.top); clear(G.frame); clear(G.dims);
      const { L, D } = dims, n = Math.max(1, Math.round(dims.n)), type = F().type || 'posts';
      const topDef = TOPS[S.top], tt = topDef ? (topDef.t || 25) / 1000 : 0, elec = type === 'electric', mono = elec && S.motor === 'mono' && (S.layout || 'single') === 'single' && !retOn();
      if (!elec) lift = 0;
      const yt = .75 + lift - (tt || .025);
      const lay = S.layout || 'single';
      const total = lay === 'row' ? L * n : L;
      /* leg stations */
      const inset = ['splay', 'kink', 'cast', 'wood', 'spider', 'bow', 'tripod', 'angled', 'trapez'].includes(type) ? .14 : .06;
      let xs;
      if (lay === 'row') xs = Array.from({ length: n + 1 }, (_, i) => -total / 2 + i * L).map((x, i, a) => i === 0 ? x + inset : i === a.length - 1 ? x - inset : x);
      else if (lay === 'bench') xs = [-total / 2 + inset, 0, total / 2 - inset];
      else xs = [-total / 2 + inset, total / 2 - inset];
      if (mono) xs = [0];
      const ret = retOn(), rs = retSide(), rl = retLen(), att = isAtt();
      const rz0 = att ? D / 2 : -D / 2, rz1 = rz0 + rl;
      if (ret && att) {
        /* attached return (שלוחה רתומה): a 45 cm top at desk height, fixed to the desk with two plates,
           resting on a 40×45 drawer pedestal (optionally with a door unit) at its far end */
        const RD = .45, xo = rs * total / 2, xin = xo - rs * RD, xc = (xo + xin) / 2, H = yt;
        const units = S.rped === 'drd' ? [['doors', .40], ['drawers', .40]] : [['drawers', .40]];
        const pw = units.reduce((a, u) => a + u[1], 0) + .036;
        retBox(xo, xin, rz1 - pw, rz1, rs, pw, { H, tt: .018, mods: units, plainTop: true });   /* no cap of its own: the return's top board, fixed to the desk, is what closes the drawer unit and gives it its finished face (owner's rule) */
        const rtm = topMat(topDef ? S.decor : S.rbody || 'm8205', true, topDef ? S.decorFin : S.rbodyFin), rtt = tt || .028;
        /* the top covers the whole drawer unit: past the face of its fronts by 4 mm and over its outer end (owner's rule, v1.80.5: fronts never stand past the top) */
        const fOut = S.rinset === 'inset' ? .004 : .018 + .001 + .004, xa = xo, xb = xin - rs * fOut, rw = Math.abs(xa - xb), rze = rz1 + .003;
        const rg = new THREE.ExtrudeGeometry(rr(rw, rze - rz0 - .002, .006), { depth: Math.max(.004, rtt - .003), bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 2, curveSegments: 4 });
        rg.rotateX(-Math.PI / 2); const rtop = sh(new THREE.Mesh(rg, rtm)); rtop.position.set((xa + xb) / 2, yt + .0015, (rz0 + .002 + rze) / 2); G.top.add(rtop);
        [.1, RD - .1].forEach(dx => G.frame.add(box(.07, .005, .24, metal, xo - rs * dx, yt - .003, rz0)));   /* the two joining plates */
      }
      if (ret && !att) {
        /* L-shape: the return replaces the leg on its side and the frame rides on it */
        const rnd = S.rshape === 'round', xo = rs * total / 2, xin = xo - rs * (rnd ? .5 : RET_D), xc = (xo + xin) / 2, z0r = rz0, z1r = rz1;
        if (rs > 0) xs[xs.length - 1] = xc; else xs[0] = xc;
        retBox(xo, xin, z0r, z1r, rs, rl, { round: rnd });
        /* rider: short frame of the chosen profile sitting on the return's top */
        if (type !== 'aframe' && type !== 'spider' && type !== 'wood' && type !== 'cast' && type !== 'electric') {
          const zA = Math.max(-D / 2 + .05, z0r + .04), zB = Math.min(D / 2 - .05, z1r - .04), hr = yt - retH(), zm = (zA + zB) / 2;
          [zA, zB].forEach(z => G.frame.add(box(.045, hr, .045, metal, xc, retH() + hr / 2, z)));
          G.frame.add(box(.045, .03, zB - zA + .045, metal, xc, yt - .015, zm));
          G.frame.add(box(.06, .012, zB - zA + .06, metal, xc, retH() + .006, zm));
        }
      }
      xs.forEach((x, i) => { if (ret && !att && ((rs > 0 && i === xs.length - 1) || (rs < 0 && i === 0))) { if (type === 'electric') { leg(type, x, D, yt, 0, 0); G.frame.add(box(.1, .004, .08, dark, x, retH() + .003, -.05)); return; }   /* one lifting column, like the free end, passing through an opening in the return's top */
        if (type === 'aframe' || type === 'spider' || type === 'wood' || type === 'cast') leg(type, x, D, yt, 0, 0, retH()); return; } leg(type, x, D, yt, 0, i === 0 ? -1 : i === xs.length - 1 ? 1 : 0); });
      for (let i = 0; i < xs.length - 1; i++) beams(type, xs[i], xs[i + 1], D, yt);
      /* modesty panel (סינר צניעות): a melamine board hung under the top between the legs, on the side away from the sitter, in a decor of its own choice.
         35 cm high, set 12 cm in from the far edge. The perforated aluminium panel of the FLY frame is its own option */
      if (S.apron && type !== 'tripod' && type !== 'fold') { const cabIn = ret && !att ? rs * (total / 2 - (S.rshape === 'round' ? .5 : RET_D)) : null;   /* the inner face of a riding return's cabinet */
        for (let i = 0; i < xs.length - 1; i++) { let a = Math.min(xs[i], xs[i + 1]) + .07, b = Math.max(xs[i], xs[i + 1]) - .07;
          /* the desk rides on the return there: the panel stops 3 cm short of the cabinet and never enters it (owner's rule) */
          if (cabIn !== null) { if (rs > 0) b = Math.min(b, cabIn - .03); else a = Math.max(a, cabIn + .03); }
          if (b - a > .3) G.frame.add(board(b - a, .35, .018, decMat(S.aprondec || S.decor, S.aprondec ? S.aprondecFin : S.decorFin), (a + b) / 2, yt - .012 - .175, -D / 2 + .12)); } }
      if (lay === 'pair' || lay === 'bench') G.frame.add(box(xs[xs.length - 1] - xs[0], .04, .04, metal, (xs[0] + xs[xs.length - 1]) / 2, yt - .02, 0));
      if (elec && topDef) {   /* hand control under the front edge: up, down, four memory keys and M */
        const sd = ret ? -rs : (S.panel === 'left' ? -1 : 1), desks = lay === 'row' ? n : 1;
        for (let i = 0; i < desks; i++) { const dcx = lay === 'row' ? -total / 2 + L * (i + .5) : 0, px = dcx + sd * (L / 2 - .2), pz = (lay === 'pair' || lay === 'bench' ? D / 2 : D / 2) - .035;
          /* a plate screwed flat under the top, and from the front edge a keypad sloping down and out at 45° so the keys face up at the user */
          G.frame.add(box(.2, .006, .07, dark, px, yt - .003, D / 2 - .05));
          [-1, 1].forEach(e => { const sc = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .003, 12), chrome); sc.position.set(px + e * .07, yt - .0075, D / 2 - .06); G.frame.add(sc); });
          const pg = new THREE.Group(); pg.add(box(.2, .016, .066, dark, 0, 0, 0));
          const face = new THREE.Mesh(new THREE.PlaneGeometry(.192, .054), panelMat); face.rotation.x = -Math.PI / 2; face.position.set(0, .0085, 0); pg.add(face);
          pg.position.set(px, yt - .006 - .0233, D / 2 + .008); pg.rotation.x = Math.PI / 4; G.frame.add(pg); }
      }
      if (S.tray || elec) {   /* cable tray: on the electric desk always there and centred under the top; it stops short of a return */
        const rr2 = ret && !att, lt = (mono ? Math.min(.8, total - .4) : total - .4) - (rr2 ? .3 : 0), tx = rr2 ? -rs * .15 : 0, tz = elec || lay === 'pair' || lay === 'bench' ? 0 : -D / 2 + .14, ty = elec ? yt - .16 : yt - .12;
        G.frame.add(box(lt, .004, .16, metal, tx, ty, tz)); [-1, 1].forEach(s => G.frame.add(box(lt, .07, .004, metal, tx, ty + .035, tz + s * .08)));
        if (elec) [-1, 1].forEach(e => G.frame.add(box(.02, .09, .004, metal, tx + e * (lt / 2 - .15), ty + .08, tz)));
      }
      /* tops */
      if (topDef) {
        const tm = topMat(S.decor, false, S.decorFin), bev = topDef.edge === 'bevel' ? .006 : .0015;
        const place = (w, d, x, z) => {
          const g = new THREE.ExtrudeGeometry(rr(w - .004, d - .004, .006), { depth: Math.max(.004, tt - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: topDef.edge === 'bevel' ? 1 : 2, curveSegments: 4 });
          g.rotateX(-Math.PI / 2);
          const m = sh(new THREE.Mesh(g, [tm, topDef.edge === 'epoxy' ? dark : tm])); m.position.set(x, yt + bev, z); G.top.add(m);
          if (S.holes) { const hx = x + w * .32, hz = z - d / 2 + .09, h = sh(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .003, 24), dark)); h.position.set(hx, yt + tt + .0005, hz); G.top.add(h); if (!holePt) holePt = V(hx, yt + tt, hz);
            if (S.pbox) {   /* round power box set into the hole: a brushed lid with sockets, and its can under the top */
              const ring = sh(new THREE.Mesh(new THREE.CylinderGeometry(.046, .046, .004, 32), chrome)); ring.position.set(hx, yt + tt + .002, hz); G.top.add(ring);
              const lid = new THREE.Mesh(new THREE.CylinderGeometry(.039, .039, .0045, 32), dark); lid.position.set(hx, yt + tt + .0022, hz); G.top.add(lid);
              [[-.016, 0, .009], [.016, 0, .009]].forEach(([dx, dz, r]) => { const so = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .005, 20), chrome); so.position.set(hx + dx, yt + tt + .0023, hz + dz); G.top.add(so); });
              [-.008, .008].forEach(dx => G.top.add(box(.009, .005, .004, chrome, hx + dx, yt + tt + .0023, hz + .022)));   /* USB */
              const can = sh(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .075, 24), dark)); can.position.set(hx, yt - .0375, hz); G.top.add(can); } }
        };
        if (lay === 'row') for (let i = 0; i < n; i++) place(L, D, -total / 2 + (i + .5) * L, 0);
        else if (lay === 'pair') [-1, 1].forEach(s => place(L, D / 2, 0, s * D / 4));
        else if (lay === 'bench') [-1, 1].forEach(sx => [-1, 1].forEach(sz => place(L / 2, D / 2, sx * L / 4, sz * D / 4)));
        else place(L, D, 0, 0);
      }
      const zMax = ret ? Math.max(D / 2, rz1) : D / 2;
      ao.scale.set(total + .5, zMax + D / 2 + .5, 1); ao.position.z = 0;
      const zs = (zMax - D / 2) / 2; ext = { x: total, z: zMax + D / 2 }; [G.top, G.frame, G.dims].forEach(g => g.position.z = -zs); topZ = -zs; if (F().type !== 'fold') fold = 0; applyFold();
      hotPts = { frame: V(xs[xs.length - 1], .35, D / 2 - .05), top: V(-total * .25, .76, D * .15) };
      /* desk-top acoustic screen (owner's spec): acoustic felt on MDF, 40 cm high, rounded corners, standing along the middle between the facing desks on two holders each */
      if (S.scr && (lay === 'pair' || lay === 'bench')) {
        const fb = byId((cat.fabrics && cat.fabrics.items) || [], S.scrfab), sm = new THREE.MeshStandardMaterial({ color: fb.hex || '#6f7377', roughness: .96, metalness: 0 });
        const yTop = yt + (tt || .025), SH = .40, ST = .026, runs = lay === 'bench' ? [[-total / 4, total / 2 - .1], [total / 4, total / 2 - .1]] : [[0, total - .1]];
        runs.forEach(([cx, len]) => { const g = new THREE.ExtrudeGeometry(rr(len, SH, .06), { depth: ST, bevelEnabled: true, bevelThickness: .003, bevelSize: .003, bevelSegments: 2, curveSegments: 10 });
          const m = sh(new THREE.Mesh(g, sm)); m.position.set(cx, yTop + .012 + SH / 2, -ST / 2); G.top.add(m);
          [-1, 1].forEach(q => G.frame.add(box(.05, .055, .075, metal, cx + q * (len / 2 - .22), yTop + .0275, 0))); });
      }
      anch = { frame: V(ret && rs > 0 ? xs[0] : xs[xs.length - 1], .32, D / 2 - .06), top: V((ret ? -rs : -1) * total * .12, .755, D * .1), ret: retPt, extra: holePt || (type === 'electric' ? V(0, yt - .1, 0) : null) };
      /* chairs, for scale only: one per desk, on the user's side */
      clear(chairsG); chairsG.position.z = -zs;
      if (S.chairs) {
        const tone = chairTone(topDef ? byId(DEC, S.decor).base : '#cccccc', byId(COL, S.fcolor).hex);
        /* the chairs shown at desks are the Tuli work chair (owner, v1.81.0); it faces +z, so it turns round on the near side */
        if (!tuliProto) { tuliProto = new THREE.Group(); taskchair.create({ THREE, scene: tuliProto, S: { head: true, arms: 't' }, product: { model: { kind: 'tuli' } } }); }
        const put = (x, side) => { const c = tuliProto.clone(); c.position.set(x, 0, side * (D / 2 + .34)); c.rotation.y = side > 0 ? Math.PI : 0; chairsG.add(c); };
        if (lay === 'row') for (let i = 0; i < n; i++) put(-total / 2 + (i + .5) * L, 1);
        else if (lay === 'pair') { put(0, 1); put(0, -1); }
        else if (lay === 'bench') [-1, 1].forEach(q => { put(q * total / 4, 1); put(q * total / 4, -1); });
        else put(0, 1);
      }
      /* dimensions */
      const m = new THREE.LineBasicMaterial({ color: 0x1c1c1a, transparent: true, opacity: .75 }), seg = (a, b) => G.dims.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), m));
      const zf = zMax + .14, xr = (ret ? -rs : 1) * (total / 2 + .14), y = .004, tk = .04;
      seg(V(-total / 2, y, zf), V(total / 2, y, zf)); seg(V(-total / 2, y, zf - tk), V(-total / 2, y, zf + tk)); seg(V(total / 2, y, zf - tk), V(total / 2, y, zf + tk));
      seg(V(xr, y, -D / 2), V(xr, y, D / 2)); seg(V(xr - tk, y, -D / 2), V(xr + tk, y, -D / 2)); seg(V(xr - tk, y, D / 2), V(xr + tk, y, D / 2));
      seg(V(xr, 0, -D / 2), V(xr, .75, -D / 2)); seg(V(xr - tk, .75, -D / 2), V(xr + tk, .75, -D / 2));
      dimLabels = [[V(0, y, zf), `${Math.round(total * 100)} ס״מ`], [V(xr, y, 0), `${Math.round(D * 100)} ס״מ`], [V(xr, .375, -D / 2), lift > .01 ? 'עמידה' : '75 ס״מ']];
      if (ret) {
        const xq = rs * (total / 2 + .14), z0r = rz0, z1r = rz1;
        seg(V(xq, y, z0r), V(xq, y, z1r)); seg(V(xq - tk, y, z0r), V(xq + tk, y, z0r)); seg(V(xq - tk, y, z1r), V(xq + tk, y, z1r));
        if (!att) { seg(V(xq, 0, z1r), V(xq, retH(), z1r)); seg(V(xq - tk, retH(), z1r), V(xq + tk, retH(), z1r)); }
        dimLabels.push([V(xq, y, (z0r + z1r) / 2), `שלוחה ${Math.round(rl * 100)} ס״מ`]);
        if (!att) dimLabels.push([V(xq, retH() / 2, z1r), `${Math.round(retH() * 100)} ס״מ`]);
      }
      dimLabels.forEach(l => l[0].z -= zs); Object.values(hotPts).forEach(v => v.z -= zs); Object.values(anch).forEach(v => { if (v) v.z -= zs; });
      G.dims.visible = showDims();
    }

    function update(k) {
      if (k === 'fcolor') { applyColor(false); if (castMats.length) { applyColor(true); build(); } return; }
      if (k === 'fold') { foldT = { a: fold, b: foldGoal(), t: 0 }; return; }
      if (k === 'frame') { fold = foldGoal(); foldT = null; }
      if (k === 'pos') { liftT = { a: lift, b: S.pos === 'stand' && F().type === 'electric' ? STAND : 0, t: 0 }; return; }
      if (k === 'frame') { lift = S.pos === 'stand' && F().type === 'electric' ? STAND : 0; liftT = null; }
      if (k === 'rfaceOn' && S.rfaceOn && (!S.rface || S.rface === S.rbody)) S.rface = S.rbody === 'm5172' ? 'm8200' : 'm5172';
      if (['w', 'd', 'n', 'ret', 'rw'].includes(k)) { dimT = { a: { ...dims }, b: target(), t: 0 }; return; }
      if (k === 'layout') dims = target();
      build();
    }
    function tick(dt, ease) {
      if (foldT) { foldT.t = Math.min(1, foldT.t + dt / 1.4); fold = foldT.a + (foldT.b - foldT.a) * ease(foldT.t); const end = foldT.t >= 1; if (end) foldT = null; applyFold(); if (!dimT && !liftT) return end ? 'settled' : undefined; }
      if (liftT) { liftT.t = Math.min(1, liftT.t + dt / 1.6); lift = liftT.a + (liftT.b - liftT.a) * ease(liftT.t); const end = liftT.t >= 1; if (end) liftT = null; if (!dimT) { build(); return end ? 'settled' : undefined; } }
      if (!dimT) return;
      dimT.t = Math.min(1, dimT.t + dt / .6); const e = ease(dimT.t);
      dims = { L: dimT.a.L + (dimT.b.L - dimT.a.L) * e, D: dimT.a.D + (dimT.b.D - dimT.a.D) * e, n: dimT.t < 1 ? dimT.a.n : dimT.b.n };
      if (dimT.t >= .5) dims.n = dimT.b.n;
      build(); if (dimT.t >= 1) { dimT = null; return 'settled'; }
    }
    function explode(ex) { exY = .28 * ex; applyFold(); chairsG.visible = ex < .05; }
    const totalLen = () => (S.layout === 'row' ? dims.L * dims.n : dims.L);
    return {
      build, update, tick, explode, dimsGroup: G.dims,
      hero: { get th() { return retOn() && S.ret === 'right' ? -.7 : .7; }, ph: 1.12 },
      fitSpan: () => Math.max(ext.x, ext.z * 1.4, 1.2),
      clampBox: () => ({ lx: ext.x / 2 + .4, lz: ext.z / 2 + .4 }),
      views: { ret: fitR => ({ th: S.ret === 'right' ? -.95 : .95, ph: 1.2, r: fitR() * .92, tx: 0, ty: .38, tz: 0 }) },
      focusView: k => k === 'ret' && retOn() ? 'ret' : 'hero',
      hotspots: [['frame', 'שלד'], ['top', 'פלטה']],
      anchors: () => anch,
      hotPts: () => hotPts, hotOffset: (k, ex) => k === 'top' ? .28 * ex : 0,
      dimLabels: () => dimLabels,
      snapLine: () => `${Math.round(totalLen() * 100)}×${S.d}×75 ס״מ · ${(F().he || '')}`
    };
  }
};
