import * as T from '../vendor/three.module.min.js';
import * as scan from './scan.js';
import { makeHead, growHair, growBeard, paint, sway, STYLES, SIDES, ENDS, cutName } from './hair.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)');
const COLORS = { 'Jet black': '#1f1716', 'Dark brown': '#3a2015', 'Chestnut': '#5a2c17', 'Copper': '#a3451b', 'Honey': '#b9802f', 'Blonde': '#c4984a', 'Platinum': '#cdc4b2', 'Silver': '#9aa0aa', 'Cherry red': '#a5121d', 'Electric blue': '#1747c9', 'Purple': '#5a2496', 'Green': '#14713f' };
const SKINS = { 'Deep': '#4a2817', 'Rich': '#663a22', 'Brown': '#87502f', 'Bronze': '#a5693f', 'Tan': '#b57b4c', 'Sand': '#c9905f', 'Light': '#d69f76', 'Fair': '#e2b492' };
const BEARDS = ['Clean', 'Stubble', 'Mustache', 'Goatee', 'Chin strap', 'Short', 'Full', 'Long'];
const START = { style: 'twists', side: 'Mid', length: 'Medium', size: 'Medium', color: 'Jet black', tips: 'None', ends: 'None', beard: 'Short', beardColor: 'Match', skin: 'Brown' };
const styleOf = id => STYLES.find(s => s.id === id);
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } } };
const clean = s => { // never trust saved data blindly
  const o = { ...START, ...(s && typeof s === 'object' ? s : {}) }, ok = (k, list) => { if (!list.includes(o[k])) o[k] = START[k] };
  ok('style', STYLES.map(x => x.id)); ok('side', Object.keys(SIDES)); ok('length', ['Short', 'Medium', 'Long', 'Extra long']); ok('size', ['Small', 'Medium', 'Jumbo']); ok('color', Object.keys(COLORS)); ok('tips', ['None', ...Object.keys(COLORS)]); ok('ends', Object.keys(ENDS)); ok('beard', BEARDS); ok('beardColor', ['Match', ...Object.keys(COLORS)]); ok('skin', Object.keys(SKINS));
  return Object.fromEntries(Object.keys(START).map(k => [k, o[k]]));
};
const ONLY3D = true; // On you and Real photos are switched off for now. Set to false to bring both back.
let mode = !ONLY3D && ['3d', 'photo', 'real'].includes(store.get('cornerchair-mode')) ? store.get('cornerchair-mode') : '3d';
if (ONLY3D) { document.body.classList.add('only3d'); $('modes').hidden = true }
let look = clean(store.get('cornerchair-mirror')), saved = (store.get('cornerchair-saved') || []).slice?.(0, 3) || [];

/* ---------- words ---------- */
const lengthOf = l => { const s = styleOf(l.style); return s.len ? (s.len.includes(l.length) ? l.length : s.len[s.len.length - 1]) : null };
const describe = l => {
  const s = styleOf(l.style), out = [s.name], L = lengthOf(l);
  if (L) out.push(L.toLowerCase() + ' length');
  if (s.size) out.push({ Small: 'small', Medium: 'medium', Jumbo: 'jumbo' }[l.size] + ' size');
  if (s.sides) out.push(cutName(l.side).toLowerCase());
  if (l.style !== 'bald') out.push(l.color.toLowerCase() + (l.tips !== 'None' ? ' with ' + l.tips.toLowerCase() + ' tips' : ''));
  if (s.ends && l.ends !== 'None') out.push(l.ends.toLowerCase());
  out.push({ Clean: 'no beard', Stubble: 'stubble', Mustache: 'mustache', Goatee: 'goatee', 'Chin strap': 'chin strap', Short: 'short beard', Full: 'full beard', Long: 'long beard' }[l.beard] + (l.beard !== 'Clean' && l.beardColor !== 'Match' && l.beardColor !== l.color ? ' in ' + l.beardColor.toLowerCase() : ''));
  return out.join(', ');
};

