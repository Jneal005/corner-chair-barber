/* See it for real: redraws a visitor's photo with the chosen haircut.
   Runs on the server so the fal.ai key (FAL_KEY) is never sent to the browser.
   The words sent to the AI are built here from a fixed list, so this cannot be
   used to make any other kind of picture. */

const STYLES = {
  bald: 'a clean shaved head with a smooth, even shine',
  buzz: 'a very short, even buzz cut',
  waves: 'short dark hair with deep, glossy 360 waves all the way round',
  crop: 'a short textured French crop with a blunt fringe sitting high on the forehead',
  hightop: 'a high top: a tall, flat, boxed top with crisp square corners',
  afro: 'a round, even, picked-out afro',
  frohawk: 'a frohawk: a wide strip of tight afro curls down the middle from forehead to neck',
  curls: 'defined, springy curls on top',
  slick: 'hair slicked straight back with a low shine',
  part: 'a short neat side part with a thin razor line for the part',
  spikes: 'a messy textured quiff pushed up and back at the front',
  twists: 'two-strand twists hanging down with laid roots and neat square parts',
  twisthawk: 'a twist mohawk: two-strand twists down the centre strip only',
  twisttail: 'two-strand twists pulled up and tied in a high ponytail on the crown',
  locs: 'neat locs with laid roots and clean parts, hanging down around the face',
  locbun: 'locs gathered into a tidy bun on the crown',
  loctail: 'locs pulled back into a low ponytail',
  box: 'box braids with clean square parts, hanging down',
  cornrows: 'straight-back cornrows, eight to ten neat rows from the hairline to the neck',
  boxtail: 'box braids gathered and tied up in a high ponytail',
};
const SIDES = {
  Full: 'natural full sides with no fade',
  'Low taper': 'a low taper at the temples and neck',
  'High taper': 'a high taper at the temples and neck',
  Low: 'a low skin fade on the sides',
  Mid: 'a mid skin fade on the sides',
  High: 'a high skin fade on the sides',
  Drop: 'a drop fade that curves down behind the ear',
  Burst: 'a burst fade around the ear',
};
const LENGTHS = { Short: 'short', Medium: 'medium-length', Long: 'long', 'Extra long': 'extra long' };
const SIZES = { Small: 'thin', Medium: 'medium-thickness', Jumbo: 'thick jumbo' };
const COLORS = {
  'Jet black': 'jet black', 'Dark brown': 'dark brown', Chestnut: 'chestnut brown', Copper: 'copper', Honey: 'honey blonde', Blonde: 'blonde',
  Platinum: 'platinum blonde', Silver: 'silver grey', 'Cherry red': 'cherry red', 'Electric blue': 'electric blue', Purple: 'purple', Green: 'green',
};
const ENDS = { 'Gold cuffs': 'small gold cuffs', 'Wood beads': 'wooden beads', 'White beads': 'white beads', 'Red beads': 'red beads' };
const BEARDS = {
  Clean: null, Stubble: 'light even stubble', Mustache: 'a neat mustache only', Goatee: 'a neat goatee',
  'Chin strap': 'a thin, sharp chin strap beard', Short: 'a short, neat, lined-up beard', Full: 'a full, shaped beard', Long: 'a long, full beard',
};

const SHAPES = ['9:16', '2:3', '3:4', '1:1', '4:3', '3:2', '16:9'];
const pick = (table, v) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v) ? table[v] : null);

