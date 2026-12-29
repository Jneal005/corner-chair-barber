/* Everything 3D about the character: the head, and every hairstyle and beard grown from it. No model files, all built here. */
import * as T from '../vendor/three.module.min.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const S = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) };
const mix = (a, b, t) => a + (b - a) * t;
const G = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const line = (pts, x) => { let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]]; return mix(a[1], b[1], S(a[0], b[0], x)) };
const lin = (pts, x) => { let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]]; return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))) };

/* ---------- shape of the head ---------- */
const skull = d => {
  const { x, y, z } = d;
  let px = x * .72 * (1 - .19 * S(-.2, -1, y)), pz = z * (z > 0 ? .86 : .92); // a natural oval: narrower than it is tall, and not too long at the back
  if (z < 0) pz *= 1 - .42 * S(.05, -.95, y);
  return V(px, y * 1.02, pz + .27 * S(-.25, -1, y));
};
const features = (p, dz) => {
  const x = Math.abs(p.x), y = p.y, on = S(.05, .4, dz);
  if (!on) return 0; const m = y - .85 * Math.min(x, .26) ** 2; // corners of the mouth lift a little
  const nose = (.045 + .17 * S(.12, -.3, y)) * Math.exp(-((x / mix(.058, .108, S(.1, -.32, y))) ** 2)) * S(-.43, -.345, y) * S(.24, .04, y);
  return on * (nose
    + .06 * G(x, y, .2, .15, .28, .075) - .085 * G(x, y, .28, -.02, .15, .1)
    + .07 * G(x, y, .098, -.335, .05, .05) + .058 * G(x, y, .46, -.17, .16, .12) - .022 * G(x, y, .43, -.52, .13, .15)
    + .055 * G(x, y, 0, -.56, .25, .15) + .042 * G(x, m, .05, -.512, .12, .034) + .055 * G(x, m, 0, -.622, .135, .043)
    - .034 * G(x, m, 0, -.565, .165, .013) - .03 * G(x, y, 0, -.715, .15, .04) + .095 * G(x, y, 0, -.87, .2, .1) + .035 * G(x, y, .3, -.84, .13, .09)
    + .014 * S(-.02, .012, brow(x, y)));
};
const brow = (x, y) => { const t = (x - .11) / .37; if (t < -.2 || t > 1.2) return -.1; return .036 * Math.sqrt(clamp(1 - (2 * t - .75) ** 2 / 1.65)) - Math.abs(y - (.168 + .036 * Math.sin(clamp(t) * 2.5))) - (t < 0 || t > 1 ? .04 : 0) };
/* Face structure follows the usual drawing guides: eyes on the middle line, a brow ridge, cheekbones wider than the jaw,
   a square jaw with a clear corner under the ear, and a firm chin. */
const surface = d => { const p = skull(d); p.z += features(p, d.z); p.x *= 1 + .085 * Math.exp(-(((p.y + .64) / .19) ** 2)) * S(.8, .25, d.z) * S(-.75, -.3, d.z); return p };
const faceZ = (x, y) => { const dy = y / 1.02, dx = x / (.72 * (1 - .19 * S(-.2, -1, dy))); return surface(V(dx, dy, Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)))).z };
const normalAt = d => {
  const a = V().crossVectors(d, Math.abs(d.y) > .9 ? V(1) : V(0, 1)).normalize(), b = V().crossVectors(d, a), e = .02, p = skull(d);
  const n = skull(d.clone().addScaledVector(a, e).normalize()).sub(p).cross(skull(d.clone().addScaledVector(b, e).normalize()).sub(p)).normalize();
  return n.dot(d) < 0 ? n.negate() : n;
};
/* The line-up: a straight forehead line, a square corner, a straight line back to the sideburn, then straight down. */
const HAIRLINE = [[0, .535], [.86, .535], [.885, .31], [1.2, .1], [1.226, -.22], [1.4, -.22], [1.44, .07], [1.82, .07], [2, -.2], [2.18, -.5], [2.25, -.57], [3.15, -.57]];
const hairSD = (d, p) => p.y - lin(HAIRLINE, Math.atan2(Math.abs(d.x), d.z));
/* Cuts for the sides. band: fades up between two heights (drop makes the line dip lower at the back).
   taper: fades only at the edges, up from the sideburn and the neckline. burst: fades in a half circle around the ear. */
export const SIDES = { Full: {}, 'Low taper': { taper: .3 }, 'High taper': { taper: .5 }, Low: { band: [-.44, .0] }, Mid: { band: [-.22, .3] }, High: { band: [.0, .56] }, Drop: { band: [-.08, .38], drop: .44 }, Burst: { burst: [.3, .66] } };
export const cutName = n => n === 'Full' ? 'No fade' : /taper/.test(n) ? n : n + ' fade';
const fadeAt = (side, d, p, dy = 0) => { // 0 is bare skin, 1 is full length
  const c = SIDES[side], y = p.y - dy;
  if (c.band) return clamp((y + (c.drop || 0) * S(.2, -.5, p.z) - c.band[0]) / (c.band[1] - c.band[0]));
  if (c.taper) return clamp((mix(p.y + .22, hairSD(d, p), S(1.4, 1.46, Math.atan2(Math.abs(d.x), d.z))) - dy) / c.taper); // measured up from the bottom of the sideburn, so the front line-up stays sharp
  if (c.burst) return clamp((Math.hypot(Math.abs(p.x) - .69, y + .12, p.z + .05) - c.burst[0]) / (c.burst[1] - c.burst[0]));
  return 1;
};
const setCut = (u, side) => { const c = SIDES[side]; u.uF.value.set(...(c.band || (c.taper || c.burst ? [0, 1] : [-3, -2]))); u.uK.value.set(c.taper ? 1 : c.burst ? 2 : 0, c.taper || c.burst?.[0] || c.drop || 0, c.burst?.[1] || 0) };

const BEARD_TOP = [[0, -.43], [.16, -.435], [.34, -.5], [.55, -.51], [.8, -.42], [1.08, -.28], [1.22, -.1], [1.42, -.06]];
const beardFade = p => mix(1, S(-.04, -.4, p.y), S(.34, .6, Math.abs(p.x))); // with a fade, the beard blends up into the sideburn
const beardSD = (kind, d, p) => {
  const az = Math.atan2(Math.abs(d.x), d.z), x = Math.abs(p.x), y = p.y;
  if (kind === 'Clean' || az > 1.42 && y > -.5 || d.z < -.05) return -1;
  const m = y - .85 * Math.min(x, .26) ** 2, up = m > -.565, lips = (Math.hypot(x / .212, (m + .565) / (up ? .056 : .098)) - 1) * (up ? .16 : .1);
  let sd = Math.min(line(BEARD_TOP, az) - y, lips, (1.42 - az) * .5, d.y + .965);
  const stache = Math.min(Math.min(line(BEARD_TOP, az) + .012 - y, lips) * 2.4, .2 - x, y + .53), chin = Math.min(sd, .2 - x + .12 * S(-.6, -.75, y), -.6 - y);
  sd = Math.max(sd, stache);
  if (kind === 'Mustache') sd = stache;
  if (kind === 'Goatee') sd = Math.max(stache, chin, Math.min(sd, .055 - Math.abs(x - .235)));
  if (kind === 'Chin strap') sd = Math.min(sd, Math.max(-.79 - y + x * .62, chin * .9));
  return sd;
};