/* ---------- 3D stage ---------- */
let stage = null;
async function makeStage(canvas) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false }); r.setPixelRatio(Math.min(Math.max((devicePixelRatio || 1) * 1.5, 2), 2.5)); // drawn finer than the screen, then shrunk, so strands stay thin and smooth
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.setClearColor(0, 0);
  r.debug.checkShaderErrors = false; // checking makes the browser stop and wait
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, .5, 40), turn = new T.Group(), rig = new T.Group(); scene.add(rig); rig.add(turn);
  /* soft studio light for reflections */
  const room = new T.Scene(), box = (c, i, x, y, z, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); room.add(m) };
  room.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: '#1b2438', side: T.BackSide })));
  box('#fff4e6', 9, -6, 5, 7, 4, 6, 1); box('#ffffff', 5, 0, 10, 0, 9, .5, 6); box('#8fabff', 5, 9, 2, -3, 1, 8, 4); box('#ff8a78', 2.5, -9, 1, -5, 1, 7, 3); box('#ffffff', 2.2, 6, 1, 8, 3, 5, 1);
  const pm = new T.PMREMGenerator(r); scene.environment = pm.fromScene(room, .03).texture; scene.environmentIntensity = .62; pm.dispose();
  const key = new T.DirectionalLight('#fff1e0', 2.5); key.position.set(-3.2, 4.2, 5.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -3, near: 1, far: 16 }); scene.add(key);
  const rim = new T.DirectionalLight('#7fa0ff', 1.7); rim.position.set(5, 2.5, -4); const rim2 = new T.DirectionalLight('#ff6a55', 1); rim2.position.set(-5, 1.5, -4.5); scene.add(rim, rim2);
  const fill = new T.HemisphereLight('#ffffff', '#6b5f55', 0); scene.add(fill);
  const head = makeHead(); turn.add(head.group);
  /* fresh cut: a small glint on each temple corner of the line-up when a new cut lands */
  const star = document.createElement('canvas'); star.width = star.height = 128; { const x = star.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.14, 'rgba(255,248,230,.9)'); g.addColorStop(.45, 'rgba(255,238,205,.14)'); g.addColorStop(1, 'rgba(255,238,205,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? 6 : 64; x.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d) } x.fill() }
  const hg = head.group.children[0].geometry, corner = new T.Vector3(); { const P = hg.attributes.position, D = hg.attributes.aSd; let best = 1e9; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (x < 0 || z < 0) continue; const e = Math.abs(D.getX(i)) * 3 + Math.abs(Math.atan2(x, z) - .86) + Math.abs(y - .5); if (e < best) { best = e; corner.set(x, y, z) } } }
  const starMap = new T.CanvasTexture(star), glints = [1, -1].map(sx => { const g = new T.Sprite(new T.SpriteMaterial({ map: starMap, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, toneMapped: false })); g.position.set(corner.x * sx * 1.05, corner.y * 1.02, corner.z * 1.05); g.renderOrder = 10; g.visible = false; turn.add(g); return g });
  const s = { angle: -.42, aim: -.42, pop: 1, blink: 0, gl: 2, dirty: true }; let hair, beard, beardKey = '', raf = 0, last = 0, holding = false;
  const wipe = (o, keep) => { if (!o) return; o.traverse(m => { if (m.geometry) { m.geometry.dispose(); if (!keep && m.material.dispose && !m.material.userData.shared) m.material.dispose() } }); turn.remove(o) };
  /* hair physics: two springs, one for the middle of each strand and a looser one for the tips */
  const ph = { head: s.angle, hv: 0, l1: 0, v1: 0, l2: 0, v2: 0, fl: 0 };
  const physics = dt => {
    const sec = dt / 1000, hv = (s.angle - ph.head) / sec, acc = (hv - ph.hv) / sec, n = Math.ceil(dt / 8), h = sec / n; ph.head = s.angle; ph.hv = hv;
    for (let i = 0; i < n; i++) { ph.v1 += (-90 * ph.l1 - 7 * ph.v1 - acc) * h; ph.l1 += ph.v1 * h; ph.v2 += (-34 * ph.l2 - 3.8 * ph.v2 - acc) * h; ph.l2 += ph.v2 * h }
    if (Math.abs(ph.l1) > .34) { ph.l1 = .34 * Math.sign(ph.l1); ph.v1 = 0 } if (Math.abs(ph.l2) > .62) { ph.l2 = .62 * Math.sign(ph.l2); ph.v2 = 0 }
    ph.fl += (Math.min(.07, hv * hv * .00035) - ph.fl) * (1 - Math.exp(-dt / 140)); // spinning throws the hair outward a little
    const busy = Math.abs(ph.l1) + Math.abs(ph.l2) > .003 || Math.abs(ph.v1) + Math.abs(ph.v2) > .03 || ph.fl > .002;
    if (!busy) ph.l1 = ph.v1 = ph.l2 = ph.v2 = ph.fl = 0;
    sway.uLag.value.set(ph.l1, (ph.l2 - ph.l1) * .8); sway.uFlare.value = ph.fl; return busy;
  };
  const kick = () => { if (!calm.matches) { ph.v1 += 1.6; ph.v2 -= 1; ph.fl = .04 } }; // new hair drops in and settles
  const wear = (l, what) => {
    const L = { ...l, length: lengthOf(l) || 'Medium' };
    if (what !== 'paint' && what !== 'beard') { const old = hair; hair = growHair(L, head.u); turn.add(hair); wipe(old); kick(); s.topAim = new T.Box3().setFromObject(hair).max.y; if (!isFinite(s.topAim)) s.topAim = 0; s.topAim = Math.max(s.topAim, 1 + ({ hightop: .62, afro: .42, frohawk: .34, twisthawk: .3, spikes: .16, curls: .14 }[L.style] || 0)); /* fur styles grow past their mesh, so they get a set height */ if (s.top == null || calm.matches) s.top = s.topAim; s.fit?.(); if (!calm.matches) s.gl = -.35 }
    const faded = l.style !== 'bald' && l.side !== 'Full', key = l.beard + faded;
    if (key !== beardKey) { beardKey = key; const old = beard; beard = growBeard(l.beard, faded); if (beard) turn.add(beard); wipe(old); head.setBeard(l.beard); head.u.uBeard.value = l.beard === 'Stubble' ? .62 : 1 }
    paint.uHair.value.set(COLORS[l.color]); paint.uTips.value = l.tips === 'None' ? 0 : 1; paint.uTip.value.set(COLORS[l.tips === 'None' ? l.color : l.tips]); paint.uBrd.value.set(COLORS[l.beardColor === 'Match' ? l.color : l.beardColor]);
    head.skin.color.set(SKINS[l.skin]); head.face.color.set(SKINS[l.skin]); if (s.meColor) { head.skin.color.copy(s.meColor); head.face.color.copy(s.meColor) } s.dirty = true; go();
  };
  const frameUp = (w, h, view) => { cam.aspect = w / h; const lift = view || s.ghost ? 0 : Math.max(0, (s.top ?? 0) - 1) / 1.68, hh = view?.h || 1.66 + lift, need = Math.max(hh, (view?.w || 1.5) / cam.aspect), y = view?.y ?? -.13 + lift; /* tall styles pull the camera back so the top is never cut off */ if (!view) { s.need = need; s.cy = y } cam.position.set(0, y + .25, need / Math.tan(12 * Math.PI / 180)); cam.lookAt(0, y, 0); cam.updateProjectionMatrix() };
  const draw = () => { turn.rotation.y = s.angle; const p = s.pop;
    glints.forEach((g, i) => { const t = s.gl - i * .2, k = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 1.5 : 0, q = g.position, f = Math.min(1, Math.max(0, ((q.z * Math.cos(s.angle) - q.x * Math.sin(s.angle)) / q.length() - .1) / .4)), v = k * f; g.visible = v > .01; g.scale.setScalar(.06 + .5 * v); g.material.rotation = t * 1.1 * (i ? -1 : 1); g.material.opacity = Math.min(1, v * 1.5) }); if (hair) hair.scale.set(p, p, p); head.lids.forEach(l => { l.rotation.x = -.2 + .82 * s.blink }); r.render(scene, cam) };
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setSize(w, h, false); frameUp(w, h); s.dirty = true; go() }; s.fit = fit;
  let slow = 0;
  const tick = t => {
    raf = 0; const gap = t - last, dt = Math.min(50, gap || 16); last = t; let more = false;
    if (gap > 38 && gap < 250) { if (++slow > 14 && r.getPixelRatio() > 1) { slow = 0; r.setPixelRatio(Math.max(1, r.getPixelRatio() * .8)); r.setSize(canvas.clientWidth, canvas.clientHeight, false) } } else if (gap < 30) slow = Math.max(0, slow - 1); // weaker devices get a slightly softer picture instead of a jerky one
    if (Math.abs(s.aim - s.angle) > .0008) { s.angle += (s.aim - s.angle) * (calm.matches ? 1 : 1 - Math.exp(-dt / 85)); more = true } else s.angle = s.aim;
    if (s.pop < 1) { s.pop = Math.min(1, s.pop + (1 - s.pop) * (1 - Math.exp(-dt / 55)) + .0004); more = true }
    if (s.gl < 1.2) { s.gl += dt / 800; more = true }
    if (s.topAim != null && Math.abs(s.topAim - s.top) > .003) { s.top += (s.topAim - s.top) * (1 - Math.exp(-dt / 140)); frameUp(canvas.clientWidth, canvas.clientHeight); more = true }
    if (s.shut) { s.blink += dt / 75 * s.shut; if (s.blink >= 1) { s.blink = 1; s.shut = -1 } if (s.blink <= 0) { s.blink = 0; s.shut = 0 } more = true }
    if (calm.matches) { sway.uLag.value.set(0, 0); sway.uFlare.value = 0 } else if (physics(dt)) more = true;
    if (more || s.dirty) { s.dirty = false; draw() } if (more) go();
  };
  const go = () => { if (!raf) { raf = requestAnimationFrame(tick) } };
  /* drag to turn */
  let x0 = 0, a0 = 0, lx = 0, lt = 0, vx = 0;
  canvas.addEventListener('pointerdown', e => { if (s.ghost) return; holding = true; x0 = lx = e.clientX; lt = e.timeStamp; vx = 0; a0 = s.aim; canvas.setPointerCapture(e.pointerId) });
  canvas.addEventListener('pointermove', e => { if (holding) { const gap = e.timeStamp - lt; if (gap > 0) { vx = vx * .5 + (e.clientX - lx) / gap * .5; lx = e.clientX; lt = e.timeStamp } s.aim = a0 + (e.clientX - x0) / canvas.clientWidth * 4.4; go() } });
  canvas.addEventListener('pointerup', e => { if (holding && !calm.matches && e.timeStamp - lt < 90) { s.aim += Math.max(-2, Math.min(2, vx * 150 / canvas.clientWidth * 4.4)); go() } holding = false }); // a quick flick keeps the head turning a bit
  canvas.addEventListener('pointercancel', () => { holding = false });
  setInterval(() => { if (!calm.matches && !document.hidden && !s.shut && Math.cos(s.angle) > 0) { s.shut = 1; go() } }, 4600);
  /* get every kind of hair ready in the background, so the page never freezes */
  const warm = new T.Group(), base = { side: 'Mid', length: 'Short', size: 'Jumbo', ends: 'White beads' };
  warm.add(growHair({ ...base, style: 'buzz' }, head.u), growHair({ ...base, style: 'twisttail' }, head.u)); turn.add(warm);
  await Promise.race([r.compileAsync(scene, cam), new Promise(ok => setTimeout(ok, 25000))]);
  wipe(warm, true); // keep the prepared effects so later styles appear without a pause
  new ResizeObserver(() => { fit(); canvas.dispatchEvent(new Event('fit')) }).observe(canvas); fit();
  const lights = () => { const g = s.ghost, m = !!s.meColor; rim.intensity = g ? 0 : m ? 1 : 1.7; rim2.intensity = g ? 0 : m ? .6 : 1; fill.intensity = g ? 1.15 : m ? .8 : 0; scene.environmentIntensity = g ? .3 : m ? .45 : .62; if (!g) key.intensity = m ? 1.6 : 2.5 };
  const ghost = on => { s.ghost = !!on; head.setGhost(on); fit(); if (on) s.angle = s.aim = 0; else { tone(); turn.scale.x = 1; track(null) } lights(); s.dirty = true; go() };
  /* the person's own face on the 3D head */
  const capture = (angle = 0) => { turn.rotation.y = angle; scene.updateMatrixWorld(true); cam.updateMatrixWorld(); const M = turn.matrixWorld.clone(), VP = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), nm = new T.Matrix3().getNormalMatrix(M), cp = cam.position.clone(), W = canvas.clientWidth, H = canvas.clientHeight, v = new T.Vector3(), n = new T.Vector3(), d = new T.Vector3();
    return (x, y, z, nx, ny, nz) => { v.set(x, y, z).applyMatrix4(M); n.set(nx, ny, nz).applyMatrix3(nm).normalize(); d.copy(cp).sub(v).normalize(); const f = n.dot(d); v.applyMatrix4(VP); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, f] } };
  const meHead = (tex, map, color) => { head.setMe(tex, map); s.meColor = tex ? color : null; lights(); s.dirty = true; go() };
  /* light the hair like the photo: how bright, how warm, and which side the light comes from */
  const tone = t => { r.toneMappingExposure = t ? t.exp : 1.12; key.color.set(t ? t.color : '#fff1e0'); key.intensity = t ? 2.1 : 2.5; key.position.set(t ? t.side * 5 : -3.2, 4.2, 5.5); s.dirty = true; go() };
  /* face scan: lock the head to a tracked face (screen position, size, and how it is turned), or let it go */
  const track = p => {
    if (!p) { rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.scale.set(1, 1, 1); turn.position.y = 0; turn.visible = true }
    else { const wpp = 2 * s.need / canvas.clientHeight; turn.visible = !p.lost; turn.position.y = .14; rig.position.set((p.x - canvas.clientWidth / 2) * wpp, s.cy - (p.y - canvas.clientHeight / 2) * wpp, 0); rig.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); rig.scale.set(p.w * wpp / 1.392, p.h * wpp / 1.484, (p.w / 1.392 + p.h / 1.484) / 2 * wpp) }
    s.dirty = true; go();
  };
  const wide = k => { turn.scale.x = k; s.dirty = true; go() };
  const spot = () => { const q = (x, y, z) => { const v = new T.Vector3(x, y, z).project(cam); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight] }, t = q(0, .56, .8), b = q(0, -1.03, .62), l = q(-.71, -.15, .2), r2 = q(.71, -.15, .2); return { cx: t[0], cy: (t[1] + b[1]) / 2, rx: (r2[0] - l[0]) / 2 * turn.scale.x, ry: (b[1] - t[1]) / 2 } }; // where the face sits on screen
  const shot = (w, h, l, angle, view, type = 'image/webp', q = .86, pose) => { // a still picture of any look
    const was = s.ghost, sx = turn.scale.x, held = [rig.position.clone(), rig.quaternion.clone(), rig.scale.clone(), turn.position.y, turn.visible]; if (was) { head.setGhost(false); turn.scale.x = 1; track(null) }
    const keep = { ...look }, gl = s.gl; if (l) wear(l); s.gl = pose?.[3] ?? 2; const a = s.angle, pr = r.getPixelRatio(), pop = s.pop; s.angle = angle ?? a; s.pop = 1; const bl = s.blink; s.blink = 0; const lag = sway.uLag.value.clone(), fl = sway.uFlare.value; sway.uLag.value.set(pose ? pose[0] : 0, pose ? pose[1] : 0); sway.uFlare.value = pose ? pose[2] : 0; r.setPixelRatio(1); r.setSize(w, h, false); frameUp(w, h, view); draw();
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0); s.angle = a; s.pop = pop; s.blink = bl; sway.uLag.value.copy(lag); sway.uFlare.value = fl; r.setPixelRatio(pr); if (l) wear(keep); s.gl = gl; if (was) { head.setGhost(true); turn.scale.x = sx; s.angle = s.aim; rig.position.copy(held[0]); rig.quaternion.copy(held[1]); rig.scale.copy(held[2]); turn.position.y = held[3]; turn.visible = held[4] } fit(); draw(); return type ? c.toDataURL(type, q) : c;
  };
  return { wear, shot, ghost, spot, tone, wide, track, capture, meHead, grab: () => { draw(); return canvas }, at: head.at, face: a => { const full = Math.PI * 2; s.aim = a + Math.round((s.aim - a) / full) * full; go() }, nudge: a => { s.aim += a; go() }, pop: () => { if (!calm.matches) { s.pop = .955; go() } } };
}

