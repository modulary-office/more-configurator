/* taskchair – the everyday office work chair (black fabric, high oval back, adjustable T arms, black nylon five-star base).
   Mainly for the space planner: chairs found in a drawing are placed as this chair. */
const COLORS = { black: { he: 'שחור', hex: 0x1d1d20 }, grey: { he: 'אפור כהה', hex: 0x4a4c52 }, navy: { he: 'כחול כהה', hex: 0x22293d } };
const ARMS = { t: 'ידיות T מתכווננות', none: 'בלי ידיות' };

export const taskchair = {
  ui(product, cat, S) {
    const col = () => COLORS[S.color] || COLORS.black;
    return {
      metrics: () => ({ w: 62, h: 105, d: 62 }),
      outputs: () => ({ dimtag: `כיסא עובד<small>${col().he} · ${ARMS[S.arms] || ARMS.t}</small>`, summary: `כיסא עובד · ${col().he}` }),
      toast: k => [k === 'model' ? 'הדגם עודכן' : k === 'arms' ? 'הידיות עודכנו' : 'הריפוד עודכן'],
      sectionValue: k => ({ color: col().he, arms: ARMS[S.arms] || ARMS.t })[k] || '',
      code: () => `${product.codePrefix || 'TC'}-${String(S.color || 'black').toUpperCase()}-${S.arms === 'none' ? 'NA' : 'TA'}`,
      summary: () => [`${product.name}, גב גבוה, מנגנון סינכרו ובוכנת גז`, `ריפוד בד ${col().he}`, ARMS[S.arms] || ARMS.t, 'בסיס ניילון שחור, 5 גלגלים']
    };
  },
  create({ THREE, scene, S }) {
    const G = new THREE.Group(); scene.add(G);
    const fabric = new THREE.MeshStandardMaterial({ color: (COLORS[S.color] || COLORS.black).hex, roughness: .95 });
    const nylon = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: .6, metalness: .05 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: .35, metalness: .7 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    /* a soft rounded slab: an extruded rounded rectangle with a bevel */
    const pad = (w, d, t, r) => { const s = new THREE.Shape(), x = w / 2 - r, y = d / 2 - r;
      s.moveTo(-x, -d / 2); s.lineTo(x, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -y); s.lineTo(w / 2, y); s.quadraticCurveTo(w / 2, d / 2, x, d / 2); s.lineTo(-x, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, y); s.lineTo(-w / 2, -y); s.quadraticCurveTo(-w / 2, -d / 2, -x, -d / 2);
      const g = new THREE.ExtrudeGeometry(s, { depth: t - .024, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -(t - .024) / 2); return g; };
    const build = () => {
      while (G.children.length) G.remove(G.children[0]);
      /* base: five spokes, casters, gas lift */
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.PI / 10;
        const sp = add(new THREE.BoxGeometry(.045, .035, .31), nylon, Math.sin(a) * .155, .075, Math.cos(a) * .155, 0, a); sp.rotation.x = .08;
        const cx = Math.sin(a) * .3, cz = Math.cos(a) * .3; add(new THREE.CylinderGeometry(.026, .026, .022, 14), nylon, cx, .028, cz, 0, 0, Math.PI / 2).rotation.y = a; add(new THREE.CylinderGeometry(.008, .008, .03, 6), nylon, cx, .055, cz); }
      add(new THREE.CylinderGeometry(.04, .045, .05, 16), nylon, 0, .08, 0);
      add(new THREE.CylinderGeometry(.025, .025, .2, 14), nylon, 0, .19, 0);
      add(new THREE.CylinderGeometry(.016, .016, .12, 12), chrome, 0, .33, 0);
      add(new THREE.BoxGeometry(.2, .04, .24), nylon, 0, .4, .01);                                  /* mechanism */
      [-.035, .035].forEach(x => add(new THREE.BoxGeometry(.025, .012, .1), nylon, x, .38, .16, .5)); /* the two levers */
      /* seat */
      const seat = add(pad(.5, .48, .075, .09), fabric, 0, .455, .02, -Math.PI / 2); seat.scale.set(1, 1, 1);
      add(pad(.48, .46, .02, .08), nylon, 0, .418, .02, -Math.PI / 2);
      /* back: a tall oval, on a stem behind the seat */
      const bs = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const t = i / 48 * Math.PI * 2, c = Math.cos(t), up = c > 0, x = Math.sin(t) * (up ? .225 : .2 + .02 * c), y = c * (up ? .3 : .2); i ? bs.lineTo(x, y) : bs.moveTo(x, y); }   /* shield: round on top, flatter towards the seat */
      const bg = new THREE.ExtrudeGeometry(bs, { depth: .045, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 3 }); bg.translate(0, 0, -.022);
      add(bg, fabric, 0, .74, -.235, -.12);
      add(new THREE.BoxGeometry(.06, .22, .025), nylon, 0, .5, -.245, -.08);
      /* arms: T arms on height-adjustable posts */
      if (S.arms !== 'none') [-1, 1].forEach(s => { add(new THREE.BoxGeometry(.035, .22, .06), nylon, s * .265, .53, .0);
        add(new THREE.BoxGeometry(.03, .03, .2), nylon, s * .23, .43, .0); add(pad(.075, .25, .03, .03), nylon, s * .265, .655, .02, -Math.PI / 2); });
    };
    build();
    return { build, update: build, tick: () => {}, explode: () => {}, isResizing: () => false, dimsGroup: new THREE.Group(),
      fitSpan: () => 1.1, clampBox: () => ({ lx: .7, lz: .7 }), targetY: () => .55, hero: { th: .6, ph: 1.3 },
      hotspots: [['color', 'ריפוד'], ['arms', 'ידיות']], hotPts: () => ({ color: new THREE.Vector3(0, .85, -.2), arms: new THREE.Vector3(.27, .66, .02) }), hotOffset: () => 0,
      dimLabels: () => [], snapLine: () => `כיסא עובד · ${(COLORS[S.color] || COLORS.black).he}` };
  }
};