/* ---------- shared paint ---------- */
export const paint = { uHair: { value: new T.Color('#17100e') }, uTip: { value: new T.Color('#17100e') }, uTips: { value: 0 }, uBrd: { value: new T.Color('#17100e') } }; // uBrd is the beard's own color
const HASH = 'float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n'
  /* the same hairline, worked out for every dot on screen so its lines and corners stay razor sharp */
  + `const vec2 HL[${HAIRLINE.length}]=vec2[${HAIRLINE.length}](${HAIRLINE.map(p => `vec2(${p[0].toFixed(4)},${p[1].toFixed(4)})`).join(',')});
float sst(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float hsd(vec3 p){float dy=p.y/1.02,dx=abs(p.x)/(.72*(1.-.19*sst(-.2,-1.,dy))),dz=sqrt(max(0.,1.-dx*dx-dy*dy))*sign(p.z-.27*sst(-.25,-1.,dy)),az=atan(dx,dz),r=HL[0].y;
for(int i=1;i<${HAIRLINE.length};i++){vec2 a=HL[i-1],b=HL[i];if(az>=a.x)r=mix(a.y,b.y,clamp((az-a.x)/(b.x-a.x),0.,1.));}return p.y-r;}
`;
/* Movement. The page works out how far the hair lags behind the head; every strand then swings around the head by that much,
   more toward its tip. Swinging around the head keeps hair from passing through it. */
export const sway = { uLag: { value: new T.Vector2() }, uFlare: { value: 0 } };
const SWING = 'uniform vec2 uLag;uniform float uFlare;\nvec3 swing(vec3 p,float s,float seed){float w=smoothstep(.06,1.1,s),a=(uLag.x*w+uLag.y*smoothstep(.5,2.4,s))*(.8+.4*seed),c=cos(a),n=sin(a);p.xz=vec2(c*p.x+n*p.z,c*p.z-n*p.x)*(1.+uFlare*w*(.6+.8*seed));return p;}\n';
const hook = (m, uniforms, vHead, vBody, fHead, fBody, extra) => {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, paint, sway, uniforms);
    s.vertexShader = SWING + vHead + s.vertexShader.replace('#include <begin_vertex>', vBody);
    s.fragmentShader = HASH + 'uniform vec3 uHair,uTip,uBrd;uniform float uTips;\n' + fHead + s.fragmentShader.replace('#include <color_fragment>', fBody);
    if (extra) extra(s);
  };
  /* each different effect needs its own name, or the browser reuses the hair's effect for the beard and the beard fur vanishes */
  const text = vHead + vBody + fHead + fBody + (extra || ''); let key = 0; for (let i = 0; i < text.length; i++) key = key * 31 + text.charCodeAt(i) | 0;
  m.customProgramCacheKey = () => 'cc' + key;
  return m;
};

