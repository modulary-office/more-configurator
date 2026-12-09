/* Family: cabinet – everything built as a box with fronts:
   tall / low / sliding cabinets, open shelving, cubbies, drawer pedestals and carts, file cabinets, sideboards,
   reception counters (model.kind = "counter") and kitchenettes (model.kind = "kitchen").
   Sizes and options come from products/<id>.json; this file turns them into geometry.

   State keys used (all optional, a product offers only what it needs):
   w h d (cm) · front (variant) · body / face (decor ids) · ral (epoxy colour) · handle · base · back · side28 ·
   shelves · lock · glass · drawers · upper · finish · shape · w2 · style · rails · softclose */
import { easeBox } from '../engine/geo.js';
import { genTop, topTexture, thumbTop } from '../engine/textures.js';
import { makeChair, chairTone } from '../engine/chair.js';
import { makeSign, dropSign, sample, whenBrand } from '../engine/logoart.js';


const FALLBACK = { id: '', he: '', hex: '#999999', base: '#d8d2c8', kind: 'solid' };
const byId = (arr, id) => (arr || []).find(x => x.id === id) || (arr || [])[0] || FALLBACK;
const allControls = product => product.sections.flatMap(s => s.controls);
const optLabel = (product, k, v) => { const c = allControls(product).find(c => c.key === k); const o = c && (c.options || []).find(o => o.v === v); return o ? (o.label ?? String(o.v)) : String(v); };

/* ---------- front layouts → columns of cells ---------- */
/* returns [{ w: metres, cells: [{ k, h: metres, hinge }] }]; heights are inside the carcass */
function layout(tpl, W, Hin) {
  const col = (w, cells) => ({ w, cells });
  const doorsAcross = n => Array.from({ length: n }, (_, i) => i);
  const nDoors = Math.max(1, Math.round(W / (tpl.doorW || .42)));
  switch (tpl.t) {
    case 'doors': {
      const rows = tpl.rows || 1, cols = tpl.cols || nDoors;
      const hs = rows === 1 ? [Hin] : tpl.split ? [Hin * tpl.split, Hin * (1 - tpl.split)] : Array(rows).fill(Hin / rows);
      return doorsAcross(cols).map(i => col(W / cols, hs.map(h => ({ k: 'door', h, hinge: i % 2 ? 'r' : 'l' }))));
    }
    case 'door': return [col(W, [{ k: 'door', h: Hin, hinge: 'l' }])];
    case 'drawers': {
      const n = tpl.n || 4, cells = [];
      if (tpl.pencil) { const p = .07; cells.push(...Array(n - 1).fill(0).map(() => ({ k: 'drawer', h: (Hin - p) / (n - 1) })), { k: 'drawer', h: p }); }
      else cells.push(...Array(n).fill(0).map(() => ({ k: 'drawer', h: Hin / n })));
      return [col(W, cells)];
    }
    case 'files': { const n = Math.max(1, Math.round(Hin / .34)); return [col(W, Array(n).fill(0).map(() => ({ k: 'drawer', h: Hin / n, big: 1 })))]; }
    case 'drawerDoor': return [col(W, [{ k: 'door', h: Hin - .14, hinge: 'l' }, { k: 'drawer', h: .14 }])];
    case 'open': {
      const n = Math.max(1, Math.round(Hin / .36)); const cols = Math.max(1, Math.round(W / .9));
      return Array(cols).fill(0).map(() => col(W / cols, Array(n).fill(0).map(() => ({ k: 'open', h: Hin / n }))));
    }
    case 'openDoors': {
      const dh = Math.min(Hin * .6, (tpl.doorH || 80) / 100), rest = Hin - dh;
      const glassH = tpl.glassH ? Math.min(rest, tpl.glassH / 100) : 0;
      return doorsAcross(Math.max(1, Math.round(W / .42))).map((i, _, arr) => col(W / arr.length, [
        { k: 'door', h: dh, hinge: i % 2 ? 'r' : 'l' },
        ...(glassH ? [{ k: 'glass', h: glassH, hinge: i % 2 ? 'r' : 'l' }] : []),
        ...Array(Math.max(1, Math.round((rest - glassH) / .36))).fill(0).map((_, __, a) => ({ k: 'open', h: (rest - glassH) / a.length }))
      ]));
    }
    case 'sliding': {
      const rows = tpl.rows || 1;
      return [col(W, Array(rows).fill(0).map(() => ({ k: 'slide', h: Hin / rows })))];
    }
    case 'cubes': {
      const cols = Math.max(1, Math.round(W / .42)), rows = Math.max(1, Math.round(Hin / .4));
      return Array(cols).fill(0).map(() => col(W / cols, Array(rows).fill(0).map(() => ({ k: 'open', h: Hin / rows, cube: 1 }))));
    }
    case 'custom': {
      /* the made-to-measure cabinet: every column has its own width (cm) and its own content. A door is never wider than 60 cm and an open
         shelf never spans more than 95 cm without a support, so a wide column is divided. Cells are listed from the bottom up. */
      const tot = tpl.cols.reduce((a, c) => a + c.w, 0) || 1, low = Hin < 1.05;
      const shelves = h => { const n = Math.max(1, Math.round(h / .36)); return Array(n).fill(0).map(() => ({ k: 'open', h: h / n })); };
      const drawers = h => { const n = Math.max(2, Math.min(4, Math.round(h / .22))); return Array(n).fill(0).map(() => ({ k: 'drawer', h: h / n })); };
      return tpl.cols.flatMap(c => {
        const w = W * c.w / tot, nd = Math.max(1, Math.ceil(c.w / 60 - 1e-6), Math.round(c.w / 42)), ns = Math.max(1, Math.ceil(c.w / 95 - 1e-6));
        const split = (n, f) => Array.from({ length: n }, (_, i) => col(w / n, f(i % 2 ? 'r' : 'l')));
        const dh = low ? Hin * .55 : Math.min(.8, Hin * .45), dr = low ? Hin : Math.min(.72, Hin * .4), nicheH = .4;
        switch (c.k) {
          case 'open': return split(ns, () => shelves(Hin));
          case 'drawers': return split(Math.max(1, Math.ceil(c.w / 90 - 1e-6)), hg => low ? drawers(Hin) : [...drawers(dr), { k: 'door', h: Hin - dr, hinge: hg }]);
          case 'doorsOpen': return split(nd, hg => [{ k: 'door', h: dh, hinge: hg }, ...shelves(Hin - dh)]);
          case 'glass': return split(nd, hg => [{ k: 'door', h: dh, hinge: hg }, { k: 'glass', h: Hin - dh, hinge: hg }]);
          case 'niche': return split(nd, hg => low ? [{ k: 'door', h: Hin - .3, hinge: hg }, { k: 'open', h: .3 }] : [{ k: 'door', h: dh, hinge: hg }, { k: 'open', h: nicheH }, { k: 'door', h: Hin - dh - nicheH, hinge: hg }]);
          case 'mix': return split(Math.max(1, Math.ceil(c.w / 60 - 1e-6)), hg => low ? [...drawers(Hin - .3), { k: 'open', h: .3 }] : [...drawers(dr), { k: 'open', h: nicheH }, { k: 'door', h: Hin - dr - nicheH, hinge: hg }]);
          default: return split(nd, hg => [{ k: 'door', h: Hin, hinge: hg }]);
        }
      });
    }
    case 'cols': {
      /* explicit segments with relative widths: { k: door|doors|drawers|open|slide|cpu, w, n } */
      const tot = tpl.cols.reduce((s, c) => s + (c.w || 1), 0);
      return tpl.cols.flatMap(c => {
        const w = W * (c.w || 1) / tot;
        if (c.k === 'drawers') return [col(w, Array(c.n || 3).fill(0).map(() => ({ k: 'drawer', h: Hin / (c.n || 3) })))];
        if (c.k === 'doors') { const n = Math.max(1, Math.round(w / .42)); return Array(n).fill(0).map((_, i) => col(w / n, [{ k: 'door', h: Hin, hinge: i % 2 ? 'r' : 'l' }])); }
        if (c.k === 'door') return [col(w, [{ k: 'door', h: Hin, hinge: c.hinge || 'l' }])];
        if (c.k === 'slide') return [col(w, [{ k: 'slide', h: Hin }])];
        if (c.k === 'cpu') return [col(w, [{ k: 'open', h: Hin }])];
        if (c.k === 'open') { const n = c.n || Math.max(1, Math.round(Hin / .3)); return [col(w, Array(n).fill(0).map(() => ({ k: 'open', h: Hin / n })))]; }
        if (c.k === 'cubby') { const n = c.n || 2; return [col(w, Array(n).fill(0).map(() => ({ k: 'open', h: Hin / n, cube: 1 })))]; }
        return [col(w, [{ k: 'door', h: Hin }])];
      });
    }
  }
  return [col(W, [{ k: 'door', h: Hin }])];
}