/* ---------- controls ---------- */
const swatch = (n, hex) => `<i style="background:${hex}"></i><span>${n}</span>`;
const group = (title, key, list, draw, cls = '') => `<fieldset class="${cls}"><legend>${title}</legend><div class="opts">${list.map(n => `<label><input type="radio" name="${key}" value="${n}"><span class="o">${draw ? draw(n) : n}</span></label>`).join('')}</div></fieldset>`;
const sets = [...new Set(STYLES.map(s => s.set))];
$('p-hair').innerHTML = sets.map(t => `<fieldset class="tiles"><legend>${t}</legend><div class="opts">${STYLES.filter(s => s.set === t).map(s => `<label><input type="radio" name="style" value="${s.id}"><span class="o"><img src="img/styles/${s.id}.webp" width="220" height="220" alt="" loading="lazy">${s.name}</span></label>`).join('')}</div></fieldset>`).join('');
$('p-cut').innerHTML = group('Sides', 'side', Object.keys(SIDES), cutName) + group('Length', 'length', ['Short', 'Medium', 'Long', 'Extra long']) + group('Size of each one', 'size', ['Small', 'Medium', 'Jumbo']) + group('Ends', 'ends', Object.keys(ENDS)) + '<p class="none" id="no-cut" hidden>Nothing to adjust on a clean shave. Pick another style to change the sides and length.</p>';
$('p-color').innerHTML = group('Hair color', 'color', Object.keys(COLORS), n => swatch(n, COLORS[n]), 'sw') + group('Tips', 'tips', ['None', ...Object.keys(COLORS)], n => n === 'None' ? '<i class="no"></i><span>None</span>' : swatch(n, COLORS[n]), 'sw') + group('Beard color', 'beardColor', ['Match', ...Object.keys(COLORS)], n => n === 'Match' ? '<i class="no"></i><span>Same as hair</span>' : swatch(n, COLORS[n]), 'sw');
$('p-beard').innerHTML = group('Beard', 'beard', BEARDS, n => n === 'Clean' ? 'No beard' : n);
$('p-you').innerHTML = group('Skin tone', 'skin', Object.keys(SKINS), n => swatch(n, SKINS[n]), 'sw');