/* ---------- the head itself ---------- */
export function makeHead() {
  const W = 260, H = 190, pos = [], idx = [], sd = [], lip = [], br = [], dirs = [], bare = [];
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const u = (i / W * 2 - 1) * Math.PI, az = u - .45 * Math.sin(u), th = j / H * Math.PI;
    const d = V(Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az)), s = skull(d), p = surface(d);
    dirs.push(d); bare.push(s); pos.push(p.x, p.y, p.z); sd.push(hairSD(d, s));
    const x = Math.abs(p.x), y = p.y, m = y - .85 * Math.min(x, .26) ** 2;
    const cup = m > -.565 ? .068 - .016 * G(x, 0, 0, 0, .03, 1) : .092;
    lip.push(d.z > 0 ? 1 - Math.hypot(x / .205, (m + .565) / cup) : -1);
    br.push(d.z > 0 ? brow(x, y) : -.1);
    if (j < H && i < W) { const a = j * (W + 1) + i, b = a + W + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  }
  const g = new T.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k));
  f('position', pos, 3); f('aSd', sd, 1); f('aLip', lip, 1); f('aBrow', br, 1); f('aBeard', new Float32Array(sd.length).fill(-1), 1); f('aUv', new Float32Array(sd.length * 4), 4); f('aUv2', new Float32Array(sd.length * 2), 2); f('aMw', new Float32Array(sd.length * 3), 3);
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; // close the seam at the back
  for (let j = 0; j <= H; j++) { const a = j * (W + 1), b = a + W, n = V().fromBufferAttribute(N, a).add(V().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z) }

  const u = { uF: { value: new T.Vector2(-3, -2) }, uK: { value: new T.Vector3() }, uShow: { value: 1 }, uPart: { value: 0 }, uStep: { value: .2 }, uBeard: { value: 1 }, uGhost: { value: 0 }, uMe: { value: 0 }, uMeTex: { value: new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1) } };
  const skin = new T.MeshPhysicalMaterial({ roughness: .46, clearcoat: .2, clearcoatRoughness: .42 }); // a little glow, like skin after the hot towel
  const face = hook(skin.clone(), u,
    'attribute float aSd,aLip,aBrow,aBeard;attribute vec4 aUv;attribute vec2 aUv2;attribute vec3 aMw;varying float vSd,vLip,vBrow,vBeard;varying vec3 vP;varying vec4 vUv;varying vec2 vUv2;varying vec3 vMw;\n',
    'vec3 transformed=position;vSd=aSd;vLip=aLip;vBrow=aBrow;vBeard=aBeard;vP=position;vUv=aUv;vUv2=aUv2;vMw=aMw;',
    'uniform vec2 uF;uniform vec3 uK;uniform float uShow,uPart,uStep,uBeard,uGhost,uMe;uniform sampler2D uMeTex;varying float vSd,vLip,vBrow,vBeard;varying vec3 vP;varying vec4 vUv;varying vec2 vUv2;varying vec3 vMw;\n',
    `#include <color_fragment>
    float n=hh(floor(vP*135.)),n2=hh(floor(vP*90.)+9.),sd=hsd(vP);
    vec3 skinC=diffuseColor.rgb;
    float lipM=smoothstep(-.02,.22,vLip);
    skinC=mix(skinC,skinC*vec3(.80,.50,.50),lipM*.75);
    skinC*=1.-.4*smoothstep(.035,.0,abs(vP.y-.85*vP.x*vP.x+.565))*smoothstep(-.02,.12,vLip)*step(0.,vP.z);
    float meM=0.; /* the person's own face, wrapped on from up to three pictures; each point leans on the picture that saw it most squarely */
    if(uMe>.01){vec3 w=vMw*vMw*vMw;meM=clamp(max(vMw.x,max(vMw.y,vMw.z))*1.3,0.,1.);vec3 tc=(texture2D(uMeTex,vUv.xy).rgb*w.x+texture2D(uMeTex,vUv.zw).rgb*w.y+texture2D(uMeTex,vUv2).rgb*w.z)/max(w.x+w.y+w.z,.00001);skinC=mix(skinC,tc*uMe,meM);}
    float fw=fwidth(sd)*1.2+.0005,yy=vP.y+(n2-.5)*.012,fd,full;
    if(uK.x<.5)fd=clamp((yy+uK.y*smoothstep(.2,-.5,vP.z)-uF.x)/(uF.y-uF.x),0.,1.);
    else if(uK.x<1.5)fd=clamp((mix(vP.y+.22,sd,smoothstep(1.4,1.46,atan(abs(vP.x),vP.z)))+(n2-.5)*.012)/uK.y,0.,1.);
    else fd=clamp((length(vec3(abs(vP.x)-.69,yy+.12,vP.z+.05))-uK.y)/(uK.z-uK.y),0.,1.);
    full=smoothstep(.7,.95,fd);
    /* fresh cut: the skin right along the edge-up is clean and a touch lighter, and the edge itself is dark and dense */
    float fresh=smoothstep(-.075,-.006,sd)*(1.-smoothstep(-.006,.004,sd))*smoothstep(.0,.6,uShow)*step(-.9,sd)*smoothstep(.25,.7,fd);
    skinC=mix(skinC,skinC*1.2+.012,fresh*.75);
    float cov=smoothstep(-fw,fw,sd-.004)*smoothstep(.0,.6,fd)*(.94+.12*hh(floor(vP*300.)))*uShow; // a smooth shadow from bare skin up to full dark, before any hair stands up
    if(uPart>.5){
      vec3 q=vP/vec3(.72,1.02,.9);q=normalize(q);float w=.05;
      if(uPart<1.5){ vec3 C=vec3(0.,.9004,-.4350),E=vec3(0.,.4350,.9004);float th=acos(clamp(dot(q,C),-1.,1.)),k=floor(th/uStep),nk=max(1.,floor(6.28318*sin((k+.5)*uStep)/uStep+.5));
        float ph=atan(dot(q,E),q.x)/6.28318*nk-.5*mod(k,2.);float e1=abs(fract(th/uStep)-.5),e2=abs(fract(ph+.5)-.5);
        cov*=1.-.75*full*max(smoothstep(.5-w,.5,e1),smoothstep(.5-w,.5,e2)); }
      else { float a=atan(q.x,q.y+.12+.0*q.z)/uStep;cov*=1.-.8*full*smoothstep(.36,.46,abs(fract(a+.5)-.5)); }
    }
    float fb=fwidth(vBeard)*1.2+.0005,bd=smoothstep(-fb,fb,vBeard-.004)*uBeard;
    skinC=mix(skinC,skinC*1.16+.01,smoothstep(-.06,-.006,vBeard)*(1.-smoothstep(-.006,.004,vBeard))*uBeard*.6*step(-.9,vBeard));
    if(uF.x>-2.)bd*=mix(1.,smoothstep(-.04,-.4,vP.y),smoothstep(.34,.6,abs(vP.x)));
    float bw=smoothstep(-.006,.008,vBrow+(n-.5)*.012);
    float fuzz=.86+.28*n;
    diffuseColor.rgb=mix(skinC,uHair*.62*fuzz*(1.-.3*smoothstep(.05,.0,sd)*full),cov*mix(.93,1.,smoothstep(.05,.0,sd)*full));
    diffuseColor.rgb=mix(diffuseColor.rgb,uBrd*.62*fuzz,bd*.86*mix(1.,step(n,bd*1.35),.45));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.022,.012,.008),uHair*.4,.3)*fuzz,bw*.88*(1.-meM));`, s => { // cut hair is matte: no skin shine where the hair shadow is painted
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.92,max(cov,bd));').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-max(cov,bd);\n#endif').replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif(uGhost>.5){float ga=max(cov*.9,bd*.82),sh=smoothstep(-.11,.0,sd)*step(-.9,sd)*smoothstep(.3,.8,fd)*uShow*.3*(1.-ga);gl_FragColor=vec4(gl_FragColor.rgb*ga/max(ga+sh,.001),ga+sh);}'); // on a real photo only the painted hair shows, the 3D skin is see-through
    });
  const group = new T.Group(), head = new T.Mesh(g, face);
  head.castShadow = head.receiveShadow = true; group.add(head);

  /* eyes */
  const eg = new T.SphereGeometry(.118, 40, 72).rotateX(Math.PI / 2), c = [];
  const white = new T.Color('#e9e4de'), iris = new T.Color('#4a2a18'), rim = new T.Color('#1b0f0a'), pup = new T.Color('#050404'), k = new T.Color();
  for (let i = 0; i < eg.attributes.position.count; i++) {
    const a = Math.acos(clamp(eg.attributes.position.getZ(i) / .118, -1, 1));
    k.copy(pup).lerp(iris, S(.17, .21, a)).lerp(rim, S(.37, .43, a)).lerp(white, S(.43, .49, a)).multiplyScalar(1 - .35 * S(.7, 1.3, a)); c.push(k.r, k.g, k.b);
  }
  eg.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  const eyeM = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .18, clearcoat: 1, clearcoatRoughness: .04 }), lash = new T.MeshStandardMaterial({ color: '#0d0807', roughness: .7 });
  const lids = [], eyes = [], lidG = new T.SphereGeometry(.128, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), lashG = new T.TorusGeometry(.128, .0075, 8, 40, Math.PI).rotateX(Math.PI / 2);
  for (const s of [-1, 1]) {
    const e = new T.Group(); e.position.set(s * .275, -.03, faceZ(.275, -.03) - .062); e.scale.set(1.16, 1, 1); e.rotation.y = s * .1;
    const ball = new T.Mesh(eg, eyeM); ball.rotation.y = -s * .1; ball.receiveShadow = true;
    const up = new T.Group(); up.add(new T.Mesh(lidG, skin), new T.Mesh(lashG, lash)); up.rotation.x = -.2; up.rotation.z = -s * .07;
    const lo = new T.Mesh(lidG, skin); lo.rotation.x = Math.PI + .5;
    e.add(ball, up, lo); group.add(e); lids.push(up); eyes.push(e);
  }
  /* ears */
  for (const s of [-1, 1]) {
    const e = new T.Group(), add = (geo, x, y, z, sx, sy, sz) => { const m = new T.Mesh(geo, skin); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; e.add(m); return m };
    const ball = new T.SphereGeometry(1, 28, 20);
    add(new T.TorusGeometry(.115, .03, 14, 40), 0, .04, 0, 1, 1.32, 1.15);
    add(ball, 0, .02, -.035, .1, .16, .035); add(ball, -.02, -.125, .0, .06, .06, .033); add(ball, -.075, -.01, .012, .035, .055, .03);
    e.rotation.y = s * (Math.PI / 2 - .42); if (s < 0) e.scale.x = -1;
    e.position.set(s * .725, -.14, -.03); e.rotation.x = -.05; e.scale.multiplyScalar(1.22); group.add(e); // ears run from about the brow to the bottom of the nose
    if (s < 0) e.children.forEach(m => { m.material = skin });
  }
  /* neck, paper strip, cape */
  const neck = new T.Mesh(new T.LatheGeometry([[.4, -.55], [.375, -.8], [.37, -1.05], [.4, -1.25], [.55, -1.42]].map(p => new T.Vector2(...p)), 48), skin);
  neck.position.z = -.1; neck.receiveShadow = true; group.add(neck);
  const strip = new T.Mesh(new T.LatheGeometry([[.405, -1.1], [.43, -1.11], [.445, -1.2], [.45, -1.3]].map(p => new T.Vector2(...p)), 48), new T.MeshStandardMaterial({ color: '#f5f6fa', roughness: .75, side: T.DoubleSide }));
  strip.position.z = -.1; strip.receiveShadow = true; group.add(strip);
  const cg = new T.LatheGeometry(new T.SplineCurve(CAPE.map(p => new T.Vector2(...p))).getPoints(40), 120), cp = cg.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i), y = cp.getY(i), a = Math.atan2(z, x), f = 1 + .022 * S(-1.6, -2.6, y) * Math.sin(a * 13 + Math.sin(a * 3) * 2); cp.setXYZ(i, x * f, y, z * f * mix(1, .66, S(-1.22, -1.5, y))) }
  cg.computeVertexNormals();
  const cape = new T.Mesh(cg, new T.MeshPhysicalMaterial({ color: '#1f3f94', roughness: .42, sheen: .6, sheenColor: '#7f9cff', sheenRoughness: .4, side: T.DoubleSide }));
  cape.position.z = -.1; cape.castShadow = cape.receiveShadow = true; group.add(cape);

  /* photo mode: the 3D head turns invisible but still hides the hair behind it */
  const hideM = new T.MeshBasicMaterial({ colorWrite: false }), block = [new T.Mesh(g, hideM), new T.Mesh(neck.geometry, hideM)]; block[1].position.z = -.1;
  block.forEach(m => { m.renderOrder = -1; m.visible = false; group.add(m) });
  let ghostOn = false, meOn = false; const vis = () => group.children.forEach(m => { if (m !== head) m.visible = block.includes(m) ? ghostOn : !ghostOn && !(meOn && eyes.includes(m)) });
  const setGhost = on => { ghostOn = !!on; u.uGhost.value = on ? 1 : 0; face.transparent = !!on; face.needsUpdate = true; vis() };
  /* wrap a photo of a real face onto the head: map(x,y,z,nx,ny,nz) gives up to three views of each point of the head: where it is in each picture, and how squarely it faced the camera */
  const setMe = (tex, map, gain = 1.15) => {
    meOn = !!tex; u.uMe.value = tex ? gain : 0;
    if (tex) { u.uMeTex.value = tex; const P = g.attributes.position, N = g.attributes.normal, A = g.attributes.aUv, A2 = g.attributes.aUv2, M = g.attributes.aMw, D = g.attributes.aSd;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), region = S(.47, .3, y) * S(-1.08, -.94, y) * S(-.02, -.1, D.getX(i)) * S(.76, .66, Math.abs(x)) * S(-.22, .02, z);
        if (region <= 0) { M.setXYZ(i, 0, 0, 0); continue } const [a, b, c] = map(x, y, z, N.getX(i), N.getY(i), N.getZ(i)); A.setXYZW(i, a[0], a[1], b[0], b[1]); A2.setXY(i, c[0], c[1]); M.setXYZ(i, region * a[2], region * b[2], region * c[2]) }
      A.needsUpdate = A2.needsUpdate = M.needsUpdate = true }
    vis();
  };
  const at = (x, y) => { const P = g.attributes.position; let best = 1e9, k = 0; for (let i = 0; i < P.count; i++) { if (P.getZ(i) < -.1) continue; const e = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2; if (e < best) { best = e; k = i } } return [P.getX(k), P.getY(k), P.getZ(k)] }; // the point on the front of the head nearest to x,y
  let lastBeard = 'Clean'; const setBeard = kind => { const a = g.attributes.aBeard; if (kind === lastBeard) return; lastBeard = kind; const st = kind === 'Stubble' ? 'Full' : kind; for (let i = 0; i < dirs.length; i++) a.array[i] = dirs[i].z < -.06 ? -1 : beardSD(st, dirs[i], bare[i]); a.needsUpdate = true };
  return { group, skin, face, u, lids, setBeard, setGhost, setMe, at };
}
const CAPE = [[.42, -1.2], [.5, -1.27], [.72, -1.38], [1.02, -1.52], [1.28, -1.76], [1.42, -2.2], [1.55, -3], [1.62, -3.8]];
const capeR = y => { let i = 1; while (i < CAPE.length - 1 && y < CAPE[i][1]) i++; const [a, b] = [CAPE[i - 1], CAPE[i]]; return mix(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))) };

