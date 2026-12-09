/* taskchair – the everyday office work chair (black fabric, high oval back, adjustable T arms, black nylon five-star base).
   Mainly for the space planner: chairs found in a drawing are placed as this chair. */
const COLORS = { black: { he: 'שחור', hex: 0x1d1d20 }, grey: { he: 'אפור כהה', hex: 0x4a4c52 }, navy: { he: 'כחול כהה', hex: 0x22293d } };
const ARMS = { t: 'ידיות T מתכווננות', none: 'בלי ידיות' };

export const taskchair = {
  ui(product, cat, S) {
    const col = () => COLORS[S.color] || COLORS.black;
    if (product.model && product.model.kind === 'tuli') { const hd = () => S.head === false ? 'בלי משענת ראש' : 'עם משענת ראש', ar = () => ARMS[S.arms] || ARMS.t;
      return {
        metrics: () => ({ w: 66, h: S.head === false ? 108 : 126, d: 62 }),
        outputs: () => ({ dimtag: `כיסא טולי<small>גב רשת · ${hd()}</small>`, summary: `כיסא טולי · ${hd()}` }),
        toast: k => [k === 'head' ? (S.head === false ? 'הוסרה משענת הראש' : 'נוספה משענת ראש') : 'הידיות עודכנו'],
        sectionValue: k => ({ head: hd(), arms: ar() })[k] || '',
        code: () => `${product.codePrefix || 'TL'}-${S.head === false ? 'NH' : 'HR'}-${S.arms === 'none' ? 'NA' : 'TA'}`,
        summary: () => [`${product.name}, גב רשת גבוה עם תמיכה לגב התחתון`, hd(), 'מושב מרופד בבד שחור', ar(), 'בסיס ניילון שחור, 5 גלגלים']
      }; }
    return {
      metrics: () => ({ w: 62, h: 105, d: 62 }),
      outputs: () => ({ dimtag: `כיסא עובד<small>${col().he} · ${ARMS[S.arms] || ARMS.t}</small>`, summary: `כיסא עובד · ${col().he}` }),
      toast: k => [k === 'model' ? 'הדגם עודכן' : k === 'arms' ? 'הידיות עודכנו' : 'הריפוד עודכן'],
      sectionValue: k => ({ color: col().he, arms: ARMS[S.arms] || ARMS.t })[k] || '',
      code: () => `${product.codePrefix || 'TC'}-${String(S.color || 'black').toUpperCase()}-${S.arms === 'none' ? 'NA' : 'TA'}`,
      summary: () => [`${product.name}, גב גבוה, מנגנון סינכרו ובוכנת גז`, `ריפוד בד ${col().he}`, ARMS[S.arms] || ARMS.t, 'בסיס ניילון שחור, 5 גלגלים']
    };
  },
  create({ THREE, scene, S, product }) {
    const G = new THREE.Group(); scene.add(G);
    const fabric = new THREE.MeshStandardMaterial({ color: (COLORS[S.color] || COLORS.black).hex, roughness: .95 });
    const nylon = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: .6, metalness: .05 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: .35, metalness: .7 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    /* a soft rounded slab: an extruded rounded rectangle with a bevel */
    const pad = (w, d, t, r) => { const s = new THREE.Shape(), x = w / 2 - r, y = d / 2 - r;
      s.moveTo(-x, -d / 2); s.lineTo(x, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -y); s.lineTo(w / 2, y); s.quadraticCurveTo(w / 2, d / 2, x, d / 2); s.lineTo(-x, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, y); s.lineTo(-w / 2, -y); s.quadraticCurveTo(-w / 2, -d / 2, -x, -d / 2);
      const g = new THREE.ExtrudeGeometry(s, { depth: t - .024, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -(t - .024) / 2); return g; };
    const TULI = !!(product && product.model && product.model.kind === 'tuli');
    const mesh = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: .9, transparent: true, opacity: .62, side: THREE.DoubleSide, depthWrite: false });
    const steel = new THREE.MeshStandardMaterial({ color: 0xc4c7cb, roughness: .25, metalness: .9 });
    /* Tuli: a tall mesh back in a slim frame, a padded lumbar support, a headrest on a stem, a thick fabric seat,
       adjustable T arms, a chrome gas lift and a black nylon base (after the owner's pictures) */
    const buildTuli = () => {
      while (G.children.length) G.remove(G.children[0]);
      fabric.color.setHex(0x1b1b1d);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.PI / 10;
        const sp = add(new THREE.BoxGeometry(.05, .032, .32), nylon, Math.sin(a) * .16, .085, Math.cos(a) * .16, 0, a); sp.rotation.x = .1;
        const cx = Math.sin(a) * .31, cz = Math.cos(a) * .31; add(new THREE.CylinderGeometry(.028, .028, .024, 14), nylon, cx, .03, cz, 0, 0, Math.PI / 2).rotation.y = a; add(new THREE.CylinderGeometry(.008, .008, .03, 6), nylon, cx, .058, cz); }
      add(new THREE.CylinderGeometry(.045, .05, .05, 18), nylon, 0, .095, 0);
      add(new THREE.CylinderGeometry(.028, .028, .16, 16), nylon, 0, .2, 0);
      add(new THREE.CylinderGeometry(.017, .017, .14, 14), steel, 0, .33, 0);                        /* the chrome piston */
      add(new THREE.BoxGeometry(.22, .05, .26), nylon, 0, .405, .0);                                 /* mechanism */
      add(new THREE.BoxGeometry(.16, .012, .03), nylon, .2, .395, .06, 0, .2);                       /* lever */
      add(new THREE.CylinderGeometry(.022, .022, .05, 12), nylon, -.14, .4, -.02, 0, 0, Math.PI / 2); /* tension knob */
      /* seat */
      add(pad(.5, .48, .08, .07), fabric, 0, .47, .03, -Math.PI / 2);
      add(pad(.47, .45, .02, .06), nylon, 0, .428, .03, -Math.PI / 2);
      /* back: a frame (two posts, top and bottom rails), the mesh inside it, and a spine behind */
      const tilt = -.1, by = .56, bh = .56, bz = -.235, bw = .46;
      const B = new THREE.Group(); B.position.set(0, by, bz); B.rotation.x = tilt; G.add(B);
      const badd = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; B.add(m); return m; };
      [-1, 1].forEach(s2 => badd(new THREE.BoxGeometry(.028, bh, .03), nylon, s2 * (bw / 2 - .014), bh / 2, 0));
      badd(new THREE.BoxGeometry(bw, .03, .03), nylon, 0, bh - .015, 0); badd(new THREE.BoxGeometry(bw, .03, .03), nylon, 0, .015, 0);
      const mm = badd(new THREE.PlaneGeometry(bw - .05, bh - .05), mesh, 0, bh / 2, .004); mm.castShadow = false;
      badd(new THREE.BoxGeometry(.07, bh * .62, .03), nylon, 0, bh * .31, -.035);                    /* spine */
      badd(new THREE.BoxGeometry(.3, .035, .025), nylon, 0, bh * .3, -.03);                          /* lumbar carrier */
      badd(pad(.25, .11, .035, .04), fabric, 0, bh * .3, .028);                                      /* lumbar pad */
      add(new THREE.BoxGeometry(.07, .2, .03), nylon, 0, .47, bz - .02, -.25);                       /* the link from the mechanism to the back */
      if (S.head !== false) { badd(new THREE.BoxGeometry(.035, .13, .02), nylon, 0, bh + .05, -.01); badd(new THREE.BoxGeometry(.06, .03, .04), nylon, 0, bh + .1, 0);
        const h = badd(pad(.26, .12, .05, .04), fabric, 0, bh + .15, .03); h.rotation.x = .12; }
      /* arms */
      if (S.arms !== 'none') [-1, 1].forEach(s2 => { add(new THREE.BoxGeometry(.03, .028, .12), nylon, s2 * .25, .425, .02, 0, 0, 0); add(new THREE.BoxGeometry(.04, .25, .055), nylon, s2 * .29, .545, .02);
        add(pad(.085, .25, .03, .03), nylon, s2 * .29, .685, .03, -Math.PI / 2); });
    };
    const build = () => {
      if (TULI) return buildTuli();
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
      fitSpan: () => TULI ? 1.3 : 1.1, clampBox: () => ({ lx: .7, lz: .7 }), targetY: () => TULI ? .62 : .55, hero: { th: .6, ph: 1.3 },
      hotspots: TULI ? [['head', 'משענת ראש'], ['arms', 'ידיות']] : [['color', 'ריפוד'], ['arms', 'ידיות']], hotPts: () => TULI ? ({ head: new THREE.Vector3(0, 1.25, -.28), arms: new THREE.Vector3(.29, .7, .03) }) : ({ color: new THREE.Vector3(0, .85, -.2), arms: new THREE.Vector3(.27, .66, .02) }), hotOffset: () => 0,
      dimLabels: () => [], snapLine: () => TULI ? `כיסא טולי · ${S.head === false ? 'בלי משענת ראש' : 'עם משענת ראש'}` : `כיסא עובד · ${(COLORS[S.color] || COLORS.black).he}` };
  }
};