/* the template for the current state (glass doors, sliding rows by height) */
/* the made-to-measure cabinet keeps its columns in the state: n, w1…w6 (cm), c1…c6 (content). Its total width is their sum */
const customCols = S => Array.from({ length: Math.max(1, Math.min(6, +S.n || 1)) }, (_, i) => ({ w: Math.max(20, Math.min(120, +S['w' + (i + 1)] || 60)), k: S['c' + (i + 1)] || 'doors' }));
const bindWidth = (M, S) => { if (!M.custom || Object.getOwnPropertyDescriptor(S, 'w')?.get) return; Object.defineProperty(S, 'w', { get: () => customCols(S).reduce((a, c) => a + c.w, 0), set() {}, enumerable: true, configurable: true }); };
function resolveTpl(M, S) {
  if (M.custom) return { t: 'custom', cols: customCols(S) };
  const tpl = { ...((M.fronts || {})[S.front] || M.front || { t: 'doors' }) };
  if (tpl.t === 'openDoors' && S.glass && S.glass !== 'none') tpl.glassH = tpl.glassH || 120;
  if (tpl.t === 'sliding' && tpl.rows === 'auto') tpl.rows = (S.h || 90) > 160 ? 2 : 1;
  return tpl;
}
const isCorner = S => (S.look || 'berlin') === 'berlin' && (S.style === 'alucorner' || S.shape === 'corner');

const count = (cols, k) => cols.reduce((s, c) => s + c.cells.filter(x => x.k === k).length, 0);

/* upper flap cabinet: its own length (whole run, or shorter – from 80 cm), split into equal flaps of up to 120 cm */
export const upperLen = (w, uw) => uw ? Math.min(w, Math.max(80, uw)) : w;
export const upperCount = (w, uw) => Math.max(1, Math.ceil(upperLen(w, uw) / 120 - 1e-6));

