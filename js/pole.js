/* The barber pole. A glass cylinder with a chrome cap, worked out pixel by pixel on the graphics card.
   If the browser can't do that, the striped CSS background behind the canvas stays visible instead. */
{
const SECONDS_PER_TURN = 40;            // bigger number = slower pole
const canvas = document.getElementById('pole');
const button = document.getElementById('spin');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });

const vertex = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 size; uniform float turn, radius, centre, top;
out vec4 color;
const float PI = 3.14159265;

/* Outline of the pole: its half-width at distance s below the top of the ball. Glass half-width is 1. */
float outline(float s){
  float r = 0.;
  float b = 1. - pow((s - .44) / .42, 2.);
  if (b > 0.) r = .42 * sqrt(b);                                     // ball
  if (s > .78 && s < 1.12) r = max(r, .19 + .10 * smoothstep(.98, 1.1, s)); // stem
  float d = clamp((1.62 - s) / .56, 0., 1.);
  if (s > 1.06 && s < 1.62) r = max(r, 1.1 * sqrt(1. - d * d));      // dome
  if (s >= 1.62) r = 1.1;
  float k1 = 1. - pow((s - 1.68) / .09, 2.), k2 = 1. - pow((s - 2.12) / .09, 2.);
  if (k1 > 0.) r = max(r, 1.1 + .085 * sqrt(k1));                    // two rolled rings
  if (k2 > 0.) r = max(r, 1.1 + .085 * sqrt(k2));
  if (s > 2.21) r = 1.;                                              // glass
  return r;
}

/* What polished metal sees around it: a bright ceiling, a dark wall, two tall lamps. */
vec3 room(vec3 r){
  vec3 c = mix(vec3(.05, .08, .17), vec3(.62, .68, .78), smoothstep(-.15, .75, r.y));
  c = mix(c, vec3(.34, .39, .5), smoothstep(-.12, -.7, r.y));
  c += vec3(1., .98, .94) * .95 * smoothstep(.17, .05, abs(r.x + .58)) * smoothstep(-.75, -.2, r.y);
  c += vec3(.72, .84, 1.) * .55 * smoothstep(.09, .02, abs(r.x - .74)) * smoothstep(-.75, -.2, r.y);
  c += vec3(1.) * .5 * smoothstep(.72, .95, r.y);
  return c;
}

float band(float q, float mid, float w){
  float d = abs(fract(q - mid + .5) - .5);
  return smoothstep(.125 + w, .125 - w, d);
}

