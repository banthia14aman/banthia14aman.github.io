// The card as a real object: a rounded slab with a gold edge, lacquer and foil that answer the light, and a back.
// <mayura-card> holds a flat picture of the card; when the browser can draw 3D, one shared canvas takes its place.
// Hover, focus and Enter, or a tap turns it over. Without WebGL2 the picture simply stays.
const W = 3032, H = 1912, PX = 2048;                       // drawing units (as in art/card_maps.py) and texture width
const CW = 8.56, CH = 5.398, DEPTH = .11, R = .34;         // the card in centimetres, a bank card's size
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const can3D = (() => { let ok; return () => (ok ??= (() => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } })()); })();

/* ------------------------------------------------------------ the design, drawn three times: colour, surface, height */

// surface packs roughness in green and metal in blue, the channels a glTF-style material reads
const INK = {
  color: { gold: '#ffcb82', base: '#730a13', ivory: '#fbf7ee', navy: '#14163a', enamel: (c) => c },
  surface: { gold: 'rgb(0,56,255)', base: 'rgb(0,88,0)', ivory: 'rgb(0,150,0)', navy: 'rgb(0,150,0)', enamel: () => 'rgb(0,58,0)' },
  height: { gold: '#fff', base: '#606060', ivory: '#707070', navy: '#707070', enamel: () => '#8c8c8c' },
};
const RINGS = [[36, 760, 985, 0, 8], [36, 735, 870, .5, 6], [24, 440, 690, 0, 8], [24, 440, 570, .5, 6]];
const ENAMEL = [[16, 250, 392, 0, '#0b4a3a'], [16, 232, 318, .5, '#f3efe6'], [12, 120, 215, 0, '#1a2670'], [8, 38, 108, 0, '#d8930f']];
const CIRCLES = [[735, 9], [707, 5], [418, 9], [222, 6], [112, 6]];

