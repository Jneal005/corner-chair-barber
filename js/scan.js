/* Face scan: Google's MediaPipe face tracker, running on the visitor's own device. Nothing is uploaded. */
let fl = null, run = '';
const here = p => new URL(p, import.meta.url).href;
export async function ready() {
  if (fl) return fl;
  const { FaceLandmarker, FilesetResolver } = await import('../vendor/mediapipe/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(here('../vendor/mediapipe/wasm'));
  const make = delegate => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: here('../vendor/mediapipe/face_landmarker.task'), delegate }, runningMode: 'IMAGE', numFaces: 1, outputFacialTransformationMatrixes: true });
  try { fl = await make('GPU') } catch { fl = await make('CPU') }
  run = 'IMAGE'; return fl;
}
/* where the face is in a picture or video frame, in that picture's own pixels, and how the head is turned */
export async function read(src, w, h, time) {
  await ready(); const want = time == null ? 'IMAGE' : 'VIDEO';
  if (run !== want) { await fl.setOptions({ runningMode: want }); run = want }
  const res = want === 'IMAGE' ? fl.detect(src) : fl.detectForVideo(src, time), lm = res.faceLandmarks?.[0], mx = res.facialTransformationMatrixes?.[0]?.data;
  if (!lm || !mx) return null;
  const p = i => [lm[i].x * w, lm[i].y * h], top = p(10), chin = p(152), a = p(234), b = p(454);
  /* turn the matrix into yaw (left-right), pitch (up-down) and roll (tilt); the matrix is column-major */
  const sx = Math.hypot(mx[0], mx[1], mx[2]) || 1, sy = Math.hypot(mx[4], mx[5], mx[6]) || 1, sz = Math.hypot(mx[8], mx[9], mx[10]) || 1;
  const m11 = mx[0] / sx, m12 = mx[4] / sy, m13 = mx[8] / sz, m22 = mx[5] / sy, m23 = mx[9] / sz, m32 = mx[6] / sy, m33 = mx[10] / sz, m21 = mx[1] / sx, m31 = mx[2] / sx;
  const pitch = Math.asin(-Math.max(-1, Math.min(1, m23))); let yaw, roll;
  if (Math.abs(m23) < .9999) { yaw = Math.atan2(m13, m33); roll = Math.atan2(m21, m22) } else { yaw = Math.atan2(-m31, m11); roll = 0 }
  return { top, chin, a, b, yaw, pitch, roll, pts: lm.map(q => [q.x * w, q.y * h]) };
}