const words = b => {
  const style = pick(STYLES, b.style); if (!style) return null;
  const hair = [style], len = pick(LENGTHS, b.length), size = pick(SIZES, b.size), side = pick(SIDES, b.side), color = pick(COLORS, b.color), tips = pick(COLORS, b.tips), ends = pick(ENDS, b.ends), beard = pick(BEARDS, b.beard), bc = pick(COLORS, b.beardColor);
  if (len) hair.push(len); if (size) hair.push(size + ' strands'); if (side) hair.push('with ' + side);
  if (color && b.style !== 'bald') hair.push('hair colour ' + color + (tips ? ' with ' + tips + ' tips' : ''));
  if (ends) hair.push('with ' + ends + ' on the ends');
  // no beard chosen in the Mirror means: leave the face as it is in the photo, whether it has a beard or not
  return (beard ? 'Change only the hair and beard of the person in this photo. ' : 'Change only the hair on the head of the person in this photo. ') + 'New hairstyle: ' + hair.join(', ') + '. '
    + (beard ? 'Beard: ' + beard + (bc ? ', coloured ' + bc : '') + '. ' : 'Do not add, remove or change any beard, mustache or facial hair: leave it exactly as it is in the photo. ')
    + 'The cut is minutes old: a razor sharp line-up across the forehead and at the temples, clean edges around the ears, a smooth blended fade. '
    + 'Keep the same person: do not change the face, identity, age, skin tone, expression, head position, clothes, background, framing or lighting. Photorealistic, natural hair texture, no text.';
};

/* a soft limit per visitor per day. It resets when the server restarts, so the prepaid fal balance is the real cap. */
const LIMIT = Math.max(1, Number(process.env.REAL_DAILY_LIMIT) || 3), seen = new Map();
const over = ip => { const day = new Date().toISOString().slice(0, 10), s = seen.get(ip); return !!s && s.day === day && s.n >= LIMIT };
const count = ip => { const day = new Date().toISOString().slice(0, 10), s = seen.get(ip); if (seen.size > 5000) seen.clear(); seen.set(ip, { day, n: s && s.day === day ? s.n + 1 : 1 }) };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'off' });
  const key = process.env.FAL_KEY; if (!key) return res.status(501).json({ error: 'off' });

  // only this site's own pages may ask
  try { const host = req.headers['x-forwarded-host'] || req.headers.host; if (!req.headers.origin || new URL(req.headers.origin).host !== host) return res.status(403).json({ error: 'fail' }) } catch { return res.status(403).json({ error: 'fail' }) }

  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch { b = null } }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'fail' });
  const image = b.image; if (typeof image !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)) return res.status(400).json({ error: 'fail' });
  if (image.length > 3500000) return res.status(413).json({ error: 'big' });
  const prompt = words(b); if (!prompt) return res.status(400).json({ error: 'fail' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  if (over(ip)) return res.status(429).json({ error: 'limit' });

  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 50000);
  try {
    const r = await fetch('https://fal.run/fal-ai/flux-pro/kontext', {
      method: 'POST', signal: stop.signal,
      headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json' },
      // sync_mode sends the picture straight back and keeps it out of the fal request history
      body: JSON.stringify({ prompt, image_url: image, ...(SHAPES.includes(b.shape) ? { aspect_ratio: b.shape } : {}), num_images: 1, output_format: 'jpeg', guidance_scale: 3.5, safety_tolerance: '2', sync_mode: true }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      console.error('fal', r.status, JSON.stringify(j).slice(0, 400));
      const text = JSON.stringify(j || '').toLowerCase();
      if (r.status === 401) return res.status(502).json({ error: 'key' });
      if (r.status === 402 || r.status === 403 || /balance|credit|exhaust|locked/.test(text)) return res.status(502).json({ error: 'funds' });
      return res.status(502).json({ error: 'fail' });
    }
    const url = j && j.images && j.images[0] && j.images[0].url;
    if (j && Array.isArray(j.has_nsfw_concepts) && j.has_nsfw_concepts[0]) return res.status(422).json({ error: 'blocked' });
    if (typeof url !== 'string' || !/^(data:image\/|https:\/\/)/.test(url)) return res.status(502).json({ error: 'fail' });
    count(ip);
    return res.status(200).json({ image: url });
  } catch (e) {
    console.error('fal', e && e.name);
    return res.status(504).json({ error: 'fail' });
  } finally { clearTimeout(timer) }
};