function petal(c, n, i, r1, r2, turn, fat = 1.2) {
  const t = ((i + turn) / n) * 2 * Math.PI, w = Math.PI / n, b = r1 + (r2 - r1) * .6, p = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  c.beginPath(); c.moveTo(...p(r1, t - w)); c.quadraticCurveTo(...p(b, t - w * fat), ...p(r2, t)); c.quadraticCurveTo(...p(b, t + w * fat), ...p(r1, t + w)); c.closePath();
}
function rosette(c, ink, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = c.fillStyle = ink.gold; c.lineJoin = 'round';
  const dot = (r, a, s2) => { c.beginPath(); c.arc(r * Math.cos(a), r * Math.sin(a), s2, 0, 7); };
  for (const [n, a, b, t, w] of RINGS) for (let i = 0; i < n; i++) { c.lineWidth = w; petal(c, n, i, a, b, t); c.stroke(); c.lineWidth = 4; petal(c, n, i, a, a + (b - a) * .62, t, .62); c.stroke(); }
  for (const [r, w] of CIRCLES) { c.lineWidth = w; dot(0, 0, r); c.stroke(); }
  for (let i = 0; i < 96; i++) { dot(721, (i / 96) * 2 * Math.PI, 6); c.fill(); }
  c.lineWidth = 8;
  for (const [n, a, b, t, col] of ENAMEL) for (let i = 0; i < n; i++) { petal(c, n, i, a, b, t); c.fillStyle = ink.enamel(col); c.fill(); c.stroke(); }
  c.fillStyle = ink.gold; dot(0, 0, 34); c.fill(); c.restore();
}
function box(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function spaced(c, s, x, y, gap) { for (const ch of s) { c.fillText(ch, x, y); x += c.measureText(ch).width + gap; } return x - gap; }
/** The name in at most two lines: long names get smaller, never cut. */
function nameLines(c, name, max) {
  for (let size = 155; ; size -= 9) {
    c.font = `${size}px Marcellus, serif`; const lines = [''];
    for (const w of name.split(/\s+/)) { const t = `${lines.at(-1)} ${w}`.trim(); if (!lines.at(-1) || c.measureText(t).width <= max) lines[lines.length - 1] = t; else lines.push(w); }
    if (size <= 60 || (lines.length < 3 && lines.every((l) => c.measureText(l).width <= max))) return [lines, size];
  }
}
function front(c, ink, f) {
  rosette(c, ink, 2230, 956, 1); c.fillStyle = ink.gold;
  c.font = '196px Marcellus, serif'; spaced(c, 'MAYURA', 230, 392, 30);
  if (!f.name) return;
  c.font = '500 88px Figtree, sans-serif'; c.fillText(f.until, 236, 1700);
  c.font = '500 118px Figtree, sans-serif'; spaced(c, f.code, 236, 1572, 12);
  const [lines, size] = nameLines(c, f.name, 1000); c.font = `${size}px Marcellus, serif`;
  lines.reverse().forEach((l, i) => c.fillText(l, 236, 1410 - i * size * 1.12));
}
function back(c, ink, f) {
  const q = f.qr && typeof window.qrcode === 'function' ? window.qrcode(0, 'M') : null;
  if (!q) return rosette(c, ink, W / 2, H / 2, .84);
  q.addData(f.qr); q.make();
  rosette(c, ink, 985, 956, .72);
  const n = q.getModuleCount(), S = 900, x = 1880, y = 400, m = S / (n + 8);
  c.fillStyle = ink.ivory; box(c, x, y, S, S, 26); c.fill(); c.strokeStyle = ink.gold; c.lineWidth = 12; c.stroke();
  c.fillStyle = ink.navy; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect(x + (k + 4) * m, y + (r + 4) * m, m + .6, m + .6);
  c.fillStyle = ink.gold; c.font = '500 118px Figtree, sans-serif';
  const wide = [...f.code].reduce((a, ch) => a + c.measureText(ch).width + 14, -14); spaced(c, f.code, x + (S - wide) / 2, 1480, 14);
}
function draw(canvas, kind, side, f) {
  const c = canvas.getContext('2d'), ink = INK[kind];
  c.setTransform(PX / W, 0, 0, PX / W, 0, 0); c.fillStyle = ink.base; c.fillRect(0, 0, W, H);
  c.strokeStyle = ink.gold; c.lineWidth = 10; box(c, 74, 74, W - 148, H - 148, 66); c.stroke();
  c.save(); box(c, 98, 98, W - 196, H - 196, 46); c.clip(); side(c, ink, f); c.restore();
}

/* ------------------------------------------------------------ one stage for the whole page */

let T, stage, host, loading;
async function build() {
  T = await import('../vendor/three-0.188.0.card.min.js');
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = T.VSMShadowMap; gl.setClearColor(0, 0);
  gl.domElement.setAttribute('aria-hidden', 'true');
  gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stage = null; loading = Promise.reject(new Error('lost')); loading.catch(() => {}); if (host) flat(host); });
  const scene = new T.Scene(), cam = new T.PerspectiveCamera();

  // A small studio to reflect: dim walls, two soft boxes, and a thin slanted light that runs across the foil as the card moves
  const room = new T.Scene(), glow = (w, h, x, y, z, k, col, turn = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); m.rotateZ(turn); room.add(m); };
  room.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.MeshBasicMaterial({ color: new T.Color('#8d8178'), side: T.BackSide })));
  glow(.7, 16, -3.4, .5, 11, 5, '#fff1dc', -.5); glow(8, 7, -11, 5, 3.5, 5, '#ffe6c4'); glow(12, 5, 2, 11, 3, 4, '#fff6ea'); glow(5, 9, 11, -1, 3, 2, '#cfe0ff'); glow(16, 7, 0, -11, 1, .8, '#ffe2c4');
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(room, .02).texture;

  const sun = new T.DirectionalLight('#fff0dc', 2.7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 9; sun.shadow.blurSamples = 16; sun.shadow.bias = -.0006;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ color: '#2c1410', opacity: .4 })); floor.receiveShadow = true;
  scene.add(sun, sun.target, floor);

  const shape = (g = 0) => { const s = new T.Shape(), x = CW / 2 - g, y = CH / 2 - g, r = R - g; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const B = .022, slab = new T.ExtrudeGeometry(shape(B), { depth: DEPTH - 2 * B, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelSegments: 4, curveSegments: 14 }); slab.translate(0, 0, -(DEPTH - 2 * B) / 2);
  const edge = new T.MeshStandardMaterial({ color: '#e3ae5c', metalness: 1, roughness: .2 });
  const pose = new T.Group(), turn = new T.Group(); pose.rotation.order = 'ZYX'; pose.add(turn); scene.add(pose);
  const body = new T.Mesh(slab, edge); body.castShadow = true; turn.add(body);
  const flatGeo = new T.ShapeGeometry(shape(B), 14); { const p = flatGeo.attributes.position, uv = flatGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CW + .5, p.getY(i) / CH + .5); }
  const face = (side) => {
    const maps = Object.fromEntries(['color', 'surface', 'height'].map((k) => { const cv = document.createElement('canvas'); cv.width = PX; cv.height = Math.round(PX * H / W); const t = new T.CanvasTexture(cv); t.anisotropy = gl.capabilities.getMaxAnisotropy(); if (k === 'color') t.colorSpace = T.SRGBColorSpace; return [k, t]; }));
    const mat = new T.MeshPhysicalMaterial({ map: maps.color, roughnessMap: maps.surface, metalnessMap: maps.surface, roughness: 1, metalness: 1, bumpMap: maps.height, bumpScale: 1.6, clearcoat: .42, clearcoatRoughness: .06 });
    const m = new T.Mesh(flatGeo, mat), g = new T.Group(); m.position.z = DEPTH / 2 + .0015; g.add(m); turn.add(g);
    return { g, paint(f) { for (const k in maps) { draw(maps[k].image, k, side, f); maps[k].needsUpdate = true; } } };
  };
  const obverse = face(front), reverse = face(back);
  await Promise.race([Promise.all(['155px Marcellus', '500 118px Figtree'].map((f) => document.fonts?.load(f))), new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
  return { gl, scene, cam, sun, floor, pose, turn, obverse, reverse, a: 0, va: 0, flip: 0, tx: 0, ty: 0, x: 0, y: 0, drop: 0, last: 0, raf: 0 };
}

/* Where the card is: lying on the carved marble of the home page, seen by the same camera as art/render.py, or held up to the reader. */
const RAD = Math.PI / 180;
const MARBLE = { wide: { iw: 2000, ih: 1080, px: 1, py: .5, cam: [-5.9, -19, 21], aim: [-5.9, .4, 0], tan: (18 / 38) * (1080 / 2000), rot: 17 }, tall: { iw: 1080, ih: 1200, px: .5, py: .4, cam: [0, -14, 27], aim: [0, .6, 0], tan: 18 / 48, rot: 12 } };
function frame() {
  const s = stage, { gl, cam } = s, onMarble = host.dataset.on === 'marble', w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  if (onMarble) {
    const m = window.matchMedia('(max-width:860px)').matches ? MARBLE.tall : MARBLE.wide, k = Math.max(w / m.iw, h / m.ih), fw = m.iw * k, fh = m.ih * k;   // the same crop as object-fit: cover
    cam.up.set(0, 0, 1); cam.fov = 2 * Math.atan(m.tan) / RAD; cam.aspect = fw / fh; cam.near = 5; cam.far = 80; cam.position.set(...m.cam); cam.lookAt(...m.aim); cam.setViewOffset(fw, fh, (fw - w) * m.px, (fh - h) * m.py, w, h); cam.updateMatrixWorld();
    gl.setSize(w, h); gl.domElement.style.inset = '0';
    s.pose.rotation.set(5 * RAD, -4 * RAD, m.rot * RAD); s.rest = 1.5; s.pose.position.set(0, 0, s.rest); s.floor.position.set(0, 0, .95); s.sun.shadow.radius = 8; s.sun.position.set(-16.4, -6.8, 11); s.scene.environmentRotation.set(-42 * RAD, 0, 0);
    s.reverse.g.rotation.set(Math.PI, 0, 0);
    s.pose.updateMatrixWorld(); const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new T.Vector3(x * CW / 2, y * CH / 2, 0).applyMatrix4(s.pose.matrixWorld).project(cam)), X = v.map((p) => (p.x + 1) * 50), Y = v.map((p) => (1 - p.y) * 50);
    Object.assign(host.btn.style, { left: `${Math.min(...X)}%`, right: `${100 - Math.max(...X)}%`, top: `${Math.min(...Y)}%`, bottom: `${100 - Math.max(...Y)}%` });
  } else {
    const cw = w * 1.36, ch = h * 1.6, see = (ch / w) * CW, fov = 26;   // room round the card for the turn and its shadow
    cam.up.set(0, 1, 0); cam.clearViewOffset(); cam.fov = fov; cam.aspect = cw / ch; cam.near = 1; cam.far = 80; cam.position.set(0, 0, see / 2 / Math.tan(fov * RAD / 2) + DEPTH / 2); cam.lookAt(0, 0, 0);
    gl.setSize(cw, ch); gl.domElement.style.inset = `${-(ch - h) / 2}px auto auto ${-(cw - w) / 2}px`;
    s.pose.rotation.set(0, 0, 0); s.rest = 0; s.pose.position.set(0, 0, 0); s.floor.position.set(0, 0, -1.3); s.sun.shadow.radius = 16; s.sun.position.set(-5, 9, 15); s.scene.environmentRotation.set(0, 0, 0);
    s.reverse.g.rotation.set(0, Math.PI, 0); host.btn.style.inset = '0';
  }
  cam.updateProjectionMatrix(); kick();
}
function tick(now) {
  const s = stage; if (!s || !host) return; s.raf = 0;
  const onMarble = host.dataset.on === 'marble', want = s.flip * Math.PI; let dt = Math.min((now - s.last) / 1000 || .016, .1); s.last = now;
  if (calm()) { s.a = want; s.va = 0; s.tx = s.x; s.ty = s.y; s.drop = 0; }
  for (; dt > 0; dt -= 1 / 120) { const h = Math.min(dt, 1 / 120); s.va += ((want - s.a) * 34 - s.va * 10.4) * h; s.a += s.va * h; const e = 1 - Math.exp(-7 * h); s.tx += (s.x - s.tx) * e; s.ty += (s.y - s.ty) * e; s.drop -= s.drop * (1 - Math.exp(-3.4 * h)); }
  const up = Math.abs(Math.sin(s.a));
  if (onMarble) { s.turn.rotation.set(s.a + s.ty * .07 + s.drop * .16, s.tx * .07, 0); s.pose.position.set(0, -up * 1.1, s.rest + up * 2.35 + s.drop + Math.abs(s.tx) * .18); }
  else { s.turn.rotation.set(s.ty * .2, s.a + s.tx * .24, 0, 'XYZ'); s.pose.position.z = -up * 1.2; }
  s.gl.render(s.scene, s.cam);
  if (Math.abs(want - s.a) + Math.abs(s.va) + Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) + s.drop > .004) kick();
}
function kick() { if (stage && !stage.raf) { stage.raf = requestAnimationFrame(tick); } }
const flip = (el, on) => { el.btn.setAttribute('aria-pressed', on); if (stage && host === el) { stage.flip = on ? 1 : 0; stage.last = performance.now(); kick(); } };