/* ---------- soft hair: many thin see-through layers, like fur ---------- */
const LAYERS = 30;
function shells(tipOf, o) {
  const W = 120, H = 84, pos = [], tip = [], len = [], edge = [], thin = [], idx = [];
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const az = i / W * Math.PI * 2 + Math.PI, th = j / H * Math.PI, d = V(Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az)), p = o.face ? surface(d) : skull(d), t = tipOf(d, p);
    const q = t || p; pos.push(p.x, p.y, p.z); tip.push(q.x, q.y, q.z); len.push(t ? q.distanceTo(p) : 0); edge.push(o.face ? beardSD(o.face, d, skull(d)) : hairSD(d, p)); thin.push(o.thin ? o.thin(p) : o.side ? fadeAt(o.side, d, p) : 1);
    if (j < H && i < W) { const a = j * (W + 1) + i, b = a + W + 1; idx.push([a, b, a + 1], [b, b + 1, a + 1]) }
  }
  const g = new T.InstancedBufferGeometry(), f = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k));
  f('position', tip, 3); g.setIndex(idx.flat()); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j <= H; j++) { const a = j * (W + 1), b = a + W, n = V().fromBufferAttribute(N, a).add(V().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z) }
  g.setIndex(idx.filter(t => t.some(i => edge[i] > -.01 && thin[i] > .01)).flat());
  f('position', pos, 3); f('aTip', tip, 3); f('aLen', len, 1); f('aEdge', edge, 1); f('aThin', thin, 1);
  g.setAttribute('aLayer', new T.InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => (i + 1) / LAYERS), 1)); g.instanceCount = LAYERS;
  g.boundingSphere = new T.Sphere(V(), 4);
  const m = hook(new T.MeshStandardMaterial({ roughness: o.rough || .6 }), { ...(o.face ? { uHair: paint.uBrd, uTip: paint.uBrd } : {}), uFreq: { value: o.freq || 40 }, uCurl: { value: o.curl || 0 }, uWave: { value: o.wave ? 1 : 0 }, uCut: { value: o.cut ?? .6 } },
    'attribute vec3 aTip;attribute float aLayer,aLen,aEdge,aThin;varying float vH,vLen,vE,vF;varying vec3 vB,vT;\n',
    'vec3 tr0=mix(position,aTip,aLayer);vec3 transformed=swing(tr0,aLayer*aLen*.9,.5);vH=aLayer;vLen=aLen;vE=aEdge;vF=aThin;vB=position;vT=tr0;',
    'uniform float uFreq,uCurl,uWave,uCut;varying float vH,vLen,vE,vF;varying vec3 vB,vT;\n',
    `${o.face ? 'if(vE<.012)discard;' : 'if(hsd(vB)<.005)discard;'}
    vec3 q=vB*uFreq;q+=uCurl*vec3(sin(vH*17.+vB.y*31.+vB.z*13.),cos(vH*15.+vB.x*29.),sin(vH*16.+vB.z*33.));
    vec3 id=floor(q),f=fract(q)-.5;float r=hh(id);if(hh(floor(vB*230.)+3.)>(vF-.5)*2.6)discard;
    if(vH>uCut+(1.-uCut)*r||length(f)>mix(.80,.46,vH))discard;
    vec3 hc=mix(uHair,uTip,uTips*smoothstep(.45,.8,vH)*step(.09,vLen));
    float shade=mix(.22,1.55,pow(vH,1.3))*(.55+.9*r);
    if(uCurl>0.){float b=hh(floor(vT*13.));shade*=.62+.55*b+.5*sin(vT.x*19.+b*2.)*sin(vT.y*21.)*sin(vT.z*20.+b);}
    if(uWave>0.){float th=acos(clamp(dot(normalize(vB),vec3(0.,.80,-.60)),-1.,1.));float a=atan(vB.x,vB.z);float w=sin(th*44.+1.3*sin(a*6.+th*4.));shade*=.35+1.5*smoothstep(-.5,.9,w);}
    diffuseColor.rgb=hc*shade;`);
  return new T.Mesh(g, m);
}
const cap = (side, long, short = .035) => (d, p) => { // short hair everywhere the haircut allows it
  const w = S(0, .035, hairSD(d, p) - .004) * S(.5, 1, fadeAt(side, d, p, .02)) ** 1.2; if (w < .02) return null;
  return p.clone().addScaledVector(normalAt(d), mix(.004, typeof long === 'function' ? long(d, p) : long, w));
};