const pips = n => Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
const show = () => {
  const s = styleOf(look.style), L = lengthOf(look);
  document.querySelectorAll('.panels input').forEach(i => { i.checked = i.value === (i.name === 'length' ? L : look[i.name]) });
  const box = n => document.querySelector(`#p-cut input[name=${n}]`).closest('fieldset');
  box('side').hidden = !s.sides; box('length').hidden = !s.len; box('size').hidden = !s.size; box('ends').hidden = !s.ends; $('no-cut').hidden = !!s.sides;
  document.querySelectorAll('[name=length]').forEach(i => { i.closest('label').hidden = s.len && !s.len.includes(i.value) });
  $('name').textContent = $('tag').textContent = s.name; $('desc').textContent = describe(look).split(', ').slice(1).join(', ');
  $('time').innerHTML = pips(s.time); $('time').setAttribute('aria-label', s.time + ' out of 5'); $('care').innerHTML = pips(s.care); $('care').setAttribute('aria-label', s.care + ' out of 5');
  $('count').textContent = `${STYLES.indexOf(s) + 1} / ${STYLES.length}`; $('flat').src = `img/styles/${s.id}.webp`;
  if (mode === 'real') { const im = $('real'); im.onerror = () => { im.onerror = null; im.src = `img/styles/${s.id}.webp`; $('soon').hidden = false }; $('soon').hidden = true; im.src = `img/real/${s.id}.webp`; im.alt = s.name; $('desc').textContent = 'A real photo of this style, fresh out of the chair.' }
  store.set('cornerchair-mirror', look);
};
const change = (next, what) => { look = clean({ ...look, ...next }); realOff(); show(); if (stage) { stage.wear(look, what); if (what !== 'paint') stage.pop() } if (what !== 'paint' && what !== 'beard' && !calm.matches) { const g = document.querySelector('.ring'); g.classList.remove('fresh'); void g.offsetWidth; g.classList.add('fresh') } };
document.querySelector('.panels').addEventListener('change', e => { const { name, value } = e.target; if (name) change({ [name]: value }, { color: 'paint', tips: 'paint', beardColor: 'paint', skin: 'paint', beard: 'beard' }[name] || 'hair') });
const step = n => { const i = STYLES.findIndex(s => s.id === look.style), s = STYLES[(i + n + STYLES.length) % STYLES.length]; change({ style: s.id }, 'hair'); document.querySelector(`[name=style][value=${s.id}]`).closest('label').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }) };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
const any = a => a[Math.floor(Math.random() * a.length)];
$('shuffle').onclick = () => { let s; do s = any(STYLES); while (s.id === look.style || s.id === 'bald'); change({ style: s.id, side: any(Object.keys(SIDES)), length: any(s.len || ['Medium']), size: any(['Small', 'Medium', 'Jumbo']), color: Math.random() < .6 ? any(['Jet black', 'Dark brown', 'Chestnut']) : any(Object.keys(COLORS)), tips: Math.random() < .3 ? any(Object.keys(COLORS)) : 'None', ends: Math.random() < .3 ? any(Object.keys(ENDS)) : 'None', beard: any(BEARDS), beardColor: 'Match' }) };
document.querySelectorAll('[data-turn]').forEach(b => b.onclick = () => stage?.face(+b.dataset.turn));
$('view').addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stage?.nudge(e.key === 'ArrowLeft' ? -.35 : .35) } });

/* tabs */
const tabs = [...document.querySelectorAll('[role=tab]')];
const open = t => { tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on }); document.querySelector('.panels').scrollTop = 0 };
tabs.forEach((t, i) => { t.onclick = () => open(t); t.onkeydown = e => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (k) { e.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; open(n); n.focus() } } });

/* saved looks */
let hush; const say = t => { clearTimeout(hush); hush = setTimeout(() => { $('said').textContent = ''; $('toast').classList.remove('on') }, 6000); $('said').textContent = ''; $('toast').textContent = t; $('toast').classList.add('on'); requestAnimationFrame(() => { $('said').textContent = t }) };
const slots = () => {
  $('slots').innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const s = saved[i], b = document.createElement('button'); b.type = 'button';
    if (s && s.look) { const im = new Image(); im.alt = ''; im.src = /^data:image\/(webp|png|jpeg);base64,/.test(s.pic || '') ? s.pic : `img/styles/${clean(s.look).style}.webp`; b.append(im); b.setAttribute('aria-label', `Wear saved look ${i + 1}: ${describe(clean(s.look))}`); b.onclick = () => { change(clean(s.look)); say('Look ' + (i + 1) + ' is on') } }
    else { b.textContent = i + 1; b.disabled = true; b.setAttribute('aria-label', `Slot ${i + 1} is empty`) }
    $('slots').append(b);
  }
};
$('save').onclick = () => { saved = [{ look: { ...look }, pic: stage?.shot(132, 132, null, -.42, { h: 1.35, w: 1.35, y: .02 }) }, ...saved].slice(0, 3); const ok = store.set('cornerchair-saved', saved); slots(); say(ok ? 'Look saved' : 'Saved until you close this page') };
$('book').onclick = () => { store.set('cornerchair-look', { text: describe(look), service: styleOf(look.style).service }) };