function flat(el) { el.classList.remove('live'); el.btn?.remove(); el.dispatchEvent(new CustomEvent('flat', { bubbles: true })); }
async function show(el) {
  if (!can3D()) return flat(el);
  try { stage = await (loading ??= build()); } catch (e) { console.warn('The 3D card is off, so its picture stays.', e); return flat(el); }
  if (!el.isConnected || !stage) return;
  const s = stage, d = el.dataset, f = { name: d.name || '', code: d.code || '', until: d.until || '', qr: d.qr || '' }, moved = !host?.isConnected || host.dataset.on !== d.on;
  host = el; el.prepend(s.gl.domElement); el.append(el.btn);
  const a = `${f.name}|${f.code}|${f.until}`, b = f.qr + f.code; if (a !== s.a1) { s.a1 = a; s.obverse.paint(f); } if (f.qr ? b !== s.b1 : s.b1 !== '') { s.b1 = f.qr ? b : ''; s.reverse.paint(f); }
  if (moved) { s.a = s.va = s.flip = s.x = s.y = s.tx = s.ty = 0; s.drop = d.on === 'marble' && !calm() ? 5 : 0; s.last = performance.now(); }
  el.btn.setAttribute('aria-pressed', !!s.flip);
  el.size ??= new ResizeObserver(() => { if (host === el && stage) frame(); }); el.size.observe(el);
  frame(); el.classList.add('live');
}

if (window.customElements && !customElements.get('mayura-card')) customElements.define('mayura-card', class extends window.HTMLElement {
  connectedCallback() {
    if (!this.btn) {
      const b = this.btn = document.createElement('button'); b.type = 'button'; b.className = 'turn'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', `${this.dataset.label || 'The Mayura card'}. Turn it over`);
      let mouse = false;
      b.addEventListener('pointerenter', (e) => { mouse = e.pointerType === 'mouse'; if (mouse) flip(this, true); });
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { flip(this, false); this.lean(0, 0); } mouse = false; });
      b.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = b.getBoundingClientRect(); this.lean(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); });
      b.addEventListener('click', () => { if (!mouse) flip(this, b.getAttribute('aria-pressed') !== 'true'); });
    }
    show(this);
  }
  disconnectedCallback() { this.size?.disconnect(); }
  lean(x, y) { if (stage && host === this) { stage.x = x; stage.y = y; if (!stage.raf) stage.last = performance.now(); kick(); } }
});