export const cabinet = {
  /* ---------- numbers, texts, code ---------- */
  ui(product, cat, S) {
    const M = product.model || {}; bindWidth(M, S);
    const kind = M.kind || 'cabinet';
    const DEC = (cat.decors && cat.decors.items) || [], RAL = (cat.ral && cat.ral.items) || [], STN = (cat.stone && cat.stone.items) || [];
    const tpl = () => resolveTpl(M, S);
    const VK = M.variantKey || 'front';
    const W = () => S.w / 100, H = () => (S.h || M.h || 75) / 100, D = () => (S.d || M.d || 40) / 100;
    const cols = () => kind === 'cabinet' ? layout(tpl(), W(), H()) : [];
    const has = k => allControls(product).some(c => c.key === k);
    const kitchenMods = () => Math.max(1, Math.round(S.w / 60));
    /* upper flap cabinets: the run is divided evenly into units close to the chosen width */
    const upperMods = () => upperCount(S.w, S.uw);
    return {
      metrics: () => {
        const c = cols(), doors = count(c, 'door') + count(c, 'glass'), drawers = count(c, 'drawer') + (S.drawers || 0) + (kind === 'kitchen' ? Math.ceil(kitchenMods() / 3) * 3 : 0);
        return {
          w: S.w, h: S.h || M.h || 0, d: S.d || M.d || 0, lengthM: S.w / 100, areaM2: S.w * (S.d || M.d || 40) / 1e4,
          doors, doorPairs: Math.ceil(doors / 2), slideDoors: count(c, 'slide') * 2, drawers, glassPairs: Math.ceil(count(c, 'glass') / 2),
          per80: Math.max(1, Math.ceil(S.w / 80)), per120: Math.max(1, Math.ceil(S.w / 120)), modules: kitchenMods(), upperUnits: S.upper ? upperMods() : 0, upperLengthM: S.upper ? upperLen(S.w, S.uw) / 100 : 0,
          wing: isCorner(S) ? (S.w2 || 0) : 0, run: S.w + (isCorner(S) ? (S.w2 || 0) : 0)
        };
      },
      outputs: () => ({
        dimtag: (kind === 'counter' && isCorner(S)
          ? `${S.w} × ${S.w2} × ${Math.round(H() * 100)} ס״מ`
          : `${S.w} × ${Math.round(D() * 100)} × ${Math.round((kind === 'kitchen' ? (S.upper ? 2.15 : .9) : H()) * 100)} ס״מ`) + `<small>${kind === 'counter' && S.look && S.look !== 'berlin' ? optLabel(product, 'look', S.look) : S[VK] !== undefined ? optLabel(product, VK, S[VK]) : product.name}</small>`,
        summary: `${S.w}×${Math.round(D() * 100)}×${Math.round(H() * 100)} ס״מ`,
        ...(M.custom ? { n: String(S.n), 'n-lbl': `· רוחב כולל ${S.w} ס״מ` } : {})
      }),
      sectionValue: k => {
        const sec = product.sections.find(s => s.id === k); if (!sec) return;
        if (k === 'size') return `${S.w}×${Math.round(D() * 100)}×${Math.round(H() * 100)}`;
        if (M.custom && /^col\d$/.test(k)) { const i = k.slice(3); return `${S['w' + i]} ס״מ · ${optLabel(product, 'c' + i, S['c' + i])}`; }
        const sw = sec.controls.find(c => c.type === 'swatch' && c.catalog === 'decors');
        if (sw) { const t = byId(DEC, S[sw.key]); return `<i style="background-image:url(${thumbTop(t)})"></i>${t.he}`; }
        const seg = sec.controls.find(c => c.type === 'seg');
        if (seg) return optLabel(product, seg.key, S[seg.key]);
        const togs = sec.controls.filter(c => c.type === 'toggle' && S[c.key]).map(c => c.title);
        return togs.join(' · ') || 'ללא';
      },
      toast: k => {
        const c = allControls(product).find(c => c.key === k);
        if (!c) return [''];
        if (c.type === 'swatch') { const it = byId(c.catalog === 'ral' ? RAL : c.catalog === 'stone' ? STN : DEC, S[k]); return [`${c.label}: ${c.catalog === 'ral' ? 'RAL ' + it.id + ' ' : ''}${it.he}`, c.catalog === 'decors' ? `background-image:url(${thumbTop(it)})` : `background:${it.hex}`]; }
        if (k === 'uw') { const n = upperMods(), u = upperLen(S.w, S.uw); return [`ארון עליון ${u} ס״מ · ${n === 1 ? 'קלפה אחת' : n + ' קלפות'}`]; }
        if (c.type === 'toggle') return [`${S[k] ? 'נוסף' : 'הוסר'}: ${c.title}`];
        if (c.type === 'stepper') return [`${c.label}: ${S[k]}`];
        if (['w', 'h', 'd', 'w2'].includes(k)) return [`${S.w} × ${Math.round(D() * 100)} × ${Math.round(H() * 100)} ס״מ`];
        return [`${c.label}: ${optLabel(product, k, S[k])}`];
      },
      code: () => [product.codePrefix || 'MC', `${S.w}x${Math.round(D() * 100)}x${Math.round(H() * 100)}`, S.front, isCorner(S) ? 'L' + S.w2 : '', S.style, S.finish, S.body && String(S.body).toUpperCase(), S.face && S.face !== S.body ? String(S.face).toUpperCase() : '', S.finish === 'epoxy' && S.ral ? 'R' + S.ral : '', S.handle && S.handle !== 'none' ? S.handle.toUpperCase().slice(0, 3) : '', S.base && S.base !== (product.defaults || {}).base ? S.base.toUpperCase().slice(0, 3) : '', S.glass && S.glass !== 'none' ? 'G' + S.glass[0].toUpperCase() : '', S.lock ? 'LK' : '', S.back ? 'BK' : '', S.side28 ? 'S28' : '', S.shelves ? 'SH' + S.shelves : '', S.drawers ? 'DR' + S.drawers : '', S.upper ? 'UP' + (upperLen(S.w, S.uw) < S.w ? upperLen(S.w, S.uw) + (S.upos || 'center')[0].toUpperCase() : '') : '', S.stone ? 'ST' + (S.stoneColor || '') : '', S.sink ? 'SK' : '', S.faucet ? 'FC' : '', S.softclose ? 'SC' : '', S.rails === 'alu' ? 'ALR' : '', S.thick ? 'T' + S.thick : ''].filter(Boolean).join('-').replace(/[^A-Za-z0-9-]/g, ''),
      summary: () => {
        const out = [`מידות ${S.w}×${Math.round(D() * 100)}×${Math.round(H() * 100)} ס״מ`];
        allControls(product).forEach(c => {
          if (['w', 'h', 'd', 'chairs'].includes(c.key)) return;
          if (c.showWhen && !Object.entries(c.showWhen).every(([k, v]) => Array.isArray(v) ? v.includes(S[k]) : S[k] === v)) return;
          if (c.key === 'uw') { const n = upperMods(), u = upperLen(S.w, S.uw); out.push(`ארון עליון: אורך ${u} ס״מ, ${n === 1 ? 'קלפה אחת' : n + ' קלפות ברוחב ' + Math.round(u / n * 10) / 10 + ' ס״מ'}`); return; }
          if (c.key === 'upos' && upperLen(S.w, S.uw) >= S.w) return;
          if (c.type === 'seg') out.push(`${c.label}: ${c.key === 'w2' ? S.w2 + ' ס״מ' : optLabel(product, c.key, S[c.key])}`);
          if (c.type === 'swatch') { const it = byId(c.catalog === 'ral' ? RAL : c.catalog === 'stone' ? STN : DEC, S[c.key]); out.push(`${c.label}: ${c.catalog === 'ral' ? 'RAL ' + it.id + ' ' : ''}${it.he}`); }
          if (c.type === 'toggle' && S[c.key]) out.push(c.title);
          if (c.type === 'upload') out.push(S[c.key] ? `קובץ הלוגו: ${String(S[c.key]).split('|')[0]} (נשלח בוואטסאפ)` : 'קובץ הלוגו טרם הועלה');
          if (c.type === 'stepper' && S[c.key]) out.push(`${c.label}: ${S[c.key]}`);
        });
        return out;
      }
    };
  },

  /* ---------- 3D ---------- */
  create({ THREE, scene, maxAniso, ao, S, product, cat, tweenColor, showDims }) {
    const M = product.model || {}; bindWidth(M, S);
    const kind = M.kind || 'cabinet';
    const DEC = (cat.decors && cat.decors.items) || [], RAL = (cat.ral && cat.ral.items) || [], STN = (cat.stone && cat.stone.items) || [];

    /* materials */
    const decMats = {};
    function decMat(id) {
      if (decMats[id]) return decMats[id];
      const def = byId(DEC, id), tex = topTexture(THREE, def, 1024);
      /* mirrored repeat: the swatch photo tiles without a visible seam, so the grain can be drawn at a believable size */
      tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; tex.anisotropy = maxAniso;
      const span = def.kind === 'wood' ? .62 : 1.1; tex.repeat.set(1 / span, 1 / span);
      return decMats[id] = new THREE.MeshStandardMaterial({ map: tex, roughness: def.kind === 'marble' ? .3 : def.kind === 'wood' ? .62 : .5, envMapIntensity: .7 });
    }
    const epoxyMat = new THREE.MeshStandardMaterial({ color: byId(RAL, S.ral).hex, roughness: .35, metalness: .05, envMapIntensity: .9 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: .3, metalness: .9 }), metalNickel = metal;
    const handleBlack = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: .42, metalness: .6, envMapIntensity: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: .55 });
    const steelBlack = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: .42, metalness: .55 });   /* powder-coated tube */
    const stoneMats = {};
    const stoneMat = () => {
      const it = byId(STN, S.stoneColor) || { id: 'x', hex: '#e8e6e1', speck: '#d8d5cf', grain: 1 };
      if (stoneMats[it.id]) return stoneMats[it.id];
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = it.hex; g.fillRect(0, 0, 256, 256); g.fillStyle = it.speck;
      let sd = 7 + it.id.length * 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const gr = it.grain || 1; for (let i = 0; i < 2600 / gr; i++) { g.globalAlpha = .35 + rnd() * .5; const r = (.4 + rnd() * .9) * gr; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r, 0, 6.3); g.fill(); }
      const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 1.2); if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      return stoneMats[it.id] = new THREE.MeshStandardMaterial({ map: tex, roughness: .22, metalness: .02, envMapIntensity: .9 });
    };
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x151516, roughness: .5, metalness: .35 });
    const sinkIn = new THREE.MeshStandardMaterial({ color: 0x6f7376, roughness: .45, metalness: .85 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x232325, roughness: .8 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdfe8e6, roughness: .05, metalness: 0, transparent: true, opacity: .28, envMapIntensity: 1.2, depthWrite: false });
    const glassTempered = glassMat.clone(); glassTempered.color.set(0xd2e2df); glassTempered.opacity = .34;
    const interiorShade = new THREE.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: .12, depthWrite: false });

    const bodyMat = () => decMat(S.body || DEC[0]?.id);
    const faceMat = () => {
      if (S.finish === 'epoxy') return epoxyMat;
      return decMat(S.face && S.face !== 'same' ? S.face : (S.body || DEC[0]?.id));
    };

    /* helpers */
    const sh = m => { m.castShadow = m.receiveShadow = true; return m; };
    /* a board whose texture is scaled to its real size, grain along its longest face direction */
    function board(w, h, d, mat, x, y, z) {
      const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
      const U = [d, d, w, w, w, w], V = [h, h, d, d, h, h];
      /* vertical faces: grain runs up the board (like real door and side panels); horizontal faces: along the width */
      /* grain: upright boards (doors, sides) run it along their height, the way boards are cut from a sheet; a front much wider
         than tall (drawer, flap, plinth) and every horizontal board run it along the length */
      for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4), u = uv.getX(i) * U[f], v = uv.getY(i) * V[f]; if (f === 2 || f === 3 || U[f] > 2 * V[f]) uv.setXY(i, v, u); else uv.setXY(i, u, v); }
      const m = sh(new THREE.Mesh(easeBox(g), mat)); m.position.set(x, y, z); return m;
    }
    /* shadow gap: a near-black strip just behind a front, a little larger than it. Real doors stand 2 mm off the carcass with
       3–4 mm between them; the dark line is what lets the eye read each door and the side panel as separate boards. */
    const revealMat = new THREE.MeshStandardMaterial({ color: 0x0e0d0c, roughness: 1, envMapIntensity: 0 });
    const reveal = (w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .0008), revealMat); m.position.set(x, y, z); m.receiveShadow = true; return m; };
    /* the groove between two neighbouring fronts: dark from any angle, stopping 1.5 mm short of the face */
    const groove = (w, h, d, x, y, zFace) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), revealMat); m.position.set(x, y, zFace - .0015 - d / 2); return m; };
    const cyl = (r, h, mat, x, y, z, seg = 16) => { const m = sh(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat)); m.position.set(x, y, z); return m; };

    const G = { body: new THREE.Group(), fronts: new THREE.Group(), base: new THREE.Group(), top: new THREE.Group(), dims: new THREE.Group() };
    Object.values(G).forEach(g => scene.add(g));
    const chairsG = new THREE.Group(); chairsG.userData.aux = true; scene.add(chairsG);   /* chairs for scale only */
    /* a lit logo on the counter's front: the customer's own logo (or the site's, until one is uploaded), built as the printed sign is.
       It lives in a group of its own and is rebuilt only when the picture or its options change, not on every frame of a size change */
    const logoHost = new THREE.Group(); scene.add(logoHost); let logoKey = '';
    const upFile = k => (typeof window !== 'undefined' && window.__mrcfgFiles && window.__mrcfgFiles[k]) || null;
    function placeLogo() {
      const drop = () => { while (logoHost.children.length) { const o = logoHost.children[0]; logoHost.remove(o); dropSign(o); } logoKey = ''; };
      if (kind !== 'counter' || !S.logo) { drop(); return; }
      const own = upFile('logofile'), img = own || sample(), key = [own ? S.logofile : 'brand:' + (img.src || 'wait'), S.logotone, S.logobg].join('|');
      if (key !== logoKey) { drop(); logoHost.add(makeSign(THREE, img, { shape: 'outline', relief: .0008, long: .7, maxH: .36, depth: .03, side: 0x151517, face: '#f4f3f0', lit: true,
        tone: S.logotone === 'cool' ? 0xf0f6ff : 0xfff0d8, bg: own ? (S.logobg || 'auto') : 'keep' })); logoKey = key; }
      const g = logoHost.children[0], u = g.userData, { W, H, D, W2 } = dims, corner = isCorner(S) && W2 > .3, Hp = S.rider !== false ? H - .028 : H;
      const st = S.style === 'alucorner' ? 'alu' : (S.style || 'plain'), k = Math.min(1, W * .55 / u.w, Hp * .4 / u.h);
      if (logoSpot) { const k2 = Math.min(1, logoSpot.w / u.w, H * .3 / u.h); g.scale.setScalar(k2); g.position.set(logoSpot.x, logoSpot.y - u.h * k2 / 2, logoSpot.z + (S.look === 'milano' ? .006 : S.look === 'vienna' ? .024 : 0) + u.d * k2 / 2); return; }
      g.scale.setScalar(k); g.position.set(0, Hp * .52 - u.h * k / 2, D / 2 + (st === 'strips' ? .028 : st === 'alu' ? .006 : 0) + u.d * k / 2 + .001 + (corner ? W2 / 2 : 0));
    }
    whenBrand(() => { if (S.logo && !upFile('logofile')) build(); });
    let hotPts = {}, dimLabels = [], dims = null, dimT = null;
    const target = () => ({ W: S.w / 100, H: (S.h || M.h || 75) / 100, D: (S.d || M.d || 40) / 100, W2: (S.w2 || 0) / 100 });
    dims = target();

    function clearGroup(g) { for (let i = g.children.length - 1; i >= 0; i--) { const o = g.children[i]; g.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); }); } }

    /* ---- handles ---- */
    function handle(group, kindCell, x, y, z, fw, fh, hinge, low) {   /* low: a door that starts above chest height is opened from its bottom edge, so its handle sits there */
      const up = low ? -1 : 1;
      const hs = S.handle || M.handle || 'none', metal = S.hcolor === 'nickel' ? metalNickel : handleBlack;
      if (S.finish === 'epoxy' || hs === 'integral') {
        /* integral aluminium grip profile along the top edge */
        const len = kindCell === 'drawer' ? fw * .86 : Math.min(.2, fw * .5);
        const px = kindCell === 'drawer' ? x : x + (hinge === 'r' ? -1 : 1) * (fw / 2 - len / 2 - .03);
        group.add(board(len, .014, .022, metal, px, y + up * (fh / 2 - .007), z + .004));
      } else if (hs === 'bar') {
        if (kindCell === 'drawer') { group.add(board(Math.min(.16, fw * .5), .012, .012, metal, x, y + fh * .22, z + .026)); [-1, 1].forEach(s => group.add(board(.01, .01, .02, metal, x + s * Math.min(.16, fw * .5) / 2.4, y + fh * .22, z + .016))); }
        else { const hx = x + (hinge === 'r' ? -1 : 1) * (fw / 2 - .05), hy = y + up * Math.min(fh / 2 - .12, .3); group.add(board(.012, Math.min(.18, fh * .4), .012, metal, hx, hy, z + .026)); [-1, 1].forEach(s => group.add(board(.01, .01, .02, metal, hx, hy + s * Math.min(.18, fh * .4) / 2.4, z + .016))); }
      } else if (hs === 'cnc') {
        const g = new THREE.Mesh(new THREE.CircleGeometry(.022, 24), dark); g.scale.set(1.8, 1, 1);
        g.position.set(kindCell === 'drawer' ? x : x + (hinge === 'r' ? -1 : 1) * (fw / 2 - .06), y + up * (fh / 2 - .05), z + .0095); group.add(g);
      }
      if (S.lock && (kindCell === 'door' || kindCell === 'drawer')) {
        const lk = cyl(.008, .01, metal, x + (kindCell === 'drawer' ? fw * .3 : (hinge === 'r' ? -1 : 1) * (fw / 2 - .05)), y + fh / 2 - .04, z + .013, 14);
        lk.rotation.x = Math.PI / 2; group.add(lk);
      }
    }

    /* ---- base: plinth / legs / wheels ---- */
    function buildBase(W, D, len = W, depth = D, ox = 0, oz = 0) {
      const b = S.base || M.base || 'plinth';
      /* plinth: 6 cm, set back a little, always in the body shade */
      if (b === 'plinth') { G.base.add(board(len - .05, .06, depth - .07, bodyMat(), ox, .03, oz - .02)); return .06; }
      /* metal plinth: a frame of 20×20 mm steel tube that shows all round, on short legs of the same tube at the sides – 6 cm in all */
      if (b === 'metal') {
        const p = .02, hb = .06, L = len - .01, Dp = depth - .01, y = hb - p / 2;
        G.base.add(board(L, p, p, steelBlack, ox, y, oz + Dp / 2 - p / 2), board(L, p, p, steelBlack, ox, y, oz - Dp / 2 + p / 2));
        G.base.add(board(p, p, Dp - 2 * p, steelBlack, ox - L / 2 + p / 2, y, oz), board(p, p, Dp - 2 * p, steelBlack, ox + L / 2 - p / 2, y, oz));
        [-1, 1].forEach(sx => [-1, 1].forEach(sz => G.base.add(board(p, hb - p, p, steelBlack, ox + sx * (L / 2 - p / 2), (hb - p) / 2, oz + sz * (Dp / 2 - p / 2)))));
        if (L > 1.25) [-1, 1].forEach(sz => G.base.add(board(p, hb - p, p, steelBlack, ox, (hb - p) / 2, oz + sz * (Dp / 2 - p / 2))));   /* a middle pair under long runs */
        return hb;
      }
      if (b === 'legs') {
        const lh = .1; [-1, 1].forEach(sx => [-1, 1].forEach(sz => { G.base.add(cyl(.018, lh, metal, ox + sx * (len / 2 - .05), lh / 2, oz + sz * (depth / 2 - .05))); }));
        return lh;
      }
      if (b === 'wheels') {
        const wh = .055; [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
          const x = ox + sx * (len / 2 - .05), z = oz + sz * (depth / 2 - .06);
          G.base.add(board(.04, .01, .04, metal, x, wh - .005, z));
          const wheel = cyl(.022, .02, rubber, x, .022, z + .01, 18); wheel.rotation.z = Math.PI / 2; G.base.add(wheel);
        }));
        return wh;
      }
      return 0;
    }

    /* ---- carcass + fronts ---- */
    function buildBox(W, H, D, tpl, ox = 0, oz = 0, opts = {}) {
      const t = (S.thick || 17) / 1000, ts = S.side28 ? .028 : t, bm = bodyMat(), fm = faceMat();
      const bh = opts.noBase ? 0 : buildBase(W, D, W, D, ox, oz);
      const y0 = opts.y0 ?? bh;
      const Hc = H - y0;
      /* sides, top, bottom, back */
      [-1, 1].forEach(s => G.body.add(board(ts, Hc, D, bm, ox + s * (W / 2 - ts / 2), y0 + Hc / 2, oz)));
      if (!opts.noTop) G.body.add(board(W - 2 * ts, t, D, bm, ox, H - t / 2, oz));
      G.body.add(board(W - 2 * ts, t, D, bm, ox, y0 + t / 2, oz));
      G.body.add(board(W - 2 * ts, Hc - 2 * t, S.back ? t : .004, bm, ox, y0 + Hc / 2, oz - D / 2 + (S.back ? t / 2 : .002)));
      const Win = W - 2 * ts, Hin = Hc - 2 * t, zf = oz + D / 2;
      const cols = layout(tpl, Win, Hin);
      let x = ox - Win / 2;
      cols.forEach((c, ci) => {
        const cx = x + c.w / 2;
        if (ci > 0) G.body.add(board(t, Hin, D - .02, bm, x, y0 + t + Hin / 2, oz - .01));
        let y = y0 + t;
        c.cells.forEach((cell, ri) => {
          const cy = y + cell.h / 2, gap = .002, air = .0025;
          if (ri > 0 && (cell.k === 'open' || c.cells[ri - 1].k === 'open' || cell.k === 'glass' || c.cells[ri - 1].k === 'glass' || cell.cube)) G.body.add(board(c.w - (ci > 0 ? t / 2 : 0), t, D - .02, bm, cx, y, oz - .01));
          if (cell.k === 'door' || cell.k === 'drawer') {
            /* each front covers its own bay and stops 2 mm short of the bay line, so neighbours never overlap and a 4 mm joint shows */
            const fw = c.w + (ci === 0 ? ts : 0) + (ci === cols.length - 1 ? ts : 0) - 2 * gap;
            const fwx = cx + (ci === 0 ? -ts / 2 : 0) + (ci === cols.length - 1 ? ts / 2 : 0) + (ci === 0 && ci === cols.length - 1 ? 0 : 0);
            const fh = cell.h + (ri === 0 ? t : 0) + (ri === c.cells.length - 1 ? t : 0) - 2 * gap;
            const fy = cy + (ri === 0 ? -t / 2 : 0) + (ri === c.cells.length - 1 ? t / 2 : 0);
            const panelW = cols.length === 1 ? W - 2 * gap : fw, panelX = cols.length === 1 ? ox : fwx;
            const p = board(panelW, fh, .018, fm, panelX, fy, zf + air + .009); p.userData.front = 1; G.fronts.add(p);
            G.body.add(reveal(panelW + 2 * gap - .0006, fh + 2 * gap - .0006, panelX, fy, zf + .0006));
            const zFace = zf + air + .018, nx = c.cells[ri + 1];
            if (cols.length > 1 && ci < cols.length - 1) G.fronts.add(groove(2 * gap, fh + 2 * gap, air + .014, panelX + panelW / 2 + gap, fy, zFace));
            if (nx && (nx.k === 'door' || nx.k === 'drawer')) G.fronts.add(groove(panelW, 2 * gap, air + .014, panelX, fy + fh / 2 + gap, zFace));
            handle(G.fronts, cell.k, panelX, fy, zf + air + .009, panelW, fh, cell.hinge, cell.k === 'door' && fy - fh / 2 > .95);
          } else if (cell.k === 'glass') {
            const fh = cell.h - .004, fw = c.w - .004;
            const gm = S.glass === 'tempered' ? glassTempered : glassMat;
            const p = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, .006), gm); p.position.set(cx, cy, zf + .006); p.renderOrder = 3; G.fronts.add(p);
            G.fronts.add(board(.012, Math.min(.16, fh * .3), .012, metal, cx + (cell.hinge === 'r' ? -1 : 1) * (fw / 2 - .04), cy, zf + .016));
            /* shelves behind the glass */
            const ns = Math.max(1, Math.round(cell.h / .36));
            for (let i = 1; i < ns; i++) G.body.add(board(c.w - .002, t, D - .03, bm, cx, y + i * cell.h / ns, oz - .015));
            const sh3 = board(c.w - .002, cell.h - .002, .002, interiorShade, cx, cy, oz - D / 2 + .012); sh3.castShadow = false; G.body.add(sh3);
          } else if (cell.k === 'slide') {
            const n = Math.max(2, Math.round(c.w / .6)), pw = c.w / n + .03;
            for (let i = 0; i < n; i++) {
              const px = cx - c.w / 2 + pw / 2 + i * (c.w - pw) / (n - 1);
              const pz = zf - .02 + (i % 2 ? .021 : 0);
              const p = board(pw, cell.h - .006, .016, fm, px, cy, pz); p.userData.front = 1; G.fronts.add(p);
              G.fronts.add(board(.024, .12, .006, dark, p.position.x + (i % 2 ? -1 : 1) * (pw / 2 - .05), cy, pz + .011));
            }
            G.body.add(board(c.w, .012, .045, S.rails === 'alu' ? metal : dark, cx, y + .006, zf - .01));
            G.body.add(board(c.w, .012, .045, S.rails === 'alu' ? metal : dark, cx, y + cell.h - .006, zf - .01));
          } else if (cell.k === 'open') {
            const sh2 = board(c.w - .002, cell.h - .002, .002, interiorShade, cx, cy, oz - D / 2 + .012); sh2.castShadow = false; G.body.add(sh2);
          }
          y += cell.h;
        });
        x += c.w;
      });
      /* extra shelves behind doors are invisible; cubby drawers are visible */
      if (S.drawers && tpl.t === 'cubes') {
        let k = 0; const c0 = cols, rowsN = c0[0].cells.length;
        for (let ci = 0; ci < c0.length && k < S.drawers; ci++) {
          const cw = c0[ci].w, cx = ox - Win / 2 + c0.slice(0, ci).reduce((s, c) => s + c.w, 0) + cw / 2, ch = c0[ci].cells[0].h;
          const p = board(cw - .01, ch - .01, .018, fm, cx, y0 + t + ch / 2, zf + .009); p.userData.front = 1; G.fronts.add(p);
          handle(G.fronts, 'drawer', cx, y0 + t + ch / 2, zf + .009, cw - .01, ch - .01, 'l'); k++;
          void rowsN;
        }
      }
      return { y0, cols };
    }

    /* ---- reception counter ----
       Main run of length W: front panel towards the visitor (+z), two side panels, a work surface at 75 cm that sits
       between the panels, and an optional rider (raised shelf at the top, projecting inwards over the work surface).
       Corner version: a return of length W2 is ADDED behind one end (left or right, seen from the front); the main run
       keeps its full length. Decoration is applied on the outside of the fronts: horizontal aluminium lines, or
       vertical melamine slats 28 × 28 mm with a 30 mm gap. */
    /* ---- counter looks beyond the straight standard ("berlin") --------------------------------------------------------
       milano   – the front corners are rounded and the whole outside carries vertical slats on a dark backing, on a dark plinth
       vienna   – a wide radius and a fine fluted skin all round, on a recessed plinth, usually lit
       brooklyn – a low slatted desk part and a high plain part; the high part's front is cut on a diagonal and overlaps the low one
       chicago  – a plain straight body with a board in a second decor hung on the front, folding over the top as the rider
       boston   – two levels side by side: a low desk part in one decor, a high reception part in the other
       All are drawn from the same two decors as the standard: "body" (fronts and sides) and "face" (tops and accents). */
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffdfa8, emissiveIntensity: 1.7, roughness: .4 });
    let logoSpot = null;
    function buildLook(look) {
      const { W, H, D } = dims, bm = bodyMat(), fm = faceMat(), t = .028, rd = .32, ws = .75, led = S.led !== false;
      const wm = S.work && S.work !== 'same' ? decMat(S.work) : fm, im = S.inner && S.inner !== 'same' ? decMat(S.inner) : dark;   /* work surface; the carcass seen from inside and between the slats */
      const B = (w, h, d, m, x, y, z, g = G.body) => { const o = board(w, h, d, m, x, y, z); g.add(o); return o; };
      /* plan paths: [x, z] from the back-left end, round the front, to the back-right end; the clerk's side is on the right of travel */
      const rounded = (w, d, rl, rr) => { const p = [[-w / 2, -d / 2]], arc = (cx, cz, r, a0, a1) => { for (let i = 0; i <= 14; i++) { const a = a0 + (a1 - a0) * i / 14; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
        if (rl > .01) arc(-w / 2 + rl, d / 2 - rl, rl, Math.PI, Math.PI / 2); else p.push([-w / 2, d / 2]);
        if (rr > .01) arc(w / 2 - rr, d / 2 - rr, rr, Math.PI / 2, 0); else p.push([w / 2, d / 2]);
        p.push([w / 2, -d / 2]); return p; };
      const nrm = (pts, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
      /* a parallel line d inside the path; at a sharp corner the point moves along the mitre, so both sides stay parallel */
      const segN = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
      const inset = (pts, d) => pts.map((q, i) => { const n1 = segN(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]), n2 = segN(pts[Math.min(pts.length - 2, i)], pts[Math.min(pts.length - 1, i + 1)]);
        let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; const k = d / Math.max(.5, mx * n1[0] + mz * n1[1]); return [q[0] + mx * k, q[1] + mz * k]; });
      const slab = (shape, y0, y1, mat, g = G.body) => { const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 4 }); geo.rotateX(-Math.PI / 2); const m = sh(new THREE.Mesh(geo, mat)); m.position.y = y0; g.add(m); return m; };
      const band = (pts, thick, y0, y1, mat, g) => { const inn = inset(pts, thick), s2 = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s2.lineTo(x, -z) : s2.moveTo(x, -z))); for (let i = inn.length - 1; i >= 0; i--) s2.lineTo(inn[i][0], -inn[i][1]); return slab(s2, y0, y1, mat, g); };
      const fill = (pts, y0, y1, mat, g) => { const s2 = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s2.lineTo(x, -z) : s2.moveTo(x, -z))); return slab(s2, y0, y1, mat, g); };
      const walk = (pts, step, f) => { let acc = step / 2; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc <= l) { const k = acc / l, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; f(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, tx, tz); acc += step; } acc -= l; } };
      const glowFloor = (w, d, z) => { if (!led) return; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 30, 128, 128, 126); g.addColorStop(0, 'rgba(255,222,160,.72)'); g.addColorStop(.55, 'rgba(255,226,170,.24)'); g.addColorStop(1, 'rgba(255,226,170,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
        const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.set(0, .004, z); m.userData.glow = true; m.renderOrder = 3; G.base.add(m); };
      const pl = .09;                                                       /* plinth height */
      /* a recessed kick under the front and the two ends only: nothing lies on the floor on the clerk's side */
      const kick = (x0 = -W / 2, x1 = W / 2) => { G.base.add(board(x1 - x0 - .1, pl, .018, dark, (x0 + x1) / 2, pl / 2, D / 2 - .09)); [x0 + .05, x1 - .05].forEach(x => G.base.add(board(.018, pl, D - .14, dark, x, pl / 2, -.03))); };
      let screenAt = [0, -D * .1];                                         /* where a screen stands on the work surface: for scale only, not part of the order */
      if (look === 'milano' || look === 'vienna' || look === 'paris') {
        const fl = look === 'vienna', r0 = Math.min(fl ? .46 : .34, D - .1, W / 2 - .05), rl = S.round === 'right' ? 0 : r0, rr = S.round === 'left' ? 0 : r0;
        const smooth = look === 'paris', out = rounded(W, D, rl, rr), sk = smooth ? 0 : fl ? .012 : .028, wall = inset(out, sk);   /* paris: the same outline with a smooth glued skin, no slats */        /* the carcass sits behind the slats / flutes */
        band(wall, t, pl, H - t, fl || smooth ? bm : im);
        band(inset(out, sk + .03), .02, 0, pl, fl && led ? ledMat : dark, G.base);
        if (led && !fl) band(inset(out, .004), .014, pl - .024, pl - .002, ledMat, G.fronts);                /* the hidden strip: a lit line between the plinth and the slats, all round */
        fill(inset(out, sk + t + .002), ws - t, ws, wm, G.top);                                   /* work surface */
        band(inset(out, -.012), Math.min(rd, r0 - .06), H - t, H, fm, G.top);                                        /* the rider follows the outline */
        const hs = H - t - pl - .012;
        /* slats and flutes stand INSIDE the outline, against the carcass, so they are carried and the rider covers them (owner, v1.81.1: no strips in the air) */
        if (smooth) { /* nothing on the skin */ } else if (fl) { const cg = new THREE.CylinderGeometry(.011, .011, hs, 10); walk(out, .0235, (x, z, tx, tz) => { const m = sh(new THREE.Mesh(cg, bm)); m.position.set(x + tz * .012, pl + .006 + hs / 2, z - tx * .012); G.fronts.add(m); }); }
        else walk(out, .058, (x, z, tx, tz) => { const m = board(.03, hs, .028, bm, x + tz * .014, pl + .006 + hs / 2, z - tx * .014); m.rotation.y = Math.atan2(-tz, tx); G.fronts.add(m); });
        glowFloor(W + 1.1, D + 1.3, .1);
        logoSpot = { x: 0, y: (pl + H) / 2, z: D / 2 + .002, w: W - rl - rr - .2 };
      } else if (look === 'brooklyn') {
        const f0 = D / 2 - .04, xb = W * .1, xt = -W * .1, Hp = H - t, lowH = ws - t - pl;        /* the low front stands 4 cm behind the high one */
        const xd = y => xb + (xt - xb) * (y - pl) / (Hp - pl);                                   /* the diagonal: x at a given height */
        B(xb + W / 2, lowH, t, im, (xb - W / 2) / 2, pl + lowH / 2, f0 - t / 2);                 /* low front and end, behind their slats; they stop under the desk top */
        B(t, lowH, D - .04 - t, im, -W / 2 + t / 2, pl + lowH / 2, -.02 - t / 2);
        const hs = lowH - .008; for (let x = -W / 2 + .03; x < xb - .02; x += .058) G.fronts.add(board(.03, hs, .028, fm, x, pl + .004 + hs / 2, f0 + .014));
        for (let z = -D / 2 + .03; z < f0 - .02; z += .058) G.fronts.add(board(.028, hs, .03, fm, -W / 2 - .014, pl + .004 + hs / 2, z));
        { const xa = -W / 2 - .032, xb2 = W / 2 - .013, za = -D / 2, zb = f0 + .032;               /* one desk top right through, covering its slats by 4 mm (v1.81.1) */
          B(xb2 - xa, t, zb - za, wm, (xa + xb2) / 2, ws - t / 2, (za + zb) / 2, G.top); }
        const poly = (pts, z0, mat) => { const s2 = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s2.lineTo(x, y) : s2.moveTo(x, y))); s2.closePath(); const m = sh(new THREE.Mesh(new THREE.ExtrudeGeometry(s2, { depth: t, bevelEnabled: false }), mat)); m.position.z = z0; G.body.add(m); return m; };
        poly([[xb, pl], [W / 2, pl], [W / 2, Hp], [xt, Hp]], D / 2 - t, bm);                     /* the high front, cut on the diagonal */
        B(t, Hp - pl, D - t, bm, W / 2 - t / 2, pl + (Hp - pl) / 2, -t / 2);
        /* behind the diagonal the high part is left open: the front, the end panel and the rider only */
        B(W / 2 - xt + .012, t, rd + .012, bm, (W / 2 + xt) / 2, H - t / 2, D / 2 - rd / 2, G.top);
        kick();
        if (led) { const len = Math.hypot(xb - xt, Hp - pl), e = sh(new THREE.Mesh(new THREE.BoxGeometry(.012, len, .012), ledMat)); e.position.set((xb + xt) / 2 - .008, (Hp + pl) / 2, D / 2 - t - .004); e.rotation.z = Math.atan2(xb - xt, Hp - pl); G.fronts.add(e);
          G.fronts.add(board(W / 2 - xb, .022, .012, ledMat, (W / 2 + xb) / 2, pl - .013, D / 2 - .008)); G.fronts.add(board(xb + W / 2 - .01, .022, .012, ledMat, (xb - W / 2) / 2 + .005, pl - .013, f0 + .02)); glowFloor(W + .9, 1.5, D / 2 + .25); }
        logoSpot = { x: (xb + W / 2) / 2 + .04, y: pl + (Hp - pl) * .6, z: D / 2 + .001, w: (W / 2 - xb) * .8 }; screenAt = [-W * .22, -D * .12];
      } else if (look === 'chicago' || look === 'london') {
        /* chicago: the board covers about two thirds, set to one side; london: a cassette centred on the counter, 20 cm of the body left bare at each end */
        const Hb = H - t, lon = look === 'london', pw = lon ? Math.max(.5, W - .4) : W * .68, px = lon ? 0 : W / 2 - pw / 2 + .03, p0 = lon ? .14 : .2;
        B(W, Hb - pl, t, bm, 0, pl + (Hb - pl) / 2, D / 2 - t / 2);
        [-1, 1].forEach(q => B(t, Hb - pl, D - t - .001, bm, q * (W / 2 - t / 2), pl + (Hb - pl) / 2, -t / 2));
        B(W - 2 * t - .002, t, D - t - .002, wm, 0, ws - t / 2, -t / 2, G.top);
        B(W + .01, t, rd, bm, 0, Hb - t / 2, D / 2 - rd / 2, G.top); screenAt = [0, -D * .12];
        B(W - 2 * t, Hb - ws - t, t, bm, 0, ws + (Hb - ws - t) / 2, D / 2 - rd + t / 2);
        G.fronts.add(board(pw, H - p0, t, fm, px, p0 + (H - p0) / 2, D / 2 + .012 + t / 2));                 /* the hung board, a hand above the floor */
        G.top.add(board(pw, t, rd + .05, fm, px, H - t / 2, D / 2 + .012 + t - (rd + .05) / 2));          /* and its fold over the top: it lies on the body's own rider, board on board, nothing hangs in the air */
        kick();
        if (led) { G.fronts.add(board(W - .01, .022, .012, ledMat, 0, pl - .013, D / 2 - .008)); glowFloor(W + .9, 1.5, D / 2 + .2); }
        logoSpot = { x: px, y: p0 + (H - p0) * .55, z: D / 2 + .012 + t + .001, w: pw * .7 };
      } else {                                                                                  /* boston */
        const xj = W * .1, Hp = H - t, f0 = D / 2 - .04;
        B(xj + W / 2, ws - t - pl, t, fm, (xj - W / 2) / 2, pl + (ws - t - pl) / 2, f0 - t / 2);
        B(t, ws - t - pl, D - .04 - t, fm, -W / 2 + t / 2, pl + (ws - t - pl) / 2, -.02 - t / 2);
        B(W - t + .02, t, D - .02, wm, -(t + .02) / 2 + .01, ws - t / 2, -.01, G.top); screenAt = [-W * .22, -D * .12];
        B(W / 2 - xj, Hp - pl, t, bm, (W / 2 + xj) / 2, pl + (Hp - pl) / 2, D / 2 - t / 2);
        B(t, Hp - pl, D - t, bm, W / 2 - t / 2, pl + (Hp - pl) / 2, -t / 2);
        B(t, Hp - ws, rd - t, bm, xj + t / 2, ws + (Hp - ws) / 2, D / 2 - t - (rd - t) / 2);            /* in line with the rider above it, standing on the desk top */
        B(W / 2 - xj + .01, t, rd + .01, bm, (W / 2 + xj) / 2, H - t / 2, D / 2 - rd / 2, G.top);
        B(W / 2 - xj - 2 * t, H - ws - t, t, bm, (W / 2 + xj) / 2, ws + (H - ws - t) / 2, D / 2 - rd + t / 2);
        kick();
        if (led) { G.fronts.add(board(W / 2 - xj - .01, .022, .012, ledMat, (W / 2 + xj) / 2, pl - .013, D / 2 - .008)); G.fronts.add(board(xj + W / 2 - .01, .022, .012, ledMat, (xj - W / 2) / 2 + .005, pl - .013, f0 - .008)); glowFloor(W + .9, 1.5, D / 2 + .2); }
        logoSpot = { x: (W / 2 + xj) / 2, y: pl + (Hp - pl) * .6, z: D / 2 + .001, w: (W / 2 - xj) * .8 };
      }
      if (S.chairs) { const tone = chairTone(S.face || S.body); const c = makeChair(THREE, tone); c.position.set(screenAt[0], 0, -D / 2 - .3); c.rotation.y = Math.PI; chairsG.add(c);
        const scr = new THREE.Group(), blk = new THREE.MeshStandardMaterial({ color: 0x161617, roughness: .4 }), gl = new THREE.MeshStandardMaterial({ color: 0x2a3440, roughness: .15, metalness: .3 });
        const p1 = new THREE.Mesh(new THREE.BoxGeometry(.54, .32, .018), blk); p1.position.y = .3; const p2 = new THREE.Mesh(new THREE.BoxGeometry(.51, .29, .004), gl); p2.position.set(0, .3, -.011);
        const st = new THREE.Mesh(new THREE.BoxGeometry(.04, .16, .02), blk); st.position.set(0, .08, .02); const ft = new THREE.Mesh(new THREE.BoxGeometry(.22, .012, .16), blk); ft.position.y = .006;
        [p1, p2, st, ft].forEach(o => { o.castShadow = true; scr.add(o); }); scr.position.set(screenAt[0], ws, screenAt[1]); chairsG.add(scr); }
    }
    function buildCounter() {
      logoSpot = null; if ((S.look || 'berlin') !== 'berlin') return buildLook(S.look);
      const { W, H, D, W2 } = dims, bm = bodyMat(), fm = faceMat(), t = .028, rd = .32, ws = .75, e = .001;
      const corner = isCorner(S) && W2 > .3, rider = S.rider !== false, sx = S.side === 'right' ? 1 : -1;
      const Hp = rider ? H - t : H, zo = corner ? W2 / 2 : 0;          /* zo centres the L in the view */
      const lit = !!S.ledb, y00 = lit ? .09 : 0;                       /* with the hidden strip the fronts stop 9 cm above the floor, on a recessed kick */
      const st = S.style === 'alucorner' ? 'alu' : (S.style || 'plain');
      const B = (w, h, d, m, x, y, z, g = G.body) => g.add(board(w, h, d, m, x, y, z + zo));
      /* fronts and sides */
      B(W, Hp - y00, t, bm, 0, (Hp + y00) / 2, D / 2 - t / 2);
      [-1, 1].forEach(q => { if (corner && q === sx) return; B(t, Hp - y00, D - t - e, bm, q * (W / 2 - t / 2), (Hp + y00) / 2, -t / 2); });
      /* work surface: between the side panels and behind the front, so nothing shows through */
      B(W - 2 * t - 2 * e, t, D - t - 2 * e, fm, 0, ws - t / 2, -t / 2, G.top);
      /* the rider covers the decoration on the front: past the face of the strips / aluminium lines by 4 mm (owner, v1.81.1) */
      const fo = rider ? (st === 'strips' ? .032 : st === 'alu' ? .01 : 0) : 0, so = corner ? fo : 0;
      if (rider) {
        B(W + .01 + so, t, rd + fo, fm, corner ? sx * so / 2 : 0, H - t / 2, D / 2 - rd / 2 + fo / 2, G.top);
        B(W - 2 * t - 2 * e - (corner ? rd - t : 0), H - ws - t, t, bm, corner ? -sx * (rd - t) / 2 : 0, ws + (H - ws - t) / 2, D / 2 - rd + t / 2);
      }
      G.base.add(board(W - .1, lit ? .09 : .05, D - .12, dark, 0, lit ? .045 : .025, -.03 + zo));
      if (lit) { G.fronts.add(board(W - .01, .022, .012, ledMat, 0, .077, D / 2 - .008 + zo));
        const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 30, 128, 128, 126); g.addColorStop(0, 'rgba(255,222,160,.72)'); g.addColorStop(.55, 'rgba(255,226,170,.24)'); g.addColorStop(1, 'rgba(255,226,170,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
        const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.scale.set(W + .9, 1.5, 1); m.position.set(0, .004, D / 2 + .2 + zo); m.userData.glow = true; m.renderOrder = 3; G.base.add(m); }
      /* decoration on the front */
      const y0 = y00 + .03, y1 = rider ? Hp : Hp - .03;   /* under a rider the strips run up to it */
      if (st === 'alu') for (let y = .22; y < Hp - .1; y += .24) B(W - .004, .006, .004, metal, 0, y, D / 2 + .002);
      if (st === 'strips') { const n = Math.floor((W + .03) / .058), x0 = -(n * .058 - .03) / 2 + .014; for (let k = 0; k < n; k++) B(.028, y1 - y0, .028, fm, x0 + k * .058, (y0 + y1) / 2, D / 2 + .014, G.fronts); }
      if (corner) {
        const L2 = W2 + D, zc = -W2 / 2, xo = sx * (W / 2 - t / 2);
        B(t, Hp - y00, L2 - e, bm, xo, (Hp + y00) / 2, zc - e / 2);                                  /* outer panel: the side of the run and the front of the return, one board */
        B(D - t - e, Hp - y00, t, bm, sx * (W / 2 - t - (D - t) / 2), (Hp + y00) / 2, -D / 2 - W2 + t / 2);   /* end panel */
        B(D - t - 2 * e, t, W2 - t - e, fm, sx * (W / 2 - t - (D - t) / 2), ws - t / 2, -D / 2 - (W2 - t) / 2, G.top);
        if (rider) {
          const rl = W2 + D - rd, rz = (-W2 - rd) / 2;
          B(rd + so, t, rl + .005, fm, sx * (W / 2 - rd / 2 + .005 + so / 2), H - t / 2, rz - .0025 - (corner ? 0 : 0), G.top);
          B(t, H - ws - t, rl - t, bm, sx * (W / 2 - rd + t / 2), ws + (H - ws - t) / 2, rz + t / 2);
        }
        G.base.add(board(D - .12, lit ? .09 : .05, W2 - .05, dark, sx * (W / 2 - D / 2 - .03), lit ? .045 : .025, -D / 2 - W2 / 2 + zo));
        if (lit) G.fronts.add(board(.012, .022, L2 - .01, ledMat, sx * (W / 2 - .008), .077, zc + zo));
        if (st === 'alu') for (let y = .22; y < Hp - .1; y += .24) B(.004, .006, L2 - .004, metal, sx * (W / 2 + .002), y, zc);
        if (st === 'strips') { const n = Math.floor((L2 + .03) / .058), z0 = zc - (n * .058 - .03) / 2 + .014; for (let k = 0; k < n; k++) B(.028, y1 - y0, .028, fm, sx * (W / 2 + .014), (y0 + y1) / 2, z0 + k * .058, G.fronts); }
      }
      /* chairs, for scale only: behind the counter, at the work surface */
      if (S.chairs) {
        const tone = chairTone(byId(DEC, S.face).base, byId(DEC, S.body).base), nC = Math.max(1, Math.round(W / 1.5));
        for (let i = 0; i < nC; i++) { const c = makeChair(THREE, tone); c.position.set(-W / 2 + (i + .5) * W / nC - (corner ? sx * .25 : 0), 0, -D / 2 - .3 + zo); c.rotation.y = Math.PI; chairsG.add(c); }
      }
      return { y0: 0 };
    }

    /* ---- kitchenette: base run + worktop (+ upper flap cabinets) ---- */
    function buildKitchen() {
      const { W } = dims, D = .6, Hb = .9, fm = faceMat(), bm = bodyMat(), t = .018;
      const n = Math.max(1, Math.round(W / .6)), mw = W / n, pb = S.base === 'plinth' ? .1 : .02;
      /* plinth on legs, or a low kick board */
      G.base.add(board(W - .02, pb, D - .08, S.finish === 'epoxy' ? epoxyMat : dark, 0, pb / 2, -.03));
      /* carcass */
      const ch = Hb - .04 - pb;
      [-1, 1].forEach(s => G.body.add(board(t, ch, D - .02, bm, s * (W / 2 - t / 2), pb + ch / 2, -.01)));
      G.body.add(board(W, ch, .004, bm, 0, pb + ch / 2, -D / 2 + .002));
      for (let i = 0; i < n; i++) {
        const cx = -W / 2 + (i + .5) * mw, fy0 = pb, fh = ch - .006;
        if (i > 0) G.fronts.add(groove(.004, fh, .014, cx - mw / 2, fy0 + fh / 2 + .003, D / 2 - .001));
        if (i % 3 === 0) { for (let r = 0; r < 3; r++) { const h = fh / 3 - .003; const y = fy0 + (r + .5) * fh / 3; const p = board(mw - .004, h, .018, fm, cx, y + .003, D / 2 - .01); p.userData.front = 1; G.fronts.add(p); G.body.add(reveal(mw, h + .003, cx, y + .003, D / 2 - .0215)); if (r < 2) G.fronts.add(groove(mw - .004, .003, .014, cx, y + .003 + h / 2 + .0015, D / 2 - .001)); handle(G.fronts, 'drawer', cx, y + .003, D / 2 - .01, mw - .004, h, 'l'); } }
        else { const p = board(mw - .004, fh, .018, fm, cx, fy0 + fh / 2 + .003, D / 2 - .01); p.userData.front = 1; G.fronts.add(p); G.body.add(reveal(mw, fh + .004, cx, fy0 + fh / 2 + .003, D / 2 - .0215)); handle(G.fronts, 'door', cx, fy0 + fh / 2 + .003, D / 2 - .01, mw - .004, fh, i % 2 ? 'r' : 'l'); }
      }
      /* worktop */
      const tt = S.stone ? .02 : .038, ty = Hb - .038 + tt;
      if (S.stone) stoneMat().map.repeat.set(W / .3, D / .3);
      G.top.add(board(W + .01, tt, D + .02, S.stone ? stoneMat() : bm, 0, ty - tt / 2, .0));
      if (S.stone) G.body.add(board(W, .038 - tt, D - .02, bm, 0, Hb - .038 + (.038 - tt) / 2, -.01));
      /* sink + faucet, centred on the run */
      if (S.sink) {
        const sw = Math.min(.5, W - .2), sd = .4, sz = .02;
        G.top.add(board(sw + .03, .004, sd + .03, metal, 0, ty + .002, sz));
        G.top.add(board(sw, .003, sd, sinkIn, 0, ty + .0045, sz));
        G.top.add(cyl(.022, .004, metal, 0, ty + .0065, sz, 20));
      }
      if (S.faucet) {
        /* black pull-down faucet: body, spring riser arcing forward, spray head and its holder arm */
        const fz = -D / 2 + .07, k = blackMat, R = .075, ay = ty + .42;
        const add = m => { G.top.add(m); return m; };
        add(cyl(.027, .014, k, 0, ty + .007, fz, 20));
        add(cyl(.019, .2, k, 0, ty + .114, fz, 20));
        add(board(.05, .012, .012, k, .042, ty + .13, fz));
        add(cyl(.009, .22, k, 0, ty + .31, fz));
        for (let i = 0; i < 16; i++) { const r = sh(new THREE.Mesh(new THREE.TorusGeometry(.0125, .0028, 6, 14), k)); r.rotation.x = Math.PI / 2; r.position.set(0, ty + .225 + i * .0125, fz); add(r); }
        const arc = sh(new THREE.Mesh(new THREE.TorusGeometry(R, .009, 8, 24, Math.PI), k)); arc.rotation.y = -Math.PI / 2; arc.position.set(0, ay, fz + R); add(arc);
        for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14, r = sh(new THREE.Mesh(new THREE.TorusGeometry(.0125, .0028, 6, 14), k)); r.rotation.x = Math.PI / 2 - a; r.position.set(0, ay + R * Math.sin(a), fz + R - R * Math.cos(a)); add(r); }
        add(cyl(.011, .05, k, 0, ay - .025, fz + 2 * R));
        add(cyl(.017, .1, k, 0, ay - .1, fz + 2 * R, 18));
        add(board(.014, .014, 2 * R, k, 0, ty + .225, fz + R));
        const clip = sh(new THREE.Mesh(new THREE.TorusGeometry(.02, .005, 6, 16), k)); clip.rotation.x = Math.PI / 2; clip.position.set(0, ty + .225, fz + 2 * R); add(clip);
      }
      /* upper flap cabinets */
      if (S.upper) {
        const uy = 1.45, uh = .7, ud = .35, uz = -D / 2 + ud / 2 + .01;
        const UL = Math.min(W, upperLen(S.w, S.uw) / 100), ux = (W - UL) / 2 * (S.upos === 'right' ? 1 : S.upos === 'left' ? -1 : 0);
        [-1, 1].forEach(s => G.body.add(board(t, uh, ud, bm, ux + s * (UL / 2 - t / 2), uy + uh / 2, uz)));
        G.body.add(board(UL - 2 * t, t, ud, bm, ux, uy + t / 2, uz)); G.body.add(board(UL - 2 * t, t, ud, bm, ux, uy + uh - t / 2, uz));
        G.body.add(board(UL, uh, .004, bm, ux, uy + uh / 2, -D / 2 + .012));
        const nu = upperCount(S.w, S.uw), mw = UL / nu;
        for (let i = 1; i < nu; i++) G.body.add(board(t, uh - 2 * t, ud - .004, bm, ux - UL / 2 + i * mw, uy + uh / 2, uz));
        for (let i = 1; i < nu; i++) G.fronts.add(groove(.004, uh - .004, .014, ux - UL / 2 + i * mw, uy + uh / 2, uz + ud / 2 + .0205));
        for (let i = 0; i < nu; i++) { const cx = ux - UL / 2 + (i + .5) * mw; const p = board(mw - .004, uh - .004, .018, fm, cx, uy + uh / 2, uz + ud / 2 + .0115); p.userData.front = 1; G.fronts.add(p); G.body.add(reveal(mw - .0006, uh - .0006, cx, uy + uh / 2, uz + ud / 2 + .0006));
          if (S.finish === 'epoxy' || S.handle === 'integral') G.fronts.add(board(mw * .8, .014, .022, metal, cx, uy + .007 + .003, uz + ud / 2 + .013)); else if (S.handle === 'bar') G.fronts.add(board(Math.min(.16, mw * .5), .012, .012, metal, cx, uy + .05, uz + ud / 2 + .026)); }
      }
      return { y0: 0 };
    }

    function build() {
      Object.values(G).forEach(clearGroup);
      const { W, H, D } = dims;
      let info;
      for (let i = chairsG.children.length - 1; i >= 0; i--) chairsG.remove(chairsG.children[i]);
      if (kind === 'counter') info = buildCounter();
      else if (kind === 'kitchen') info = buildKitchen();
      else { info = buildBox(W, H, D, resolveTpl(M, S));
        /* top cap (קסקט): a 28 mm board over the cabinet in a decor of its own, a hair over the front and the ends */
        /* it reaches the face of the fronts and 4 mm past it, never short of them: a front poking out past the cap flickers and looks wrong (owner's rule, v1.80.3) */
        if (S.capOn) { let zf = D / 2; G.fronts.traverse(o => { if (o.isMesh && o.userData.front) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; zf = Math.max(zf, o.position.z + b.max.z); } });
          const z0 = -D / 2 - .004, z1 = zf + .004; G.top.add(board(W + .012, .028, z1 - z0, decMat(S.capdec || S.face), 0, H + .015, (z0 + z1) / 2)); } }
      void info; placeLogo();
      const Ht = kind === 'kitchen' ? (S.upper ? 2.15 : .9) : H, Dt = kind === 'kitchen' ? .6 : D;
      const corner = kind === 'counter' && isCorner(S);
      ao.scale.set(W + .6, (corner ? dims.W2 + Dt : Dt) + .6, 1); ao.position.z = 0;
      hotPts = {
        size: new THREE.Vector3(W / 2, Ht * .55, Dt / 2),
        fronts: new THREE.Vector3(-W * .18, Math.min(Ht * .62, Ht - .1), Dt / 2 + .03),
        finish: new THREE.Vector3(W * .25, Ht + .002, 0)
      };
      buildDims(W, Ht, Dt);
    }
    function buildDims(W, H, D) {
      const m = new THREE.LineBasicMaterial({ color: 0x1c1c1a, transparent: true, opacity: .75 });
      const seg = (a, b) => G.dims.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), m));
      const V = (x, y, z) => new THREE.Vector3(x, y, z), zf = D / 2 + .12, xr = W / 2 + .12, tk = .04, y = .004;
      seg(V(-W / 2, y, zf), V(W / 2, y, zf)); seg(V(-W / 2, y, zf - tk), V(-W / 2, y, zf + tk)); seg(V(W / 2, y, zf - tk), V(W / 2, y, zf + tk));
      seg(V(xr, y, -D / 2), V(xr, y, D / 2)); seg(V(xr - tk, y, -D / 2), V(xr + tk, y, -D / 2)); seg(V(xr - tk, y, D / 2), V(xr + tk, y, D / 2));
      seg(V(xr, 0, -D / 2), V(xr, H, -D / 2)); seg(V(xr - tk, H, -D / 2), V(xr + tk, H, -D / 2));
      dimLabels = [[V(0, y, zf), `${Math.round(W * 100)} ס״מ`], [V(xr, y, 0), `${Math.round(D * 100)} ס״מ`], [V(xr, H / 2, -D / 2), `${Math.round(H * 100)} ס״מ`]];
      G.dims.visible = showDims();
    }

    const SIZE = ['w', 'h', 'd', 'w2'];
    function update(k) {
      if (k === 'ral') { tweenColor(epoxyMat, byId(RAL, S.ral).hex); return; }
      if (SIZE.includes(k)) { dimT = { a: { ...dims }, b: target(), t: 0 }; return; }
      build();
    }
    function tick(dt, ease) {
      if (!dimT) return;
      dimT.t = Math.min(1, dimT.t + dt / .6); const e = ease(dimT.t);
      dims = Object.fromEntries(Object.keys(dimT.b).map(k => [k, dimT.a[k] + (dimT.b[k] - dimT.a[k]) * e]));
      build();
      if (dimT.t >= 1) { dimT = null; return 'settled'; }
    }
    function explode(ex) { chairsG.visible = ex < .05; logoHost.position.z = .22 * ex; G.fronts.position.z = .22 * ex; G.top.position.y = .2 * ex; G.base.position.y = -.04 * ex; }

    const height = () => kind === 'kitchen' ? (S.upper ? 2.15 : .9) : dims.H;
    return {
      build, update, tick, explode,
      dimsGroup: G.dims,
      hero: M.hero || { th: .62, ph: 1.22 },
      fitSpan: () => Math.max(dims.W * .95, height() * 1.05, (kind === 'counter' && isCorner(S) ? dims.W2 + dims.D : dims.D) * 1.2, .7),
      targetY: () => height() * .48,
      maxY: () => Math.max(1.4, height()),
      clampBox: () => ({ lx: dims.W / 2 + .4, lz: Math.max(dims.D, (dims.W2 || 0) + dims.D) / 2 + .4 }),
      views: {},
      focusView: () => 'hero',
      hotspots: (M.hotspots || [['size', 'מידות'], ['fronts', 'חזיתות'], ['finish', 'גימור']]).filter(([k]) => product.sections.some(s => s.id === k)),
      hotPts: () => hotPts,
      hotOffset: (k, ex) => k === 'fronts' ? 0 : 0,
      dimLabels: () => dimLabels,
      snapLine: () => `${S.w}×${Math.round(dims.D * 100)}×${Math.round(height() * 100)} ס״מ · ${byId(DEC, S.body).he}`
    };
  }
};