/* ---------- three mirrors: the 3D model, your own photo, real photos ---------- */
const me = $('me'), cam = $('cam'), fitP = { u: 0, v: 0, m: 1, m0: 1, tilt: 0, turn: 0, wide: 1, auto: false, pose: null, photo: false }, live = { on: false, id: 0, views: [], hold: 0, sign: 0 }; let hasMe = false, calmT;
/* turn what the face tracker found into where the 3D head should sit on screen */
const rigFrom = (r, map, flip) => { const a = map(r.a), b = map(r.b), t = map(r.top), c = map(r.chin), yaw = flip ? -r.yaw : r.yaw, pitch = r.pitch - .155;
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(.5, Math.cos(yaw)) * fitP.wide, h: Math.hypot(t[0] - c[0], t[1] - c[1]) / Math.max(.6, Math.cos(pitch)), yaw, pitch, roll: (flip ? -r.roll : r.roll) - fitP.tilt * Math.PI / 180 } };
const place = () => { // keep the photo lined up with the 3D hair
  if (!stage || !hasMe || live.on || me3d) return; const g = stage.spot(), k = fitP.m * 2 * g.ry;
  me.style.transform = `translate(${g.cx}px,${g.cy}px) rotate(${fitP.auto ? 0 : fitP.tilt}deg) scale(${k}) translate(${-fitP.u}px,${-fitP.v}px)`;
  const rm = $('realme'), rc = rm.crop; if (rm.naturalWidth && rc) rm.style.transform = me.style.transform + ` translate(${rc.x}px,${rc.y}px) scale(${rc.w / rm.naturalWidth},${rc.h / rm.naturalHeight})`; // the AI picture sits exactly over the part of the photo that was sent
  if (mode === 'photo') stage.track(fitP.auto ? rigFrom(fitP.pose, ([x, y]) => [g.cx + (x - fitP.u) * k, g.cy + (y - fitP.v) * k], false) : null);
  const o = $('guide'); o.style.left = g.cx - g.rx + 'px'; o.style.top = g.cy - g.ry + 'px'; o.style.width = g.rx * 2 + 'px'; o.style.height = g.ry * 2 + 'px';
};
/* read the photo: brightness, warmth and which side of the face is lit */
const lightOf = (src, w, h, cx, cy, fh, flip) => {
  if (!stage || !w) return; const n = 96, c = document.createElement('canvas'); c.width = n; c.height = Math.max(1, Math.round(n * h / w));
  let d; try { const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height); d = x.getImageData(0, 0, c.width, c.height).data } catch { return }
  const f = n / w, lin = v => (v / 255) ** 2.2, x0 = (cx - fh * .3) * f, x1 = (cx + fh * .3) * f, xm = cx * f, y0 = (cy - fh * .28) * f, y1 = (cy + fh * .3) * f;
  let R = 0, B = 0, L = 0, nl = 0, Rt = 0, nr = 0; const lum = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4, r = lin(d[i]), g = lin(d[i + 1]), b = lin(d[i + 2]), l = .2126 * r + .7152 * g + .0722 * b; R += r; B += b; lum.push(l); if (x >= x0 && x <= x1 && y >= y0 && y <= y1) { if (x < xm) { L += l; nl++ } else { Rt += l; nr++ } } }
  lum.sort((a, b) => a - b); const hi = lum[Math.floor(lum.length * .9)] || .5, k = Math.min(1.25, Math.max(.8, 1 + (Math.sqrt((R + .001) / (B + .001)) - 1) * .45)), top = Math.max(1, k, 1 / k);
  const a = nl ? L / nl : 0, b2 = nr ? Rt / nr : 0, side = a + b2 > 0 ? Math.max(-1, Math.min(1, (b2 - a) / (a + b2) * 4)) : 0;
  stage.tone({ exp: Math.min(1.4, Math.max(.62, .66 + hi * .62)), color: new T.Color(Math.min(1, k), 1 / top + (1 - 1 / top) * .6, Math.min(1, 1 / k)), side: flip ? -side : side });
};
const light = () => { if (hasMe && !live.on && !me3d) lightOf(me, me.naturalWidth, me.naturalHeight, fitP.u, fitP.v, 1 / fitP.m, false) };
const adjusting = () => { document.body.classList.add('adjust'); clearTimeout(calmT); calmT = setTimeout(() => { document.body.classList.remove('adjust'); light() }, 1800) };
const zoomBy = z => { fitP.m = Math.min(fitP.m0 * 4, Math.max(fitP.m0 / 4, fitP.m * z)); $('zoom').value = Math.log2(fitP.m / fitP.m0); place(); adjusting() };
let photoTurn = 0;
const usePhoto = async src => {
  const turn = ++photoTurn; // if a second photo is chosen while the first is still being read, the first one stops here
  await new Promise((ok, no) => { me.onload = ok; me.onerror = no; me.src = src }); if (turn !== photoTurn) return;
  const w = me.naturalWidth, h = me.naturalHeight; let box = null; stopScan(true); exit3d(true); stage?.ghost(true); realCache.clear(); realOff();
  $('wait').textContent = 'Finding your face'; $('wait').hidden = false;
  try { box = await scan.read(me, w, h) } catch { } if (turn !== photoTurn) return; $('wait').hidden = true;
  fitP.auto = !!box; fitP.pose = box; fitP.photo = true; document.body.classList.toggle('auto', !!box);
  if (box) { const hx = box.top[0] + (box.top[0] - box.chin[0]) * .05, hy = box.top[1] + (box.top[1] - box.chin[1]) * .05; Object.assign(fitP, { u: (hx + box.chin[0]) / 2, v: (hy + box.chin[1]) / 2, m: .8 / Math.hypot(hx - box.chin[0], hy - box.chin[1]) }) } // found the face: the hair fits itself
  else Object.assign(fitP, { u: w / 2, v: h * .43, m: 1 / (h * .5) });
  fitP.m0 = fitP.m; fitP.tilt = fitP.turn = 0; fitP.wide = 1; $('zoom').value = $('tilt').value = $('turnr').value = 0; $('wide').value = 1; stage?.wide(1); stage?.face(0); hasMe = true; document.body.classList.add('hasme'); place(); light(); adjusting();
  $('fits').hidden = !!box; $('fitb').setAttribute('aria-expanded', !box); sweep(); $('m3d').classList.toggle('next', !!box);
  if (look.beard !== 'Clean') change({ beard: 'Clean' }, 'beard'); // the photo already shows their own face, so no beard is added unless they pick one
  say(box ? 'Found your face. Next: tap Make it 3D to spin your look, then See it for real.' : 'No face found. Drag and size the photo so your face fills the outline.');
};
let lastUrl; const pick = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (!f.type.startsWith('image/')) { say('That file is not a picture.'); return } if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(f); usePhoto(lastUrl).catch(() => say('That picture would not open. Try another one.')) };
$('pick').onchange = pick;
/* see it for real: an AI service redraws the photo with the chosen cut. Each new picture costs money, so it always asks first */
const REAL_MAX = 3, realme = $('realme'), realCache = new Map(); let realBusy = false, faceShot = null;
const SHAPES = { '9:16': 9 / 16, '2:3': 2 / 3, '3:4': 3 / 4, '1:1': 1, '4:3': 4 / 3, '3:2': 3 / 2, '16:9': 16 / 9 };
const realKey = () => [look.style, look.side, lengthOf(look), look.size, look.color, look.tips, look.ends].join('|'); // the real picture only changes the hair, so the beard choice is not part of it
const today = () => new Date().toDateString();
const realLeft = () => { const s = store.get('cornerchair-real'); return REAL_MAX - (s && s.day === today() ? s.n : 0) };
function realOff() { document.body.classList.remove('realon'); $('realb').textContent = 'See it for real' }
const realFrom = () => { const f = me3d && faceShot && faceShot.src !== me ? faceShot : null; return f ? { img: f.src, w: f.w, h: f.h, cx: (f.pose.top[0] + f.pose.chin[0]) / 2, cy: (f.pose.top[1] + f.pose.chin[1]) / 2 } : { img: me, w: me.naturalWidth, h: me.naturalHeight, cx: fitP.u, cy: fitP.v } };
const realShow = (src, crop) => new Promise((ok, no) => { realme.onload = () => { realme.crop = crop || { x: 0, y: 0, w: me.naturalWidth, h: me.naturalHeight }; document.body.classList.add('realon'); $('realb').textContent = 'Back to 3D hair'; if (!me3d) { place(); sweep() } ok() }; realme.onerror = no; if (src.startsWith('data:')) realme.removeAttribute('crossorigin'); else realme.crossOrigin = 'anonymous'; realme.src = src });
const small = () => { // the AI only draws a few picture shapes, so send the closest one, cut around the face, and remember which part it was
  const f = realFrom(), shape = Object.keys(SHAPES).reduce((a, b) => Math.abs(Math.log(SHAPES[b] / (f.w / f.h))) < Math.abs(Math.log(SHAPES[a] / (f.w / f.h))) ? b : a), r = SHAPES[shape], w = Math.min(f.w, f.h * r), h = w / r, x = Math.min(f.w - w, Math.max(0, f.cx - w / 2)), y = Math.min(f.h - h, Math.max(0, f.cy - h * .45));
  const k = Math.min(1, 1024 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(f.img, x, y, w, h, 0, 0, c.width, c.height);
  return { image: c.toDataURL('image/jpeg', .88), shape, crop: { x, y, w, h } } };
const realMake = async () => {
  if (realBusy) return; realBusy = true; const key = realKey(), s = styleOf(look.style); $('wait').textContent = 'Making your real picture. About 15 seconds.'; $('wait').hidden = false; $('realb').disabled = true;
  try {
    const sent = small(), r = await fetch('api/real', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: sent.image, shape: sent.shape, style: look.style, side: s.sides ? look.side : null, length: lengthOf(look), size: s.size ? look.size : null, color: look.color, tips: look.tips, ends: s.ends ? look.ends : 'None', beard: look.beard, beardColor: look.beardColor }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.image) throw new Error(j.error || ([404, 405, 501].includes(r.status) ? 'off' : 'fail'));
    const c = store.get('cornerchair-real'); store.set('cornerchair-real', { day: today(), n: (c && c.day === today() ? c.n : 0) + 1 });
    realCache.set(key + (me3d ? '|3d' : ''), { src: j.image, crop: sent.crop }); if (key === realKey() && mode === 'photo' && hasMe) await realShow(j.image, sent.crop); say(me3d ? 'Here is the real picture.' : 'Here is the real picture. Drag the white line to compare.');
  } catch (e) {
    say({ off: 'Real pictures are not switched on here yet.', limit: 'You have used your 3 real pictures for today. Come back tomorrow, or book the look.', funds: 'Real pictures are taking a break. Please try again later.', key: 'Real pictures are taking a break. Please try again later.', blocked: 'That photo could not be used. Try a different one.', big: 'That photo is too large. Try a smaller one.' }[e.message] || 'The real picture did not come through. Please try again.');
  }
  $('wait').hidden = true; $('realb').disabled = false; realBusy = false;
};
$('realb').onclick = () => {
  if (!hasMe || live.on || realBusy) return; if (document.body.classList.contains('realon')) { realOff(); return }
  const hit = realCache.get(realKey() + (me3d ? '|3d' : '')); if (hit) { realShow(hit.src, hit.crop).catch(() => { }); return } // already made: shown again at no charge
  const left = realLeft(); if (left <= 0) { say('You have used your 3 real pictures for today. Come back tomorrow, or book the look.'); return }
  $('realleft').textContent = `You have ${left} real picture${left === 1 ? '' : 's'} left today.`; $('realask').showModal();
};
$('realgo').onclick = () => { $('realask').close(); realMake() }; $('realno').onclick = () => $('realask').close();
/* before and after: the white line wipes the new hair off the photo */
const floor = document.querySelector('.floor'), ba = $('ba'); let baRaf = 0, tipT;
const setBa = v => { v = Math.min(100, Math.max(0, v)); floor.style.setProperty('--ba', v); floor.classList.toggle('cmp', v > 3); ba.setAttribute('aria-valuenow', Math.round(v)); ba.setAttribute('aria-valuetext', v < 3 ? 'New hair showing' : v > 97 ? 'Your photo as it was' : Math.round(v) + ' percent of your photo as it was') };
function sweep() { cancelAnimationFrame(baRaf); if (calm.matches) { setBa(0); return } const t0 = performance.now() + 350, f = t => { const k = Math.min(1, Math.max(0, (t - t0) / 1200)); setBa(100 * (1 - k) ** 3); if (k < 1) baRaf = requestAnimationFrame(f) }; setBa(100); baRaf = requestAnimationFrame(f) } // a new photo starts bare, then the hair wipes on
function tip() { floor.classList.add('tip'); clearTimeout(tipT); tipT = setTimeout(() => floor.classList.remove('tip'), 6000) }
{ let held = false; const at = e => { const r = floor.getBoundingClientRect(); setBa((e.clientX - r.left) / r.width * 100) };
  ba.addEventListener('pointerdown', e => { held = true; floor.classList.add('drag'); cancelAnimationFrame(baRaf); floor.classList.remove('tip'); ba.setPointerCapture(e.pointerId); at(e) });
  ba.addEventListener('pointermove', e => { if (held) at(e) }); const off = () => { held = false; floor.classList.remove('drag') }; ba.addEventListener('pointerup', off); ba.addEventListener('pointercancel', off);
  ba.addEventListener('keydown', e => { const now = +ba.getAttribute('aria-valuenow'), v = { ArrowLeft: now - 5, ArrowRight: now + 5, Home: 0, End: 100 }[e.key]; if (v != null) { e.preventDefault(); cancelAnimationFrame(baRaf); setBa(v) } }) }