/* ---------- strands: twists, locs, braids, curls and combed hair ---------- */
class Rope {
  constructor() { this.p = []; this.i = []; this.t = []; this.a = []; this.s = []; this.d = []; this.ends = [] }
  add(path, rad, kind, o = {}) {
    if (path.length < 3) return;
    const curve = new T.CatmullRomCurve3(path), L = curve.getLength(), sides = kind === 'hair' || kind === 'curl' ? 6 : 10;
    const pitch = kind === 'twist' ? rad * 3.1 : kind === 'braid' ? rad * 2.5 : rad * 3;
    const rings = clamp(Math.round(kind === 'hair' ? 12 : kind === 'curl' ? path.length * 1.2 : kind === 'loc' ? L / rad * .9 : L / pitch * 5.2), 8, 260);
    const pts = []; for (let k = 0; k <= rings; k++) pts.push(curve.getPoint(k / rings));
    let n = V(.31, .2, 1); const base = this.p.length / 3, tan = V(), b = V(), seed = o.seed || 0, hold = o.hold || 0, loose = o.still ? 0 : kind === 'hair' ? .3 : kind === 'curl' ? .6 : 1; // how freely this strand swings
    for (let k = 0; k <= rings; k++) {
      tan.subVectors(pts[Math.min(rings, k + 1)], pts[Math.max(0, k - 1)]).normalize();
      n.addScaledVector(tan, -n.dot(tan)).normalize(); b.crossVectors(tan, n);
      const t = k / rings, s = t * L, end = kind === 'hair' ? Math.pow(1 - t, .55) * S(-.12, .12, t) : Math.sqrt(clamp((L - s) / (rad * 1.6))) * S(-rad * 2, rad * 1.2, s), taper = kind === 'loc' ? 1 : mix(1.05, .74, t);
      for (let j = 0; j < sides; j++) {
        const a = j / sides * Math.PI * 2; let r = 1, ao = 1;
        if (kind === 'twist') { const c = Math.abs(Math.cos(a - s / pitch * Math.PI)); r = .56 + .52 * c; ao = .34 + .74 * c }
        else if (kind === 'braid') { const c = Math.cos(a), w = Math.abs(Math.sin(Math.PI * (s / pitch / 1.6 + .55 * Math.abs(c) + (c > 0 ? .5 : 0)))); r = (.68 + .42 * w) * (1 + .16 * Math.abs(c)); ao = .3 + .8 * w }
        else if (kind === 'loc') { const w = Math.sin(s / rad * 1.7 + seed * 9 + a) * .5 + Math.sin(s / rad * .63 + seed * 31 - a * 2) * .5; r = .95 + .13 * w; ao = .8 + .26 * w }
        else if (kind === 'hair') { r = .5 + .65 * Math.abs(Math.cos(a)); ao = (.75 + .35 * Math.cos(a * 3 + seed * 6)) * (.7 + .65 * seed) }
        r *= rad * end * taper; const x = Math.cos(a) * r, y = Math.sin(a) * r, q = pts[k];
        this.p.push(q.x + n.x * x + b.x * y, q.y + n.y * x + b.y * y, q.z + n.z * x + b.z * y);
        this.t.push(o.t0 !== undefined ? mix(o.t0, 1, t) : t); this.s.push(Math.max(0, s - hold) * loose); this.d.push(seed); this.a.push(ao * mix(o.dark || .55, 1, S(0, .22, t)) * (.9 + .2 * ((seed * 7.13) % 1)));
        if (k < rings) { const c = base + k * sides + j, d = base + k * sides + (j + 1) % sides; this.i.push(c, d, c + sides, d, d + sides, c + sides) }
      }
    }
    this.ends.push([pts[Math.max(0, rings - Math.ceil(rings * Math.min(.5, rad * 3.2 / L)))], tan.clone(), rad, Math.max(0, L * (1 - Math.min(.5, rad * 3.2 / L)) - hold) * loose, seed]);
  }
  mesh() {
    if (!this.p.length) return null;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(this.t, 1)); g.setAttribute('aA', new T.Float32BufferAttribute(this.a, 1)); g.setAttribute('aS', new T.Float32BufferAttribute(this.s, 1)); g.setAttribute('aSeed', new T.Float32BufferAttribute(this.d, 1));
    g.setIndex(this.i); g.computeVertexNormals();
    const m = new T.Mesh(g, ROPE); m.customDepthMaterial = ROPE_DEPTH; m.castShadow = m.receiveShadow = true; return m;
  }
}
const ROPE = hook(new T.MeshPhysicalMaterial({ roughness: .43, sheen: .6, sheenRoughness: .42, sheenColor: '#a3a8c0' }), {}, 'attribute float aT,aA,aS,aSeed;varying float vt,va;varying vec3 vP;\n', 'vec3 transformed=swing(position,aS,aSeed);vt=aT;va=aA;vP=position;', 'varying float vt,va;varying vec3 vP;\n',
  'float n=hh(floor(vP*vec3(140.,60.,140.)));diffuseColor.rgb=mix(uHair,uTip,uTips*smoothstep(.45,.75,vt))*va*(.8+.4*n);');
