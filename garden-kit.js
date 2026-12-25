/* garden-kit.js
   The parts bin for the 3D backyard: textures, materials, stone, timber and plants.
   Needs THREE (r160) loaded first. Everything here is generated in code, so there are no image files to lose. */
(function () {
  'use strict';
  if (!window.THREE) return;
  const T = window.THREE;

  /* ---------- maths ---------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeBack = t => { const u = t - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; };

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const table = (() => { const r = rng(77); return Float32Array.from({ length: 4096 }, r); })();
  const cell = (x, y) => table[((x * 73856093) ^ (y * 19349663)) & 4095];
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(cell(xi, yi), cell(xi + 1, yi), u), lerp(cell(xi, yi + 1), cell(xi + 1, yi + 1), u), v);
  }
  function fbm(x, y, o = 4) {
    let a = 0.5, s = 0, f = 1;
    for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f); a *= 0.5; f *= 2.03; }
    return s;
  }

  /* ---------- geometry ---------- */
  const place = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => {
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
      Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s)));
    return g;
  };
  function merge(list) {
    const gs = list.map(g => (g.index ? g.toNonIndexed() : g));
    const n = gs.reduce((a, g) => a + g.attributes.position.count, 0);
    const out = new T.BufferGeometry();
    const keys = [['position', 3], ['normal', 3], ['uv', 2]];
    if (gs.every(g => g.attributes.color)) keys.push(['color', 3]);
    for (const [k, size] of keys) {
      const a = new Float32Array(n * size);
      let o = 0;
      for (const g of gs) { const src = g.attributes[k]; if (src) a.set(src.array, o); o += g.attributes.position.count * size; }
      out.setAttribute(k, new T.BufferAttribute(a, size));
    }
    return out;
  }
  /* box with softened edges */
  function rbox(w, h, d, r = 0.03, s = 1) {
    r = Math.min(r, w / 2, h / 2, d / 2);
    const seg = s * 2 + 1, half = 0.5 / seg;
    const g = new T.BoxGeometry(1, 1, 1, seg, seg, seg).toNonIndexed();
    const p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3();
    const b = [w / 2 - r, h / 2 - r, d / 2 - r];
    for (let i = 0; i < p.count; i++) {
      const c = [p.getX(i), p.getY(i), p.getZ(i)];
      v.set(...c.map(q => q - Math.sign(q) * half)).normalize();
      p.setXYZ(i, b[0] * Math.sign(c[0]) + v.x * r, b[1] * Math.sign(c[1]) + v.y * r, b[2] * Math.sign(c[2]) + v.z * r);
      n.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  /* tapered limb along a smooth curve */
  function limb(pts, r0, r1, seg = 10, sides = 8) {
    const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)));
    const f = c.computeFrenetFrames(seg, false), pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, p = c.getPointAt(t), r = lerp(r0, r1, Math.pow(t, 0.8));
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU, nx = f.normals[i], bx = f.binormals[i];
        const v = new T.Vector3().addScaledVector(nx, Math.cos(a)).addScaledVector(bx, Math.sin(a));
        pos.push(p.x + v.x * r, p.y + v.y * r, p.z + v.z * r); nor.push(v.x, v.y, v.z); uv.push(j / sides, t * 3);
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j, b = a + sides + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  function boulder(r, seed, flat = 0.7) {
    const g = new T.IcosahedronGeometry(r, 3), p = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 0.78 + 0.5 * fbm(v.x * 1.6 / r + seed, v.y * 1.6 / r + v.z * 1.3 / r + seed, 3);
      p.setXYZ(i, v.x * k, v.y * k * flat, v.z * k);
    }
    g.computeVertexNormals();
    return g;
  }
  const inside = (poly, x, z) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  /* flat outline on the ground (x, z) to a slab of the given thickness, sitting on y = 0 */
  const shapeOf = poly => { const s = new T.Shape(); poly.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); return s; };
  function slab(poly, h) {
    const g = new T.ExtrudeGeometry(shapeOf(poly), { depth: h, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2);
    return g;
  }
  /* smooth a list of points into a denser run */
  const curve = (pts, n = 24, tension = 0.5) => new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], 0, p[1])), false, 'catmullrom', tension)
    .getSpacedPoints(n).map(v => [v.x, v.z]);
  /* upright strip that follows a run of points: steel edging */
  function edging(pts, h, w = 0.03) {
    const list = [];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az);
      list.push(place(new T.BoxGeometry(L + w, h, w), (ax + bx) / 2, h / 2, (az + bz) / 2, 0, -Math.atan2(bz - az, bx - ax), 0));
    }
    return merge(list);
  }

  /* ---------- drawn textures ---------- */
  function tex(w, h, draw, o = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    if (!o.data) t.colorSpace = T.SRGBColorSpace;
    if (o.repeat) t.repeat.set(...o.repeat);
    return t;
  }
  /* speckle that tiles */
  function speckle(g, w, h, n, r0, r1, colors, r, alpha = 0.5) {
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, s = r0 + r() * (r1 - r0);
      g.globalAlpha = alpha * (0.35 + 0.65 * r());
      g.fillStyle = colors[(r() * colors.length) | 0];
      for (const dx of [0, x < s * 2 ? w : x > w - s * 2 ? -w : 0]) for (const dy of [0, y < s * 2 ? h : y > h - s * 2 ? -h : 0]) {
        g.beginPath(); g.ellipse(x + dx, y + dy, s, s * (0.55 + 0.45 * r()), r() * 3, 0, TAU); g.fill();
        if (!dx && !dy) continue;
      }
    }
    g.globalAlpha = 1;
  }
  const grain = (base, dots, seed, n = 5200, r1 = 3.2) => tex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = rng(seed);
    speckle(g, w, h, n / 24, 18, 46, dots, r, 0.13);
    speckle(g, w, h, n, 0.6, r1, dots, r, 0.55);
  });
  const timberTex = (base, dark, light, seed) => tex(512, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = rng(seed);
    for (let i = 0; i < 210; i++) {
      const y = r() * h, a = 1 + r() * 5, f = 1 + ((r() * 2) | 0), ph = r() * TAU;
      g.globalAlpha = 0.08 + r() * 0.22; g.strokeStyle = r() < 0.6 ? dark : light; g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath();
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin((x / w) * TAU * f + ph) * a);
      g.stroke();
    }
    g.globalAlpha = 1;
  });

  /* ---------- foliage shading: leaves are lit as one soft mass, not as loose cards ---------- */
  const SOFT_FRAG = 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;';
  function leafMaterial(U, o = {}) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: o.roughness ?? 0.72, side: T.DoubleSide, vertexColors: !!o.vertexColors });
    m.onBeforeCompile = s => {
      s.uniforms.uTime = U.time; s.uniforms.uBloom = U.bloom;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 aN; attribute float aT; uniform float uTime; uniform float uBloom;`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * aN;')
        .replace('#include <color_vertex>', `#include <color_vertex>
          ${o.blossom ? 'vColor.rgb = mix( vec3( .13, .26, .06 ) * ( .7 + .6 * aT ), vColor.rgb, smoothstep( aT * .7, aT * .7 + .3, uBloom ) );' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 ip = instanceMatrix[3].xyz; float w = uTime * 1.3;
            transformed += ${(o.sway ?? 0.1).toFixed(3)} * vec3( sin( w + ip.x * 1.7 + ip.y ), .5 * sin( w * 1.3 + ip.z * 2. ), cos( w * .9 + ip.z * 1.5 ) ); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', SOFT_FRAG);
    };
    m.customProgramCacheKey = () => 'leaf' + (o.blossom ? 'b' : '') + (o.sway ?? 0.1);
    return m;
  }
  /* one instance is a sprig: a few small folded leaves */
  function sprigGeo(n = 3, long = 1, wide = 0.5, seed = 5) {
    const r = rng(seed), pos = [], nor = [], uv = [];
    for (let i = 0; i < n; i++) {
      const q = new T.Quaternion().setFromEuler(new T.Euler(r() * TAU, r() * TAU, r() * TAU));
      const o = new T.Vector3((r() - 0.5) * 0.9, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9);
      const p = [[0, 0, -long / 2], [wide / 2, 0.1, 0], [0, 0, long / 2], [-wide / 2, 0.1, 0]].map(a => new T.Vector3(...a).applyQuaternion(q).add(o));
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(p[k].x, p[k].y, p[k].z); nor.push(0, 1, 0); uv.push(0, 0); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return g;
  }
  /* cloud of sprigs around soft blobs. blobs: [[x,y,z, rx,ry,rz], ...] */
  function foliage(U, o) {
    const { blobs, n, size, colors, seed = 1, blossom, sway, box } = o;
    const r = rng(seed), g = new T.Group();
    const geo = sprigGeo(o.leaves || 3, o.long || 1, o.wide || 0.5, seed);
    const mesh = new T.InstancedMesh(geo, leafMaterial(U, { blossom, sway }), n);
    const aN = new Float32Array(n * 3), aT = new Float32Array(n), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), col = new T.Color();
    const mid = new T.Vector3(); blobs.forEach(b => mid.add(new T.Vector3(b[0], b[1], b[2]))); mid.multiplyScalar(1 / blobs.length);
    const vol = blobs.map(b => Math.pow(b[3] * b[4] * b[5], 0.66)), sum = vol.reduce((a, b) => a + b, 0);
    const cols = colors.map(c => new T.Color(c));
    let lo = 1e9, hi = -1e9; blobs.forEach(b => { lo = Math.min(lo, b[1] - b[4]); hi = Math.max(hi, b[1] + b[4]); });
    for (let i = 0; i < n; i++) {
      let k = r() * sum, b = 0; while (b < blobs.length - 1 && (k -= vol[b]) > 0) b++;
      const B = blobs[b], d = new T.Vector3();
      if (box) { d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); const ax = (r() * 3) | 0; if (r() < 0.86) d.setComponent(ax, Math.sign(d.getComponent(ax)) || 1); }
      else { d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (d.lengthSq() > 1 || d.lengthSq() < 0.02) d.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); d.normalize().multiplyScalar(0.72 + 0.32 * Math.sqrt(r())); }
      const p = new T.Vector3(B[0] + d.x * B[3], B[1] + d.y * B[4], B[2] + d.z * B[5]);
      const nn = d.clone().normalize().multiplyScalar(0.75).add(p.clone().sub(mid).normalize().multiplyScalar(0.25)).add(new T.Vector3(0, 0.18, 0)).normalize();
      aN.set([nn.x, nn.y, nn.z], i * 3); aT[i] = r();
      const s = size * (0.7 + 0.6 * r());
      M.compose(p, q.setFromEuler(e.set(r() * TAU, r() * TAU, r() * TAU)), new T.Vector3(s, s, s));
      mesh.setMatrixAt(i, M);
      const h = clamp((p.y - lo) / (hi - lo));
      col.copy(cols[(r() * cols.length) | 0]).multiplyScalar((0.62 + 0.5 * h) * (0.88 + 0.24 * r()));
      mesh.setColorAt(i, col);
    }
    geo.setAttribute('aN', new T.InstancedBufferAttribute(aN, 3));
    geo.setAttribute('aT', new T.InstancedBufferAttribute(aT, 1));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    g.add(mesh);
    if (o.core !== false) {
      const list = blobs.map(b => place(box ? new T.BoxGeometry(2, 2, 2) : new T.IcosahedronGeometry(1, 2), b[0], b[1], b[2], 0, 0, 0, [b[3] * 0.8, b[4] * 0.8, b[5] * 0.8]));
      const core = new T.Mesh(merge(list), new T.MeshStandardMaterial({ color: o.core || colors[0], roughness: 1 }));
      core.material.color.multiplyScalar(0.55);
      core.castShadow = true; core.receiveShadow = true;
      g.add(core); g.userData.core = core;
      if (blossom) core.userData.blossom = core.material.color.clone();
    }
    g.userData.leaves = mesh;
    return g;
  }

  /* clump of arching strap leaves with a dark base and pale tips */
  function clumpGeo(o) {
    const { n, h, lean, w, droop = 0.35, base, tip, seed = 1, ball = 0, segs = 3 } = o;
    const r = rng(seed), pos = [], nor = [], col = [], uv = [], A = new T.Color(base), B = new T.Color(tip), C = new T.Color();
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, len = h * (0.68 + 0.42 * r()), out = lean * (0.15 + 0.95 * r()), ww = w * (0.7 + 0.5 * r());
      const tilt = ball ? lerp(-0.35, 1.5, Math.pow(r(), 0.75)) : 0;
      const ca = Math.cos(a), sa = Math.sin(a), off = ball ? 0 : 0.05 * r();
      const P = t => ball
        ? [ca * Math.cos(tilt) * len * t + ca * off, Math.sin(tilt) * len * t - droop * len * t * t * Math.cos(tilt), sa * Math.cos(tilt) * len * t + sa * off]
        : [ca * (off + out * (t * 0.55 + t * t * 0.45)), len * t * (1 - droop * t * t), sa * (off + out * (t * 0.55 + t * t * 0.45))];
      const N = new T.Vector3(ca * 0.55, 0.85, sa * 0.55).normalize();
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs, t1 = (k + 1) / segs, p0 = P(t0), p1 = P(t1), w0 = ww * (1 - t0 * t0) * 0.5, w1 = ww * (1 - t1 * t1) * 0.5;
        const v = [[p0[0] - sa * w0, p0[1], p0[2] + ca * w0, t0], [p0[0] + sa * w0, p0[1], p0[2] - ca * w0, t0], [p1[0] + sa * w1, p1[1], p1[2] - ca * w1, t1], [p1[0] - sa * w1, p1[1], p1[2] + ca * w1, t1]];
        for (const j of k === segs - 1 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
          pos.push(v[j][0], v[j][1], v[j][2]); nor.push(N.x, N.y, N.z); uv.push(0, v[j][3]);
          C.copy(A).lerp(B, v[j][3]); col.push(C.r, C.g, C.b);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return g;
  }
  /* strap-leaf material: sways from the tip, no dark back faces */
  function bladeMaterial(U, sway = 0.05) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: T.DoubleSide, vertexColors: true });
    m.onBeforeCompile = s => {
      s.uniforms.uTime = U.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 ip = modelMatrix[3].xyz;
            #ifdef USE_INSTANCING
              ip += instanceMatrix[3].xyz;
            #endif
            float b = position.y * position.y;
            transformed.x += b * ${sway.toFixed(3)} * sin( uTime * 1.5 + ip.x * 1.1 + ip.z * .7 );
            transformed.z += b * ${(sway * 0.6).toFixed(3)} * cos( uTime * 1.2 + ip.x * .6 + ip.z * 1.3 ); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', SOFT_FRAG);
    };
    m.customProgramCacheKey = () => 'blade' + sway;
    return m;
  }

  const tint = (g, hex) => {
    const c = new T.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    return g;
  };

  /* ---------- plants: each returns a geometry with colours baked in, base at y = 0 ---------- */
  const plant = {
    tuft: (seed = 1, base = '#3f5a24', tip = '#a9bf62') => clumpGeo({ n: 46, h: 0.62, lean: 0.5, w: 0.035, base, tip, seed }),
    /* kangaroo paw: strap leaves, tall stems, clawed flowers */
    paw(seed, flower, throat) {
      const r = rng(seed), list = [clumpGeo({ n: 30, h: 0.5, lean: 0.34, w: 0.05, base: '#355425', tip: '#7fa04a', seed })];
      for (let i = 0; i < 8; i++) {
        const a = r() * TAU, l = 0.12 + r() * 0.26, h = 0.78 + r() * 0.42, x = Math.cos(a) * l, z = Math.sin(a) * l;
        list.push(tint(limb([[x * 0.2, 0, z * 0.2], [x * 0.55, h * 0.55, z * 0.55], [x, h, z]], 0.013, 0.009, 4, 5).toNonIndexed(), '#7d2f22'));
        for (let k = 0; k < 6; k++) {
          const b = a + (k - 2.5) * 0.42, up = 0.05 + 0.035 * Math.abs(k - 2.5), q = 0.055;
          list.push(tint(place(new T.CapsuleGeometry(0.02, 0.1, 2, 5), x + Math.cos(b) * q, h + up, z + Math.sin(b) * q, Math.sin(b) * 0.8, 0, -Math.cos(b) * 0.8).toNonIndexed(), k % 2 ? flower : throat));
        }
      }
      return merge(list);
    },
    /* Xanthorrhoea, the South Australian grass tree */
    grassTree(seed, trunk = 0.8) {
      const r = rng(seed), list = [];
      for (let i = 0; i < 6; i++) list.push(tint(place(new T.CylinderGeometry(0.17 + 0.02 * r(), 0.19 + 0.02 * r(), trunk / 6 + 0.02, 11), 0, (i + 0.5) * trunk / 6, 0, 0, r() * 3).toNonIndexed(), i % 2 ? '#2a211b' : '#38291f'));
      const skirt = clumpGeo({ n: 90, h: 0.62, lean: 0, w: 0.022, droop: 1.1, base: '#7a6238', tip: '#b89a5a', seed: seed + 3, ball: 1 }); place(skirt, 0, trunk - 0.05, 0);
      const crown = clumpGeo({ n: 330, h: 0.98, lean: 0, w: 0.024, droop: 0.34, base: '#4b6a35', tip: '#a7c07a', seed, ball: 1 }); place(crown, 0, trunk + 0.03, 0);
      list.push(skirt, crown);
      list.push(tint(place(new T.CylinderGeometry(0.022, 0.028, 0.7, 6), 0, trunk + 0.4, 0).toNonIndexed(), '#8a7a4c'));
      list.push(tint(place(new T.CylinderGeometry(0.028, 0.045, 0.95, 8), 0, trunk + 1.2, 0).toNonIndexed(), '#e6d9b0'));
      return merge(list);
    },
    agave(seed, a = '#5f8579', b = '#b9d1bd') {
      const r = rng(seed), pos = [], nor = [], uv = [], col = [], A = new T.Color(a), B = new T.Color(b), C = new T.Color();
      const N = 22;
      for (let i = 0; i < N; i++) {
        const an = i * 2.39996, k = i / N, tilt = lerp(0.18, 1.35, k), len = lerp(0.62, 0.34, k), w = lerp(0.15, 0.08, k);
        const d = new T.Vector3(Math.cos(an) * Math.cos(tilt), Math.sin(tilt), Math.sin(an) * Math.cos(tilt)), s = new T.Vector3(-Math.sin(an), 0, Math.cos(an)), u = new T.Vector3().crossVectors(s, d).normalize();
        if (u.y < 0) u.negate();
        const at = (t, side, lift) => new T.Vector3().addScaledVector(d, len * t).addScaledVector(s, side).addScaledVector(u, lift).add(new T.Vector3(0, 0.05, 0));
        const ring = [[0, 0.55], [0.35, 1], [0.7, 0.62], [1, 0]].map(([t, f]) => [at(t, w * f * 0.5, 0.03 * f), at(t, 0, -0.025 * f), at(t, -w * f * 0.5, 0.03 * f), t]);
        for (let j = 0; j < 3; j++) for (const [p, q] of [[0, 1], [1, 2]]) {
          const quad = [ring[j][p], ring[j][q], ring[j + 1][q], ring[j + 1][p]], t = [ring[j][3], ring[j][3], ring[j + 1][3], ring[j + 1][3]];
          for (const m of [0, 1, 2, 0, 2, 3]) {
            pos.push(quad[m].x, quad[m].y, quad[m].z); uv.push(0, 0);
            const nn = u.clone().addScaledVector(s, p === 0 ? -0.35 : 0.35).normalize(); nor.push(nn.x, nn.y, nn.z);
            C.copy(A).lerp(B, t[m] * 0.9 + 0.1 * r()); col.push(C.r, C.g, C.b);
          }
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      return g;
    },
    /* everlasting daisies: a low mat of leaves and open flowers */
    daisy(seed, petal = '#ffffff', eye = '#f2b51d') {
      const r = rng(seed), list = [clumpGeo({ n: 34, h: 0.16, lean: 0.24, w: 0.04, base: '#48662c', tip: '#90ad5e', seed })];
      for (let i = 0; i < 11; i++) {
        const a = r() * TAU, l = Math.sqrt(r()) * 0.25, h = 0.17 + r() * 0.1, s = 0.045 + r() * 0.02;
        list.push(tint(place(new T.CylinderGeometry(s, s * 0.5, 0.012, 9), Math.cos(a) * l, h, Math.sin(a) * l, r() * 0.5 - 0.25, 0, r() * 0.5 - 0.25).toNonIndexed(), petal));
        list.push(tint(place(new T.SphereGeometry(s * 0.42, 6, 4), Math.cos(a) * l, h + 0.008, Math.sin(a) * l).toNonIndexed(), eye));
      }
      return merge(list);
    }
  };

  window.GardenKit = { T, TAU, clamp, lerp, ss, easeBack, rng, noise, fbm, place, merge, rbox, limb, boulder, inside, shapeOf, slab, curve, edging, tex, speckle, grain, timberTex, SOFT_FRAG, foliage, clumpGeo, bladeMaterial, leafMaterial, tint, plant };
})();