/* one finished picture: the photo, the hair and the shop name */
const picture = () => {
  if (me3d) { const o = document.createElement('canvas'); o.width = realme.naturalWidth; o.height = realme.naturalHeight; o.getContext('2d').drawImage(realme, 0, 0); return stamp(o) } // in the 3D view the saved picture is the real one
  const v = $('view'), w = v.clientWidth, h = v.clientHeight, sc = Math.min(3, Math.max(2, devicePixelRatio || 1)), g = stage.spot(), k = fitP.m * 2 * g.ry, flat = fitP.auto || !fitP.tilt;
  const all = document.createElement('canvas'); all.width = Math.round(w * sc); all.height = Math.round(h * sc); const x = all.getContext('2d');
  x.fillStyle = '#0a1122'; x.fillRect(0, 0, all.width, all.height); x.save(); x.scale(sc, sc); x.translate(g.cx, g.cy); x.rotate((fitP.auto ? 0 : fitP.tilt) * Math.PI / 180); x.scale(k, k); x.translate(-fitP.u, -fitP.v); const real = document.body.classList.contains('realon'), rc = realme.crop; x.drawImage(me, 0, 0); if (real && rc) x.drawImage(realme, rc.x, rc.y, rc.w, rc.h); x.restore();
  if (!real) x.drawImage(stage.grab(), 0, 0, all.width, all.height);
  const l = flat ? Math.max(0, g.cx - fitP.u * k) : 0, t = flat ? Math.max(0, g.cy - fitP.v * k) : 0, r = flat ? Math.min(w, g.cx + (me.naturalWidth - fitP.u) * k) : w, b = flat ? Math.min(h, g.cy + (me.naturalHeight - fitP.v) * k) : h; // trim to the photo itself
  const out = document.createElement('canvas'); out.width = Math.max(1, Math.round((r - l) * sc)); out.height = Math.max(1, Math.round((b - t) * sc)); const o = out.getContext('2d'); o.drawImage(all, -Math.round(l * sc), -Math.round(t * sc));
  return stamp(out);
};
function stamp(out) { const o = out.getContext('2d'), f = Math.max(14, Math.round(out.height * .045)), words = 'CORNER CHAIR  /  ' + styleOf(look.style).name.toUpperCase(); o.font = `800 ${f}px ${getComputedStyle($('name')).fontFamily}`; o.textBaseline = 'middle';
  const tw = o.measureText(words).width; o.fillStyle = 'rgba(11,20,40,.88)'; o.fillRect(0, out.height - f * 1.9, tw + f * 1.2, f * 1.9); o.fillStyle = '#fff'; o.fillText(words, f * .6, out.height - f * .9); return out }
$('savep').onclick = () => { if (!stage || !hasMe) return; let c; try { c = picture() } catch { say('That picture could not be saved.'); return }
  c.toBlob(b => { if (!b) { say('That picture could not be saved.'); return } const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `corner-chair-${look.style}.jpg`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); say('Picture saved. Look in your downloads.') }, 'image/jpeg', .92) };