ROPE.userData.shared = true; // one material for every strand style, never thrown away
const ROPE_DEPTH = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); // so the shadows swing with the hair
ROPE_DEPTH.onBeforeCompile = s => { Object.assign(s.uniforms, sway); s.vertexShader = SWING + 'attribute float aS,aSeed;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=swing(position,aS,aSeed);') };
const beadMat = o => { const m = new T.MeshStandardMaterial(o); m.onBeforeCompile = s => { Object.assign(s.uniforms, sway); s.vertexShader = SWING + 'attribute float aS,aSeed;\n' + s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition=instanceMatrix*vec4(transformed,1.);mvPosition.xyz=swing(mvPosition.xyz,aS,aSeed);mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;') }; return m };

const CROWN = V(0, .9004, -.4350), EAST = V(1, 0, 0), SOUTH = V(0, .4350, .9004);
function roots(step, side, margin, rand) { // one root per little box of hair; the scalp paint draws the same boxes
  const out = [];
  for (let k = 0; (k + .5) * step < 2.6; k++) {
    const th = (k + .5) * step, n = Math.max(1, Math.round(Math.PI * 2 * Math.sin(th) / step));
    for (let j = 0; j < n; j++) {
      const ph = (j + .5 * (k % 2) + .0) / n * Math.PI * 2, d = V().addScaledVector(CROWN, Math.cos(th)).addScaledVector(EAST, Math.sin(th) * Math.cos(ph)).addScaledVector(SOUTH, Math.sin(th) * Math.sin(ph)), p = skull(d);
      if (hairSD(d, p) < margin || fadeAt(side, d, p) < .8) continue;
      out.push({ d, p, n: normalAt(d), top: S(1.9, .1, th), s: rand() });
    }
  }
  return out;
}
const edgeRoots = (step, side, rand) => { // one root all the way around the hairline, or around the fade
  const out = [], n = Math.round(4.4 / step);
  for (let i = 0; i < n; i++) { const az = (i + .5) / n * Math.PI * 2; for (let y = -.8; y < .9; y += .012) { const c = Math.sqrt(1 - y * y), d = V(Math.sin(az) * c, y, Math.cos(az) * c), p = skull(d); if (hairSD(d, p) > .03 && fadeAt(side, d, p) > .72) { out.push({ d, p, n: normalAt(d), s: rand() }); break } } }
  return out;
};
const DOWN = V(0, -1, 0);
function outside(p, gap) { // keep hair out of the head, neck and cape
  if (p.y > -1.1) { const d = V(p.x / .72, p.y / 1.02, p.z / (p.z > 0 ? .86 : .92)); if (d.lengthSq() < 2.6) { d.normalize(); const q = skull(d), m = q.length() + gap; if (p.length() < m) p.setLength(m) } }
  if (p.y < -.6) { const z = p.z + .1, r = Math.hypot(p.x, z), m = .4 + gap * .5; if (r < m) { const k = m / (r || 1); p.x *= k; p.z = z * k - .1 } }
  if (p.y < -1.2) { const q = mix(1, .66, S(-1.22, -1.5, p.y)), z = (p.z + .1) / q, r = Math.hypot(p.x, z), m = capeR(p.y) * 1.02 + gap * .55; if (r < m) { const k = m / (r || 1); p.x *= k; p.z = z * k * q - .1 } }
}
function hang(r, len, o = {}) { // let one strand fall
  const n = Math.max(7, Math.round(len / .075)), step = len / n, side = Math.sign(r.p.x + (o.part || 0)) || 1, gap = (o.gap || .04) + (o.pile ?? .2) * r.top * S(0, .35, len) + .035 * r.s;
  const p = r.p.clone().addScaledVector(r.n, -.02), dir = r.n.clone().multiplyScalar(o.lift ?? .7).add(V(side * (o.apart ?? .5) * S(-.2, .5, r.d.z + .2), 0, -.25 * S(.9, .2, r.d.z))).add(V((r.s - .5) * .3, 0, ((r.s * 7) % 1 - .5) * .3)).normalize(), out = [p.clone()];
  if (o.lay) { // roots that lie flat: start along the scalp, away from the part and downhill, with only a little lift
    const flow = V(side * (o.apart ?? .5) * S(-.2, .5, r.d.z + .2), -1, -.3 * S(.9, .2, r.d.z) - .5 * S(.0, .6, r.d.z)); flow.addScaledVector(r.n, -flow.dot(r.n)); if (flow.lengthSq() < .02) flow.set(side, 0, 0).addScaledVector(r.n, -side * r.n.x);
    dir.copy(flow.normalize()).addScaledVector(r.n, o.lift ?? .12).add(V((r.s - .5) * .16, 0, ((r.s * 7) % 1 - .5) * .16)).normalize();
  }
  for (let i = 0; i < n; i++) {
    dir.lerp(DOWN, 1 - Math.exp(-step * (o.fall ?? 3.4))).normalize(); p.addScaledVector(dir, step);
    outside(p, gap);
    if (o.lay && p.z > .3 && p.y < (o.fringe ?? .5)) { p.z -= (p.z - .3) * .45; outside(p, gap) } // swept back off the face, so the face stays clear from the side
    if (p.z > .1 && p.y < (o.fringe ?? .5)) { const need = .66 + .1 * r.s, x = p.x * side; if (x < need) p.x += side * (need - x) * .5 }
    out.push(p.clone());
  }
  for (let k = 0; k < 2; k++) for (let i = 1; i < out.length - 1; i++) out[i].lerp(out[i - 1].clone().add(out[i + 1]).multiplyScalar(.5), .5);
  return out;
}
const along = (a, b, lift, n = 14) => { const w = a.angleTo(b), out = []; for (let i = 0; i <= n; i++) { const t = i / n, d = w < .01 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(b, Math.sin(t * w)).normalize(), p = skull(d); out.push(p.addScaledVector(normalAt(d), lift(t))) } return out };

const STEP = { Small: .152, Medium: .19, Jumbo: .27 }, LEN = { Short: .5, Medium: 1.15, Long: 1.95, 'Extra long': 2.7 };

/* ---------- the styles ---------- */
export const STYLES = [
  { id: 'bald', name: 'Clean shave', set: 'Short', sides: 0, care: 1, time: 1, service: 'Haircut' },
  { id: 'buzz', name: 'Buzz cut', set: 'Short', sides: 1, care: 1, time: 1, service: 'Haircut' },
  { id: 'waves', name: '360 waves', set: 'Short', sides: 1, care: 4, time: 1, service: 'Haircut' },
  { id: 'crop', name: 'French crop', set: 'Short', sides: 1, care: 1, time: 2, service: 'Haircut' },
  { id: 'hightop', name: 'High top box', set: 'Short', sides: 1, care: 3, time: 2, service: 'Skin fade', len: ['Short', 'Medium', 'Long'] },
  { id: 'afro', name: 'Afro', set: 'Short', sides: 1, care: 3, time: 2, service: 'Haircut', len: ['Short', 'Medium', 'Long'] },
  { id: 'frohawk', name: 'Frohawk', set: 'Short', sides: 1, care: 3, time: 2, service: 'Skin fade', len: ['Short', 'Medium', 'Long'] },
  { id: 'curls', name: 'Curly top', set: 'Loose', sides: 1, care: 2, time: 2, service: 'Haircut', len: ['Short', 'Medium', 'Long'] },
  { id: 'slick', name: 'Slick back', set: 'Loose', sides: 1, care: 3, time: 2, service: 'Haircut' },
  { id: 'part', name: 'Side part', set: 'Loose', sides: 1, care: 2, time: 2, service: 'Haircut' },
  { id: 'spikes', name: 'Messy quiff', set: 'Loose', sides: 1, care: 2, time: 2, service: 'Haircut' },
  { id: 'twists', name: 'Two-strand twists', set: 'Twists', sides: 1, care: 2, time: 4, service: 'Two-strand twists', len: Object.keys(LEN), size: 1, ends: 1 },
  { id: 'twisthawk', name: 'Twist mohawk', set: 'Twists', sides: 1, care: 2, time: 3, service: 'Two-strand twists', len: ['Short', 'Medium'], size: 1, ends: 1 },
  { id: 'twisttail', name: 'Twists tied up', set: 'Twists', sides: 1, care: 2, time: 4, service: 'Two-strand twists', len: ['Short', 'Medium', 'Long'], size: 1, ends: 1 },
  { id: 'locs', name: 'Locs', set: 'Locs', sides: 1, care: 2, time: 4, service: 'Loc retwist', len: Object.keys(LEN), size: 1, ends: 1 },
  { id: 'locbun', name: 'Loc bun', set: 'Locs', sides: 1, care: 2, time: 4, service: 'Loc retwist', size: 1 },
  { id: 'loctail', name: 'Loc ponytail', set: 'Locs', sides: 1, care: 2, time: 4, service: 'Loc retwist', len: ['Short', 'Medium', 'Long'], size: 1, ends: 1 },
  { id: 'box', name: 'Box braids', set: 'Braids', sides: 1, care: 2, time: 5, service: 'Box braids', len: Object.keys(LEN), size: 1, ends: 1 },
  { id: 'cornrows', name: 'Cornrows', set: 'Braids', sides: 1, care: 2, time: 4, service: 'Box braids', len: Object.keys(LEN), size: 1, ends: 1 },
  { id: 'boxtail', name: 'Braids tied up', set: 'Braids', sides: 1, care: 2, time: 5, service: 'Box braids', len: ['Short', 'Medium', 'Long'], size: 1, ends: 1 }
];
export const ENDS = { None: 0, 'Gold cuffs': '#e0a93b', 'Wood beads': '#8a5128', 'White beads': '#f3f1ea', 'Red beads': '#d92b26' };

export function growHair(look, u) {
  const g = new T.Group(), { style: id, side, length = 'Medium', size = 'Medium' } = look, rand = rng(7), rope = new Rope(), step = STEP[size], thick = step * .27, len = LEN[length] || 1.15;
  const k = { Short: 0, Medium: 1, Long: 2, 'Extra long': 3 }[length] ?? 1, fuzz = (long, o = {}) => g.add(shells(cap(side, long), { freq: 46, side, ...o }));
  u.uShow.value = id === 'bald' ? .16 : 1; setCut(u, id === 'bald' ? 'Full' : side); u.uPart.value = 0; u.uStep.value = step;
  const tail = (lift, kind) => { // gather everything at the crown
    const c = V(0, .80, -.60).normalize(), at = skull(c);
    for (const r of edgeRoots(step, side, rand)) { rope.add(along(r.d, c, t => thick * .7 + .1 * t * t * r.s + .03 * t, 22), thick, kind, { seed: r.s, t0: 0, dark: .7, still: 1 }) }
    const band = new T.Mesh(new T.TorusGeometry(.19, .05, 14, 40), new T.MeshStandardMaterial({ color: '#d92b26', roughness: .55 })); band.position.copy(at).addScaledVector(c, .13); band.quaternion.setFromUnitVectors(V(0, 0, 1), c); band.castShadow = true; g.add(band);
    return { c, at };
  };
  const spray = (kind, L) => { const { c, at } = tail(0, kind), n = { Small: 46, Medium: 32, Jumbo: 18 }[size]; for (let i = 0; i < n; i++) { const a = i * 2.39996, q = Math.sqrt((i + .5) / n), s = rand(), side3 = V(Math.cos(a) * q, 0, Math.sin(a) * q).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), c)); rope.add(hang({ p: at.clone().addScaledVector(c, .08).addScaledVector(side3, .13), n: c.clone().addScaledVector(side3, .75).normalize(), d: c, top: .5 + .4 * s, s }, L * (.85 + .25 * s), { lift: 1.5, fall: 2.6, apart: 0 }), thick, kind, { seed: s, t0: .2 }) } };

  if (id === 'buzz') fuzz(.04, { freq: 60 });
  if (id === 'waves') fuzz(.038, { freq: 58, wave: 1, rough: .46 });
  if (id === 'crop') fuzz((d, p) => mix(.05, .15, S(.35, .7, p.y)) + .05 * S(.3, .8, d.z), { freq: 38, curl: .5 });
  if (id === 'afro') { const R = [.98, 1.2, 1.46][k], c = V(0, .34 + .05 * k, -.1); g.add(shells((d, p) => { const w = S(0, .3, hairSD(d, p)) * fadeAt(side, d, p, .05); if (w < .02) return null; const out = p.clone().sub(c), q = out.clone().setLength(Math.max(out.length() + .04, R * (1 + .02 * Math.sin(p.x * 14) * Math.sin(p.y * 13 + p.z * 11)))).add(c); return p.clone().addScaledVector(normalAt(d), .02).lerp(q, w) }, { side, freq: 34, curl: 1.1, rough: .8, cut: .8 })) }
  if (id === 'hightop') { const top = [1.26, 1.45, 1.75][k]; g.add(shells((d, p) => { const w = S(0, .06, hairSD(d, p)) * fadeAt(side, d, p, .04); if (w < .02) return null; const up = S(.42, .60, p.y) * w, base = p.clone().addScaledVector(normalAt(d), .045 * w); return base.lerp(V(p.x * 1.1, top - .05 * (p.x * p.x + (p.z + .05) ** 2), p.z * 1.06), up) }, { side, freq: 52, curl: 1.3, rough: .85, cut: .93 })) }
  if (id === 'frohawk') g.add(shells((d, p) => { const w = S(0, .08, hairSD(d, p)) * fadeAt(side, d, p, .04); if (w < .02) return null; const m = Math.exp(-((p.x / .3) ** 4)) * S(-.45, .1, p.y); return p.clone().addScaledVector(normalAt(d), w * (.035 + m * [.3, .48, .7][k])) }, { side, freq: 36, curl: .9, rough: .8, cut: .82 }));
  if (id === 'curls') {
    fuzz((d, p) => mix(.05, .13, S(.3, .6, p.y)), { freq: 40, curl: .8 });
    for (const r of roots(.118, side, .0, rand)) {
      const w = S(.12, .5, r.p.y + .15 * S(0, -.8, r.d.z)); if (w < .1) continue;
      const spine = hang(r, w * [.3, .46, .72][k] * (.8 + .4 * r.s), { lift: 1.5, apart: .15, fall: 2.8, pile: .06, fringe: .3 }), c = new T.CatmullRomCurve3(spine), L = c.getLength(), turns = Math.max(1.5, L / .115), n = Math.round(turns * 9), pts = [];
      for (let i = 0; i <= n; i++) { const t = i / n, q = c.getPoint(t), tn = c.getTangent(t), a = V().crossVectors(tn, V(.3, .1, 1)).normalize(), b = V().crossVectors(tn, a), h = t * turns * Math.PI * 2 * (r.s > .5 ? 1 : -1) + r.s * 20, m = .047 * S(-.1, .25, t); pts.push(q.addScaledVector(a, Math.cos(h) * m).addScaledVector(b, Math.sin(h) * m)) }
      rope.add(pts, .021, 'curl', { seed: r.s, dark: .45 });
    }
  }
  if (id === 'slick' || id === 'part' || id === 'spikes') {
    fuzz((d, p) => mix(.045, .1, S(.35, .6, p.y)), { freq: 44 });
    const px = .34;
    for (const r of roots(id === 'spikes' ? .105 : .082, side, .0, rand)) {
      const w = S(.26, .5, r.p.y); if (w < .05) continue;
      let lift, dir, L;
      if (id === 'slick') { dir = V(r.p.x * .25, .04, -1); L = .62; lift = .13 + .1 * S(.2, .7, r.d.z) }
      if (id === 'part') { const s = r.p.x > px ? 1 : -1; dir = V(s, .1, -.28 + .2 * r.s); L = s > 0 ? .3 : .6; lift = .12 + (s < 0 ? .13 * S(-.2, .5, r.d.z) * S(-.7, .2, r.p.x) : 0) }
      if (id === 'spikes') { dir = V(.55 + (r.s - .5) * .8, .35, -.7 + ((r.s * 13) % 1) * .5); L = .36 + .2 * S(-.1, .7, r.d.z); lift = .13 + .26 * S(-.2, .75, r.d.z) }
      const pts = [], n = 9, p = r.p.clone().addScaledVector(r.n, -.02), v = r.n.clone().multiplyScalar(id === 'spikes' ? 1.5 : .9).add(dir.clone().multiplyScalar(id === 'spikes' ? .15 : .8)).normalize(), aim = dir.clone().normalize();
      for (let i = 0; i <= n; i++) { pts.push(p.clone()); const nn = p.clone().normalize(); v.lerp(aim.clone().addScaledVector(nn, -aim.dot(nn)).normalize(), id === 'spikes' ? .2 : .42).normalize(); p.addScaledVector(v, L * w / n); outside(p, lift * w * Math.sin(Math.min(1, i / 4) * 1.57) * (1 - .45 * i / n)) }
      rope.add(pts, (id === 'spikes' ? .085 : .075) * mix(.4, 1, w), 'hair', { seed: r.s, dark: .5 });
    }
  }
  if (id === 'twists' || id === 'box' || id === 'locs') {
    const kind = { twists: 'twist', box: 'braid', locs: 'loc' }[id]; u.uPart.value = 1;
    for (const r of roots(step, side, .03, rand)) rope.add(hang(r, len * (.88 + .2 * r.s), { lay: 1, gap: thick * 1.05, part: .04, lift: k ? .1 : .22, fall: k ? 3.6 : 3, pile: k ? .07 : .04, fringe: k ? .55 : .24, apart: k ? .55 : .4 }), thick * (id === 'locs' ? 1.05 : 1.12), kind, { seed: r.s });
  }
  if (id === 'twisthawk') { u.uPart.value = 1; fuzz(.03, { freq: 56 }); for (const r of roots(step * .88, side, .02, rand)) if (Math.abs(r.p.x) < .34 && r.p.y > -.1) rope.add(hang(r, [.42, .78][k] * (.85 + .3 * r.s) * mix(1, .55, S(.2, .7, r.d.z)), { lift: 1.3, apart: .1, fall: 3.6, pile: .1, fringe: .2 }), thick * 1.1, 'twist', { seed: r.s }) }
  if (id === 'twisttail') spray('twist', [.6, 1.1, 1.8][k]);
  if (id === 'loctail') spray('loc', [.6, 1.1, 1.8][k]);
  if (id === 'boxtail') spray('braid', [.6, 1.1, 1.8][k]);
  if (id === 'locbun') { const { c, at } = tail(0, 'loc'), mid = at.clone().addScaledVector(c, .34), q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), c); for (let i = 0; i < 9; i++) { const pts = [], ph = i / 9 * 6.283; for (let j = 0; j <= 44; j++) { const t = j / 44, lat = mix(-1.2, 1.25, t), a = ph + t * 5.2, R = .3 + .025 * Math.sin(t * 9 + i); pts.push(V(Math.cos(a) * Math.cos(lat) * R, Math.sin(lat) * R * .82, Math.sin(a) * Math.cos(lat) * R).applyQuaternion(q).add(mid)) } rope.add(pts, thick * 1.25, 'loc', { seed: i / 9, t0: .5, dark: .9, still: 1 }) } }
  if (id === 'cornrows') {
    const n = { Small: 7, Medium: 5, Jumbo: 4 }[size], da = 1.42 / n; u.uPart.value = 2; u.uStep.value = da; fuzz(.012, { freq: 60 });
    for (let i = -n; i <= n; i++) {
      const a = i * da, pts = []; let lastD = null;
      for (let j = 0; j <= 60; j++) { const t = .35 + j / 60 * 2.45, d = V(Math.sin(a) * Math.sin(t), Math.cos(a) * Math.sin(t) - .25 * S(1.6, 2.8, t), Math.cos(t)).normalize(), p = skull(d); if (hairSD(d, p) < .015 || fadeAt(side, d, p) < .75) { if (pts.length > 4) break; pts.length = 0; continue } pts.push(p.addScaledVector(normalAt(d), .03)); lastD = d }
      if (pts.length < 5) continue; const s = rand(), rad = .062 * { Small: .8, Medium: 1, Jumbo: 1.25 }[size], e = pts[pts.length - 1], dn = e.clone().sub(pts[pts.length - 2]).normalize(); let hold = 0; for (let q = 1; q < pts.length; q++) hold += pts[q].distanceTo(pts[q - 1]); // the part braided to the scalp stays put
      if (length !== 'Short') { const t = hang({ p: e.clone(), n: dn, d: lastD, top: .1, s }, [0, .7, 1.4, 2.1][k], { lift: 1.3, apart: 0, gap: .05, pile: .02 }); pts.push(...t.slice(2)) }
      rope.add(pts, rad, 'braid', { seed: s, dark: .85, hold });
    }
  }
  const m = rope.mesh(); if (m) g.add(m);
  const st = STYLES.find(s => s.id === id), col = ENDS[look.ends];
  if (st.ends && col) { // cuffs or beads near the tips
    const cuff = look.ends === 'Gold cuffs', e = rope.ends.filter(x => x[2] === rope.ends[rope.ends.length - 1][2]), n = cuff ? 1 : 2, geo = cuff ? new T.CylinderGeometry(1.32, 1.32, 2.1, 18, 1, true) : new T.SphereGeometry(1.45, 16, 12), im = new T.InstancedMesh(geo, beadMat({ color: col, metalness: cuff ? 1 : 0, roughness: cuff ? .22 : .35, side: T.DoubleSide }), e.length * n), fs = new Float32Array(e.length * n), sd = new Float32Array(e.length * n), mt = new T.Matrix4(), q = new T.Quaternion();
    const tied = id.endsWith('tail'); let c = 0; e.forEach(([p, d, r, free, seed], i) => { if (tied && i < e.length - { Small: 46, Medium: 32, Jumbo: 18 }[size]) return; q.setFromUnitVectors(V(0, 1, 0), d); for (let j = 0; j < n; j++) { fs[c] = free; sd[c] = seed; im.setMatrixAt(c++, mt.compose(p.clone().addScaledVector(d, -j * r * 2.5), q, V(r, r, r))) } }); geo.setAttribute('aS', new T.InstancedBufferAttribute(fs, 1)); geo.setAttribute('aSeed', new T.InstancedBufferAttribute(sd, 1)); im.count = c; im.castShadow = true; g.add(im);
  }
  return g;
}

export function growBeard(kind, faded) {
  const L = { Mustache: .06, Goatee: .08, 'Chin strap': .035, Short: .06, Full: .17, Long: .3 }[kind]; if (!L) return null;
  const mask = kind === 'Short' || kind === 'Long' ? 'Full' : kind;
  return shells((d, p) => {
    if (d.z < -.1) return null; const w = S(0, .075, beardSD(mask, d, skull(d))) * (faded ? beardFade(p) : 1); if (w < .02) return null;
    const n = normalAt(d), low = S(-.5, -.95, p.y), long = kind === 'Full' || kind === 'Long';
    return p.clone().addScaledVector(n, w * L * (long ? mix(.3, .75, low) : 1)).add(V(0, long ? -w * L * low * 1.1 : 0, long ? w * L * low * .25 : 0));
  }, { face: mask, thin: faded ? beardFade : null, freq: 40, curl: .7, rough: .85, cut: .9 });
}