void main(){
  vec2 f = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float u = (f.x - centre) / radius, s = (f.y - top) / radius, px = 1. / radius;

  /* wall: navy, lit from the upper left, with the pole's soft shadow */
  vec2 w = f / size;
  vec3 c = mix(vec3(.16, .245, .455), vec3(.045, .078, .165), smoothstep(.0, 1.05, distance(w, vec2(.28, .12))));
  float us = u - .42, ss = s - .34;
  float sh = 1. - smoothstep(-.35, .55, abs(us) - max(outline(ss), .0));
  c *= 1. - .62 * sh * smoothstep(-.2, .7, ss);
  float halo = exp(-pow(max(abs(u) - 1., 0.) * 1.5, 2.)) * smoothstep(2., 3.2, s);
  c += vec3(.05, .07, .12) * halo * (1. - sh * .5);

  float r = outline(s);
  if (r > .001 && abs(u) < r + px) {
    float nx = clamp(u / r, -.9995, .9995), nz = sqrt(1. - nx * nx);
    float e = .012, slope = clamp((outline(s + e) - outline(s - e)) / (2. * e), -6., 6.);
    vec3 n = normalize(vec3(nx, slope, nz));
    vec3 p;
    if (s < 2.21) {
      vec3 m = reflect(vec3(0., 0., -1.), n);
      p = room(m);
      p *= .62 + .38 * nz;
      p *= 1. - .55 * smoothstep(.10, .0, abs(s - 1.78)) * .6;
      p *= 1. - .5 * smoothstep(.06, 0., abs(s - 2.2));
      p = mix(p, vec3(.86, .9, .97), .10);
    } else {
      /* stripes are painted on a drum just inside the glass, so they curve away at the sides */
      float inner = clamp(nx * 1.035, -1., 1.), angle = asin(inner);
      float raw = (s - 2.) / 2.7 - angle / (2. * PI) - turn;
      float aw = max(fwidth(s / 2.7) + fwidth(angle) / (2. * PI), .0008);
      vec3 paint = vec3(.965, .965, .955);
      paint = mix(paint, vec3(.80, .085, .075), band(raw, .125, aw));
      paint = mix(paint, vec3(.075, .19, .56), band(raw, .625, aw));
      float iz = sqrt(max(0., 1. - inner * inner));
      float lit = max(0., dot(vec3(inner, .12, iz), normalize(vec3(-.52, .22, .82))));
      p = paint * (.13 + 1.0 * pow(lit, .95));
      p += paint * vec3(.10, .17, .34) * pow(max(0., inner), 3.) * .8;          // cool bounce on the far side
      p *= mix(.42, 1., smoothstep(2.21, 2.75, s));                             // shade under the cap
      /* the glass in front: thick dark edge, bright rim, two lamp reflections */
      float rim = 1. - nz;
      p *= 1. - .62 * smoothstep(.52, .93, rim);
      p += vec3(.55, .70, 1.) * .50 * smoothstep(.70, .95, rim) * smoothstep(1., .93, rim);
      float lamp = smoothstep(.055, .035, abs(nx + .60));
      float glow = exp(-pow((nx + .50) / .17, 2.));
      float fadeIn = smoothstep(2.35, 2.62, s);
      p += vec3(1., .985, .95) * (.62 * lamp + .15 * glow) * fadeIn;
      p += vec3(.8, .9, 1.) * .30 * smoothstep(.022, .010, abs(nx - .80)) * fadeIn;
    }
    c = mix(c, p, smoothstep(px, -px, abs(u) - r));
  }
  /* a trace of noise stops the dark wall from banding */
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  color = vec4(c, 1.);
}`;

const calm = matchMedia('(prefers-reduced-motion:reduce)');
let program = null, at = {}, turn = .18, last = 0, seen = true, going = !calm.matches, frame = 0;

const start = () => {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s };
  program = gl.createProgram();
  gl.attachShader(program, make(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, make(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program); gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['size', 'turn', 'radius', 'centre', 'top']) at[n] = gl.getUniformLocation(program, n);
};
const draw = () => {
  const w = canvas.width, h = canvas.height, narrow = canvas.clientWidth < 260;
  const r = narrow ? w * .33 : Math.min(w * .27, h * .24);
  gl.viewport(0, 0, w, h);
  gl.uniform2f(at.size, w, h); gl.uniform1f(at.turn, turn); gl.uniform1f(at.radius, r);
  gl.uniform1f(at.centre, w * (narrow ? .48 : .5)); gl.uniform1f(at.top, h * (narrow ? .045 : .06));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
const fit = () => {
  const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
  if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h }
  draw();
};
const tick = t => {
  frame = 0;
  if (!going || !seen) { last = 0; return }
  if (last) turn = (turn + Math.min(t - last, 100) / 1000 / SECONDS_PER_TURN) % 1;
  last = t; draw(); run();
};
const run = () => { if (!frame && going && seen) frame = requestAnimationFrame(tick) };
const label = () => { button.textContent = going ? 'Stop the pole' : 'Turn the pole' };

try {
  if (!gl) throw Error('no webgl2');
  start(); fit();
  canvas.classList.add('on'); button.hidden = false; label(); run();
  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; run() }).observe(canvas);
  button.onclick = () => { going = !going; label(); run() };
  calm.addEventListener('change', () => { going = !calm.matches; label(); run() });
  canvas.addEventListener('webglcontextlost', () => { going = false; canvas.classList.remove('on'); button.hidden = true });
} catch (e) { console.info('Pole: using the plain striped version.', e.message) }
}