/* live scan: the camera runs like a mirror and the hair follows the head */
const mapCam = ([x, y]) => { const c = $('view'), W = c.clientWidth, H = c.clientHeight, vw = cam.videoWidth, vh = cam.videoHeight, k = Math.max(W / vw, H / vh); return [W - ((x - vw / 2) * k + W / 2), (y - vh / 2) * k + H / 2] };
const STEPS = ['Look straight at the camera', 'Slowly turn toward one shoulder', 'Now slowly turn toward the other shoulder'];
const coach = t => { $('coach').textContent = t };
const scanStep = async () => { // guided scan: three pictures (front and both sides), taken by themselves when the head is in place
  if (!live.on || cam.readyState < 2 || !cam.videoWidth) return; let r = null; const vw = cam.videoWidth, vh = cam.videoHeight; try { r = await scan.read(cam, vw, vh, performance.now()) } catch { }
  if (!live.on) return; const n = live.views.length, tag = `${n + 1} of 3: `;
  if (!r) { live.hold = 0; coach('Move your face into view'); return }
  const size = Math.hypot(r.top[0] - r.chin[0], r.top[1] - r.chin[1]) / vh, yaw = Math.abs(r.yaw);
  if (size < .28) { live.hold = 0; coach('Come a little closer'); return }
  const ok = n === 0 ? yaw < .1 && Math.abs(r.roll) < .2 : yaw > .4 && yaw < .8 && (n === 1 || Math.sign(r.yaw) === -live.sign);
  coach(tag + (n > 0 && yaw >= .8 ? 'A little less' : STEPS[n])); if (!ok) { live.hold = 0; return }
  if (++live.hold < 3) return; live.hold = 0; // steady for three looks in a row: take it
  const c = document.createElement('canvas'); c.width = vw; c.height = vh; c.getContext('2d').drawImage(cam, 0, 0); live.views.push({ src: c, w: vw, h: vh, pose: r }); if (n === 1) live.sign = Math.sign(r.yaw);
  const box = $('shotbox'); box.classList.remove('snap'); void box.offsetWidth; box.classList.add('snap');
  if (live.views.length === 3) { const views = live.views; coach('Building your 3D head'); stopScan(true); fitP.photo = false; fitP.auto = false; try { await build3d(views, true) } catch (e) { console.info('Mirror: 3D head failed.', e.message); hasMe = false; document.body.classList.remove('hasme', 'auto'); say('The scan did not work. Try again in better light.') } }
};
const loop = async () => { if (!live.on) return; await scanStep(); if (live.on) live.id = requestAnimationFrame(loop) };
const stopScan = quiet => { const was = live.on; live.on = false; cancelAnimationFrame(live.id); cam.srcObject?.getTracks().forEach(t => t.stop()); cam.srcObject = null; document.body.classList.remove('scan'); $('scanb').textContent = 'Scan my face'; if (was && !quiet) { hasMe = fitP.photo; document.body.classList.toggle('hasme', hasMe); document.body.classList.toggle('auto', hasMe && fitP.auto); if (hasMe) { place(); light() } else stage?.track(null) } };
const startScan = async given => {
  if (!stage) return; if (me3d) { exit3d(true); stage.ghost(true) } $('wait').textContent = 'Getting the scan ready'; $('wait').hidden = false;
  try {
    const stream = given || await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
    cam.srcObject = stream; await cam.play(); await scan.ready();
    live.on = true; live.views = []; live.hold = 0; live.sign = 0; hasMe = true; document.body.classList.remove('auto', 'noback'); document.body.classList.add('hasme', 'scan'); stage.track({ x: 0, y: 0, w: 1, h: 1, yaw: 0, pitch: 0, roll: 0, lost: true }); $('scanb').textContent = 'Stop scan'; coach('1 of 3: ' + STEPS[0]); loop(); say('Scan is on. Follow the three steps.');
  } catch (e) { cam.srcObject?.getTracks().forEach(t => t.stop()); cam.srcObject = null; say(e?.name === 'NotAllowedError' ? 'The camera was not allowed. You can choose a photo instead.' : 'The camera could not start here. You can choose a photo instead.') }
  $('wait').hidden = true;
};
$('scan').onclick = () => startScan(); $('scanb').onclick = () => live.on ? stopScan() : startScan();

