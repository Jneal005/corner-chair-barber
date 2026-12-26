import * as T from '../vendor/three.module.min.js';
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
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false }); r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.setClearColor(0, 0);
  r.debug.checkShaderErrors = false; // checking makes the browser stop and wait
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, .5, 40), turn = new T.Group(); scene.add(turn);
  /* soft studio light for reflections */
  const room = new T.Scene(), box = (c, i, x, y, z, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); room.add(m) };
  room.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: '#1b2438', side: T.BackSide })));
  box('#fff4e6', 9, -6, 5, 7, 4, 6, 1); box('#ffffff', 5, 0, 10, 0, 9, .5, 6); box('#8fabff', 5, 9, 2, -3, 1, 8, 4); box('#ff8a78', 2.5, -9, 1, -5, 1, 7, 3); box('#ffffff', 2.2, 6, 1, 8, 3, 5, 1);
  const pm = new T.PMREMGenerator(r); scene.environment = pm.fromScene(room, .03).texture; scene.environmentIntensity = .62; pm.dispose();
  const key = new T.DirectionalLight('#fff1e0', 2.5); key.position.set(-3.2, 4.2, 5.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -3, near: 1, far: 16 }); scene.add(key);
  const rim = new T.DirectionalLight('#7fa0ff', 1.7); rim.position.set(5, 2.5, -4); const rim2 = new T.DirectionalLight('#ff6a55', 1); rim2.position.set(-5, 1.5, -4.5); scene.add(rim, rim2);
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
    if (what !== 'paint' && what !== 'beard') { const old = hair; hair = growHair(L, head.u); turn.add(hair); wipe(old); kick(); if (!calm.matches) s.gl = -.35 }
    const faded = l.style !== 'bald' && l.side !== 'Full', key = l.beard + faded;
    if (key !== beardKey) { beardKey = key; const old = beard; beard = growBeard(l.beard, faded); if (beard) turn.add(beard); wipe(old); head.setBeard(l.beard); head.u.uBeard.value = l.beard === 'Stubble' ? .62 : 1 }
    paint.uHair.value.set(COLORS[l.color]); paint.uTips.value = l.tips === 'None' ? 0 : 1; paint.uTip.value.set(COLORS[l.tips === 'None' ? l.color : l.tips]); paint.uBrd.value.set(COLORS[l.beardColor === 'Match' ? l.color : l.beardColor]);
    head.skin.color.set(SKINS[l.skin]); head.face.color.set(SKINS[l.skin]); s.dirty = true; go();
  };
  const frameUp = (w, h, view) => { cam.aspect = w / h; const hh = view?.h || 2.12, need = Math.max(hh, (view?.w || 1.62) / cam.aspect), y = view?.y ?? -.28; cam.position.set(0, y + .25, need / Math.tan(12 * Math.PI / 180)); cam.lookAt(0, y, 0); cam.updateProjectionMatrix() };
  const draw = () => { turn.rotation.y = s.angle; const p = s.pop;
    glints.forEach((g, i) => { const t = s.gl - i * .2, k = t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 1.5 : 0, q = g.position, f = Math.min(1, Math.max(0, ((q.z * Math.cos(s.angle) - q.x * Math.sin(s.angle)) / q.length() - .1) / .4)), v = k * f; g.visible = v > .01; g.scale.setScalar(.06 + .5 * v); g.material.rotation = t * 1.1 * (i ? -1 : 1); g.material.opacity = Math.min(1, v * 1.5) }); if (hair) hair.scale.set(p, p, p); head.lids.forEach(l => { l.rotation.x = -.2 + .82 * s.blink }); r.render(scene, cam) };
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setSize(w, h, false); frameUp(w, h); s.dirty = true; go() };
  let slow = 0;
  const tick = t => {
    raf = 0; const gap = t - last, dt = Math.min(50, gap || 16); last = t; let more = false;
    if (gap > 38 && gap < 250) { if (++slow > 14 && r.getPixelRatio() > .8) { slow = 0; r.setPixelRatio(Math.max(.8, r.getPixelRatio() * .8)); r.setSize(canvas.clientWidth, canvas.clientHeight, false) } } else if (gap < 30) slow = Math.max(0, slow - 1); // weaker devices get a slightly softer picture instead of a jerky one
    if (Math.abs(s.aim - s.angle) > .0008) { s.angle += (s.aim - s.angle) * (calm.matches ? 1 : 1 - Math.exp(-dt / 85)); more = true } else s.angle = s.aim;
    if (s.pop < 1) { s.pop = Math.min(1, s.pop + (1 - s.pop) * (1 - Math.exp(-dt / 55)) + .0004); more = true }
    if (s.gl < 1.2) { s.gl += dt / 800; more = true }
    if (s.shut) { s.blink += dt / 75 * s.shut; if (s.blink >= 1) { s.blink = 1; s.shut = -1 } if (s.blink <= 0) { s.blink = 0; s.shut = 0 } more = true }
    if (calm.matches) { sway.uLag.value.set(0, 0); sway.uFlare.value = 0 } else if (physics(dt)) more = true;
    if (more || s.dirty) { s.dirty = false; draw() } if (more) go();
  };
  const go = () => { if (!raf) { raf = requestAnimationFrame(tick) } };
  /* drag to turn */
  let x0 = 0, a0 = 0, lx = 0, lt = 0, vx = 0;
  canvas.addEventListener('pointerdown', e => { holding = true; x0 = lx = e.clientX; lt = e.timeStamp; vx = 0; a0 = s.aim; canvas.setPointerCapture(e.pointerId) });
  canvas.addEventListener('pointermove', e => { if (holding) { const gap = e.timeStamp - lt; if (gap > 0) { vx = vx * .5 + (e.clientX - lx) / gap * .5; lx = e.clientX; lt = e.timeStamp } s.aim = a0 + (e.clientX - x0) / canvas.clientWidth * 4.4; go() } });
  canvas.addEventListener('pointerup', e => { if (holding && !calm.matches && e.timeStamp - lt < 90) { s.aim += Math.max(-2, Math.min(2, vx * 150 / canvas.clientWidth * 4.4)); go() } holding = false }); // a quick flick keeps the head turning a bit
  canvas.addEventListener('pointercancel', () => { holding = false });
  setInterval(() => { if (!calm.matches && !document.hidden && !s.shut && Math.cos(s.angle) > 0) { s.shut = 1; go() } }, 4600);
  /* get every kind of hair ready in the background, so the page never freezes */
  const warm = new T.Group(), base = { side: 'Mid', length: 'Short', size: 'Jumbo', ends: 'White beads' };
  warm.add(growHair({ ...base, style: 'buzz' }, head.u), growHair({ ...base, style: 'twisttail' }, head.u)); turn.add(warm);
  await Promise.race([r.compileAsync(scene, cam), new Promise(ok => setTimeout(ok, 25000))]);
  wipe(warm, true); // keep the prepared effects so later styles appear without a pause
  new ResizeObserver(fit).observe(canvas); fit();
  const shot = (w, h, l, angle, view, type = 'image/webp', q = .86, pose) => { // a still picture of any look
    const keep = { ...look }, gl = s.gl; if (l) wear(l); s.gl = pose?.[3] ?? 2; const a = s.angle, pr = r.getPixelRatio(), pop = s.pop; s.angle = angle ?? a; s.pop = 1; const bl = s.blink; s.blink = 0; const lag = sway.uLag.value.clone(), fl = sway.uFlare.value; sway.uLag.value.set(pose ? pose[0] : 0, pose ? pose[1] : 0); sway.uFlare.value = pose ? pose[2] : 0; r.setPixelRatio(1); r.setSize(w, h, false); frameUp(w, h, view); draw();
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0); s.angle = a; s.pop = pop; s.blink = bl; sway.uLag.value.copy(lag); sway.uFlare.value = fl; r.setPixelRatio(pr); if (l) wear(keep); s.gl = gl; fit(); draw(); return type ? c.toDataURL(type, q) : c;
  };
  return { wear, shot, face: a => { const full = Math.PI * 2; s.aim = a + Math.round((s.aim - a) / full) * full; go() }, nudge: a => { s.aim += a; go() }, pop: () => { if (!calm.matches) { s.pop = .955; go() } } };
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
  store.set('cornerchair-mirror', look);
};
const change = (next, what) => { look = clean({ ...look, ...next }); show(); if (stage) { stage.wear(look, what); if (what !== 'paint') stage.pop() } if (what !== 'paint' && what !== 'beard' && !calm.matches) { const g = document.querySelector('.ring'); g.classList.remove('fresh'); void g.offsetWidth; g.classList.add('fresh') } };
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
let hush; const say = t => { clearTimeout(hush); hush = setTimeout(() => { $('said').textContent = '' }, 4000); $('said').textContent = ''; requestAnimationFrame(() => { $('said').textContent = t }) };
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

show(); slots();
await new Promise(r => setTimeout(r, 60)); // let the menu appear before the heavy 3D work
try { $('flat').hidden = false; const s = await makeStage($('view')); s.wear(look); stage = s; $('flat').hidden = true; document.body.classList.add('live'); window.mirror = { sway, face: stage.face, wear: stage.wear, shot: stage.shot, START, STYLES } } catch (e) { console.info('Mirror: showing still pictures instead.', e.message);  $('flat').hidden = false; $('view').hidden = true; $('turns').hidden = true }
$('wait').hidden = true;