/* your own face on the 3D head, so it can be spun around */
const FEAT = [[10, 0, .491], [151, 0, .344], [9, 0, .203], [168, 0, .023], [6, 0, -.066], [4, 0, -.35], [2, 0, -.455], [0, 0, -.578], [13, 0, -.611], [17, 0, -.74], [152, 0, -1.026], [33, -.448, -.033], [263, .448, -.033], [133, -.179, -.045], [362, .179, -.045], [159, -.337, .015], [386, .337, .015], [145, -.327, -.088], [374, .327, -.088], [61, -.257, -.6], [291, .257, -.6], [129, -.204, -.363], [358, .204, -.363], [234, -.699, -.141], [454, .699, -.141], [172, -.544, -.69], [397, .544, -.69], [50, -.501, -.313], [280, .501, -.313], [105, -.447, .25], [334, .447, .25], [148, -.12, -1.014], [377, .12, -1.014], [132, -.654, -.419], [361, .654, -.419], [136, -.468, -.78], [365, .468, -.78]]; // face tracker point, and where that point sits on the 3D head
const warpOf = (src, dst, unit) => { // a smooth bend that carries each src point exactly onto its dst point
  const n = src.length, U = q => q > 0 ? q * Math.log(q) : 0, S = src.map(p => [p[0] / unit, p[1] / unit]), A = [];
  for (let i = 0; i < n; i++) { const r = []; for (let j = 0; j < n; j++) r.push(U((S[i][0] - S[j][0]) ** 2 + (S[i][1] - S[j][1]) ** 2) + (i === j ? .002 : 0)); r.push(1, S[i][0], S[i][1], dst[i][0], dst[i][1]); A.push(r) }
  for (let k = 0; k < 3; k++) { const r = []; for (let j = 0; j < n; j++) r.push(k === 0 ? 1 : S[j][k - 1]); r.push(0, 0, 0, 0, 0); A.push(r) }
  const m = n + 3; for (let c = 0; c < m; c++) { let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c] || 1e-9; for (let r = 0; r < m; r++) if (r !== c) { const f = A[r][c] / d; if (f) for (let j = c; j < m + 2; j++) A[r][j] -= f * A[c][j] } }
  const wx = A.map((r, i) => r[m] / (r[i] || 1e-9)), wy = A.map((r, i) => r[m + 1] / (r[i] || 1e-9));
  return (x, y) => { x /= unit; y /= unit; let ox = wx[n] + wx[n + 1] * x + wx[n + 2] * y, oy = wy[n] + wy[n + 1] * x + wy[n + 2] * y; for (let i = 0; i < n; i++) { const u = U((x - S[i][0]) ** 2 + (y - S[i][1]) ** 2); ox += wx[i] * u; oy += wy[i] * u } return [ox, oy] };
};
let me3d = false, meTex = null;
const exit3d = quiet => { if (!me3d) return; realOff(); me3d = false; document.body.classList.remove('me3d', 'noback'); $('m3d').textContent = 'Make it 3D'; stage.meHead(null); stage.wear(look, 'paint'); if (!fitP.photo) { hasMe = false; document.body.classList.remove('hasme', 'auto') } if (!quiet) { stage.ghost(true); if (hasMe) { stage.face(fitP.turn); place(); light() } } };
/* build the head from one picture, or from the three pictures of a scan (front and both sides) */
const build3d = async (views, scanned) => {
  realOff(); if (scanned) { realCache.clear(); if (look.beard !== 'Clean') change({ beard: 'Clean' }, 'beard') } faceShot = views[0]; $('m3d').classList.remove('next');
  const cv = $('view'), cw = cv.clientWidth, ch = cv.clientHeight, keep = [fitP.wide, fitP.tilt]; if (scanned) { fitP.wide = 1; fitP.tilt = 0 }
  const cells = views.map(v => { const sc = Math.min(1, 800 / Math.max(v.w, v.h)); return { sc, w: Math.round(v.w * sc), h: Math.round(v.h * sc), x: 0 } }); let aw = 0; cells.forEach(c => { c.x = aw; aw += c.w }); const ah = Math.max(...cells.map(c => c.h));
  const at = document.createElement('canvas'); at.width = aw; at.height = ah; const ax = at.getContext('2d', { willReadFrequently: true }); views.forEach((v, i) => ax.drawImage(v.src, cells[i].x, 0, cells[i].w, cells[i].h));
  let first = null; const maps = views.map((v, i) => { // put the 3D head where the face is in this picture, then note where every point of the head lands
    const k = Math.min(cw / v.w, ch / v.h) * .8, ox = cw / 2 - v.w * k / 2, oy = ch / 2 - v.h * k / 2, p = rigFrom(v.pose, ([x, y]) => [ox + x * k, oy + y * k], false); first ||= p; stage.track(p);
    const cap = stage.capture(scanned ? 0 : fitP.turn), fh = Math.hypot(v.pose.top[0] - v.pose.chin[0], v.pose.top[1] - v.pose.chin[1]), toPhoto = (sx, sy) => [(sx - ox) / k, (sy - oy) / k], c = cells[i];
    const warp = warpOf(FEAT.map(([, x, y]) => { const q = stage.at(x, y), s = cap(q[0], q[1], q[2], 0, 0, 1); return toPhoto(s[0], s[1]) }), FEAT.map(([j]) => v.pose.pts[j]), fh);
    return (x, y, z, nx, ny, nz) => { const s = cap(x, y, z, nx, ny, nz), q = toPhoto(s[0], s[1]), o = warp(q[0], q[1]), f = Math.min(1, Math.max(0, (s[2] - .15) / .4)); return [(c.x + o[0] * c.sc) / aw, 1 - o[1] * c.sc / ah, f * f * (3 - 2 * f)] } });
  const none = [0, 0, 0], map = (x, y, z, nx, ny, nz) => { // one slot per picture; a single photo fills its second slot from the other side of the face, so a turned head still gets both cheeks
    if (maps.length > 1) return [maps[0](x, y, z, nx, ny, nz), maps[1](x, y, z, nx, ny, nz), maps[2] ? maps[2](x, y, z, nx, ny, nz) : none];
    const b = maps[0](-x, y, z, -nx, ny, nz); b[2] *= .8; return [maps[0](x, y, z, nx, ny, nz), b, none] };
  const v0 = views[0], c0 = cells[0], P = v0.pose.pts, fh0 = Math.hypot(v0.pose.top[0] - v0.pose.chin[0], v0.pose.top[1] - v0.pose.chin[1]), rs = [], gs = [], bs = [], rad = Math.max(2, Math.round(fh0 * c0.sc * .035)); // skin tone: the middle value from the cheeks and the bridge of the nose
  for (const i of [50, 280, 6, 205, 425]) { const d = ax.getImageData(Math.round(c0.x + P[i][0] * c0.sc) - rad, Math.round(P[i][1] * c0.sc) - rad, rad * 2, rad * 2).data; for (let j = 0; j < d.length; j += 4) { rs.push(d[j]); gs.push(d[j + 1]); bs.push(d[j + 2]) } }
  const mid = a => a.sort((p, q) => p - q)[a.length >> 1] / 255, color = new T.Color().setRGB(mid(rs), mid(gs), mid(bs), T.SRGBColorSpace).multiplyScalar(1.15);
  meTex?.dispose(); meTex = new T.CanvasTexture(at); meTex.colorSpace = T.SRGBColorSpace; meTex.anisotropy = 4;
  const ratio = Math.min(1.14, Math.max(.88, (first.w / 1.392) / (first.h / 1.484))); [fitP.wide, fitP.tilt] = keep;
  stage.ghost(false); stage.meHead(meTex, map, color); stage.wear(look, 'paint'); stage.wide(ratio); stage.face(-.42);
  me3d = true; hasMe = true; document.body.classList.add('hasme', 'me3d'); document.body.classList.toggle('noback', !!scanned); $('m3d').textContent = 'Back to my photo'; say('This is you in 3D. Spin it, try the styles, then press See it for real.');
};
const enter3d = async () => {
  if (!stage || me3d || live.on) return;
  if (!fitP.auto || !fitP.pose) { say('I need a clear view of your face first.'); return }
  await build3d([{ src: me, w: me.naturalWidth, h: me.naturalHeight, pose: fitP.pose }], false);
};
$('m3d').onclick = () => me3d ? exit3d() : enter3d().catch(() => say('That did not work on this picture. Try another one.'));
$('zoom').oninput = e => { fitP.m = fitP.m0 * 2 ** +e.target.value; place(); adjusting() };
$('tilt').oninput = e => { fitP.tilt = +e.target.value; place(); adjusting() };
$('turnr').oninput = e => { fitP.turn = +e.target.value; stage?.face(fitP.turn); adjusting() };
$('wide').oninput = e => { fitP.wide = +e.target.value; stage?.wide(fitP.auto || live.on ? 1 : fitP.wide); place(); adjusting() };
$('fitb').onclick = () => { const o = $('fits').hidden; $('fits').hidden = !o; $('fitb').setAttribute('aria-expanded', o); if (o) adjusting() };
{ /* drag to move the photo, pinch or scroll to size it */
  const c = $('view'), pts = new Map(); let gap = 0;
  const span = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) };
  const moving = () => !$('fits').hidden; // Adjust fit open: a drag moves the photo. Closed: a swipe changes the style
  c.addEventListener('pointerdown', e => { if (mode !== 'photo' || !hasMe || me3d) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); c.setPointerCapture(e.pointerId); if (pts.size === 2) gap = span(); if (moving() || pts.size === 2) adjusting() });
  c.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || mode !== 'photo') return; const k = fitP.m * 2 * stage.spot().ry, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) { if (!moving()) return; fitP.u -= dx / k; fitP.v -= dy / k; place(); adjusting() } else if (pts.size === 2) { const g = span(); if (gap > 0) zoomBy(g / gap); gap = g } });
  const up = e => { pts.delete(e.pointerId) }; c.addEventListener('pointercancel', up);
  c.addEventListener('pointerup', e => { const p = pts.get(e.pointerId), one = pts.size === 1; up(e); if (!p || !one || moving()) return; const dx = e.clientX - p.x0, dy = e.clientY - p.y0; if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1) });
  c.addEventListener('wheel', e => { if (mode !== 'photo' || !hasMe || me3d) return; e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.06 : 1 / 1.06) }, { passive: false });
  c.addEventListener('keydown', e => { if (mode !== 'photo' || !hasMe || me3d) return; const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d && !moving()) { e.stopImmediatePropagation(); if (d[0]) { e.preventDefault(); step(-d[0]) } return } if (d) { e.preventDefault(); e.stopImmediatePropagation(); const k = fitP.m * 2 * stage.spot().ry; fitP.u += d[0] * 6 / k; fitP.v += d[1] * 6 / k; place(); adjusting() } }, true);
  c.addEventListener('fit', place);
}
const setMode = m => {
  mode = m; store.set('cornerchair-mode', m); document.body.dataset.mode = m;
  document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  if (m !== '3d') open(tabs[0]); if (m === 'photo' && $('t-you').getAttribute('aria-selected') === 'true') open(tabs[0]);
  $('view').setAttribute('aria-label', m === 'photo' ? 'Your photo with the chosen hair on it. Swipe, or use the left and right arrow keys, to change the style.' : 'Your character in 3D. Drag, or use the left and right arrow keys, to turn the head.');
  if (m !== 'photo') stopScan(); exit3d(true);
  if (stage) { stage.ghost(m === 'photo'); if (m === '3d') stage.face(-.42); else if (m === 'photo' && hasMe) { stage.wide(fitP.auto ? 1 : fitP.wide); stage.face(fitP.turn); light() } place() }
  show();
};
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
document.body.dataset.mode = mode;

show(); slots();
await new Promise(r => setTimeout(r, 60)); // let the menu appear before the heavy 3D work
try { $('flat').hidden = false; const s = await makeStage($('view')); s.wear(look); stage = s; $('flat').hidden = true; document.body.classList.add('live'); window.mirror = { sway, face: stage.face, wear: stage.wear, shot: stage.shot, START, STYLES, setMode, usePhoto, fitP, place, picture, setBa, realShow, realOff, light, spot: stage.spot, startScan, stopScan, scanStep, live, enter3d, exit3d }; setMode(mode) } catch (e) { console.info('Mirror: showing still pictures instead.', e.message);  $('flat').hidden = false; $('view').hidden = true; $('turns').hidden = true; document.body.classList.add('no3d'); if (mode === 'photo') mode = '3d'; setMode(mode) }
$('wait').hidden = true;

/* full screen: the picture fills the whole screen. Uses the browser's own full screen where it exists (not on iPhone), and fills the page either way. */
{
  const fb = $('fullb'), floor = document.querySelector('.floor');
  const full = on => { document.body.classList.toggle('full', on); fb.setAttribute('aria-pressed', on); fb.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); fb.title = on ? 'Exit full screen' : 'Full screen'; if (on) window.scrollTo(0, 0) };
  fb.onclick = () => { const on = !document.body.classList.contains('full'); full(on); try { if (on) floor.requestFullscreen?.().catch(() => { }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => { }) } catch { } };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) full(false) });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('full') && !document.fullscreenElement && !document.querySelector('dialog[open]')) full(false) });
}
